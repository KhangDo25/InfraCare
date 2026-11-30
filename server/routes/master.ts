import { Router } from 'express';
import {
  AreaModel,
  AssetModel,
  AuditLogModel,
  ExecutionUnitModel,
  InfrastructureCategoryModel,
  PermissionModel,
  RoleModel,
  SLAModel,
  UserModel,
} from '../models/index.ts';
import { authenticate, isValidObjectId, requireRoles } from '../middleware/auth.ts';
import { writeAuditLog } from '../utils/audit.ts';
import { hashPassword } from '../utils/crypto.ts';
import { PRIORITY_LEVELS, ROLE_CODES, SEVERITY_LEVELS } from '../../shared/constants.ts';

const router = Router();

// Shared options for authenticated dropdowns across roles
router.get('/options', authenticate, async (_req, res) => {
  try {
    const [categories, areas, executionUnits, slas, assets] = await Promise.all([
      InfrastructureCategoryModel.find({ isActive: true }).sort({ name: 1 }).lean(),
      AreaModel.find({ isActive: true }).sort({ district: 1, name: 1 }).lean(),
      ExecutionUnitModel.find({ isActive: true }).sort({ name: 1 }).lean(),
      SLAModel.find({ isActive: true }).sort({ resolutionHours: 1 }).lean(),
      AssetModel.find().sort({ name: 1 }).lean(),
    ]);

    res.json({ categories, areas, executionUnits, slas, assets });
  } catch (err) {
    console.error('Master options error:', err);
    res.status(500).json({ error: 'Không thể tải danh mục dùng chung.' });
  }
});

// Admin-only routes
router.get('/admin/overview', authenticate, requireRoles('ADMIN'), async (_req, res) => {
  try {
    const [users, roles, permissions, categories, areas, executionUnits, assets, slas] =
      await Promise.all([
        UserModel.find().select('-passwordHash').populate('executionUnitId', 'name code').sort({ createdAt: -1 }).lean(),
        RoleModel.find().sort({ code: 1 }).lean(),
        PermissionModel.find().sort({ module: 1, code: 1 }).lean(),
        InfrastructureCategoryModel.find().sort({ code: 1 }).lean(),
        AreaModel.find().sort({ code: 1 }).lean(),
        ExecutionUnitModel.find().populate('specialtyCategoryIds', 'name code').sort({ code: 1 }).lean(),
        AssetModel.find().populate('categoryId', 'name').populate('areaId', 'name').sort({ code: 1 }).lean(),
        SLAModel.find().sort({ resolutionHours: 1 }).lean(),
      ]);

    res.json({ users, roles, permissions, categories, areas, executionUnits, assets, slas });
  } catch (err) {
    console.error('Admin overview error:', err);
    res.status(500).json({ error: 'Không thể tải dữ liệu quản trị hệ thống.' });
  }
});

router.post('/admin/users', authenticate, requireRoles('ADMIN'), async (req, res) => {
  try {
    const fullName = typeof req.body.fullName === 'string' ? req.body.fullName.trim() : '';
    const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const phone = typeof req.body.phone === 'string' ? req.body.phone.trim() : '';
    const password = typeof req.body.password === 'string' ? req.body.password : '';
    const roleCode = req.body.roleCode;
    const executionUnitId = req.body.executionUnitId || null;

    if (!fullName || !email || password.length < 6 || !ROLE_CODES.includes(roleCode)) {
      res.status(400).json({ error: 'Dữ liệu tạo tài khoản không hợp lệ (mật khẩu >= 6 ký tự).' });
      return;
    }

    if (roleCode === 'EXECUTION_UNIT' && !isValidObjectId(executionUnitId)) {
      res.status(400).json({ error: 'Tài khoản Đơn vị xử lý bắt buộc gắn với 1 Đơn vị xử lý.' });
      return;
    }

    const exists = await UserModel.findOne({ email }).lean();
    if (exists) {
      res.status(409).json({ error: 'Email đã tồn tại.' });
      return;
    }

    const created = await UserModel.create({
      fullName,
      email,
      phone,
      passwordHash: hashPassword(password),
      roleCode,
      executionUnitId: isValidObjectId(executionUnitId) ? executionUnitId : null,
      isActive: true,
    });

    await writeAuditLog({
      actorId: req.currentUser!._id,
      actorRole: 'ADMIN',
      action: 'USER_CREATED',
      entityType: 'User',
      entityId: created._id,
      newState: { email: created.email, roleCode: created.roleCode },
    });

    res.status(201).json({
      user: {
        _id: created._id,
        fullName: created.fullName,
        email: created.email,
        phone: created.phone,
        roleCode: created.roleCode,
        executionUnitId: created.executionUnitId,
        isActive: created.isActive,
      },
    });
  } catch (err) {
    console.error('Admin create user error:', err);
    res.status(500).json({ error: 'Không thể tạo tài khoản.' });
  }
});

