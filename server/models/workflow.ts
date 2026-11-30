import mongoose, { Schema } from 'mongoose';
import {
  ATTACHMENT_STAGES,
  INCIDENT_STATUSES,
  PRIORITY_LEVELS,
  REPORT_STATUSES,
  SEVERITY_LEVELS,
  WORK_LOG_ACTIONS,
  WORK_ORDER_STATUSES,
} from '../../shared/constants.ts';

const ReportSchema = new Schema(
  {
    reportCode: { type: String, required: true, unique: true },
    title: { type: String, required: true, trim: true },
    description: { type: String, required: true, trim: true },
    categoryId: { type: Schema.Types.ObjectId, ref: 'InfrastructureCategory', required: true, index: true },
    areaId: { type: Schema.Types.ObjectId, ref: 'Area', required: true, index: true },
    assetId: { type: Schema.Types.ObjectId, ref: 'Asset', default: null },
    locationAddress: { type: String, required: true, trim: true },
    latitude: { type: Number, default: null },
    longitude: { type: Number, default: null },
    location: {
      address: { type: String, default: '' },
      lat: { type: Number, default: null },
      lng: { type: Number, default: null },
      note: { type: String, default: '' },
    },
    reporterId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    attachments: [{ type: Schema.Types.ObjectId, ref: 'Attachment' }],
    status: { type: String, enum: REPORT_STATUSES, default: 'SUBMITTED', required: true, index: true },
    needMoreInfoNote: { type: String, default: '' },
    supplementText: { type: String, default: '' },
    rejectionReason: { type: String, default: '' },
    duplicateOfReportId: { type: Schema.Types.ObjectId, ref: 'Report', default: null },
    incidentId: { type: Schema.Types.ObjectId, ref: 'Incident', default: null, index: true },
    reviewedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    reviewedAt: { type: Date, default: null },
  },
  { timestamps: true, collection: 'reports' }
);

const IncidentSchema = new Schema(
  {
    incidentCode: { type: String, required: true, unique: true },
    title: { type: String, required: true, trim: true },
    description: { type: String, required: true, trim: true },
    categoryId: { type: Schema.Types.ObjectId, ref: 'InfrastructureCategory', required: true, index: true },
    areaId: { type: Schema.Types.ObjectId, ref: 'Area', required: true, index: true },
    assetId: { type: Schema.Types.ObjectId, ref: 'Asset', default: null },
    locationAddress: { type: String, required: true, trim: true },
    location: {
      address: { type: String, default: '' },
      lat: { type: Number, default: null },
      lng: { type: Number, default: null },
    },
    reportIds: [{ type: Schema.Types.ObjectId, ref: 'Report' }],
    severity: { type: String, enum: SEVERITY_LEVELS, default: 'MEDIUM', required: true },
    priority: { type: String, enum: PRIORITY_LEVELS, default: 'NORMAL', required: true },
    slaId: { type: Schema.Types.ObjectId, ref: 'SLA', default: null },
    slaDueAt: { type: Date, default: null, index: true },
    status: { type: String, enum: INCIDENT_STATUSES, default: 'OPEN', required: true, index: true },
    coordinatorId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    verifiedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    verifiedAt: { type: Date, default: Date.now },
    resolvedAt: { type: Date, default: null },
    closedAt: { type: Date, default: null },
    closureNote: { type: String, default: '' },
  },
  { timestamps: true, collection: 'incidents' }
);

const WorkOrderSchema = new Schema(
  {
    workOrderCode: { type: String, required: true, unique: true },
    incidentId: { type: Schema.Types.ObjectId, ref: 'Incident', required: true, index: true },
    title: { type: String, required: true, trim: true },
    description: { type: String, required: true, trim: true },
    instructions: { type: String, default: '' },
    executionUnitId: { type: Schema.Types.ObjectId, ref: 'ExecutionUnit', default: null, index: true },
    assigneeId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    isRequired: { type: Boolean, default: true },
    priority: { type: String, enum: PRIORITY_LEVELS, default: 'NORMAL', required: true },
    assignedAt: { type: Date, default: null },
    slaDueAt: { type: Date, required: true, index: true },
    status: { type: String, enum: WORK_ORDER_STATUSES, default: 'CREATED', required: true, index: true },
    progressPercent: { type: Number, default: 0, min: 0, max: 100 },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    acceptedAt: { type: Date, default: null },
    completedAt: { type: Date, default: null },
    approvedAt: { type: Date, default: null },
    cancelledReason: { type: String, default: '' },
  },
  { timestamps: true, collection: 'work_orders' }
);

