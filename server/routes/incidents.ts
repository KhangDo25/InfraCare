import { Router } from 'express';
import {
  AttachmentModel,
  IncidentModel,
  InspectionModel,
  ReportModel,
  SLAModel,
  WorkLogModel,
  WorkOrderModel,
} from '../models/index.ts';
import { authenticate, isValidObjectId, requireRoles } from '../middleware/auth.ts';
import {
  generateSequenceCode,
  notifyRoles,
  notifyUser,
  writeAuditLog,
} from '../utils/audit.ts';
import { PRIORITY_LEVELS, SEVERITY_LEVELS } from '../../shared/constants.ts';

const router = Router();

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

router.get(
  '/',
  authenticate,
  requireRoles('COORDINATOR', 'MANAGER', 'INSPECTOR', 'RECEPTION_STAFF'),
  async (req, res) => {
    try {
      const page = Math.max(1, Number(req.query.page) || 1);
      const limit = Math.min(50, Math.max(5, Number(req.query.limit) || 12));
      const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';
      const severity = typeof req.query.severity === 'string' ? req.query.severity.trim() : '';
      const areaId = typeof req.query.areaId === 'string' ? req.query.areaId.trim() : '';
      const categoryId = typeof req.query.categoryId === 'string' ? req.query.categoryId.trim() : '';
      const overdueOnly = req.query.overdue === 'true';
      const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';

      const filter: Record<string, unknown> = {};
      if (status) filter.status = status;
      if (severity) filter.severity = severity;
      if (isValidObjectId(areaId)) filter.areaId = areaId;
      if (isValidObjectId(categoryId)) filter.categoryId = categoryId;
      if (overdueOnly) {
        filter.slaDueAt = { $lt: new Date() };
        filter.status = { $nin: ['RESOLVED', 'CLOSED'] };
      }
      if (search) {
        const safeRegex = new RegExp(escapeRegex(search), 'i');
        filter.$or = [
          { incidentCode: safeRegex },
          { title: safeRegex },
          { locationAddress: safeRegex },
        ];
      }

      const [incidents, total] = await Promise.all([
        IncidentModel.find(filter)
          .populate('categoryId', 'name code')
          .populate('areaId', 'name district')
          .populate('slaId', 'name code resolutionHours')
          .populate('coordinatorId', 'fullName email')
          .sort({ createdAt: -1 })
          .skip((page - 1) * limit)
          .limit(limit)
          .lean(),
        IncidentModel.countDocuments(filter),
      ]);

      const incidentIds = incidents.map((i) => i._id);
      const [reports, workOrders] = await Promise.all([
        ReportModel.find({ incidentId: { $in: incidentIds } })
          .select('_id reportCode title status incidentId')
          .lean(),
        WorkOrderModel.find({ incidentId: { $in: incidentIds } })
          .select('_id workOrderCode title status progressPercent isRequired incidentId executionUnitId slaDueAt')
          .populate('executionUnitId', 'name code')
          .lean(),
      ]);

      const reportMap = new Map<string, typeof reports>();
      for (const r of reports) {
        const key = String(r.incidentId);
        const list = reportMap.get(key) || [];
        list.push(r);
        reportMap.set(key, list);
      }

      const woMap = new Map<string, typeof workOrders>();
      for (const wo of workOrders) {
        const key = String(wo.incidentId);
        const list = woMap.get(key) || [];
        list.push(wo);
        woMap.set(key, list);
      }

      const enriched = incidents.map((inc) => ({
        ...inc,
        linkedReports: reportMap.get(String(inc._id)) || [],
        workOrders: woMap.get(String(inc._id)) || [],
      }));

      res.json({
        incidents: enriched,
        pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
      });
    } catch (err) {
      console.error('List incidents error:', err);
      res.status(500).json({ error: 'Không thể tải danh sách sự cố.' });
    }
  }
);

