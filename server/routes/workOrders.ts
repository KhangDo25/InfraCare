import { Router } from 'express';
import {
  AssignmentModel,
  AttachmentModel,
  ExecutionUnitModel,
  IncidentModel,
  InspectionModel,
  UserModel,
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
import { ATTACHMENT_STAGES, PRIORITY_LEVELS } from '../../shared/constants.ts';

const router = Router();

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

router.get(
  '/',
  authenticate,
  requireRoles('COORDINATOR', 'EXECUTION_UNIT', 'INSPECTOR', 'MANAGER'),
  async (req, res) => {
    try {
      const user = req.currentUser!;
      const page = Math.max(1, Number(req.query.page) || 1);
      const limit = Math.min(50, Math.max(5, Number(req.query.limit) || 12));
      const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';
      const priority = typeof req.query.priority === 'string' ? req.query.priority.trim() : '';
      const executionUnitId =
        typeof req.query.executionUnitId === 'string' ? req.query.executionUnitId.trim() : '';
      const overdueOnly = req.query.overdue === 'true';
      const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';

      const filter: Record<string, unknown> = {};

      // Execution Unit users can ONLY see Work Orders assigned to their unit
      if (user.roleCode === 'EXECUTION_UNIT') {
        if (!user.executionUnitId) {
          res.json({
            workOrders: [],
            pagination: { page: 1, limit, total: 0, totalPages: 1 },
          });
          return;
        }
        filter.executionUnitId = user.executionUnitId;
      } else if (isValidObjectId(executionUnitId)) {
        filter.executionUnitId = executionUnitId;
      }

      if (status) filter.status = status;
      if (priority) filter.priority = priority;
      if (overdueOnly) {
        filter.slaDueAt = { $lt: new Date() };
        filter.status = { $nin: ['APPROVED', 'CANCELLED'] };
      }
      if (search) {
        const safeRegex = new RegExp(escapeRegex(search), 'i');
        filter.$or = [{ workOrderCode: safeRegex }, { title: safeRegex }];
      }

      const [workOrders, total] = await Promise.all([
        WorkOrderModel.find(filter)
          .populate({
            path: 'incidentId',
            select: 'incidentCode title locationAddress severity priority status areaId categoryId slaDueAt',
            populate: [
              { path: 'areaId', select: 'name district' },
              { path: 'categoryId', select: 'name code' },
            ],
          })
          .populate('executionUnitId', 'name code contactPhone')
          .populate('createdBy', 'fullName')
          .sort({ createdAt: -1 })
          .skip((page - 1) * limit)
          .limit(limit)
          .lean(),
        WorkOrderModel.countDocuments(filter),
      ]);

      const woIds = workOrders.map((w) => w._id);
      const attachments = await AttachmentModel.find({
        entityType: 'WORK_ORDER',
        entityId: { $in: woIds },
      }).lean();

      const attMap = new Map<string, typeof attachments>();
      for (const att of attachments) {
        const key = String(att.entityId);
        const list = attMap.get(key) || [];
        list.push(att);
        attMap.set(key, list);
      }

      const enriched = workOrders.map((w) => ({
        ...w,
        attachments: attMap.get(String(w._id)) || [],
      }));

      res.json({
        workOrders: enriched,
        pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
      });
    } catch (err) {
      console.error('List workOrders error:', err);
      res.status(500).json({ error: 'Không thể tải danh sách công việc.' });
    }
  }
);

router.get(
  '/:id',
  authenticate,
  requireRoles('COORDINATOR', 'EXECUTION_UNIT', 'INSPECTOR', 'MANAGER'),
  async (req, res) => {
    try {
      if (!isValidObjectId(req.params.id)) {
        res.status(400).json({ error: 'Mã công việc không hợp lệ.' });
        return;
      }

      const workOrder = await WorkOrderModel.findById(req.params.id)
        .populate({
          path: 'incidentId',
          select: 'incidentCode title description locationAddress severity priority status slaDueAt areaId categoryId',
          populate: [
            { path: 'areaId', select: 'name district ward' },
            { path: 'categoryId', select: 'name code' },
          ],
        })
        .populate('executionUnitId', 'name code contactPhone contactEmail address')
        .populate('createdBy', 'fullName email')
        .lean();

      if (!workOrder) {
        res.status(404).json({ error: 'Không tìm thấy công việc xử lý.' });
        return;
      }

      const user = req.currentUser!;
      if (user.roleCode === 'EXECUTION_UNIT') {
        const woUnitId = String((workOrder.executionUnitId as any)?._id || workOrder.executionUnitId || '');
        if (!user.executionUnitId || woUnitId !== String(user.executionUnitId)) {
          res.status(403).json({ error: 'Bạn chỉ được phép xem công việc được giao cho đơn vị của mình.' });
          return;
        }
      }

      const [workLogs, attachments, inspections, assignments] = await Promise.all([
        WorkLogModel.find({ workOrderId: workOrder._id })
          .populate('authorId', 'fullName email roleCode')
          .sort({ loggedAt: 1 })
          .lean(),
        AttachmentModel.find({ entityType: 'WORK_ORDER', entityId: workOrder._id })
          .populate('uploadedBy', 'fullName roleCode')
          .sort({ createdAt: 1 })
          .lean(),
        InspectionModel.find({ workOrderId: workOrder._id })
          .populate('inspectorId', 'fullName email')
          .sort({ checkedAt: -1 })
          .lean(),
        AssignmentModel.find({ workOrderId: workOrder._id })
          .populate('executionUnitId', 'name code')
          .populate('assignedBy', 'fullName')
          .sort({ assignedAt: -1 })
          .lean(),
      ]);

      res.json({ workOrder, workLogs, attachments, inspections, assignments });
    } catch (err) {
      console.error('Get workOrder detail error:', err);
      res.status(500).json({ error: 'Không thể tải chi tiết công việc.' });
    }
  }
);

// Coordinator creates Work Order under an Incident
router.post('/', authenticate, requireRoles('COORDINATOR'), async (req, res) => {
  try {
    const incidentId = req.body.incidentId;
    const title = typeof req.body.title === 'string' ? req.body.title.trim() : '';
    const description = typeof req.body.description === 'string' ? req.body.description.trim() : '';
    const instructions = typeof req.body.instructions === 'string' ? req.body.instructions.trim() : '';
    const executionUnitId = isValidObjectId(req.body.executionUnitId) ? req.body.executionUnitId : null;
    const priority = PRIORITY_LEVELS.includes(req.body.priority) ? req.body.priority : 'NORMAL';
    const isRequired = req.body.isRequired !== false;
    const slaDueAtInput = req.body.slaDueAt ? new Date(req.body.slaDueAt) : null;

    if (!isValidObjectId(incidentId) || !title || !description) {
      res.status(400).json({ error: 'Vui lòng chọn sự cố và nhập đầy đủ tiêu đề, mô tả công việc.' });
      return;
    }

    const incident = await IncidentModel.findById(incidentId);
    if (!incident) {
      res.status(404).json({ error: 'Sự cố không tồn tại.' });
      return;
    }
    if (incident.status === 'CLOSED') {
      res.status(400).json({ error: 'Không thể tạo công việc cho sự cố đã đóng hồ sơ.' });
      return;
    }

    if (executionUnitId) {
      const unitExists = await ExecutionUnitModel.exists({ _id: executionUnitId, isActive: true });
      if (!unitExists) {
        res.status(400).json({ error: 'Đơn vị xử lý không tồn tại hoặc đang ngừng hoạt động.' });
        return;
      }
    }

    const slaDueAt =
      slaDueAtInput && !Number.isNaN(slaDueAtInput.getTime())
        ? slaDueAtInput
        : incident.slaDueAt || new Date(Date.now() + 24 * 3600 * 1000);

    const workOrderCode = await generateSequenceCode('CV', WorkOrderModel);
    const initialStatus = executionUnitId ? 'ASSIGNED' : 'CREATED';

    const workOrder = await WorkOrderModel.create({
      workOrderCode,
      incidentId: incident._id,
      title,
      description,
      instructions,
      executionUnitId,
      isRequired,
      priority,
      assignedAt: executionUnitId ? new Date() : null,
      slaDueAt,
      status: initialStatus,
      progressPercent: 0,
      createdBy: req.currentUser!._id,
    });

    if (executionUnitId) {
      await AssignmentModel.create({
        workOrderId: workOrder._id,
        executionUnitId,
        assignedBy: req.currentUser!._id,
        dueAt: slaDueAt,
        note: instructions || 'Giao công việc xử lý sự cố',
        isActive: true,
      });

      if (incident.status === 'OPEN' || incident.status === 'PRIORITIZED' || incident.status === 'REOPENED') {
        incident.status = 'ASSIGNED';
        await incident.save();
      }

      const unitUsers = await UserModel.find({
        roleCode: 'EXECUTION_UNIT',
        executionUnitId,
        isActive: true,
      })
        .select('_id')
        .lean();

      for (const u of unitUsers) {
        await notifyUser({
          recipientId: u._id,
          title: `Công việc mới ${workOrder.workOrderCode}`,
          message: `Đơn vị của bạn được giao xử lý: ${workOrder.title}`,
          entityType: 'WORK_ORDER',
          entityId: workOrder._id,
        });
      }
    }

    await writeAuditLog({
      actorId: req.currentUser!._id,
      actorRole: 'COORDINATOR',
      action: 'WORK_ORDER_CREATED',
      entityType: 'WorkOrder',
      entityId: workOrder._id,
      newState: {
        workOrderCode: workOrder.workOrderCode,
        incidentId: incident._id,
        status: initialStatus,
        executionUnitId,
      },
    });

    res.status(201).json({ workOrder });
  } catch (err) {
    console.error('Create workOrder error:', err);
    res.status(500).json({ error: 'Không thể tạo công việc xử lý.' });
  }
});

// Coordinator assigns/reassigns Work Order
router.patch('/:id/assign', authenticate, requireRoles('COORDINATOR'), async (req, res) => {
  try {
    if (!isValidObjectId(req.params.id) || !isValidObjectId(req.body.executionUnitId)) {
      res.status(400).json({ error: 'Mã công việc hoặc đơn vị xử lý không hợp lệ.' });
      return;
    }

    const workOrder = await WorkOrderModel.findById(req.params.id);
    if (!workOrder) {
      res.status(404).json({ error: 'Không tìm thấy công việc.' });
      return;
    }
    if (['APPROVED', 'CANCELLED'].includes(workOrder.status)) {
      res.status(400).json({ error: 'Không thể giao lại công việc đã nghiệm thu hoặc đã hủy.' });
      return;
    }

    const unit = await ExecutionUnitModel.findById(req.body.executionUnitId).lean();
    if (!unit || !unit.isActive) {
      res.status(400).json({ error: 'Đơn vị xử lý không hợp lệ.' });
      return;
    }

    const dueAt = req.body.slaDueAt ? new Date(req.body.slaDueAt) : workOrder.slaDueAt;
    const prevStatus = workOrder.status;

    await AssignmentModel.updateMany(
      { workOrderId: workOrder._id, isActive: true },
      { $set: { isActive: false } }
    );

    await AssignmentModel.create({
      workOrderId: workOrder._id,
      executionUnitId: unit._id,
      assignedBy: req.currentUser!._id,
      dueAt,
      note: typeof req.body.note === 'string' ? req.body.note.trim() : '',
      isActive: true,
    });

    workOrder.executionUnitId = unit._id as any;
    workOrder.assignedAt = new Date();
    workOrder.slaDueAt = dueAt;
    if (workOrder.status === 'CREATED') {
      workOrder.status = 'ASSIGNED';
    }
    await workOrder.save();

    const incident = await IncidentModel.findById(workOrder.incidentId);
    if (incident && ['OPEN', 'PRIORITIZED', 'REOPENED'].includes(incident.status)) {
      incident.status = 'ASSIGNED';
      await incident.save();
    }

    await writeAuditLog({
      actorId: req.currentUser!._id,
      actorRole: 'COORDINATOR',
      action: 'WORK_ORDER_ASSIGNED',
      entityType: 'WorkOrder',
      entityId: workOrder._id,
      previousState: { status: prevStatus },
      newState: { status: workOrder.status, executionUnitId: unit._id },
    });

    const unitUsers = await UserModel.find({
      roleCode: 'EXECUTION_UNIT',
      executionUnitId: unit._id,
      isActive: true,
    })
      .select('_id')
      .lean();
    for (const u of unitUsers) {
      await notifyUser({
        recipientId: u._id,
        title: `Phân công công việc ${workOrder.workOrderCode}`,
        message: `Đơn vị được phân công xử lý: ${workOrder.title}`,
        entityType: 'WORK_ORDER',
        entityId: workOrder._id,
      });
    }

    res.json({ workOrder });
  } catch (err) {
    console.error('Assign workOrder error:', err);
    res.status(500).json({ error: 'Không thể giao công việc.' });
  }
});

// Coordinator cancels Work Order
router.patch('/:id/cancel', authenticate, requireRoles('COORDINATOR'), async (req, res) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      res.status(400).json({ error: 'Mã công việc không hợp lệ.' });
      return;
    }
    const reason = typeof req.body.reason === 'string' ? req.body.reason.trim() : '';
    if (!reason) {
      res.status(400).json({ error: 'Bắt buộc nhập lý do khi hủy công việc.' });
      return;
    }

    const workOrder = await WorkOrderModel.findById(req.params.id);
    if (!workOrder) {
      res.status(404).json({ error: 'Không tìm thấy công việc.' });
      return;
    }
    if (workOrder.status === 'APPROVED' || workOrder.status === 'CANCELLED') {
      res.status(400).json({ error: 'Không thể hủy công việc đã nghiệm thu đạt hoặc đã hủy.' });
      return;
    }

    const prevStatus = workOrder.status;
    workOrder.status = 'CANCELLED';
    workOrder.cancelledReason = reason;
    await workOrder.save();

    await writeAuditLog({
      actorId: req.currentUser!._id,
      actorRole: 'COORDINATOR',
      action: 'WORK_ORDER_CANCELLED',
      entityType: 'WorkOrder',
      entityId: workOrder._id,
      previousState: { status: prevStatus },
      newState: { status: 'CANCELLED' },
      reason,
    });

    res.json({ workOrder });
  } catch (err) {
    console.error('Cancel workOrder error:', err);
    res.status(500).json({ error: 'Không thể hủy công việc.' });
  }
});