const AssignmentSchema = new Schema(
  {
    workOrderId: { type: Schema.Types.ObjectId, ref: 'WorkOrder', required: true, index: true },
    executionUnitId: { type: Schema.Types.ObjectId, ref: 'ExecutionUnit', required: true, index: true },
    assignedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    assignedAt: { type: Date, default: Date.now },
    dueAt: { type: Date, required: true },
    note: { type: String, default: '' },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true, collection: 'assignments' }
);

const WorkLogSchema = new Schema(
  {
    workOrderId: { type: Schema.Types.ObjectId, ref: 'WorkOrder', required: true, index: true },
    incidentId: { type: Schema.Types.ObjectId, ref: 'Incident', required: true, index: true },
    authorId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    executionUnitId: { type: Schema.Types.ObjectId, ref: 'ExecutionUnit', default: null },
    actionType: { type: String, enum: WORK_LOG_ACTIONS, required: true },
    phase: { type: String, enum: ['BEFORE', 'DURING', 'AFTER', 'GENERAL'], default: 'GENERAL' },
    progressPercent: { type: Number, min: 0, max: 100, required: true },
    note: { type: String, required: true, trim: true },
    attachments: [{ type: Schema.Types.ObjectId, ref: 'Attachment' }],
    loggedAt: { type: Date, default: Date.now },
  },
  { timestamps: true, collection: 'work_logs' }
);

const AttachmentSchema = new Schema(
  {
    entityType: {
      type: String,
      enum: ['REPORT', 'INCIDENT', 'WORK_ORDER', 'WORK_LOG', 'INSPECTION'],
      required: true,
      index: true,
    },
    entityId: { type: Schema.Types.ObjectId, required: true, index: true },
    stage: { type: String, enum: ATTACHMENT_STAGES, required: true },
    tag: { type: String, enum: ['INITIAL', 'BEFORE', 'DURING', 'AFTER', 'INSPECTION'], default: 'INITIAL' },
    fileName: { type: String, required: true },
    mimeType: { type: String, required: true },
    sizeBytes: { type: Number, required: true },
    url: { type: String, required: true },
    uploadedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true, collection: 'attachments' }
);

const InspectionSchema = new Schema(
  {
    workOrderId: { type: Schema.Types.ObjectId, ref: 'WorkOrder', required: true, index: true },
    incidentId: { type: Schema.Types.ObjectId, ref: 'Incident', required: true, index: true },
    inspectorId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    result: { type: String, enum: ['APPROVED', 'REJECTED'], required: true },
    reason: { type: String, default: '' },
    notes: { type: String, default: '' },
    checkedAt: { type: Date, default: Date.now },
  },
  { timestamps: true, collection: 'inspections' }
);

export const ReportModel = mongoose.models.Report || mongoose.model('Report', ReportSchema);
export const IncidentModel = mongoose.models.Incident || mongoose.model('Incident', IncidentSchema);
export const WorkOrderModel = mongoose.models.WorkOrder || mongoose.model('WorkOrder', WorkOrderSchema);
export const AssignmentModel = mongoose.models.Assignment || mongoose.model('Assignment', AssignmentSchema);
export const WorkLogModel = mongoose.models.WorkLog || mongoose.model('WorkLog', WorkLogSchema);
export const AttachmentModel = mongoose.models.Attachment || mongoose.model('Attachment', AttachmentSchema);
export const InspectionModel = mongoose.models.Inspection || mongoose.model('Inspection', InspectionSchema);
