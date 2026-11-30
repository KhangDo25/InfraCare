import mongoose from 'mongoose';
import { AuditLogModel, NotificationModel, UserModel } from '../models/index.ts';
import type { RoleCode } from '../../shared/constants.ts';

interface AuditInput {
  actorId?: mongoose.Types.ObjectId | string | null;
  actorRole: RoleCode | 'SYSTEM';
  action: string;
  entityType: string;
  entityId?: mongoose.Types.ObjectId | string | null;
  previousState?: unknown;
  newState?: unknown;
  reason?: string;
  metadata?: Record<string, unknown>;
}

export async function writeAuditLog(input: AuditInput): Promise<void> {
  await AuditLogModel.create({
    actorId: input.actorId || null,
    actorRole: input.actorRole,
    action: input.action,
    entityType: input.entityType,
    entityId: input.entityId || null,
    previousState: input.previousState ?? null,
    newState: input.newState ?? null,
    reason: input.reason ?? '',
    metadata: input.metadata ?? {},
  });
}

interface NotifyInput {
  recipientId: mongoose.Types.ObjectId | string;
  title: string;
  message: string;
  entityType?: 'REPORT' | 'INCIDENT' | 'WORK_ORDER' | 'INSPECTION' | 'SYSTEM';
  entityId?: mongoose.Types.ObjectId | string | null;
}

export async function notifyUser(input: NotifyInput): Promise<void> {
  await NotificationModel.create({
    recipientId: input.recipientId,
    title: input.title,
    message: input.message,
    entityType: input.entityType ?? 'SYSTEM',
    entityId: input.entityId ?? null,
    isRead: false,
  });
}

export async function notifyRoles(
  roleCodes: RoleCode[],
  title: string,
  message: string,
  entityType: 'REPORT' | 'INCIDENT' | 'WORK_ORDER' | 'INSPECTION' | 'SYSTEM' = 'SYSTEM',
  entityId?: mongoose.Types.ObjectId | string | null
): Promise<void> {
  const users = await UserModel.find({
    roleCode: { $in: roleCodes },
    isActive: true,
  })
    .select('_id')
    .lean();

  if (users.length === 0) return;

  await NotificationModel.insertMany(
    users.map((u) => ({
      recipientId: u._id,
      title,
      message,
      entityType,
      entityId: entityId ?? null,
      isRead: false,
    }))
  );
}

export async function generateSequenceCode(
  prefix: 'PA' | 'SC' | 'CV',
  model: mongoose.Model<any>
): Promise<string> {
  const year = new Date().getFullYear();
  const count = await model.countDocuments();
  const suffix = String(count + 1).padStart(4, '0');
  const randomTag = String(Math.floor(Math.random() * 90) + 10);
  const candidate = `${prefix}-${year}-${suffix}`;
  const field = prefix === 'PA' ? 'reportCode' : prefix === 'SC' ? 'incidentCode' : 'workOrderCode';
  const exists = await model.exists({ [field]: candidate });
  return exists ? `${prefix}-${year}-${suffix}-${randomTag}` : candidate;
}
