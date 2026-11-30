import { Router } from 'express';
import { NotificationModel, RoleModel, UserModel } from '../models/index.ts';
import { authenticate } from '../middleware/auth.ts';
import { writeAuditLog } from '../utils/audit.ts';
import { hashPassword, signAuthToken, verifyPassword } from '../utils/crypto.ts';

const router = Router();

router.post('/register', async (req, res) => {
  try {
    const fullName = typeof req.body.fullName === 'string' ? req.body.fullName.trim() : '';
    const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const phone = typeof req.body.phone === 'string' ? req.body.phone.trim() : '';
    const password = typeof req.body.password === 'string' ? req.body.password : '';

    if (!fullName || !email || password.length < 6) {
      res.status(400).json({ error: 'Vui lòng nhập họ tên, email hợp lệ và mật khẩu tối thiểu 6 ký tự.' });
      return;
    }

    const exists = await UserModel.findOne({ email }).lean();
    if (exists) {
      res.status(409).json({ error: 'Email này đã được đăng ký trong hệ thống.' });
      return;
    }

    // Citizen self-registration strictly enforces CITIZEN role
    const user = await UserModel.create({
      fullName,
      email,
      phone,
      passwordHash: hashPassword(password),
      roleCode: 'CITIZEN',
      isActive: true,
    });

    await writeAuditLog({
      actorId: user._id,
      actorRole: 'CITIZEN',
      action: 'USER_REGISTERED',
      entityType: 'User',
      entityId: user._id,
      newState: { email: user.email, roleCode: 'CITIZEN' },
    });

    const token = signAuthToken({ userId: String(user._id), roleCode: 'CITIZEN' });
    res.status(201).json({
      token,
      user: {
        id: String(user._id),
        fullName: user.fullName,
        email: user.email,
        phone: user.phone,
        roleCode: user.roleCode,
        executionUnitId: null,
      },
    });
  } catch (err) {
    console.error('Register error:', err);
    res.status(500).json({ error: 'Không thể đăng ký tài khoản lúc này.' });
  }
});

router.post('/login', async (req, res) => {
  try {
    const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body.password === 'string' ? req.body.password : '';

    if (!email || !password) {
      res.status(400).json({ error: 'Vui lòng nhập email và mật khẩu.' });
      return;
    }

    const user = await UserModel.findOne({ email });
    if (!user || !verifyPassword(password, user.passwordHash)) {
      res.status(401).json({ error: 'Email hoặc mật khẩu không chính xác.' });
      return;
    }

    if (!user.isActive) {
      res.status(403).json({ error: 'Tài khoản đã bị khóa. Vui lòng liên hệ quản trị viên.' });
      return;
    }

    const role = await RoleModel.findOne({ code: user.roleCode }).lean();
    const token = signAuthToken({
      userId: String(user._id),
      roleCode: user.roleCode as any,
    });

    await writeAuditLog({
      actorId: user._id,
      actorRole: user.roleCode as any,
      action: 'USER_LOGIN',
      entityType: 'User',
      entityId: user._id,
    });

    res.json({
      token,
      user: {
        id: String(user._id),
        fullName: user.fullName,
        email: user.email,
        phone: user.phone || '',
        roleCode: user.roleCode,
        roleName: role?.name || user.roleCode,
        permissionCodes: role?.permissionCodes || [],
        executionUnitId: user.executionUnitId ? String(user.executionUnitId) : null,
      },
    });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Đăng nhập thất bại.' });
  }
});

router.get('/me', authenticate, async (req, res) => {
  try {
    const u = req.currentUser!;
    const role = await RoleModel.findOne({ code: u.roleCode }).lean();
    const unreadCount = await NotificationModel.countDocuments({
      recipientId: u._id,
      isRead: false,
    });

    res.json({
      user: {
        id: u.id,
        fullName: u.fullName,
        email: u.email,
        phone: u.phone,
        roleCode: u.roleCode,
        roleName: role?.name || u.roleCode,
        permissionCodes: role?.permissionCodes || [],
        executionUnitId: u.executionUnitId ? String(u.executionUnitId) : null,
      },
      unreadNotifications: unreadCount,
    });
  } catch (err) {
    console.error('Auth me error:', err);
    res.status(500).json({ error: 'Không thể tải thông tin người dùng.' });
  }
});

router.get('/demo-accounts', async (_req, res) => {
  try {
    const users = await UserModel.find({ isActive: true })
      .select('fullName email roleCode')
      .sort({ roleCode: 1 })
      .lean();
    res.json({ accounts: users });
  } catch {
    res.status(500).json({ error: 'Không thể tải danh sách tài khoản.' });
  }
});

export default router;