// Execution Unit updates Work Order progress (append-only WorkLog + BEFORE/DURING/AFTER photos)
// STRICT GUARD: Execution Unit CANNOT approve or cancel Work Orders!
router.patch('/:id/execution', authenticate, requireRoles('EXECUTION_UNIT'), async (req, res) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      res.status(400).json({ error: 'Mã công việc không hợp lệ.' });
      return;
    }

    const requestedStatus = req.body.status;
    if (['APPROVED', 'REJECTED_INSPECTION', 'CANCELLED'].includes(requestedStatus)) {
      res.status(403).json({
        error: 'Đơn vị xử lý bị cấm tự nghiệm thu hoặc tự hủy công việc.',
      });
      return;
    }

    const workOrder = await WorkOrderModel.findById(req.params.id);
    if (!workOrder) {
      res.status(404).json({ error: 'Không tìm thấy công việc.' });
      return;
    }

    const user = req.currentUser!;
    if (!user.executionUnitId || String(workOrder.executionUnitId) !== String(user.executionUnitId)) {
      res.status(403).json({
        error: 'Bạn chỉ được phép cập nhật công việc được giao cho đơn vị của mình.',
      });
      return;
    }

    const action = req.body.action as 'ACCEPT' | 'PROGRESS' | 'HOLD' | 'COMPLETE';
    const note = typeof req.body.note === 'string' ? req.body.note.trim() : '';
    const progressRaw = Number(req.body.progressPercent);
    const attachmentsInput = Array.isArray(req.body.attachments) ? req.body.attachments : [];

    if (!['ACCEPT', 'PROGRESS', 'HOLD', 'COMPLETE'].includes(action)) {
      res.status(400).json({ error: 'Hành động cập nhật không hợp lệ.' });
      return;
    }

    const prevStatus = workOrder.status;
    let logAction: 'ACCEPTED' | 'PROGRESS_UPDATE' | 'ON_HOLD' | 'COMPLETED' | 'REWORK_STARTED' =
      'PROGRESS_UPDATE';

    if (action === 'ACCEPT') {
      if (workOrder.status !== 'ASSIGNED') {
        res.status(400).json({ error: 'Chỉ được xác nhận tiếp nhận khi công việc ở trạng thái Đã giao đơn vị.' });
        return;
      }
      workOrder.status = 'ACCEPTED';
      workOrder.acceptedAt = new Date();
      workOrder.progressPercent = Math.max(workOrder.progressPercent, 10);
      logAction = 'ACCEPTED';
    } else if (action === 'PROGRESS') {
      if (!['ACCEPTED', 'IN_PROGRESS', 'ON_HOLD', 'REWORK_REQUIRED'].includes(workOrder.status)) {
        res.status(400).json({ error: `Không thể cập nhật tiến độ từ trạng thái ${workOrder.status}.` });
        return;
      }
      if (!note) {
        res.status(400).json({ error: 'Vui lòng nhập nội dung nhật ký xử lý (WorkLog).' });
        return;
      }
      logAction = workOrder.status === 'REWORK_REQUIRED' ? 'REWORK_STARTED' : 'PROGRESS_UPDATE';
      workOrder.status = 'IN_PROGRESS';
      if (!Number.isNaN(progressRaw)) {
        workOrder.progressPercent = Math.min(99, Math.max(0, progressRaw));
      }
    } else if (action === 'HOLD') {
      if (!['ACCEPTED', 'IN_PROGRESS', 'REWORK_REQUIRED'].includes(workOrder.status)) {
        res.status(400).json({ error: 'Không thể tạm hoãn ở trạng thái hiện tại.' });
        return;
      }
      if (!note) {
        res.status(400).json({ error: 'Bắt buộc nhập lý do tạm hoãn công việc.' });
        return;
      }
      workOrder.status = 'ON_HOLD';
      logAction = 'ON_HOLD';
    } else if (action === 'COMPLETE') {
      if (!['ACCEPTED', 'IN_PROGRESS', 'REWORK_REQUIRED'].includes(workOrder.status)) {
        res.status(400).json({
          error: 'Công việc phải ở trạng thái Đã tiếp nhận, Đang thi công hoặc Yêu cầu làm lại mới được báo cáo hoàn thành.',
        });
        return;
      }
      if (!note) {
        res.status(400).json({ error: 'Bắt buộc nhập nhật ký kết quả hoàn thành trước khi gửi nghiệm thu.' });
        return;
      }

      // Save any attachments submitted in the same payload first
      if (attachmentsInput.length > 0) {
        const validAtts = attachmentsInput
          .filter(
            (a: any) =>
              a &&
              typeof a.url === 'string' &&
              a.url.startsWith('/uploads/') &&
              ATTACHMENT_STAGES.includes(a.stage)
          )
          .slice(0, 8)
          .map((a: any) => ({
            entityType: 'WORK_ORDER',
            entityId: workOrder._id,
            stage: a.stage,
            fileName: String(a.fileName || 'work-photo.jpg'),
            mimeType: String(a.mimeType || 'image/jpeg'),
            sizeBytes: Number(a.sizeBytes) || 1024,
            url: String(a.url),
            uploadedBy: user._id,
          }));
        if (validAtts.length > 0) {
          await AttachmentModel.insertMany(validAtts);
        }
      }

      // Verify evidence photos exist (at least 1 AFTER photo for inspector comparison)
      const afterPhotoCount = await AttachmentModel.countDocuments({
        entityType: 'WORK_ORDER',
        entityId: workOrder._id,
        stage: 'AFTER',
      });
      if (afterPhotoCount === 0) {
        res.status(400).json({
          error: 'Vui lòng đính kèm ít nhất 01 ảnh SAU XỬ LÝ (AFTER) để phục vụ công tác đối chiếu nghiệm thu.',
        });
        return;
      }

      // COMPLETED -> PENDING_INSPECTION
      workOrder.completedAt = new Date();
      workOrder.progressPercent = 100;
      workOrder.status = 'PENDING_INSPECTION';
      logAction = 'COMPLETED';
    }

    // Save attachments for non-COMPLETE actions as well
    if (action !== 'COMPLETE' && attachmentsInput.length > 0) {
      const validAtts = attachmentsInput
        .filter(
          (a: any) =>
            a &&
            typeof a.url === 'string' &&
            a.url.startsWith('/uploads/') &&
            ATTACHMENT_STAGES.includes(a.stage)
        )
        .slice(0, 8)
        .map((a: any) => ({
          entityType: 'WORK_ORDER',
          entityId: workOrder._id,
          stage: a.stage,
          fileName: String(a.fileName || 'work-photo.jpg'),
          mimeType: String(a.mimeType || 'image/jpeg'),
          sizeBytes: Number(a.sizeBytes) || 1024,
          url: String(a.url),
          uploadedBy: user._id,
        }));
      if (validAtts.length > 0) {
        await AttachmentModel.insertMany(validAtts);
      }
    }

    await workOrder.save();

    // ALWAYS insert a new WorkLog record (append-only, never overwrite!)
    const inferredPhase =
      action === 'COMPLETE'
        ? 'AFTER'
        : action === 'ACCEPT'
        ? 'BEFORE'
        : action === 'PROGRESS'
        ? 'DURING'
        : 'GENERAL';

    const logEntry = await WorkLogModel.create({
      workOrderId: workOrder._id,
      incidentId: workOrder.incidentId,
      authorId: user._id,
      executionUnitId: user.executionUnitId,
      actionType: logAction,
      phase: inferredPhase,
      progressPercent: workOrder.progressPercent,
      note: note || 'Đã xác nhận tiếp nhận công việc.',
      loggedAt: new Date(),
    });

    // Update parent Incident status accurately
    const incident = await IncidentModel.findById(workOrder.incidentId);
    if (incident && incident.status !== 'CLOSED') {
      if (action === 'COMPLETE') {
        const siblingWOs = await WorkOrderModel.find({
          incidentId: incident._id,
          status: { $ne: 'CANCELLED' },
        }).lean();
        const anyInProgress = siblingWOs.some((w) =>
          ['CREATED', 'ASSIGNED', 'ACCEPTED', 'IN_PROGRESS', 'ON_HOLD', 'REWORK_REQUIRED'].includes(w.status)
        );
        incident.status = anyInProgress ? 'IN_PROGRESS' : 'PENDING_INSPECTION';
        await incident.save();
      } else if (['ASSIGNED', 'OPEN', 'PRIORITIZED', 'REOPENED'].includes(incident.status)) {
        incident.status = 'IN_PROGRESS';
        await incident.save();
      }
    }

    await writeAuditLog({
      actorId: user._id,
      actorRole: 'EXECUTION_UNIT',
      action: action === 'COMPLETE' ? 'WORK_ORDER_COMPLETED_FOR_INSPECTION' : `WORK_ORDER_${logAction}`,
      entityType: 'WorkOrder',
      entityId: workOrder._id,
      previousState: { status: prevStatus },
      newState: {
        status: workOrder.status,
        intermediateStatus: action === 'COMPLETE' ? 'COMPLETED' : undefined,
        progressPercent: workOrder.progressPercent,
      },
      reason: note,
    });

    if (action === 'COMPLETE') {
      await notifyRoles(
        ['INSPECTOR', 'COORDINATOR'],
        `Công việc ${workOrder.workOrderCode} chờ nghiệm thu`,
        `Đơn vị xử lý đã báo cáo hoàn thành công việc: ${workOrder.title}`,
        'WORK_ORDER',
        workOrder._id
      );
    }

    res.json({ workOrder, workLog: logEntry });
  } catch (err) {
    console.error('Execution update error:', err);
    res.status(500).json({ error: 'Không thể cập nhật tiến độ công việc.' });
  }
});

