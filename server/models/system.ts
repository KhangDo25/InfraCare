import mongoose, { Schema } from 'mongoose';
import { ROLE_CODES } from '../../shared/constants.ts';

const NotificationSchema = new Schema(
  {
    recipientId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    title: { type: String, required: true },
    message: { type: String, required: true },
    entityType: {
      type: String,
      enum: ['REPORT', 'INCIDENT', 'WORK_ORDER', 'INSPECTION', 'SYSTEM'],
      default: 'SYSTEM',
    },
    entityId: { type: Schema.Types.ObjectId, default: null },
    isRead: { type: Boolean, default: false, index: true },
  },
  { timestamps: true, collection: 'notifications' }
);

const AuditLogSchema = new Schema(
  {
    actorId: { type: Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    actorRole: { type: String, enum: [...ROLE_CODES, 'SYSTEM'], required: true },
    action: { type: String, required: true, index: true },
    entityType: { type: String, required: true, index: true },
    entityId: { type: Schema.Types.ObjectId, default: null, index: true },
    previousState: { type: Schema.Types.Mixed, default: null },
    newState: { type: Schema.Types.Mixed, default: null },
    reason: { type: String, default: '' },
    metadata: { type: Schema.Types.Mixed, default: {} },
  },
  { timestamps: true, collection: 'audit_logs' }
);

export const NotificationModel =
  mongoose.models.Notification || mongoose.model('Notification', NotificationSchema);
export const AuditLogModel =
  mongoose.models.AuditLog || mongoose.model('AuditLog', AuditLogSchema);
