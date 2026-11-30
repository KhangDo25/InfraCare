import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Map,
  Search,
  Table2,
  Upload,
  Wrench,
  X,
  XCircle,
} from 'lucide-react';
import {
  ATTACHMENT_STAGE_LABELS,
  WORK_LOG_ACTION_LABELS,
  WORK_ORDER_STATUS_LABELS,
  type AttachmentStage,
  type RoleCode,
  type WorkLogAction,
  type WorkOrderStatus,
} from '../../shared/constants';
import { apiFetch, uploadImages, type UploadedFileMeta } from '../lib/api';
import { HotspotMapView, type MapPinItem } from './DarkCityMap';
import { formatDateTime, getSlaInfo, PriorityBadge, StatusBadge } from './StatusBadge';
import { BeforeAfterSlider, KpiSparkCard, SlideOverDrawer } from './UiPrimitives';

export function FieldWorkspace({ roleCode }: { roleCode: RoleCode }) {
  const isInspector = roleCode === 'INSPECTOR';
  const [workOrders, setWorkOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [statusFilter, setStatusFilter] = useState(isInspector ? 'PENDING_INSPECTION' : '');
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<'TABLE' | 'MAP'>('TABLE');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  // Selected WorkOrder detail
  const [detail, setDetail] = useState<any | null>(null);

  // Execution form state
  const [logNote, setLogNote] = useState('');
  const [progressPercent, setProgressPercent] = useState(50);
  const [photoStage, setPhotoStage] = useState<AttachmentStage>('BEFORE');
  const [stagedPhotos, setStagedPhotos] = useState<
    Array<UploadedFileMeta & { stage: AttachmentStage }>
  >([]);

  // Inspector form state
  const [inspectReason, setInspectReason] = useState('');
  const [inspectNotes, setInspectNotes] = useState('');

  const [submitting, setSubmitting] = useState(false);

  async function loadWorkOrders() {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({ page: String(page), limit: '10' });
      if (statusFilter) params.set('status', statusFilter);
      if (search.trim()) params.set('search', search.trim());

      const res = await apiFetch<{ workOrders: any[]; pagination: any }>(
        `/api/work-orders?${params.toString()}`
      );
      setWorkOrders(res.workOrders || []);
      setTotalPages(res.pagination?.totalPages || 1);
      setTotalCount(res.pagination?.total || 0);
    } catch (err: any) {
      setError(err?.message || 'Không thể tải danh sách công việc.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadWorkOrders();
  }, [page, statusFilter]);

  async function openDetail(id: string) {
    setError('');
    setSuccessMsg('');
    try {
      const res = await apiFetch<any>(`/api/work-orders/${id}`);
      setDetail(res);
      setProgressPercent(Math.max(10, res.workOrder.progressPercent || 25));
      setLogNote('');
      setStagedPhotos([]);
      setInspectReason('');
      setInspectNotes('');
    } catch (err: any) {
      setError(err?.message || 'Không thể tải chi tiết công việc.');
    }
  }

  async function handlePhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    try {
      const uploaded = await uploadImages(files);
      setStagedPhotos((prev) => [
        ...prev,
        ...uploaded.map((u) => ({ ...u, stage: photoStage })),
      ]);
    } catch (err: any) {
      setError(err?.message || 'Tải ảnh thất bại.');
    } finally {
      e.target.value = '';
    }
  }

  async function handleExecutionAction(action: 'ACCEPT' | 'PROGRESS' | 'HOLD' | 'COMPLETE') {
    if (!detail) return;
    setSubmitting(true);
    setError('');
    try {
      await apiFetch(`/api/work-orders/${detail.workOrder._id}/execution`, {
        method: 'PATCH',
        body: JSON.stringify({
          action,
          note: logNote,
          progressPercent: action === 'COMPLETE' ? 100 : progressPercent,
          attachments: stagedPhotos,
        }),
      });
      setSuccessMsg(
        action === 'COMPLETE'
          ? 'Đã báo cáo hoàn thành và chuyển sang hàng đợi chờ Cán bộ giám sát nghiệm thu.'
          : 'Đã ghi nhận nhật ký xử lý (WorkLog) mới.'
      );
      await openDetail(detail.workOrder._id);
      await loadWorkOrders();
    } catch (err: any) {
      setError(err?.message || 'Không thể cập nhật tiến độ.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleInspect(result: 'APPROVED' | 'REJECTED') {
    if (!detail) return;
    setSubmitting(true);
    setError('');
    try {
      await apiFetch(`/api/work-orders/${detail.workOrder._id}/inspect`, {
        method: 'POST',
        body: JSON.stringify({
          result,
          reason: inspectReason,
          notes: inspectNotes,
        }),
      });
      setSuccessMsg(
        result === 'APPROVED'
          ? 'Đã nghiệm thu ĐẠT công việc.'
          : 'Đã từ chối nghiệm thu và chuyển đơn vị xử lý làm lại.'
      );
      await openDetail(detail.workOrder._id);
      await loadWorkOrders();
    } catch (err: any) {
      setError(err?.message || 'Không thể lưu kết quả nghiệm thu.');
    } finally {
      setSubmitting(false);
    }
  }

  function groupPhotos(attachments: any[]) {
    return {
      BEFORE: attachments.filter((a) => a.stage === 'BEFORE'),
      DURING: attachments.filter((a) => a.stage === 'DURING'),
      AFTER: attachments.filter((a) => a.stage === 'AFTER'),
    };
  }

  const pendingInspectionCount = workOrders.filter(
    (w) => w.status === 'PENDING_INSPECTION'
  ).length;
  const reworkOrOverdueCount = workOrders.filter((w) => {
    const overdue = getSlaInfo(
      w.slaDueAt,
      w.status === 'APPROVED' || w.status === 'CANCELLED'
    ).overdue;
    return overdue || w.status === 'REWORK_REQUIRED';
  }).length;
  const approvedCount = workOrders.filter((w) => w.status === 'APPROVED').length;
  const activeExecutionCount = workOrders.filter((w) =>
    ['ASSIGNED', 'ACCEPTED', 'IN_PROGRESS', 'ON_HOLD'].includes(w.status)
  ).length;

  const woMapItems: MapPinItem[] = workOrders.map((wo) => {
    const overdue = getSlaInfo(
      wo.slaDueAt,
      wo.status === 'APPROVED' || wo.status === 'CANCELLED'
    ).overdue;
    return {
      id: wo._id,
      code: wo.workOrderCode,
      title: wo.title,
      subtitle: `${wo.executionUnitId?.name || 'Đơn vị xử lý'} · ${
        wo.incidentId?.locationAddress || ''
      }`,
      areaName: wo.incidentId?.areaId?.name,
      statusLabel: overdue
        ? 'Quá hạn SLA'
        : WORK_ORDER_STATUS_LABELS[wo.status as WorkOrderStatus] || wo.status,
      tone:
        overdue || wo.status === 'REWORK_REQUIRED'
          ? 'danger'
          : wo.status === 'APPROVED'
          ? 'emerald'
          : 'amber',
    };
  });

  const groupedPhotos = detail ? groupPhotos(detail.attachments || []) : null;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900">
          {isInspector
            ? 'Kiểm tra & Nghiệm thu Công việc'
            : 'Thi công Hiện trường & Nhật ký WorkLog'}
        </h2>
      </div>

      {/* KPI Sparkline Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <KpiSparkCard
          label={isInspector ? 'Hồ sơ theo bộ lọc' : 'Công việc được giao'}
          value={totalCount}
          sublabel={isInspector ? 'Hàng đợi kiểm định độc lập' : `${activeExecutionCount} việc đang triển khai`}
          icon={isInspector ? <ClipboardCheck className="w-4 h-4" /> : <Wrench className="w-4 h-4" />}
          accentClass="text-blue-700 bg-blue-50 border-blue-200"
          strokeColor="#2563EB"
          sparkPoints={[2, 3, 2, 4, 3, 5, Math.max(totalCount, 1)]}
        />
        <KpiSparkCard
          label={isInspector ? 'Chờ nghiệm thu' : 'Cần làm lại / Quá hạn SLA'}
          value={isInspector ? pendingInspectionCount : reworkOrOverdueCount}
          sublabel={
            isInspector ? 'Đối chiếu ảnh Trước / Sau' : `${pendingInspectionCount} việc đang chờ duyệt`
          }
          icon={<AlertTriangle className="w-4 h-4" />}
          accentClass="text-amber-700 bg-amber-50 border-amber-200"
          strokeColor="#D97706"
          sparkPoints={[1, 2, 1, 3, 2, 2, Math.max(isInspector ? pendingInspectionCount : reworkOrOverdueCount, 1)]}
        />
        <KpiSparkCard
          label="Đã nghiệm thu đạt"
          value={approvedCount}
          sublabel="Đạt tiêu chuẩn hoàn công"
          icon={<CheckCircle2 className="w-4 h-4" />}
          accentClass="text-emerald-700 bg-emerald-50 border-emerald-200"
          strokeColor="#059669"
          sparkPoints={[1, 1, 2, 2, 3, 3, Math.max(approvedCount, 1)]}
        />
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800 flex items-center justify-between">
          <span>{error}</span>
          <button type="button" onClick={() => setError('')} className="text-xs font-medium">
            Đóng
          </button>
        </div>
      )}
      {successMsg && (
        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-800 flex items-center justify-between">
          <span>{successMsg}</span>
          <button type="button" onClick={() => setSuccessMsg('')} className="text-xs font-medium">
            Đóng
          </button>
        </div>
      )}

      {/* Filter Bar + Table/Map Switcher */}
      <div className="bg-white border border-slate-200/90 rounded-xl p-3.5 shadow-xs flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setPage(1);
            loadWorkOrders();
          }}
          className="flex items-center gap-2 flex-1 max-w-md"
        >
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm mã công việc, tên công việc..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <button
            type="submit"
            className="px-3 py-2 text-sm font-medium bg-slate-100 hover:bg-slate-200 rounded-lg"
          >
            Tìm
          </button>
        </form>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
          >
            <option value="">Tất cả trạng thái</option>
            {!isInspector && <option value="ASSIGNED">Mới giao (Chờ nhận)</option>}
            {!isInspector && <option value="ACCEPTED">Đã tiếp nhận</option>}
            {!isInspector && <option value="IN_PROGRESS">Đang thi công</option>}
            {!isInspector && <option value="REWORK_REQUIRED">Yêu cầu làm lại</option>}
            <option value="PENDING_INSPECTION">Chờ nghiệm thu</option>
            <option value="APPROVED">Đã nghiệm thu đạt</option>
          </select>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setViewMode('TABLE')}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md ${
                viewMode === 'TABLE' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              <Table2 className="w-3.5 h-3.5" />
              Bảng
            </button>
            <button
              type="button"
              onClick={() => setViewMode('MAP')}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md ${
                viewMode === 'MAP' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              <Map className="w-3.5 h-3.5" />
              Bản đồ điểm nóng
            </button>
          </div>
        </div>
      </div>

      {/* Table or Hotspot Map */}
      {viewMode === 'MAP' ? (
        <HotspotMapView
          items={woMapItems}
          onSelectItem={(id) => openDetail(id)}
          emptyLabel="Không có công việc nào trên bản đồ theo bộ lọc hiện tại."
        />
      ) : (
        <div className="bg-white border border-slate-200/90 rounded-xl shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Mã CV</th>
                  <th className="py-3 px-4">Công việc & Địa điểm</th>
                  <th className="py-3 px-4">Đơn vị / Ưu tiên</th>
                  <th className="py-3 px-4">Tiến độ</th>
                  <th className="py-3 px-4">Hạn SLA</th>
                  <th className="py-3 px-4">Trạng thái</th>
                  <th className="py-3 px-4 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {loading ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-slate-500">
                      Đang tải danh sách công việc...
                    </td>
                  </tr>
                ) : workOrders.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-slate-500">
                      Không có công việc nào phù hợp bộ lọc.
                    </td>
                  </tr>
                ) : (
                  workOrders.map((wo) => {
                    const sla = getSlaInfo(
                      wo.slaDueAt,
                      wo.status === 'APPROVED' || wo.status === 'CANCELLED'
                    );
                    return (
                      <tr
                        key={wo._id}
                        onClick={() => openDetail(wo._id)}
                        className="hover:bg-slate-50/90 cursor-pointer transition-colors"
                      >
                        <td className="py-3 px-4 font-mono text-xs font-semibold text-slate-900 whitespace-nowrap">
                          {wo.workOrderCode}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-medium text-slate-900">{wo.title}</div>
                          <div className="text-xs text-slate-500">
                            {wo.incidentId?.incidentCode} · {wo.incidentId?.locationAddress}
                          </div>
                        </td>
                        <td className="py-3 px-4 space-y-1">
                          <div className="text-xs text-slate-700">
                            {wo.executionUnitId?.name || '—'}
                          </div>
                          <PriorityBadge priority={wo.priority} />
                        </td>
                        <td className="py-3 px-4 font-mono text-xs tabular-nums">
                          {wo.progressPercent}%
                        </td>
                        <td className="py-3 px-4 text-xs tabular-nums whitespace-nowrap">
                          <span
                            className={
                              sla.overdue ? 'text-red-700 font-semibold' : 'text-slate-600'
                            }
                          >
                            {sla.label}
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          <StatusBadge type="WORK_ORDER" status={wo.status} />
                        </td>
                        <td
                          className="py-3 px-4 text-right"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() => openDetail(wo._id)}
                            className="px-3 py-1.5 text-xs font-medium text-blue-700 border border-blue-200 hover:bg-blue-50 rounded-md whitespace-nowrap"
                          >
                            {isInspector
                              ? wo.status === 'PENDING_INSPECTION'
                                ? 'Đối chiếu & Nghiệm thu'
                                : 'Xem hồ sơ'
                              : 'Cập nhật / Nhật ký'}
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
          <div className="px-4 py-3 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
            <span className="tabular-nums">
              Trang {page} / {totalPages}
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="px-3 py-1 border border-slate-200 rounded disabled:opacity-40"
              >
                Trước
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="px-3 py-1 border border-slate-200 rounded disabled:opacity-40"
              >
                Sau
              </button>
            </div>
          </div>
        </div>
      )}

      {/* WORK ORDER DETAIL / EXECUTION / INSPECTION SLIDE-OVER DRAWER */}
      <SlideOverDrawer
        open={Boolean(detail)}
        onClose={() => setDetail(null)}
        title={detail?.workOrder?.title || ''}
        subtitle={
          detail
            ? `${detail.workOrder.workOrderCode} · Sự cố: ${detail.workOrder.incidentId?.incidentCode} · ${detail.workOrder.executionUnitId?.name || ''}`
            : ''
        }
        widthClass="max-w-3xl"
      >
        {detail && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center gap-3">
              <StatusBadge type="WORK_ORDER" status={detail.workOrder.status} />
              <PriorityBadge priority={detail.workOrder.priority} />
              <span className="text-xs text-slate-600 tabular-nums">
                Tiến độ: <strong>{detail.workOrder.progressPercent}%</strong> · Hạn SLA:{' '}
                {formatDateTime(detail.workOrder.slaDueAt)}
              </span>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-700 space-y-1.5">
              <p>{detail.workOrder.description}</p>
              {detail.workOrder.instructions && (
                <p className="text-xs text-slate-600">
                  <strong>Chỉ dẫn điều phối:</strong> {detail.workOrder.instructions}
                </p>
              )}
              <p className="text-xs text-slate-500">
                Địa điểm: {detail.workOrder.incidentId?.locationAddress}
              </p>
            </div>

            {/* Latest rejection notice if REWORK_REQUIRED */}
            {detail.workOrder.status === 'REWORK_REQUIRED' && detail.inspections?.[0] && (
              <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-900">
                <div className="font-semibold mb-1">
                  Yêu cầu khắc phục lại từ Cán bộ giám sát (
                  {formatDateTime(detail.inspections[0].checkedAt)}):
                </div>
                <p>{detail.inspections[0].reason}</p>
              </div>
            )}

            {/* Interactive Before / After Comparison Slider */}
            {groupedPhotos &&
              groupedPhotos.BEFORE.length > 0 &&
              groupedPhotos.AFTER.length > 0 && (
                <div className="space-y-2">
                  <div className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                    <ClipboardCheck className="w-4 h-4 text-blue-600" />
                    So sánh trực quan Trước / Sau xử lý
                  </div>
                  <BeforeAfterSlider
                    beforeUrl={groupedPhotos.BEFORE[0].url}
                    afterUrl={groupedPhotos.AFTER[0].url}
                  />
                </div>
              )}

            {/* 3-Column Photo Gallery (BEFORE / DURING / AFTER) */}
            <div>
              <h4 className="text-sm font-semibold text-slate-900 mb-3 flex items-center gap-1.5">
                <Camera className="w-4 h-4 text-slate-500" />
                Hồ sơ Hình ảnh Hiện trường (Trước / Trong / Sau xử lý)
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {(['BEFORE', 'DURING', 'AFTER'] as const).map((stage) => {
                  const list = groupedPhotos ? groupedPhotos[stage] : [];
                  return (
                    <div
                      key={stage}
                      className="border border-slate-200 rounded-xl p-3 bg-slate-50/70"
                    >
                      <div className="text-xs font-semibold text-slate-800 mb-2">
                        {ATTACHMENT_STAGE_LABELS[stage]} ({list.length})
                      </div>
                      {list.length === 0 ? (
                        <div className="h-24 rounded-lg border border-dashed border-slate-300 flex items-center justify-center text-xs text-slate-400">
                          Chưa có ảnh
                        </div>
                      ) : (
                        <div className="space-y-2">
                          {list.map((img: any) => (
                            <a
                              key={img._id}
                              href={img.url}
                              target="_blank"
                              rel="noreferrer"
                              className="block rounded-lg overflow-hidden border border-slate-200 bg-white"
                            >
                              <img
                                src={img.url}
                                alt={img.fileName}
                                referrerPolicy="no-referrer"
                                className="w-full h-28 object-cover"
                              />
                            </a>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Immutable WorkLog Timeline */}
            <div>
              <h4 className="text-sm font-semibold text-slate-900 mb-2 flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-slate-500" />
                Nhật ký xử lý hiện trường — WorkLog ({detail.workLogs?.length || 0} bản ghi bất
                biến)
              </h4>
              {detail.workLogs?.length === 0 ? (
                <p className="text-xs text-slate-500 italic">Chưa có nhật ký thi công.</p>
              ) : (
                <div className="border border-slate-200 rounded-xl divide-y divide-slate-200">
                  {detail.workLogs.map((log: any) => (
                    <div
                      key={log._id}
                      className="p-3 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <div>
                        <span className="font-semibold text-slate-900">
                          {WORK_LOG_ACTION_LABELS[log.actionType as WorkLogAction] ||
                            log.actionType}
                        </span>
                        <span className="mx-2 text-slate-400">·</span>
                        <span className="font-mono text-blue-700">{log.progressPercent}%</span>
                        <p className="text-slate-700 mt-0.5">{log.note}</p>
                      </div>
                      <div className="text-slate-500 text-right shrink-0">
                        <div>{log.authorId?.fullName}</div>
                        <div className="font-mono tabular-nums">{formatDateTime(log.loggedAt)}</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* EXECUTION UNIT ACTION PANEL */}
            {!isInspector &&
              !['PENDING_INSPECTION', 'APPROVED', 'CANCELLED'].includes(
                detail.workOrder.status
              ) && (
                <div className="p-4 border border-slate-200 rounded-xl space-y-4 bg-slate-50">
                  <div className="text-sm font-semibold text-slate-900">
                    Cập nhật thi công (Ghi bản ghi WorkLog mới)
                  </div>

                  {detail.workOrder.status === 'ASSIGNED' ? (
                    <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
                      <input
                        type="text"
                        value={logNote}
                        onChange={(e) => setLogNote(e.target.value)}
                        placeholder="Ghi chú xác nhận tiếp nhận..."
                        className="flex-1 px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                      />
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => handleExecutionAction('ACCEPT')}
                        className="px-4 py-2 text-sm font-medium bg-blue-700 hover:bg-blue-800 text-white rounded-lg whitespace-nowrap"
                      >
                        Xác nhận tiếp nhận việc
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">
                            Tiến độ hoàn thành ({progressPercent}%)
                          </label>
                          <input
                            type="range"
                            min={10}
                            max={99}
                            value={progressPercent}
                            onChange={(e) => setProgressPercent(Number(e.target.value))}
                            className="w-full"
                          />
                        </div>
                        <div className="flex items-end gap-2">
                          <select
                            value={photoStage}
                            onChange={(e) => setPhotoStage(e.target.value as AttachmentStage)}
                            className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                          >
                            <option value="BEFORE">Ảnh Trước xử lý</option>
                            <option value="DURING">Ảnh Trong khi xử lý</option>
                            <option value="AFTER">Ảnh Sau xử lý</option>
                          </select>
                          <label className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer whitespace-nowrap">
                            <Upload className="w-3.5 h-3.5" />
                            Tải ảnh ({stagedPhotos.length})
                            <input
                              type="file"
                              accept="image/jpeg,image/png,image/webp"
                              multiple
                              onChange={handlePhotoUpload}
                              className="hidden"
                            />
                          </label>
                        </div>
                      </div>

                      {stagedPhotos.length > 0 && (
                        <div className="flex flex-wrap gap-2">
                          {stagedPhotos.map((p, idx) => (
                            <div
                              key={idx}
                              className="text-xs bg-white border border-slate-200 rounded px-2 py-1 flex items-center gap-1.5"
                            >
                              <span className="font-medium">
                                {ATTACHMENT_STAGE_LABELS[p.stage]}:
                              </span>
                              <span className="truncate max-w-28">{p.fileName}</span>
                              <button
                                type="button"
                                onClick={() =>
                                  setStagedPhotos((prev) => prev.filter((_, i) => i !== idx))
                                }
                              >
                                <X className="w-3 h-3 text-slate-500" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}

                      <textarea
                        rows={2}
                        value={logNote}
                        onChange={(e) => setLogNote(e.target.value)}
                        placeholder="Nhập nội dung nhật ký thi công (bắt buộc)..."
                        className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                      />

                      <div className="flex flex-wrap justify-end gap-2">
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => handleExecutionAction('HOLD')}
                          className="px-3 py-2 text-xs font-medium bg-amber-100 hover:bg-amber-200 text-amber-900 rounded-lg"
                        >
                          Tạm hoãn
                        </button>
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => handleExecutionAction('PROGRESS')}
                          className="px-3 py-2 text-xs font-medium bg-slate-800 hover:bg-slate-900 text-white rounded-lg"
                        >
                          Lưu nhật ký tiến độ
                        </button>
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => handleExecutionAction('COMPLETE')}
                          className="px-4 py-2 text-xs font-medium bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg"
                        >
                          Báo cáo hoàn thành & Gửi nghiệm thu
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

            {/* INSPECTOR ACTION PANEL */}
            {isInspector && detail.workOrder.status === 'PENDING_INSPECTION' && (
              <div className="p-4 border border-slate-200 rounded-xl space-y-4 bg-slate-50">
                <div className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                  <ClipboardCheck className="w-4 h-4 text-blue-700" />
                  Quyết định Nghiệm thu Độc lập
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Nhận xét nghiệm thu (nếu đạt)
                    </label>
                    <textarea
                      rows={2}
                      value={inspectNotes}
                      onChange={(e) => setInspectNotes(e.target.value)}
                      placeholder="Ghi chú chất lượng thi công đạt chuẩn..."
                      className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Lý do không đạt (Bắt buộc nếu Từ chối)
                    </label>
                    <textarea
                      rows={2}
                      value={inspectReason}
                      onChange={(e) => setInspectReason(e.target.value)}
                      placeholder="Nêu rõ hạng mục chưa đạt để đơn vị khắc phục lại..."
                      className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap justify-end gap-3">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => handleInspect('REJECTED')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-red-600 hover:bg-red-700 text-white rounded-lg"
                  >
                    <XCircle className="w-4 h-4" />
                    Từ chối — Yêu cầu làm lại
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => handleInspect('APPROVED')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    Chấp nhận Nghiệm thu Đạt
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </SlideOverDrawer>
    </div>
  );
}
