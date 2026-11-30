import { Router } from 'express';
import {
  AreaModel,
  AttachmentModel,
  IncidentModel,
  InfrastructureCategoryModel,
  ReportModel,
} from '../models/index.ts';
import { authenticate, isValidObjectId, requireRoles } from '../middleware/auth.ts';
import {
  generateSequenceCode,
  notifyRoles,
  notifyUser,
  writeAuditLog,
} from '../utils/audit.ts';
import type { ReportStatus } from '../../shared/constants.ts';

const router = Router();

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

router.get(
  '/',
  authenticate,
  requireRoles('CITIZEN', 'RECEPTION_STAFF', 'COORDINATOR', 'MANAGER'),
  async (req, res) => {
    try {
      const user = req.currentUser!;
      const page = Math.max(1, Number(req.query.page) || 1);
      const limit = Math.min(50, Math.max(5, Number(req.query.limit) || 12));
      const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';
      const categoryId = typeof req.query.categoryId === 'string' ? req.query.categoryId.trim() : '';
      const areaId = typeof req.query.areaId === 'string' ? req.query.areaId.trim() : '';
      const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';

      const filter: Record<string, unknown> = {};

      // Strictly enforce Citizen ownership isolation
      if (user.roleCode === 'CITIZEN') {
        filter.reporterId = user._id;
      }

      if (status) filter.status = status;
      if (isValidObjectId(categoryId)) filter.categoryId = categoryId;
      if (isValidObjectId(areaId)) filter.areaId = areaId;
      if (search) {
        const safeRegex = new RegExp(escapeRegex(search), 'i');
        filter.$or = [
          { reportCode: safeRegex },
          { title: safeRegex },
          { locationAddress: safeRegex },
        ];
      }

      const [reports, total] = await Promise.all([
        ReportModel.find(filter)
          .populate('categoryId', 'name code')
          .populate('areaId', 'name district')
          .populate('reporterId', 'fullName email phone')
          .populate('incidentId', 'incidentCode status severity priority')
          .populate('duplicateOfReportId', 'reportCode title status')
          .sort({ createdAt: -1 })
          .skip((page - 1) * limit)
          .limit(limit)
          .lean(),
        ReportModel.countDocuments(filter),
      ]);

      const reportIds = reports.map((r) => r._id);
      const attachments = await AttachmentModel.find({
        entityType: 'REPORT',
        entityId: { $in: reportIds },
      }).lean();

      const attMap = new Map<string, typeof attachments>();
      for (const att of attachments) {
        const key = String(att.entityId);
        const list = attMap.get(key) || [];
        list.push(att);
        attMap.set(key, list);
      }

      const enriched = reports.map((r) => ({
        ...r,
        attachments: attMap.get(String(r._id)) || [],
      }));

      res.json({
        reports: enriched,
        pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
      });
    } catch (err) {
      console.error('List reports error:', err);
      res.status(500).json({ error: 'Không thể tải danh sách phản ánh.' });
    }
  }
);

router.get(
  '/:id',
  authenticate,
  requireRoles('CITIZEN', 'RECEPTION_STAFF', 'COORDINATOR', 'MANAGER'),
  async (req, res) => {
    try {
      if (!isValidObjectId(req.params.id)) {
        res.status(400).json({ error: 'Mã phản ánh không hợp lệ.' });
        return;
      }

      const report = await ReportModel.findById(req.params.id)
        .populate('categoryId', 'name code')
        .populate('areaId', 'name district ward')
        .populate('reporterId', 'fullName email phone')
        .populate('reviewedBy', 'fullName email')
        .populate('duplicateOfReportId', 'reportCode title status incidentId')
        .populate('incidentId', 'incidentCode title status severity priority slaDueAt')
        .lean();

      if (!report) {
        res.status(404).json({ error: 'Không tìm thấy phản ánh.' });
        return;
      }

      const user = req.currentUser!;
      if (user.roleCode === 'CITIZEN' && String((report.reporterId as any)._id || report.reporterId) !== user.id) {
        res.status(403).json({ error: 'Bạn chỉ được phép xem phản ánh do chính mình gửi.' });
        return;
      }

      const attachments = await AttachmentModel.find({
        entityType: 'REPORT',
        entityId: report._id,
      })
        .sort({ createdAt: 1 })
        .lean();

      res.json({ report: { ...report, attachments } });
    } catch (err) {
      console.error('Get report detail error:', err);
      res.status(500).json({ error: 'Không thể tải chi tiết phản ánh.' });
    }
  }
);