// Inspector inspects Work Order (ONLY when PENDING_INSPECTION)
router.post('/:id/inspect', authenticate, requireRoles('INSPECTOR'), async (req, res) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      res.status(400).json({ error: 'Mã công việc không hợp lệ.' });
      return;
    }

    const workOrder = await WorkOrderModel.findById(req.params.id);
    if (!workOrder) {
      res.status(404).json({ error: 'Không tìm thấy công việc.' });
      return;
    }

    // STRICT GUARD: Only PENDING_INSPECTION Work Orders can be inspected
    if (workOrder.status !== 'PENDING_INSPECTION') {
      res.status(400).json({
        error: `Công việc đang ở trạng thái ${workOrder.status}. Chỉ được nghiệm thu sau khi đơn vị xử lý báo cáo hoàn thành (PENDING_INSPECTION).`,
      });
      return;
    }

    const result = req.body.result as 'APPROVED' | 'REJECTED';
    const reason = typeof req.body.reason === 'string' ? req.body.reason.trim() : '';
    const notes = typeof req.body.notes === 'string' ? req.body.notes.trim() : '';

    if (!['APPROVED', 'REJECTED'].includes(result)) {
      res.status(400).json({ error: 'Kết quả nghiệm thu phải là APPROVED hoặc REJECTED.' });
      return;
    }

    if (result === 'REJECTED' && !reason) {
      res.status(400).json({
        error: 'Khi nghiệm thu không đạt, bắt buộc phải nhập lý do để đơn vị xử lý khắc phục lại.',
      });
      return;
    }

    const prevStatus = workOrder.status;

    const inspection = await InspectionModel.create({
      workOrderId: workOrder._id,
      incidentId: workOrder.incidentId,
      inspectorId: req.currentUser!._id,
      result,
      reason,
      notes,
      checkedAt: new Date(),
    });

    if (result === 'APPROVED') {
      workOrder.status = 'APPROVED';
      workOrder.approvedAt = new Date();
      await workOrder.save();

      // Check if ALL required non-cancelled Work Orders for parent Incident are now APPROVED
      const requiredWOs = await WorkOrderModel.find({
        incidentId: workOrder.incidentId,
        isRequired: true,
        status: { $ne: 'CANCELLED' },
      }).lean();

      const allApproved = requiredWOs.length > 0 && requiredWOs.every((w) => w.status === 'APPROVED');
      const incident = await IncidentModel.findById(workOrder.incidentId);
      if (incident && allApproved && incident.status !== 'CLOSED') {
        incident.status = 'RESOLVED';
        incident.resolvedAt = new Date();
        await incident.save();

        await notifyRoles(
          ['COORDINATOR'],
          `Sự cố ${incident.incidentCode} đã hoàn tất nghiệm thu`,
          'Tất cả công việc bắt buộc đã đạt nghiệm thu. Điều phối viên có thể đóng hồ sơ sự cố.',
          'INCIDENT',
          incident._id
        );
      }

      await writeAuditLog({
        actorId: req.currentUser!._id,
        actorRole: 'INSPECTOR',
        action: 'INSPECTION_APPROVED',
        entityType: 'WorkOrder',
        entityId: workOrder._id,
        previousState: { status: prevStatus },
        newState: { status: 'APPROVED', inspectionId: inspection._id },
        reason: notes,
      });

      if (workOrder.executionUnitId) {
        const unitUsers = await UserModel.find({
          roleCode: 'EXECUTION_UNIT',
          executionUnitId: workOrder.executionUnitId,
          isActive: true,
        })
          .select('_id')
          .lean();
        for (const u of unitUsers) {
          await notifyUser({
            recipientId: u._id,
            title: `Nghiệm thu ĐẠT: ${workOrder.workOrderCode}`,
            message: notes || 'Cán bộ giám sát đã chấp nhận nghiệm thu công việc.',
            entityType: 'WORK_ORDER',
            entityId: workOrder._id,
          });
        }
      }
    } else {
      // REJECTED -> REJECTED_INSPECTION -> REWORK_REQUIRED
      workOrder.status = 'REWORK_REQUIRED';
      workOrder.progressPercent = Math.min(workOrder.progressPercent, 85);
      await workOrder.save();

      const incident = await IncidentModel.findById(workOrder.incidentId);
      if (incident && incident.status !== 'CLOSED') {
        incident.status = 'IN_PROGRESS';
        await incident.save();
      }

      await writeAuditLog({
        actorId: req.currentUser!._id,
        actorRole: 'INSPECTOR',
        action: 'INSPECTION_REJECTED_REWORK_REQUIRED',
        entityType: 'WorkOrder',
        entityId: workOrder._id,
        previousState: { status: prevStatus },
        newState: {
          intermediateStatus: 'REJECTED_INSPECTION',
          status: 'REWORK_REQUIRED',
          inspectionId: inspection._id,
        },
        reason,
      });

      if (workOrder.executionUnitId) {
        const unitUsers = await UserModel.find({
          roleCode: 'EXECUTION_UNIT',
          executionUnitId: workOrder.executionUnitId,
          isActive: true,
        })
          .select('_id')
          .lean();
        for (const u of unitUsers) {
          await notifyUser({
            recipientId: u._id,
            title: `Nghiệm thu KHÔNG ĐẠT: ${workOrder.workOrderCode}`,
            message: `Yêu cầu xử lý lại. Lý do: ${reason}`,
            entityType: 'WORK_ORDER',
            entityId: workOrder._id,
          });
        }
      }
    }

    res.status(201).json({ workOrder, inspection });
  } catch (err) {
    console.error('Inspect workOrder error:', err);
    res.status(500).json({ error: 'Không thể lưu kết quả nghiệm thu.' });
  }
});

export default router;