router.get(
  '/:id',
  authenticate,
  requireRoles('COORDINATOR', 'MANAGER', 'INSPECTOR', 'RECEPTION_STAFF'),
  async (req, res) => {
    try {
      if (!isValidObjectId(req.params.id)) {
        res.status(400).json({ error: 'Mã sự cố không hợp lệ.' });
        return;
      }

      const incident = await IncidentModel.findById(req.params.id)
        .populate('categoryId', 'name code')
        .populate('areaId', 'name district ward')
        .populate('slaId', 'name code responseHours resolutionHours')
        .populate('coordinatorId', 'fullName email')
        .populate('verifiedBy', 'fullName email')
        .lean();

      if (!incident) {
        res.status(404).json({ error: 'Không tìm thấy sự cố.' });
        return;
      }

      const [linkedReports, workOrders, workLogs, inspections] = await Promise.all([
        ReportModel.find({ incidentId: incident._id })
          .populate('reporterId', 'fullName email phone')
          .sort({ createdAt: 1 })
          .lean(),
        WorkOrderModel.find({ incidentId: incident._id })
          .populate('executionUnitId', 'name code contactPhone')
          .sort({ createdAt: 1 })
          .lean(),
        WorkLogModel.find({ incidentId: incident._id })
          .populate('authorId', 'fullName roleCode')
          .sort({ loggedAt: 1 })
          .lean(),
        InspectionModel.find({ incidentId: incident._id })
          .populate('inspectorId', 'fullName email')
          .sort({ checkedAt: -1 })
          .lean(),
      ]);

      const woIds = workOrders.map((w) => w._id);
      const reportIds = linkedReports.map((r) => r._id);
      const attachments = await AttachmentModel.find({
        $or: [
          { entityType: 'REPORT', entityId: { $in: reportIds } },
          { entityType: 'WORK_ORDER', entityId: { $in: woIds } },
        ],
      }).lean();

      res.json({
        incident,
        linkedReports,
        workOrders,
        workLogs,
        inspections,
        attachments,
      });
    } catch (err) {
      console.error('Get incident detail error:', err);
      res.status(500).json({ error: 'Không thể tải chi tiết sự cố.' });
    }
  }
);