router.post('/', authenticate, requireRoles('CITIZEN'), async (req, res) => {
  try {
    const title = typeof req.body.title === 'string' ? req.body.title.trim() : '';
    const description = typeof req.body.description === 'string' ? req.body.description.trim() : '';
    const locationAddress =
      typeof req.body.locationAddress === 'string' ? req.body.locationAddress.trim() : '';
    const categoryId = req.body.categoryId;
    const areaId = req.body.areaId;
    const assetId = isValidObjectId(req.body.assetId) ? req.body.assetId : null;

    if (!title || !description || !locationAddress || !isValidObjectId(categoryId) || !isValidObjectId(areaId)) {
      res.status(400).json({
        error: 'Vui lòng nhập đầy đủ tiêu đề, mô tả, loại hạ tầng, khu vực và địa chỉ vị trí.',
      });
      return;
    }

    const [catExists, areaExists] = await Promise.all([
      InfrastructureCategoryModel.exists({ _id: categoryId, isActive: true }),
      AreaModel.exists({ _id: areaId, isActive: true }),
    ]);

    if (!catExists || !areaExists) {
      res.status(400).json({ error: 'Loại hạ tầng hoặc khu vực không hợp lệ.' });
      return;
    }

    const reportCode = await generateSequenceCode('PA', ReportModel);
    // Citizen reports ALWAYS start at SUBMITTED regardless of any status field in body
    const report = await ReportModel.create({
      reportCode,
      title,
      description,
      categoryId,
      areaId,
      assetId,
      locationAddress,
      reporterId: req.currentUser!._id,
      status: 'SUBMITTED',
    });

    const attachmentsInput = Array.isArray(req.body.attachments) ? req.body.attachments : [];
    if (attachmentsInput.length > 0) {
      const validAtts = attachmentsInput
        .filter((a: any) => a && typeof a.url === 'string' && a.url.startsWith('/uploads/'))
        .slice(0, 5)
        .map((a: any) => ({
          entityType: 'REPORT',
          entityId: report._id,
          stage: 'REPORT_EVIDENCE',
          fileName: String(a.fileName || 'evidence.jpg'),
          mimeType: String(a.mimeType || 'image/jpeg'),
          sizeBytes: Number(a.sizeBytes) || 1024,
          url: String(a.url),
          uploadedBy: req.currentUser!._id,
        }));
      if (validAtts.length > 0) {
        await AttachmentModel.insertMany(validAtts);
      }
    }

    await writeAuditLog({
      actorId: req.currentUser!._id,
      actorRole: 'CITIZEN',
      action: 'REPORT_SUBMITTED',
      entityType: 'Report',
      entityId: report._id,
      newState: { reportCode: report.reportCode, status: 'SUBMITTED' },
    });

    await notifyRoles(
      ['RECEPTION_STAFF'],
      `Phản ánh mới ${report.reportCode}`,
      `Người dân ${req.currentUser!.fullName} vừa gửi phản ánh: ${report.title}`,
      'REPORT',
      report._id
    );

    res.status(201).json({ report });
  } catch (err) {
    console.error('Create report error:', err);
    res.status(500).json({ error: 'Không thể gửi phản ánh lúc này.' });
  }
});

