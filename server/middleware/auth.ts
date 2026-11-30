import type { NextFunction, Request, Response } from 'express';
import mongoose from 'mongoose';
import { UserModel } from '../models/index.ts';
import { verifyAuthToken } from '../utils/crypto.ts';
import type { RoleCode } from '../../shared/constants.ts';

export interface AuthenticatedUser {
  _id: mongoose.Types.ObjectId;
  id: string;
  fullName: string;
  email: string;
  phone: string;
  roleCode: RoleCode;
  executionUnitId: mongoose.Types.ObjectId | null;
  isActive: boolean;
}

declare global {
  namespace Express {
    interface Request {
      currentUser?: AuthenticatedUser;
    }
  }
}

export async function authenticate(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Vui lòng đăng nhập để thực hiện thao tác này.' });
      return;
    }

    const token = authHeader.slice(7).trim();
    const payload = verifyAuthToken(token);

    if (!mongoose.Types.ObjectId.isValid(payload.userId)) {
      res.status(401).json({ error: 'Phiên đăng nhập không hợp lệ.' });
      return;
    }

    const user = await UserModel.findById(payload.userId).select('-passwordHash').lean();
    if (!user) {
      res.status(401).json({ error: 'Tài khoản không tồn tại.' });
      return;
    }

    if (!user.isActive) {
      res.status(403).json({ error: 'Tài khoản của bạn đã bị khóa bởi quản trị viên.' });
      return;
    }

    req.currentUser = {
      _id: user._id as mongoose.Types.ObjectId,
      id: String(user._id),
      fullName: user.fullName,
      email: user.email,
      phone: user.phone || '',
      roleCode: user.roleCode as RoleCode,
      executionUnitId: (user.executionUnitId as mongoose.Types.ObjectId | null) ?? null,
      isActive: user.isActive,
    };

    next();
  } catch {
    res.status(401).json({ error: 'Phiên đăng nhập đã hết hạn hoặc không hợp lệ.' });
  }
}

export function requireRoles(...allowedRoles: RoleCode[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const user = req.currentUser;
    if (!user) {
      res.status(401).json({ error: 'Chưa xác thực người dùng.' });
      return;
    }
    if (!allowedRoles.includes(user.roleCode)) {
      res.status(403).json({
        error: 'Bạn không có quyền thực hiện nghiệp vụ này theo phân quyền RBAC.',
      });
      return;
    }
    next();
  };
}

export function isValidObjectId(value: unknown): value is string {
  return typeof value === 'string' && mongoose.Types.ObjectId.isValid(value);
}
