export const ROLE_CODES = [
  'CITIZEN',
  'RECEPTION_STAFF',
  'COORDINATOR',
  'EXECUTION_UNIT',
  'INSPECTOR',
  'MANAGER',
  'ADMIN',
] as const;

export type RoleCode = (typeof ROLE_CODES)[number];

export const ROLE_LABELS: Record<RoleCode, string> = {
  CITIZEN: 'Người dân',
  RECEPTION_STAFF: 'Nhân viên tiếp nhận',
  COORDINATOR: 'Điều phối viên',
  EXECUTION_UNIT: 'Đơn vị xử lý',
  INSPECTOR: 'Cán bộ giám sát',
  MANAGER: 'Lãnh đạo / Quản lý',
  ADMIN: 'Quản trị viên',
};

export const REPORT_STATUSES = [
  'SUBMITTED',
  'RECEIVED',
  'UNDER_REVIEW',
  'NEED_MORE_INFO',
  'VERIFIED',
  'LINKED_TO_INCIDENT',
  'REJECTED',
  'CLOSED',
] as const;

export type ReportStatus = (typeof REPORT_STATUSES)[number];

export const REPORT_STATUS_LABELS: Record<ReportStatus, string> = {
  SUBMITTED: 'Đã gửi phản ánh',
  RECEIVED: 'Đã tiếp nhận',
  UNDER_REVIEW: 'Đang kiểm tra',
  NEED_MORE_INFO: 'Cần bổ sung thông tin',
  VERIFIED: 'Đã xác minh hợp lệ',
  LINKED_TO_INCIDENT: 'Đã gắn sự cố',
  REJECTED: 'Từ chối',
  CLOSED: 'Đã đóng',
};

export const INCIDENT_STATUSES = [
  'OPEN',
  'PRIORITIZED',
  'ASSIGNED',
  'IN_PROGRESS',
  'PENDING_INSPECTION',
  'REOPENED',
  'RESOLVED',
  'CLOSED',
] as const;

export type IncidentStatus = (typeof INCIDENT_STATUSES)[number];

export const INCIDENT_STATUS_LABELS: Record<IncidentStatus, string> = {
  OPEN: 'Mới mở',
  PRIORITIZED: 'Đã phân loại ưu tiên',
  ASSIGNED: 'Đã giao xử lý',
  IN_PROGRESS: 'Đang thi công',
  PENDING_INSPECTION: 'Chờ nghiệm thu',
  REOPENED: 'Mở lại xử lý',
  RESOLVED: 'Đã khắc phục',
  CLOSED: 'Đã đóng hồ sơ',
};

export const WORK_ORDER_STATUSES = [
  'CREATED',
  'ASSIGNED',
  'ACCEPTED',
  'IN_PROGRESS',
  'ON_HOLD',
  'COMPLETED',
  'PENDING_INSPECTION',
  'REJECTED_INSPECTION',
  'REWORK_REQUIRED',
  'APPROVED',
  'CANCELLED',
] as const;

export type WorkOrderStatus = (typeof WORK_ORDER_STATUSES)[number];

export const WORK_ORDER_STATUS_LABELS: Record<WorkOrderStatus, string> = {
  CREATED: 'Mới tạo',
  ASSIGNED: 'Đã giao đơn vị',
  ACCEPTED: 'Đã tiếp nhận việc',
  IN_PROGRESS: 'Đang thi công',
  ON_HOLD: 'Tạm hoãn',
  COMPLETED: 'Đã hoàn thành',
  PENDING_INSPECTION: 'Chờ nghiệm thu',
  REJECTED_INSPECTION: 'Không đạt nghiệm thu',
  REWORK_REQUIRED: 'Yêu cầu làm lại',
  APPROVED: 'Đã nghiệm thu đạt',
  CANCELLED: 'Đã hủy',
};

export const SEVERITY_LEVELS = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'] as const;
export type SeverityLevel = (typeof SEVERITY_LEVELS)[number];

export const SEVERITY_LABELS: Record<SeverityLevel, string> = {
  LOW: 'Thấp',
  MEDIUM: 'Trung bình',
  HIGH: 'Cao',
  CRITICAL: 'Nghiêm trọng',
};

export const PRIORITY_LEVELS = ['LOW', 'NORMAL', 'HIGH', 'URGENT'] as const;
export type PriorityLevel = (typeof PRIORITY_LEVELS)[number];

export const PRIORITY_LABELS: Record<PriorityLevel, string> = {
  LOW: 'Thấp',
  NORMAL: 'Bình thường',
  HIGH: 'Cao',
  URGENT: 'Khẩn cấp',
};

export const ATTACHMENT_STAGES = [
  'REPORT_EVIDENCE',
  'SUPPLEMENT',
  'BEFORE',
  'DURING',
  'AFTER',
  'INSPECTION_EVIDENCE',
] as const;

export type AttachmentStage = (typeof ATTACHMENT_STAGES)[number];

export const ATTACHMENT_STAGE_LABELS: Record<AttachmentStage, string> = {
  REPORT_EVIDENCE: 'Hiện trường ban đầu',
  SUPPLEMENT: 'Thông tin bổ sung',
  BEFORE: 'Trước xử lý',
  DURING: 'Trong khi xử lý',
  AFTER: 'Sau xử lý',
  INSPECTION_EVIDENCE: 'Ảnh nghiệm thu',
};

export const WORK_LOG_ACTIONS = [
  'ACCEPTED',
  'PROGRESS_UPDATE',
  'ON_HOLD',
  'COMPLETED',
  'REWORK_STARTED',
] as const;

export type WorkLogAction = (typeof WORK_LOG_ACTIONS)[number];

export const WORK_LOG_ACTION_LABELS: Record<WorkLogAction, string> = {
  ACCEPTED: 'Xác nhận tiếp nhận',
  PROGRESS_UPDATE: 'Cập nhật tiến độ',
  ON_HOLD: 'Tạm hoãn thi công',
  COMPLETED: 'Báo cáo hoàn thành',
  REWORK_STARTED: 'Bắt đầu xử lý lại',
};
