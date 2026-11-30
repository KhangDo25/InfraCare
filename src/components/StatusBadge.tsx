import {
  INCIDENT_STATUS_LABELS,
  PRIORITY_LABELS,
  REPORT_STATUS_LABELS,
  SEVERITY_LABELS,
  WORK_ORDER_STATUS_LABELS,
  type IncidentStatus,
  type PriorityLevel,
  type ReportStatus,
  type SeverityLevel,
  type WorkOrderStatus,
} from '../../shared/constants';

const STATUS_STYLE_MAP: Record<string, string> = {
  // Neutral / Pending
  SUBMITTED: 'bg-slate-100 text-slate-700 border-slate-200',
  RECEIVED: 'bg-sky-50 text-sky-800 border-sky-200',
  UNDER_REVIEW: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  CREATED: 'bg-slate-100 text-slate-700 border-slate-200',
  OPEN: 'bg-sky-50 text-sky-800 border-sky-200',
  PRIORITIZED: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  ASSIGNED: 'bg-blue-50 text-blue-800 border-blue-200',
  ACCEPTED: 'bg-cyan-50 text-cyan-800 border-cyan-200',
  IN_PROGRESS: 'bg-blue-50 text-blue-800 border-blue-200',

  // Attention / Warning
  NEED_MORE_INFO: 'bg-amber-50 text-amber-800 border-amber-200',
  ON_HOLD: 'bg-amber-50 text-amber-800 border-amber-200',
  PENDING_INSPECTION: 'bg-amber-50 text-amber-800 border-amber-200',
  REOPENED: 'bg-orange-50 text-orange-800 border-orange-200',
  REWORK_REQUIRED: 'bg-rose-50 text-rose-800 border-rose-200',

  // Negative / Rejected
  REJECTED: 'bg-red-50 text-red-800 border-red-200',
  REJECTED_INSPECTION: 'bg-red-50 text-red-800 border-red-200',
  CANCELLED: 'bg-slate-100 text-slate-500 border-slate-200',

  // Positive / Completed
  VERIFIED: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  LINKED_TO_INCIDENT: 'bg-teal-50 text-teal-800 border-teal-200',
  COMPLETED: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  APPROVED: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  RESOLVED: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  CLOSED: 'bg-slate-800 text-white border-slate-800',
};

export function StatusBadge({
  type,
  status,
}: {
  type: 'REPORT' | 'INCIDENT' | 'WORK_ORDER';
  status: string;
}) {
  let label = status;
  if (type === 'REPORT') {
    label = REPORT_STATUS_LABELS[status as ReportStatus] || status;
  } else if (type === 'INCIDENT') {
    label = INCIDENT_STATUS_LABELS[status as IncidentStatus] || status;
  } else {
    label = WORK_ORDER_STATUS_LABELS[status as WorkOrderStatus] || status;
  }

  const cls = STATUS_STYLE_MAP[status] || 'bg-slate-100 text-slate-700 border-slate-200';
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded border text-xs font-medium whitespace-nowrap shrink-0 ${cls}`}
    >
      {label}
    </span>
  );
}

export function SeverityBadge({ severity }: { severity: SeverityLevel | string }) {
  const styles: Record<string, string> = {
    LOW: 'bg-slate-100 text-slate-700 border-slate-200',
    MEDIUM: 'bg-sky-50 text-sky-800 border-sky-200',
    HIGH: 'bg-amber-50 text-amber-800 border-amber-200',
    CRITICAL: 'bg-red-50 text-red-800 border-red-200',
  };
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded border text-xs font-medium whitespace-nowrap shrink-0 ${
        styles[severity] || styles.MEDIUM
      }`}
    >
      Mức: {SEVERITY_LABELS[severity as SeverityLevel] || severity}
    </span>
  );
}

export function PriorityBadge({ priority }: { priority: PriorityLevel | string }) {
  const styles: Record<string, string> = {
    LOW: 'bg-slate-100 text-slate-600 border-slate-200',
    NORMAL: 'bg-slate-100 text-slate-700 border-slate-200',
    HIGH: 'bg-amber-50 text-amber-800 border-amber-200',
    URGENT: 'bg-red-50 text-red-800 border-red-200',
  };
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded border text-xs font-medium whitespace-nowrap shrink-0 ${
        styles[priority] || styles.NORMAL
      }`}
    >
      Ưu tiên: {PRIORITY_LABELS[priority as PriorityLevel] || priority}
    </span>
  );
}

export function formatDateTime(value?: string | Date | null): string {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

export function getSlaInfo(dueAt?: string | Date | null, isTerminal = false) {
  if (!dueAt) return { label: 'Chưa đặt SLA', overdue: false };
  const due = new Date(dueAt).getTime();
  if (Number.isNaN(due)) return { label: '—', overdue: false };
  if (isTerminal) return { label: `Hạn ${formatDateTime(dueAt)}`, overdue: false };

  const diffMs = due - Date.now();
  const absHours = Math.round(Math.abs(diffMs) / (1000 * 60 * 60));
  if (diffMs < 0) {
    return {
      label: `Quá hạn ${absHours} giờ`,
      overdue: true,
    };
  }
  return {
    label: `Còn ${absHours} giờ`,
    overdue: false,
  };
}