router.patch('/:id/supplement', authenticate, requireRoles('CITIZEN'), async (req, res) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      res.status(400).json({ error: 'Mã phản ánh không hợp lệ.' });
      return;
    }

    const report = await ReportModel.findById(req.params.id);
    if (!report) {
      res.status(404).json({ error: 'Không tìm thấy phản ánh.' });
      return;
    }

    if (String(report.reporterId) !== req.currentUser!.id) {
      res.status(403).json({ error: 'Bạn chỉ được phép bổ sung thông tin cho phản ánh của mình.' });
      return;
    }

    if (report.status !== 'NEED_MORE_INFO') {
      res.status(400).json({ error: 'Chỉ được bổ sung thông tin khi phản ánh ở trạng thái Cần bổ sung thông tin.' });
      return;
    }

    const supplementText =
      typeof req.body.supplementText === 'string' ? req.body.supplementText.trim() : '';
    const locationAddress =
      typeof req.body.locationAddress === 'string' ? req.body.locationAddress.trim() : '';

    if (!supplementText) {
      res.status(400).json({ error: 'Vui lòng nhập nội dung bổ sung theo yêu cầu.' });
      return;
    }

    const prevStatus = report.status;
    report.supplementText = report.supplementText
      ? `${report.supplementText}\n---\n${supplementText}`
      : supplementText;
    if (locationAddress) {
      report.locationAddress = locationAddress;
    }
    report.status = 'UNDER_REVIEW';
    await report.save();

    const attachmentsInput = Array.isArray(req.body.attachments) ? req.body.attachments : [];
    if (attachmentsInput.length > 0) {
      const validAtts = attachmentsInput
        .filter((a: any) => a && typeof a.url === 'string' && a.url.startsWith('/uploads/'))
        .slice(0, 5)
        .map((a: any) => ({
          entityType: 'REPORT',
          entityId: report._id,
          stage: 'SUPPLEMENT',
          fileName: String(a.fileName || 'supplement.jpg'),
          mimeType: String(a.mimeType || 'image/jpeg'),
          sizeBytes: Number(a.sizeBytes) || 1024,
          url: String(a.url),
          uploadedBy: req.currentUser!._id,
        }));
      if (validAtts.length > 0) {
        await AttachmentModel.insertMany(validAtts);
      }
    }

    await writeAuditLog({
      actorId: req.currentUser!._id,
      actorRole: 'CITIZEN',
      action: 'REPORT_SUPPLEMENTED',
      entityType: 'Report',
      entityId: report._id,
      previousState: { status: prevStatus },
      newState: { status: 'UNDER_REVIEW', supplementText },
    });

    await notifyRoles(
      ['RECEPTION_STAFF'],
      `Đã bổ sung thông tin ${report.reportCode}`,
      `Người dân vừa bổ sung thông tin cho phản ánh ${report.reportCode}.`,
      'REPORT',
      report._id
    );

    res.json({ report });
  } catch (err) {
    console.error('Supplement report error:', err);
    res.status(500).json({ error: 'Không thể cập nhật thông tin bổ sung.' });
  }
});