router.patch('/admin/users/:id', authenticate, requireRoles('ADMIN'), async (req, res) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      res.status(400).json({ error: 'ID người dùng không hợp lệ.' });
      return;
    }
    const target = await UserModel.findById(req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Không tìm thấy người dùng.' });
      return;
    }

    const prevState = { roleCode: target.roleCode, isActive: target.isActive };

    if (typeof req.body.fullName === 'string' && req.body.fullName.trim()) {
      target.fullName = req.body.fullName.trim();
    }
    if (typeof req.body.phone === 'string') {
      target.phone = req.body.phone.trim();
    }
    if (req.body.roleCode && ROLE_CODES.includes(req.body.roleCode)) {
      target.roleCode = req.body.roleCode;
    }
    if (req.body.executionUnitId !== undefined) {
      target.executionUnitId = isValidObjectId(req.body.executionUnitId)
        ? (req.body.executionUnitId as any)
        : null;
    }
    if (typeof req.body.isActive === 'boolean') {
      if (String(target._id) === req.currentUser!.id && !req.body.isActive) {
        res.status(400).json({ error: 'Không thể tự khóa tài khoản quản trị đang đăng nhập.' });
        return;
      }
      target.isActive = req.body.isActive;
      target.status = req.body.isActive ? 'ACTIVE' : 'LOCKED';
    }

    await target.save();

    await writeAuditLog({
      actorId: req.currentUser!._id,
      actorRole: 'ADMIN',
      action: 'USER_UPDATED',
      entityType: 'User',
      entityId: target._id,
      previousState: prevState,
      newState: { roleCode: target.roleCode, isActive: target.isActive },
    });

    res.json({ message: 'Đã cập nhật tài khoản.' });
  } catch (err) {
    console.error('Admin update user error:', err);
    res.status(500).json({ error: 'Không thể cập nhật tài khoản.' });
  }
});

router.post('/admin/categories', authenticate, requireRoles('ADMIN'), async (req, res) => {
  try {
    const code = typeof req.body.code === 'string' ? req.body.code.trim().toUpperCase() : '';
    const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
    const description = typeof req.body.description === 'string' ? req.body.description.trim() : '';
    const defaultSlaHours = Number(req.body.defaultSlaHours) || 24;

    if (!code || !name) {
      res.status(400).json({ error: 'Vui lòng nhập mã và tên loại hạ tầng.' });
      return;
    }

    const created = await InfrastructureCategoryModel.create({
      code,
      name,
      description,
      defaultSlaHours,
    });

    await writeAuditLog({
      actorId: req.currentUser!._id,
      actorRole: 'ADMIN',
      action: 'CATEGORY_CREATED',
      entityType: 'InfrastructureCategory',
      entityId: created._id,
      newState: { code, name },
    });

    res.status(201).json({ category: created });
  } catch (err: any) {
    res.status(400).json({ error: err?.code === 11000 ? 'Mã loại hạ tầng đã tồn tại.' : 'Không thể tạo loại hạ tầng.' });
  }
});

router.patch('/admin/categories/:id/toggle', authenticate, requireRoles('ADMIN'), async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    res.status(400).json({ error: 'ID không hợp lệ.' });
    return;
  }
  const cat = await InfrastructureCategoryModel.findById(req.params.id);
  if (!cat) {
    res.status(404).json({ error: 'Không tìm thấy danh mục.' });
    return;
  }
  cat.isActive = !cat.isActive;
  await cat.save();
  await writeAuditLog({
    actorId: req.currentUser!._id,
    actorRole: 'ADMIN',
    action: 'CATEGORY_TOGGLED',
    entityType: 'InfrastructureCategory',
    entityId: cat._id,
    newState: { isActive: cat.isActive },
  });
  res.json({ category: cat });
});

