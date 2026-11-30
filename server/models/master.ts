import mongoose, { Schema } from 'mongoose';
import {
  PRIORITY_LEVELS,
  ROLE_CODES,
  SEVERITY_LEVELS,
} from '../../shared/constants.ts';

const RoleSchema = new Schema(
  {
    code: { type: String, enum: ROLE_CODES, required: true, unique: true },
    name: { type: String, required: true },
    description: { type: String, default: '' },
    permissionCodes: [{ type: String }],
  },
  { timestamps: true, collection: 'roles' }
);

const PermissionSchema = new Schema(
  {
    code: { type: String, required: true, unique: true },
    module: { type: String, required: true },
    name: { type: String, required: true },
    description: { type: String, default: '' },
  },
  { timestamps: true, collection: 'permissions' }
);

const ExecutionUnitSchema = new Schema(
  {
    code: { type: String, required: true, unique: true },
    name: { type: String, required: true },
    specialtyCategoryIds: [{ type: Schema.Types.ObjectId, ref: 'InfrastructureCategory' }],
    contactPhone: { type: String, required: true },
    contactEmail: { type: String, default: '' },
    address: { type: String, default: '' },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true, collection: 'execution_units' }
);

const UserSchema = new Schema(
  {
    fullName: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    phone: { type: String, default: '' },
    passwordHash: { type: String, required: true },
    roleCode: { type: String, enum: ROLE_CODES, required: true, index: true },
    executionUnitId: { type: Schema.Types.ObjectId, ref: 'ExecutionUnit', default: null },
    status: { type: String, enum: ['ACTIVE', 'LOCKED'], default: 'ACTIVE', index: true },
    isActive: { type: Boolean, default: true, index: true },
  },
  { timestamps: true, collection: 'users' }
);

const InfrastructureCategorySchema = new Schema(
  {
    code: { type: String, required: true, unique: true },
    name: { type: String, required: true },
    description: { type: String, default: '' },
    defaultSlaHours: { type: Number, default: 48, min: 1 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true, collection: 'infrastructure_categories' }
);

const AreaSchema = new Schema(
  {
    code: { type: String, required: true, unique: true },
    name: { type: String, required: true },
    district: { type: String, required: true },
    ward: { type: String, default: '' },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true, collection: 'areas' }
);

const AssetSchema = new Schema(
  {
    code: { type: String, required: true, unique: true },
    name: { type: String, required: true },
    categoryId: { type: Schema.Types.ObjectId, ref: 'InfrastructureCategory', required: true },
    areaId: { type: Schema.Types.ObjectId, ref: 'Area', required: true },
    locationText: { type: String, required: true },
    location: {
      address: { type: String, default: '' },
      lat: { type: Number, default: null },
      lng: { type: Number, default: null },
    },
    status: { type: String, enum: ['OPERATIONAL', 'DEGRADED', 'UNDER_MAINTENANCE'], default: 'OPERATIONAL' },
  },
  { timestamps: true, collection: 'assets' }
);

const SLASchema = new Schema(
  {
    code: { type: String, required: true, unique: true },
    name: { type: String, required: true },
    severity: { type: String, enum: SEVERITY_LEVELS, required: true },
    priority: { type: String, enum: PRIORITY_LEVELS, required: true },
    responseHours: { type: Number, required: true, min: 1 },
    resolutionHours: { type: Number, required: true, min: 1 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true, collection: 'slas' }
);

export const RoleModel = mongoose.models.Role || mongoose.model('Role', RoleSchema);
export const PermissionModel = mongoose.models.Permission || mongoose.model('Permission', PermissionSchema);
export const ExecutionUnitModel = mongoose.models.ExecutionUnit || mongoose.model('ExecutionUnit', ExecutionUnitSchema);
export const UserModel = mongoose.models.User || mongoose.model('User', UserSchema);
export const InfrastructureCategoryModel =
  mongoose.models.InfrastructureCategory ||
  mongoose.model('InfrastructureCategory', InfrastructureCategorySchema);
export const AreaModel = mongoose.models.Area || mongoose.model('Area', AreaSchema);
export const AssetModel = mongoose.models.Asset || mongoose.model('Asset', AssetSchema);
export const SLAModel = mongoose.models.SLA || mongoose.model('SLA', SLASchema);
export const SLARuleModel = SLAModel;