// Reception Staff review & duplicate detection
router.patch('/:id/review', authenticate, requireRoles('RECEPTION_STAFF'), async (req, res) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      res.status(400).json({ error: 'Mã phản ánh không hợp lệ.' });
      return;
    }

    const report = await ReportModel.findById(req.params.id);
    if (!report) {
      res.status(404).json({ error: 'Không tìm thấy phản ánh.' });
      return;
    }

    const targetStatus = req.body.status as ReportStatus;
    const reason = typeof req.body.reason === 'string' ? req.body.reason.trim() : '';
    const duplicateOfReportId = req.body.duplicateOfReportId;

    const allowedTransitions: Record<string, ReportStatus[]> = {
      SUBMITTED: ['RECEIVED', 'UNDER_REVIEW', 'NEED_MORE_INFO', 'REJECTED', 'VERIFIED'],
      RECEIVED: ['UNDER_REVIEW', 'NEED_MORE_INFO', 'REJECTED', 'VERIFIED'],
      UNDER_REVIEW: ['NEED_MORE_INFO', 'REJECTED', 'VERIFIED'],
      NEED_MORE_INFO: ['UNDER_REVIEW', 'REJECTED', 'VERIFIED'],
      REJECTED: ['CLOSED'],
    };

    const allowedNext = allowedTransitions[report.status] || [];
    if (!allowedNext.includes(targetStatus)) {
      res.status(400).json({
        error: `Không thể chuyển trạng thái phản ánh từ ${report.status} sang ${targetStatus}.`,
      });
      return;
    }

    if ((targetStatus === 'REJECTED' || targetStatus === 'NEED_MORE_INFO') && !reason) {
      res.status(400).json({
        error:
          targetStatus === 'REJECTED'
            ? 'Bắt buộc nhập lý do khi từ chối phản ánh.'
            : 'Bắt buộc nhập nội dung yêu cầu bổ sung thông tin.',
      });
      return;
    }

    const prevStatus = report.status;
    report.status = targetStatus;
    report.reviewedBy = req.currentUser!._id;
    report.reviewedAt = new Date();

    if (targetStatus === 'NEED_MORE_INFO') {
      report.needMoreInfoNote = reason;
    } else if (targetStatus === 'REJECTED') {
      report.rejectionReason = reason;
    }

    if (isValidObjectId(duplicateOfReportId) && duplicateOfReportId !== String(report._id)) {
      const parentReport = await ReportModel.findById(duplicateOfReportId);
      if (!parentReport) {
        res.status(400).json({ error: 'Phản ánh gốc được đánh dấu trùng không tồn tại.' });
        return;
      }
      report.duplicateOfReportId = parentReport._id;

      // If parent report is already linked to an active Incident and current report is VERIFIED, link to same Incident!
      if (targetStatus === 'VERIFIED' && parentReport.incidentId) {
        const inc = await IncidentModel.findById(parentReport.incidentId);
        if (inc && inc.status !== 'CLOSED') {
          report.incidentId = inc._id;
          report.status = 'LINKED_TO_INCIDENT';
        }
      }
    }

    await report.save();

    await writeAuditLog({
      actorId: req.currentUser!._id,
      actorRole: 'RECEPTION_STAFF',
      action: `REPORT_${report.status}`,
      entityType: 'Report',
      entityId: report._id,
      previousState: { status: prevStatus },
      newState: {
        status: report.status,
        duplicateOfReportId: report.duplicateOfReportId,
      },
      reason,
    });

    if (report.status === 'NEED_MORE_INFO') {
      await notifyUser({
        recipientId: report.reporterId,
        title: `Yêu cầu bổ sung phản ánh ${report.reportCode}`,
        message: reason,
        entityType: 'REPORT',
        entityId: report._id,
      });
    } else if (report.status === 'REJECTED') {
      await notifyUser({
        recipientId: report.reporterId,
        title: `Phản ánh ${report.reportCode} bị từ chối`,
        message: `Lý do: ${reason}`,
        entityType: 'REPORT',
        entityId: report._id,
      });
    } else if (report.status === 'VERIFIED') {
      await notifyUser({
        recipientId: report.reporterId,
        title: `Phản ánh ${report.reportCode} đã được xác minh hợp lệ`,
        message: 'Phản ánh đã được chuyển sang Điều phối viên để xác minh sự cố và phân công xử lý.',
        entityType: 'REPORT',
        entityId: report._id,
      });
      await notifyRoles(
        ['COORDINATOR'],
        `Phản ánh ${report.reportCode} chờ điều phối`,
        `Nhân viên tiếp nhận đã xác minh hợp lệ: ${report.title}`,
        'REPORT',
        report._id
      );
    } else if (report.status === 'LINKED_TO_INCIDENT') {
      await notifyUser({
        recipientId: report.reporterId,
        title: `Phản ánh ${report.reportCode} đã được gộp vào sự cố hiện có`,
        message: 'Phản ánh của bạn đã được liên kết với hồ sơ sự cố đang được xử lý.',
        entityType: 'REPORT',
        entityId: report._id,
      });
    }

    res.json({ report });
  } catch (err) {
    console.error('Review report error:', err);
    res.status(500).json({ error: 'Không thể cập nhật trạng thái phản ánh.' });
  }
});

export default router;