router.post('/admin/areas', authenticate, requireRoles('ADMIN'), async (req, res) => {
  try {
    const code = typeof req.body.code === 'string' ? req.body.code.trim().toUpperCase() : '';
    const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
    const district = typeof req.body.district === 'string' ? req.body.district.trim() : '';
    const ward = typeof req.body.ward === 'string' ? req.body.ward.trim() : '';
    if (!code || !name || !district) {
      res.status(400).json({ error: 'Vui lòng nhập mã, tên khu vực và quận/huyện.' });
      return;
    }
    const created = await AreaModel.create({ code, name, district, ward });
    await writeAuditLog({
      actorId: req.currentUser!._id,
      actorRole: 'ADMIN',
      action: 'AREA_CREATED',
      entityType: 'Area',
      entityId: created._id,
      newState: { code, name },
    });
    res.status(201).json({ area: created });
  } catch (err: any) {
    res.status(400).json({ error: err?.code === 11000 ? 'Mã khu vực đã tồn tại.' : 'Không thể tạo khu vực.' });
  }
});

router.post('/admin/execution-units', authenticate, requireRoles('ADMIN'), async (req, res) => {
  try {
    const code = typeof req.body.code === 'string' ? req.body.code.trim().toUpperCase() : '';
    const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
    const contactPhone = typeof req.body.contactPhone === 'string' ? req.body.contactPhone.trim() : '';
    const contactEmail = typeof req.body.contactEmail === 'string' ? req.body.contactEmail.trim() : '';
    const address = typeof req.body.address === 'string' ? req.body.address.trim() : '';
    const specialtyCategoryIds = Array.isArray(req.body.specialtyCategoryIds)
      ? req.body.specialtyCategoryIds.filter((id: unknown) => isValidObjectId(id))
      : [];

    if (!code || !name || !contactPhone) {
      res.status(400).json({ error: 'Vui lòng nhập mã, tên đơn vị và số điện thoại liên hệ.' });
      return;
    }

    const created = await ExecutionUnitModel.create({
      code,
      name,
      contactPhone,
      contactEmail,
      address,
      specialtyCategoryIds,
    });

    await writeAuditLog({
      actorId: req.currentUser!._id,
      actorRole: 'ADMIN',
      action: 'EXECUTION_UNIT_CREATED',
      entityType: 'ExecutionUnit',
      entityId: created._id,
      newState: { code, name },
    });

    res.status(201).json({ executionUnit: created });
  } catch (err: any) {
    res.status(400).json({ error: err?.code === 11000 ? 'Mã đơn vị đã tồn tại.' : 'Không thể tạo đơn vị xử lý.' });
  }
});

router.post('/admin/slas', authenticate, requireRoles('ADMIN'), async (req, res) => {
  try {
    const code = typeof req.body.code === 'string' ? req.body.code.trim().toUpperCase() : '';
    const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
    const severity = req.body.severity;
    const priority = req.body.priority;
    const responseHours = Number(req.body.responseHours);
    const resolutionHours = Number(req.body.resolutionHours);

    if (
      !code ||
      !name ||
      !SEVERITY_LEVELS.includes(severity) ||
      !PRIORITY_LEVELS.includes(priority) ||
      !(responseHours > 0) ||
      !(resolutionHours > 0)
    ) {
      res.status(400).json({ error: 'Thông số SLA không hợp lệ.' });
      return;
    }

    const created = await SLAModel.create({
      code,
      name,
      severity,
      priority,
      responseHours,
      resolutionHours,
    });
    res.status(201).json({ sla: created });
  } catch (err: any) {
    res.status(400).json({ error: err?.code === 11000 ? 'Mã SLA đã tồn tại.' : 'Không thể tạo SLA.' });
  }
});

router.get('/admin/audit-logs', authenticate, requireRoles('ADMIN'), async (req, res) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(5, Number(req.query.limit) || 20));
    const entityType = typeof req.query.entityType === 'string' ? req.query.entityType.trim() : '';
    const actorRole = typeof req.query.actorRole === 'string' ? req.query.actorRole.trim() : '';

    const filter: Record<string, unknown> = {};
    if (entityType) filter.entityType = entityType;
    if (actorRole) filter.actorRole = actorRole;

    const [logs, total] = await Promise.all([
      AuditLogModel.find(filter)
        .populate('actorId', 'fullName email roleCode')
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      AuditLogModel.countDocuments(filter),
    ]);

    res.json({
      logs,
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    });
  } catch (err) {
    console.error('AuditLog fetch error:', err);
    res.status(500).json({ error: 'Không thể tải nhật ký kiểm toán.' });
  }
});

export default router;