// Coordinator verifies & creates Incident from 1 or multiple VERIFIED reports
router.post('/', authenticate, requireRoles('COORDINATOR'), async (req, res) => {
  try {
    const reportIds = Array.isArray(req.body.reportIds)
      ? req.body.reportIds.filter((id: unknown) => isValidObjectId(id))
      : [];
    const severity = SEVERITY_LEVELS.includes(req.body.severity) ? req.body.severity : 'MEDIUM';
    const priority = PRIORITY_LEVELS.includes(req.body.priority) ? req.body.priority : 'NORMAL';
    const slaId = isValidObjectId(req.body.slaId) ? req.body.slaId : null;

    if (reportIds.length === 0) {
      res.status(400).json({ error: 'Vui lòng chọn ít nhất 1 phản ánh đã xác minh để khởi tạo sự cố.' });
      return;
    }

    const reports = await ReportModel.find({ _id: { $in: reportIds } });
    if (reports.length !== reportIds.length) {
      res.status(400).json({ error: 'Một số phản ánh được chọn không tồn tại.' });
      return;
    }

    for (const r of reports) {
      if (r.status !== 'VERIFIED') {
        res.status(400).json({
          error: `Phản ánh ${r.reportCode} đang ở trạng thái ${r.status}. Chỉ được tạo sự cố từ phản ánh Đã xác minh hợp lệ (VERIFIED).`,
        });
        return;
      }
      if (r.incidentId) {
        res.status(400).json({
          error: `Phản ánh ${r.reportCode} đã được gắn với một sự cố khác.`,
        });
        return;
      }
    }

    const primaryReport = reports[0];
    const title =
      typeof req.body.title === 'string' && req.body.title.trim()
        ? req.body.title.trim()
        : primaryReport.title;
    const description =
      typeof req.body.description === 'string' && req.body.description.trim()
        ? req.body.description.trim()
        : primaryReport.description;
    const locationAddress =
      typeof req.body.locationAddress === 'string' && req.body.locationAddress.trim()
        ? req.body.locationAddress.trim()
        : primaryReport.locationAddress;

    let resolutionHours = 48;
    if (slaId) {
      const sla = await SLAModel.findById(slaId).lean();
      if (sla) resolutionHours = sla.resolutionHours;
    }
    const slaDueAt = new Date(Date.now() + resolutionHours * 3600 * 1000);

    const incidentCode = await generateSequenceCode('SC', IncidentModel);
    const incident = await IncidentModel.create({
      incidentCode,
      title,
      description,
      categoryId: primaryReport.categoryId,
      areaId: primaryReport.areaId,
      assetId: primaryReport.assetId || null,
      locationAddress,
      location: {
        address: locationAddress,
        lat: primaryReport.latitude ?? primaryReport.location?.lat ?? null,
        lng: primaryReport.longitude ?? primaryReport.location?.lng ?? null,
      },
      reportIds: reports.map((r) => r._id),
      severity,
      priority,
      slaId,
      slaDueAt,
      status: slaId ? 'PRIORITIZED' : 'OPEN',
      coordinatorId: req.currentUser!._id,
      verifiedBy: req.currentUser!._id,
      verifiedAt: new Date(),
    });

    await ReportModel.updateMany(
      { _id: { $in: reportIds } },
      { $set: { incidentId: incident._id, status: 'LINKED_TO_INCIDENT' } }
    );

    await writeAuditLog({
      actorId: req.currentUser!._id,
      actorRole: 'COORDINATOR',
      action: 'INCIDENT_CREATED',
      entityType: 'Incident',
      entityId: incident._id,
      newState: {
        incidentCode: incident.incidentCode,
        status: incident.status,
        linkedReportCount: reports.length,
      },
    });

    for (const r of reports) {
      await notifyUser({
        recipientId: r.reporterId,
        title: `Phản ánh ${r.reportCode} đã chuyển thành sự cố ${incident.incidentCode}`,
        message: 'Điều phối viên đã xác minh thực tế và lập hồ sơ sự cố để phân công xử lý.',
        entityType: 'INCIDENT',
        entityId: incident._id,
      });
    }

    res.status(201).json({ incident });
  } catch (err) {
    console.error('Create incident error:', err);
    res.status(500).json({ error: 'Không thể khởi tạo sự cố.' });
  }
});

// Merge additional VERIFIED reports into an existing Incident
router.post('/:id/merge-reports', authenticate, requireRoles('COORDINATOR'), async (req, res) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      res.status(400).json({ error: 'Mã sự cố không hợp lệ.' });
      return;
    }

    const incident = await IncidentModel.findById(req.params.id);
    if (!incident) {
      res.status(404).json({ error: 'Không tìm thấy sự cố.' });
      return;
    }
    if (incident.status === 'CLOSED') {
      res.status(400).json({ error: 'Không thể gộp phản ánh vào sự cố đã đóng.' });
      return;
    }

    const reportIds = Array.isArray(req.body.reportIds)
      ? req.body.reportIds.filter((id: unknown) => isValidObjectId(id))
      : [];

    if (reportIds.length === 0) {
      res.status(400).json({ error: 'Chưa chọn phản ánh cần gộp.' });
      return;
    }

    const reports = await ReportModel.find({ _id: { $in: reportIds } });
    for (const r of reports) {
      if (r.status !== 'VERIFIED' || r.incidentId) {
        res.status(400).json({
          error: `Phản ánh ${r.reportCode} không đủ điều kiện gộp (phải ở trạng thái VERIFIED và chưa gắn sự cố).`,
        });
        return;
      }
    }

    await ReportModel.updateMany(
      { _id: { $in: reportIds } },
      { $set: { incidentId: incident._id, status: 'LINKED_TO_INCIDENT' } }
    );
    await IncidentModel.updateOne(
      { _id: incident._id },
      { $addToSet: { reportIds: { $each: reportIds } } }
    );

    await writeAuditLog({
      actorId: req.currentUser!._id,
      actorRole: 'COORDINATOR',
      action: 'INCIDENT_REPORTS_MERGED',
      entityType: 'Incident',
      entityId: incident._id,
      newState: { mergedReportIds: reportIds },
    });

    for (const r of reports) {
      await notifyUser({
        recipientId: r.reporterId,
        title: `Phản ánh ${r.reportCode} đã gộp vào sự cố ${incident.incidentCode}`,
        message: 'Phản ánh trùng lặp của bạn đã được gộp vào hồ sơ sự cố đang xử lý.',
        entityType: 'INCIDENT',
        entityId: incident._id,
      });
    }

    res.json({ message: `Đã gộp ${reports.length} phản ánh vào sự cố ${incident.incidentCode}.` });
  } catch (err) {
    console.error('Merge reports error:', err);
    res.status(500).json({ error: 'Không thể gộp phản ánh.' });
  }
});

// Prioritize / update SLA
router.patch('/:id/prioritize', authenticate, requireRoles('COORDINATOR'), async (req, res) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      res.status(400).json({ error: 'Mã sự cố không hợp lệ.' });
      return;
    }

    const incident = await IncidentModel.findById(req.params.id);
    if (!incident) {
      res.status(404).json({ error: 'Không tìm thấy sự cố.' });
      return;
    }
    if (incident.status === 'CLOSED') {
      res.status(400).json({ error: 'Sự cố đã đóng không thể thay đổi ưu tiên.' });
      return;
    }

    const prevState = {
      severity: incident.severity,
      priority: incident.priority,
      status: incident.status,
    };

    if (SEVERITY_LEVELS.includes(req.body.severity)) incident.severity = req.body.severity;
    if (PRIORITY_LEVELS.includes(req.body.priority)) incident.priority = req.body.priority;
    if (isValidObjectId(req.body.slaId)) {
      const sla = await SLAModel.findById(req.body.slaId).lean();
      if (sla) {
        incident.slaId = sla._id as any;
        incident.slaDueAt = new Date(Date.now() + sla.resolutionHours * 3600 * 1000);
      }
    }
    if (incident.status === 'OPEN') {
      incident.status = 'PRIORITIZED';
    }
    await incident.save();

    await writeAuditLog({
      actorId: req.currentUser!._id,
      actorRole: 'COORDINATOR',
      action: 'INCIDENT_PRIORITIZED',
      entityType: 'Incident',
      entityId: incident._id,
      previousState: prevState,
      newState: {
        severity: incident.severity,
        priority: incident.priority,
        status: incident.status,
      },
    });

    res.json({ incident });
  } catch (err) {
    console.error('Prioritize incident error:', err);
    res.status(500).json({ error: 'Không thể cập nhật mức ưu tiên sự cố.' });
  }
});

// Close Incident — STRICT BUSINESS GUARD: ALL required WorkOrders must be APPROVED
router.patch('/:id/close', authenticate, requireRoles('COORDINATOR'), async (req, res) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      res.status(400).json({ error: 'Mã sự cố không hợp lệ.' });
      return;
    }

    const incident = await IncidentModel.findById(req.params.id);
    if (!incident) {
      res.status(404).json({ error: 'Không tìm thấy sự cố.' });
      return;
    }

    if (incident.status === 'CLOSED') {
      res.status(400).json({ error: 'Sự cố này đã được đóng trước đó.' });
      return;
    }

    const requiredWorkOrders = await WorkOrderModel.find({
      incidentId: incident._id,
      isRequired: true,
      status: { $ne: 'CANCELLED' },
    }).lean();

    if (requiredWorkOrders.length === 0) {
      res.status(400).json({
        error: 'Không thể đóng sự cố khi chưa có công việc xử lý (Work Order) bắt buộc nào được nghiệm thu đạt.',
      });
      return;
    }

    const unapproved = requiredWorkOrders.filter((wo) => wo.status !== 'APPROVED');
    if (unapproved.length > 0) {
      const codes = unapproved.map((w) => `${w.workOrderCode} (${w.status})`).join(', ');
      res.status(400).json({
        error: `Không thể đóng hồ sơ sự cố: vẫn còn công việc bắt buộc chưa đạt nghiệm thu (${codes}).`,
      });
      return;
    }

    const closureNote =
      typeof req.body.closureNote === 'string' && req.body.closureNote.trim()
        ? req.body.closureNote.trim()
        : 'Đã hoàn tất toàn bộ công việc và nghiệm thu đạt yêu cầu.';

    const prevStatus = incident.status;
    incident.status = 'CLOSED';
    if (!incident.resolvedAt) incident.resolvedAt = new Date();
    incident.closedAt = new Date();
    incident.closureNote = closureNote;
    await incident.save();

    // Sync linked Reports to CLOSED
    const linkedReports = await ReportModel.find({ incidentId: incident._id });
    await ReportModel.updateMany(
      { incidentId: incident._id, status: { $ne: 'REJECTED' } },
      { $set: { status: 'CLOSED' } }
    );

    await writeAuditLog({
      actorId: req.currentUser!._id,
      actorRole: 'COORDINATOR',
      action: 'INCIDENT_CLOSED',
      entityType: 'Incident',
      entityId: incident._id,
      previousState: { status: prevStatus },
      newState: { status: 'CLOSED', closedReports: linkedReports.length },
      reason: closureNote,
    });

    for (const r of linkedReports) {
      await notifyUser({
        recipientId: r.reporterId,
        title: `Sự cố ${incident.incidentCode} đã hoàn tất & đóng hồ sơ`,
        message: `Phản ánh ${r.reportCode} của bạn đã được xử lý và nghiệm thu hoàn chỉnh. ${closureNote}`,
        entityType: 'INCIDENT',
        entityId: incident._id,
      });
    }

    res.json({ incident });
  } catch (err) {
    console.error('Close incident error:', err);
    res.status(500).json({ error: 'Không thể đóng hồ sơ sự cố.' });
  }
});

// Reopen Incident
router.patch('/:id/reopen', authenticate, requireRoles('COORDINATOR'), async (req, res) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      res.status(400).json({ error: 'Mã sự cố không hợp lệ.' });
      return;
    }
    const reason = typeof req.body.reason === 'string' ? req.body.reason.trim() : '';
    if (!reason) {
      res.status(400).json({ error: 'Vui lòng nhập lý do mở lại sự cố.' });
      return;
    }

    const incident = await IncidentModel.findById(req.params.id);
    if (!incident) {
      res.status(404).json({ error: 'Không tìm thấy sự cố.' });
      return;
    }

    const prevStatus = incident.status;
    incident.status = 'REOPENED';
    incident.closedAt = null;
    await incident.save();

    await writeAuditLog({
      actorId: req.currentUser!._id,
      actorRole: 'COORDINATOR',
      action: 'INCIDENT_REOPENED',
      entityType: 'Incident',
      entityId: incident._id,
      previousState: { status: prevStatus },
      newState: { status: 'REOPENED' },
      reason,
    });

    await notifyRoles(
      ['INSPECTOR', 'EXECUTION_UNIT'],
      `Sự cố ${incident.incidentCode} được mở lại`,
      `Lý do: ${reason}`,
      'INCIDENT',
      incident._id
    );

    res.json({ incident });
  } catch (err) {
    console.error('Reopen incident error:', err);
    res.status(500).json({ error: 'Không thể mở lại sự cố.' });
  }
});

export default router;
