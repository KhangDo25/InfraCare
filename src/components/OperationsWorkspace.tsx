import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckSquare,
  FileText,
  FolderGit2,
  Layers,
  Map,
  Plus,
  Search,
  Table2,
  Wrench,
  X,
} from 'lucide-react';
import {
  INCIDENT_STATUS_LABELS,
  PRIORITY_LABELS,
  REPORT_STATUS_LABELS,
  SEVERITY_LABELS,
  WORK_ORDER_STATUS_LABELS,
  type IncidentStatus,
  type PriorityLevel,
  type ReportStatus,
  type RoleCode,
  type SeverityLevel,
  type WorkOrderStatus,
} from '../../shared/constants';
import { apiFetch } from '../lib/api';
import { HotspotMapView, type MapPinItem } from './DarkCityMap';
import {
  formatDateTime,
  getSlaInfo,
  PriorityBadge,
  SeverityBadge,
  StatusBadge,
} from './StatusBadge';
import { KpiSparkCard, SlideOverDrawer } from './UiPrimitives';

interface MasterOptions {
  categories: Array<{ _id: string; name: string; code: string }>;
  areas: Array<{ _id: string; name: string; district: string }>;
  executionUnits: Array<{ _id: string; name: string; code: string }>;
  slas: Array<{
    _id: string;
    name: string;
    code: string;
    resolutionHours: number;
    severity: string;
    priority: string;
  }>;
}

export function OperationsWorkspace({
  roleCode,
  options,
}: {
  roleCode: RoleCode;
  options: MasterOptions;
}) {
  const isCoordinator = roleCode === 'COORDINATOR';
  const [activeTab, setActiveTab] = useState<'REPORTS' | 'INCIDENTS' | 'WORK_ORDERS'>(
    isCoordinator ? 'INCIDENTS' : 'REPORTS'
  );
  const [viewMode, setViewMode] = useState<'TABLE' | 'MAP'>('TABLE');
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Reports state
  const [reports, setReports] = useState<any[]>([]);
  const [reportSearch, setReportSearch] = useState('');
  const [reportStatus, setReportStatus] = useState(isCoordinator ? 'VERIFIED' : '');
  const [reportPage, setReportPage] = useState(1);
  const [reportTotalPages, setReportTotalPages] = useState(1);
  const [reportTotal, setReportTotal] = useState(0);
  const [selectedReportIds, setSelectedReportIds] = useState<string[]>([]);

  // Review Report drawer (Reception)
  const [reviewReport, setReviewReport] = useState<any | null>(null);
  const [reviewReason, setReviewReason] = useState('');
  const [duplicateOfReportId, setDuplicateOfReportId] = useState('');
  const [similarReports, setSimilarReports] = useState<any[]>([]);

  // Create Incident modal (Coordinator)
  const [showCreateIncident, setShowCreateIncident] = useState(false);
  const [incTitle, setIncTitle] = useState('');
  const [incDesc, setIncDesc] = useState('');
  const [incSeverity, setIncSeverity] = useState<SeverityLevel>('HIGH');
  const [incPriority, setIncPriority] = useState<PriorityLevel>('HIGH');
  const [incSlaId, setIncSlaId] = useState('');
  const [mergeTargetIncidentId, setMergeTargetIncidentId] = useState('');

  // Incidents state
  const [incidents, setIncidents] = useState<any[]>([]);
  const [incSearch, setIncSearch] = useState('');
  const [incStatusFilter, setIncStatusFilter] = useState('');
  const [incOverdueOnly, setIncOverdueOnly] = useState(false);
  const [incPage, setIncPage] = useState(1);
  const [incTotalPages, setIncTotalPages] = useState(1);
  const [incTotal, setIncTotal] = useState(0);

  // Incident detail drawer
  const [incidentDetail, setIncidentDetail] = useState<any | null>(null);
  const [woTitle, setWoTitle] = useState('');
  const [woDesc, setWoDesc] = useState('');
  const [woInstructions, setWoInstructions] = useState('');
  const [woUnitId, setWoUnitId] = useState('');
  const [woPriority, setWoPriority] = useState<PriorityLevel>('NORMAL');
  const [closureNote, setClosureNote] = useState('');
  const [reopenReason, setReopenReason] = useState('');

  // WorkOrders state (Coordinator)
  const [workOrders, setWorkOrders] = useState<any[]>([]);
  const [woStatusFilter, setWoStatusFilter] = useState('');
  const [woOverdueOnly, setWoOverdueOnly] = useState(false);
  const [woPage, setWoPage] = useState(1);
  const [woTotalPages, setWoTotalPages] = useState(1);
  const [woTotal, setWoTotal] = useState(0);

  const [submitting, setSubmitting] = useState(false);

  async function loadReports() {
    try {
      const params = new URLSearchParams({ page: String(reportPage), limit: '10' });
      if (reportStatus) params.set('status', reportStatus);
      if (reportSearch.trim()) params.set('search', reportSearch.trim());
      const res = await apiFetch<{ reports: any[]; pagination: any }>(
        `/api/reports?${params.toString()}`
      );
      setReports(res.reports || []);
      setReportTotalPages(res.pagination?.totalPages || 1);
      setReportTotal(res.pagination?.total || 0);
    } catch (err: any) {
      setError(err?.message || 'Không thể tải danh sách phản ánh.');
    }
  }

  async function loadIncidents() {
    try {
      const params = new URLSearchParams({ page: String(incPage), limit: '10' });
      if (incStatusFilter) params.set('status', incStatusFilter);
      if (incOverdueOnly) params.set('overdue', 'true');
      if (incSearch.trim()) params.set('search', incSearch.trim());
      const res = await apiFetch<{ incidents: any[]; pagination: any }>(
        `/api/incidents?${params.toString()}`
      );
      setIncidents(res.incidents || []);
      setIncTotalPages(res.pagination?.totalPages || 1);
      setIncTotal(res.pagination?.total || 0);
    } catch (err: any) {
      setError(err?.message || 'Không thể tải danh sách sự cố.');
    }
  }

  async function loadWorkOrders() {
    if (!isCoordinator) return;
    try {
      const params = new URLSearchParams({ page: String(woPage), limit: '10' });
      if (woStatusFilter) params.set('status', woStatusFilter);
      if (woOverdueOnly) params.set('overdue', 'true');
      const res = await apiFetch<{ workOrders: any[]; pagination: any }>(
        `/api/work-orders?${params.toString()}`
      );
      setWorkOrders(res.workOrders || []);
      setWoTotalPages(res.pagination?.totalPages || 1);
      setWoTotal(res.pagination?.total || 0);
    } catch (err: any) {
      setError(err?.message || 'Không thể tải danh sách công việc.');
    }
  }

  useEffect(() => {
    loadReports();
    loadIncidents();
    if (isCoordinator) loadWorkOrders();
  }, []);

  useEffect(() => {
    if (activeTab === 'REPORTS') loadReports();
    if (activeTab === 'INCIDENTS') loadIncidents();
    if (activeTab === 'WORK_ORDERS') loadWorkOrders();
  }, [activeTab, reportPage, reportStatus, incPage, incStatusFilter, incOverdueOnly, woPage, woStatusFilter, woOverdueOnly]);

  useEffect(() => {
    if (!incSlaId && options.slas.length > 0) setIncSlaId(options.slas[0]._id);
    if (!woUnitId && options.executionUnits.length > 0) setWoUnitId(options.executionUnits[0]._id);
  }, [options]);

  async function openReviewDrawer(reportId: string) {
    const found = reports.find((r) => r._id === reportId);
    if (!found) return;
    setError('');
    setSuccessMsg('');
    setReviewReport(found);
    setReviewReason('');
    setDuplicateOfReportId(found.duplicateOfReportId?._id || '');
    try {
      const params = new URLSearchParams({
        categoryId: found.categoryId?._id || '',
        areaId: found.areaId?._id || '',
        limit: '10',
      });
      const res = await apiFetch<{ reports: any[] }>(`/api/reports?${params.toString()}`);
      setSimilarReports((res.reports || []).filter((r) => r._id !== found._id));
    } catch {
      setSimilarReports([]);
    }
  }

  async function handleReceptionDecision(targetStatus: string) {
    if (!reviewReport) return;
    setSubmitting(true);
    setError('');
    try {
      await apiFetch(`/api/reports/${reviewReport._id}/review`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: targetStatus,
          reason: reviewReason,
          duplicateOfReportId: duplicateOfReportId || null,
        }),
      });
      setReviewReport(null);
      setSuccessMsg('Đã cập nhật trạng thái xử lý phản ánh.');
      await loadReports();
    } catch (err: any) {
      setError(err?.message || 'Không thể cập nhật trạng thái.');
    } finally {
      setSubmitting(false);
    }
  }

  function openCreateIncidentFromSelected() {
    const first = reports.find((r) => selectedReportIds.includes(r._id));
    setIncTitle(first ? first.title : '');
    setIncDesc(first ? first.description : '');
    setShowCreateIncident(true);
  }

  async function handleCreateIncident(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      await apiFetch('/api/incidents', {
        method: 'POST',
        body: JSON.stringify({
          reportIds: selectedReportIds,
          title: incTitle,
          description: incDesc,
          severity: incSeverity,
          priority: incPriority,
          slaId: incSlaId || null,
        }),
      });
      setShowCreateIncident(false);
      setSelectedReportIds([]);
      setSuccessMsg('Đã xác minh và khởi tạo hồ sơ sự cố thành công.');
      setActiveTab('INCIDENTS');
      await loadIncidents();
      await loadReports();
    } catch (err: any) {
      setError(err?.message || 'Không thể khởi tạo sự cố.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleMergeIntoExisting() {
    if (!mergeTargetIncidentId || selectedReportIds.length === 0) return;
    setSubmitting(true);
    setError('');
    try {
      await apiFetch(`/api/incidents/${mergeTargetIncidentId}/merge-reports`, {
        method: 'POST',
        body: JSON.stringify({ reportIds: selectedReportIds }),
      });
      setSelectedReportIds([]);
      setMergeTargetIncidentId('');
      setSuccessMsg('Đã gộp các phản ánh vào sự cố hiện có.');
      await loadReports();
    } catch (err: any) {
      setError(err?.message || 'Không thể gộp phản ánh.');
    } finally {
      setSubmitting(false);
    }
  }

  async function openIncidentDetail(id: string) {
    setError('');
    try {
      const res = await apiFetch<any>(`/api/incidents/${id}`);
      setIncidentDetail(res);
      setWoTitle(`Xử lý: ${res.incident.title}`);
      setWoDesc(res.incident.description);
      setWoInstructions('');
      setClosureNote('');
      setReopenReason('');
    } catch (err: any) {
      setError(err?.message || 'Không thể tải chi tiết sự cố.');
    }
  }

  async function handleCreateWorkOrder(e: React.FormEvent) {
    e.preventDefault();
    if (!incidentDetail) return;
    setSubmitting(true);
    setError('');
    try {
      await apiFetch('/api/work-orders', {
        method: 'POST',
        body: JSON.stringify({
          incidentId: incidentDetail.incident._id,
          title: woTitle,
          description: woDesc,
          instructions: woInstructions,
          executionUnitId: woUnitId || null,
          priority: woPriority,
          isRequired: true,
        }),
      });
      setSuccessMsg('Đã tạo và giao công việc xử lý cho đơn vị thi công.');
      await openIncidentDetail(incidentDetail.incident._id);
      await loadIncidents();
      await loadWorkOrders();
    } catch (err: any) {
      setError(err?.message || 'Không thể tạo công việc.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCloseIncident() {
    if (!incidentDetail) return;
    setSubmitting(true);
    setError('');
    try {
      await apiFetch(`/api/incidents/${incidentDetail.incident._id}/close`, {
        method: 'PATCH',
        body: JSON.stringify({ closureNote }),
      });
      setSuccessMsg('Đã đóng hồ sơ sự cố và cập nhật trạng thái phản ánh người dân.');
      await openIncidentDetail(incidentDetail.incident._id);
      await loadIncidents();
    } catch (err: any) {
      setError(err?.message || 'Không thể đóng sự cố.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleReopenIncident() {
    if (!incidentDetail || !reopenReason.trim()) {
      setError('Vui lòng nhập lý do mở lại sự cố.');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      await apiFetch(`/api/incidents/${incidentDetail.incident._id}/reopen`, {
        method: 'PATCH',
        body: JSON.stringify({ reason: reopenReason }),
      });
      setSuccessMsg('Đã mở lại hồ sơ sự cố.');
      await openIncidentDetail(incidentDetail.incident._id);
      await loadIncidents();
    } catch (err: any) {
      setError(err?.message || 'Không thể mở lại sự cố.');
    } finally {
      setSubmitting(false);
    }
  }

  const overdueIncCount = incidents.filter(
    (i) => getSlaInfo(i.slaDueAt, i.status === 'RESOLVED' || i.status === 'CLOSED').overdue
  ).length;

  const reportMapItems: MapPinItem[] = reports.map((r) => ({
    id: r._id,
    code: r.reportCode,
    title: r.title,
    subtitle: `${r.locationAddress} · ${r.categoryId?.name || ''}`,
    areaName: r.areaId?.name,
    statusLabel: REPORT_STATUS_LABELS[r.status as ReportStatus] || r.status,
    tone:
      r.status === 'SUBMITTED' || r.status === 'REJECTED'
        ? 'danger'
        : ['VERIFIED', 'LINKED_TO_INCIDENT', 'CLOSED'].includes(r.status)
        ? 'emerald'
        : 'amber',
  }));

  const incidentMapItems: MapPinItem[] = incidents.map((inc) => {
    const overdue = getSlaInfo(
      inc.slaDueAt,
      inc.status === 'RESOLVED' || inc.status === 'CLOSED'
    ).overdue;
    return {
      id: inc._id,
      code: inc.incidentCode,
      title: inc.title,
      subtitle: `${inc.locationAddress} · ${inc.categoryId?.name || ''}`,
      areaName: inc.areaId?.name,
      statusLabel: overdue
        ? 'Quá hạn SLA'
        : INCIDENT_STATUS_LABELS[inc.status as IncidentStatus] || inc.status,
      tone:
        overdue || inc.severity === 'CRITICAL'
          ? 'danger'
          : ['RESOLVED', 'CLOSED'].includes(inc.status)
          ? 'emerald'
          : 'amber',
    };
  });

  const woMapItems: MapPinItem[] = workOrders.map((wo) => {
    const overdue = getSlaInfo(
      wo.slaDueAt,
      wo.status === 'APPROVED' || wo.status === 'CANCELLED'
    ).overdue;
    return {
      id: wo.incidentId?._id || wo._id,
      code: wo.workOrderCode,
      title: wo.title,
      subtitle: `${wo.executionUnitId?.name || 'Chưa phân công'} · ${wo.incidentId?.locationAddress || ''}`,
      areaName: wo.incidentId?.areaId?.name,
      statusLabel: WORK_ORDER_STATUS_LABELS[wo.status as WorkOrderStatus] || wo.status,
      tone:
        overdue || wo.status === 'REWORK_REQUIRED'
          ? 'danger'
          : wo.status === 'APPROVED'
          ? 'emerald'
          : 'amber',
    };
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <h2 className="text-xl font-bold text-slate-900">
          {isCoordinator ? 'Điều phối Sự cố & Công việc' : 'Tiếp nhận & Sàng lọc Phản ánh'}
        </h2>

        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg self-start">
          <button
            type="button"
            onClick={() => setActiveTab('REPORTS')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              activeTab === 'REPORTS'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {isCoordinator ? 'Phản ánh chờ lập sự cố' : 'Hàng đợi Phản ánh'}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('INCIDENTS')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              activeTab === 'INCIDENTS'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Hồ sơ Sự cố
          </button>
          {isCoordinator && (
            <button
              type="button"
              onClick={() => setActiveTab('WORK_ORDERS')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                activeTab === 'WORK_ORDERS'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Công việc & SLA
            </button>
          )}
        </div>
      </div>

      {/* KPI Sparkline Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <KpiSparkCard
          label="Phản ánh trong hàng đợi"
          value={reportTotal}
          sublabel="Dữ liệu tiếp nhận thực tế"
          icon={<FileText className="w-4 h-4" />}
          accentClass="text-blue-700 bg-blue-50 border-blue-200"
          strokeColor="#2563EB"
          sparkPoints={[3, 4, 4, 6, 5, 7, Math.max(reportTotal, 1)]}
        />
        <KpiSparkCard
          label="Hồ sơ Sự cố"
          value={incTotal}
          sublabel={`${overdueIncCount} sự cố đang quá hạn SLA`}
          icon={<Layers className="w-4 h-4" />}
          accentClass="text-amber-700 bg-amber-50 border-amber-200"
          strokeColor="#D97706"
          sparkPoints={[1, 2, 2, 3, 2, 3, Math.max(incTotal, 1)]}
        />
        <KpiSparkCard
          label={isCoordinator ? 'Work Order đang điều phối' : 'Sự cố quá hạn SLA'}
          value={isCoordinator ? woTotal : overdueIncCount}
          sublabel={isCoordinator ? 'Phân công cho các đơn vị' : 'Cần ưu tiên đôn đốc'}
          icon={isCoordinator ? <Wrench className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
          accentClass="text-rose-700 bg-rose-50 border-rose-200"
          strokeColor="#E11D48"
          sparkPoints={[2, 2, 3, 2, 3, 3, Math.max(isCoordinator ? woTotal : overdueIncCount, 1)]}
        />
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800 flex items-center justify-between">
          <span>{error}</span>
          <button type="button" onClick={() => setError('')} className="text-red-700 font-medium text-xs">
            Đóng
          </button>
        </div>
      )}
      {successMsg && (
        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-800 flex items-center justify-between">
          <span>{successMsg}</span>
          <button type="button" onClick={() => setSuccessMsg('')} className="text-emerald-700 font-medium text-xs">
            Đóng
          </button>
        </div>
      )}

      {/* TAB 1: REPORTS */}
      {activeTab === 'REPORTS' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200/90 rounded-xl p-3.5 shadow-xs flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setReportPage(1);
                loadReports();
              }}
              className="flex items-center gap-2 flex-1 max-w-md"
            >
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={reportSearch}
                  onChange={(e) => setReportSearch(e.target.value)}
                  placeholder="Tìm mã phản ánh, địa chỉ, tiêu đề..."
                  className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <button
                type="submit"
                className="px-3 py-2 text-sm font-medium bg-slate-100 hover:bg-slate-200 rounded-lg"
              >
                Lọc
              </button>
            </form>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={reportStatus}
                onChange={(e) => {
                  setReportStatus(e.target.value);
                  setReportPage(1);
                }}
                className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="">Tất cả trạng thái</option>
                <option value="SUBMITTED">Mới gửi (SUBMITTED)</option>
                <option value="RECEIVED">Đã tiếp nhận</option>
                <option value="UNDER_REVIEW">Đang kiểm tra</option>
                <option value="NEED_MORE_INFO">Cần bổ sung</option>
                <option value="VERIFIED">Đã xác minh hợp lệ</option>
                <option value="LINKED_TO_INCIDENT">Đã gắn sự cố</option>
                <option value="REJECTED">Từ chối</option>
                <option value="CLOSED">Đã đóng</option>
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
                  Bản đồ
                </button>
              </div>

              {isCoordinator && selectedReportIds.length > 0 && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={openCreateIncidentFromSelected}
                    className="inline-flex items-center gap-1.5 px-3 py-2 bg-blue-700 hover:bg-blue-800 text-white text-xs font-medium rounded-lg whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Tạo Sự cố ({selectedReportIds.length})
                  </button>
                  {incidents.length > 0 && (
                    <div className="flex items-center gap-1">
                      <select
                        value={mergeTargetIncidentId}
                        onChange={(e) => setMergeTargetIncidentId(e.target.value)}
                        className="px-2 py-2 text-xs border border-slate-300 rounded-lg bg-white max-w-44"
                      >
                        <option value="">Gộp vào sự cố...</option>
                        {incidents
                          .filter((i) => i.status !== 'CLOSED')
                          .map((i) => (
                            <option key={i._id} value={i._id}>
                              {i.incidentCode}
                            </option>
                          ))}
                      </select>
                      <button
                        type="button"
                        disabled={!mergeTargetIncidentId || submitting}
                        onClick={handleMergeIntoExisting}
                        className="px-2.5 py-2 text-xs font-medium bg-slate-800 text-white rounded-lg disabled:opacity-40 whitespace-nowrap"
                      >
                        Gộp
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {viewMode === 'MAP' ? (
            <HotspotMapView
              items={reportMapItems}
              onSelectItem={(id) => {
                if (!isCoordinator) openReviewDrawer(id);
                else {
                  const r = reports.find((x) => x._id === id);
                  if (r?.incidentId?._id) {
                    setActiveTab('INCIDENTS');
                    openIncidentDetail(r.incidentId._id);
                  }
                }
              }}
            />
          ) : (
            <div className="bg-white border border-slate-200/90 rounded-xl shadow-xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-600">
                      {isCoordinator && <th className="py-3 px-3 w-10">Chọn</th>}
                      <th className="py-3 px-4">Mã PA</th>
                      <th className="py-3 px-4">Nội dung & Vị trí</th>
                      <th className="py-3 px-4">Người gửi</th>
                      <th className="py-3 px-4">Loại hạ tầng</th>
                      <th className="py-3 px-4">Trạng thái</th>
                      <th className="py-3 px-4 text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-sm">
                    {reports.length === 0 ? (
                      <tr>
                        <td colSpan={isCoordinator ? 7 : 6} className="py-10 text-center text-slate-500">
                          Không có phản ánh phù hợp.
                        </td>
                      </tr>
                    ) : (
                      reports.map((r) => {
                        const canSelectForIncident =
                          isCoordinator && r.status === 'VERIFIED' && !r.incidentId;
                        const isChecked = selectedReportIds.includes(r._id);
                        return (
                          <tr
                            key={r._id}
                            onClick={() => {
                              if (!isCoordinator) openReviewDrawer(r._id);
                            }}
                            className={`hover:bg-slate-50 transition-colors ${!isCoordinator ? 'cursor-pointer' : ''}`}
                          >
                            {isCoordinator && (
                              <td className="py-3 px-3" onClick={(e) => e.stopPropagation()}>
                                <input
                                  type="checkbox"
                                  disabled={!canSelectForIncident}
                                  checked={isChecked}
                                  onChange={(e) => {
                                    if (e.target.checked) {
                                      setSelectedReportIds((prev) => [...prev, r._id]);
                                    } else {
                                      setSelectedReportIds((prev) => prev.filter((id) => id !== r._id));
                                    }
                                  }}
                                  className="rounded border-slate-300"
                                />
                              </td>
                            )}
                            <td className="py-3 px-4 font-mono text-xs font-semibold text-slate-900 whitespace-nowrap">
                              {r.reportCode}
                            </td>
                            <td className="py-3 px-4">
                              <div className="font-medium text-slate-900">{r.title}</div>
                              <div className="text-xs text-slate-500">
                                {r.locationAddress} · {r.areaId?.name}
                              </div>
                            </td>
                            <td className="py-3 px-4 text-xs text-slate-700">
                              <div>{r.reporterId?.fullName || '—'}</div>
                              <div className="text-slate-500">{r.reporterId?.phone}</div>
                            </td>
                            <td className="py-3 px-4 text-slate-700">{r.categoryId?.name}</td>
                            <td className="py-3 px-4">
                              <StatusBadge type="REPORT" status={r.status} />
                            </td>
                            <td className="py-3 px-4 text-right">
                              {!isCoordinator ? (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    openReviewDrawer(r._id);
                                  }}
                                  className="px-3 py-1.5 text-xs font-medium text-blue-700 border border-blue-200 hover:bg-blue-50 rounded-md whitespace-nowrap"
                                >
                                  Kiểm tra
                                </button>
                              ) : r.incidentId ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setActiveTab('INCIDENTS');
                                    openIncidentDetail(r.incidentId._id);
                                  }}
                                  className="px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-md whitespace-nowrap"
                                >
                                  Xem {r.incidentId.incidentCode}
                                </button>
                              ) : (
                                <span className="text-xs text-slate-400">
                                  {canSelectForIncident ? 'Tick để lập sự cố' : 'Chờ tiếp nhận'}
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
              <div className="px-4 py-3 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
                <span className="tabular-nums">Trang {reportPage} / {reportTotalPages}</span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={reportPage <= 1}
                    onClick={() => setReportPage((p) => p - 1)}
                    className="px-3 py-1 border border-slate-200 rounded disabled:opacity-40"
                  >
                    Trước
                  </button>
                  <button
                    type="button"
                    disabled={reportPage >= reportTotalPages}
                    onClick={() => setReportPage((p) => p + 1)}
                    className="px-3 py-1 border border-slate-200 rounded disabled:opacity-40"
                  >
                    Sau
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: INCIDENTS */}
      {activeTab === 'INCIDENTS' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200/90 rounded-xl p-3.5 shadow-xs flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setIncPage(1);
                loadIncidents();
              }}
              className="flex items-center gap-2 flex-1 max-w-md"
            >
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={incSearch}
                  onChange={(e) => setIncSearch(e.target.value)}
                  placeholder="Tìm mã sự cố, tiêu đề, địa chỉ..."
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

            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={incOverdueOnly}
                  onChange={(e) => {
                    setIncOverdueOnly(e.target.checked);
                    setIncPage(1);
                  }}
                  className="rounded border-slate-300"
                />
                Quá hạn SLA
              </label>

              <select
                value={incStatusFilter}
                onChange={(e) => {
                  setIncStatusFilter(e.target.value);
                  setIncPage(1);
                }}
                className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="">Tất cả trạng thái</option>
                <option value="OPEN">Mới mở</option>
                <option value="PRIORITIZED">Đã phân loại ưu tiên</option>
                <option value="ASSIGNED">Đã giao xử lý</option>
                <option value="IN_PROGRESS">Đang thi công</option>
                <option value="PENDING_INSPECTION">Chờ nghiệm thu</option>
                <option value="REOPENED">Mở lại xử lý</option>
                <option value="RESOLVED">Đã khắc phục</option>
                <option value="CLOSED">Đã đóng hồ sơ</option>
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
                  Bản đồ
                </button>
              </div>
            </div>
          </div>

          {viewMode === 'MAP' ? (
            <HotspotMapView items={incidentMapItems} onSelectItem={openIncidentDetail} />
          ) : (
            <div className="bg-white border border-slate-200/90 rounded-xl shadow-xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-600">
                      <th className="py-3 px-4">Mã SC</th>
                      <th className="py-3 px-4">Sự cố & Vị trí</th>
                      <th className="py-3 px-4">Mức độ / Ưu tiên</th>
                      <th className="py-3 px-4">SLA</th>
                      <th className="py-3 px-4">Trạng thái</th>
                      <th className="py-3 px-4">PA / CV</th>
                      <th className="py-3 px-4 text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-sm">
                    {incidents.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-10 text-center text-slate-500">
                          Chưa có hồ sơ sự cố nào.
                        </td>
                      </tr>
                    ) : (
                      incidents.map((inc) => {
                        const sla = getSlaInfo(
                          inc.slaDueAt,
                          inc.status === 'RESOLVED' || inc.status === 'CLOSED'
                        );
                        return (
                          <tr
                            key={inc._id}
                            onClick={() => openIncidentDetail(inc._id)}
                            className="hover:bg-slate-50 cursor-pointer transition-colors"
                          >
                            <td className="py-3 px-4 font-mono text-xs font-semibold text-slate-900 whitespace-nowrap">
                              {inc.incidentCode}
                            </td>
                            <td className="py-3 px-4">
                              <div className="font-medium text-slate-900">{inc.title}</div>
                              <div className="text-xs text-slate-500">
                                {inc.locationAddress} · {inc.areaId?.name} · {inc.categoryId?.name}
                              </div>
                            </td>
                            <td className="py-3 px-4 space-y-1">
                              <div><SeverityBadge severity={inc.severity} /></div>
                              <div><PriorityBadge priority={inc.priority} /></div>
                            </td>
                            <td className="py-3 px-4 text-xs tabular-nums whitespace-nowrap">
                              <span className={sla.overdue ? 'text-red-700 font-semibold' : 'text-slate-600'}>
                                {sla.label}
                              </span>
                            </td>
                            <td className="py-3 px-4">
                              <StatusBadge type="INCIDENT" status={inc.status} />
                            </td>
                            <td className="py-3 px-4 text-xs text-slate-600 tabular-nums whitespace-nowrap">
                              {inc.linkedReports?.length || 0} PA · {inc.workOrders?.length || 0} CV
                            </td>
                            <td className="py-3 px-4 text-right">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openIncidentDetail(inc._id);
                                }}
                                className="px-3 py-1.5 text-xs font-medium text-blue-700 border border-blue-200 hover:bg-blue-50 rounded-md whitespace-nowrap"
                              >
                                Mở hồ sơ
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
                <span className="tabular-nums">Trang {incPage} / {incTotalPages}</span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={incPage <= 1}
                    onClick={() => setIncPage((p) => p - 1)}
                    className="px-3 py-1 border border-slate-200 rounded disabled:opacity-40"
                  >
                    Trước
                  </button>
                  <button
                    type="button"
                    disabled={incPage >= incTotalPages}
                    onClick={() => setIncPage((p) => p + 1)}
                    className="px-3 py-1 border border-slate-200 rounded disabled:opacity-40"
                  >
                    Sau
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: WORK ORDERS (COORDINATOR) */}
      {activeTab === 'WORK_ORDERS' && isCoordinator && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200/90 rounded-xl p-3.5 shadow-xs flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={woOverdueOnly}
                onChange={(e) => {
                  setWoOverdueOnly(e.target.checked);
                  setWoPage(1);
                }}
                className="rounded border-slate-300"
              />
              Chỉ hiển thị công việc quá hạn SLA
            </label>
            <div className="flex items-center gap-3">
              <select
                value={woStatusFilter}
                onChange={(e) => {
                  setWoStatusFilter(e.target.value);
                  setWoPage(1);
                }}
                className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="">Tất cả trạng thái công việc</option>
                <option value="CREATED">Mới tạo</option>
                <option value="ASSIGNED">Đã giao đơn vị</option>
                <option value="ACCEPTED">Đã tiếp nhận</option>
                <option value="IN_PROGRESS">Đang thi công</option>
                <option value="PENDING_INSPECTION">Chờ nghiệm thu</option>
                <option value="REWORK_REQUIRED">Yêu cầu làm lại</option>
                <option value="APPROVED">Đã nghiệm thu đạt</option>
                <option value="CANCELLED">Đã hủy</option>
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
                  Bản đồ
                </button>
              </div>
            </div>
          </div>

          {viewMode === 'MAP' ? (
            <HotspotMapView items={woMapItems} onSelectItem={openIncidentDetail} />
          ) : (
            <div className="bg-white border border-slate-200/90 rounded-xl shadow-xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-600">
                      <th className="py-3 px-4">Mã CV</th>
                      <th className="py-3 px-4">Công việc & Sự cố</th>
                      <th className="py-3 px-4">Đơn vị xử lý</th>
                      <th className="py-3 px-4">Tiến độ</th>
                      <th className="py-3 px-4">Hạn SLA</th>
                      <th className="py-3 px-4">Trạng thái</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-sm">
                    {workOrders.map((wo) => {
                      const sla = getSlaInfo(
                        wo.slaDueAt,
                        wo.status === 'APPROVED' || wo.status === 'CANCELLED'
                      );
                      return (
                        <tr
                          key={wo._id}
                          onClick={() => wo.incidentId?._id && openIncidentDetail(wo.incidentId._id)}
                          className="hover:bg-slate-50 cursor-pointer transition-colors"
                        >
                          <td className="py-3 px-4 font-mono text-xs font-semibold text-slate-900 whitespace-nowrap">
                            {wo.workOrderCode}
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-medium text-slate-900">{wo.title}</div>
                            <div className="text-xs text-slate-500">
                              Sự cố: {wo.incidentId?.incidentCode} · {wo.incidentId?.locationAddress}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-700">
                            {wo.executionUnitId?.name || 'Chưa phân công'}
                          </td>
                          <td className="py-3 px-4 text-xs font-mono tabular-nums">
                            {wo.progressPercent}%
                          </td>
                          <td className="py-3 px-4 text-xs tabular-nums whitespace-nowrap">
                            <span className={sla.overdue ? 'text-red-700 font-semibold' : 'text-slate-600'}>
                              {sla.label}
                            </span>
                          </td>
                          <td className="py-3 px-4">
                            <StatusBadge type="WORK_ORDER" status={wo.status} />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <div className="px-4 py-3 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
                <span className="tabular-nums">Trang {woPage} / {woTotalPages}</span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={woPage <= 1}
                    onClick={() => setWoPage((p) => p - 1)}
                    className="px-3 py-1 border border-slate-200 rounded disabled:opacity-40"
                  >
                    Trước
                  </button>
                  <button
                    type="button"
                    disabled={woPage >= woTotalPages}
                    onClick={() => setWoPage((p) => p + 1)}
                    className="px-3 py-1 border border-slate-200 rounded disabled:opacity-40"
                  >
                    Sau
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* RECEPTION REVIEW SLIDE-OVER DRAWER */}
      <SlideOverDrawer
        open={Boolean(reviewReport)}
        onClose={() => setReviewReport(null)}
        title={reviewReport?.title || ''}
        subtitle={
          reviewReport ? `${reviewReport.reportCode} · ${formatDateTime(reviewReport.createdAt)}` : ''
        }
      >
        {reviewReport && (
          <>
            <div className="flex flex-wrap items-center gap-3">
              <StatusBadge type="REPORT" status={reviewReport.status} />
              <span className="text-xs text-slate-600">
                {reviewReport.categoryId?.name} · {reviewReport.areaId?.name} ·{' '}
                {reviewReport.locationAddress}
              </span>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-700 space-y-2">
              <p>{reviewReport.description}</p>
              {reviewReport.supplementText && (
                <div className="pt-2 border-t border-slate-200">
                  <span className="text-xs font-semibold text-slate-800">
                    Thông tin người dân bổ sung:{' '}
                  </span>
                  <span>{reviewReport.supplementText}</span>
                </div>
              )}
            </div>

            {reviewReport.attachments?.length > 0 && (
              <div className="grid grid-cols-3 gap-2">
                {reviewReport.attachments.map((a: any) => (
                  <img
                    key={a._id}
                    src={a.url}
                    alt={a.fileName}
                    referrerPolicy="no-referrer"
                    className="w-full h-24 object-cover rounded-lg border border-slate-200"
                  />
                ))}
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Phát hiện & liên kết phản ánh trùng lặp (tùy chọn)
              </label>
              <select
                value={duplicateOfReportId}
                onChange={(e) => setDuplicateOfReportId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="">Không trùng lặp (Phản ánh độc lập)</option>
                {similarReports.map((sr) => (
                  <option key={sr._id} value={sr._id}>
                    {sr.reportCode} — {sr.title} ({sr.locationAddress})
                  </option>
                ))}
              </select>
            </div>

            {!['VERIFIED', 'LINKED_TO_INCIDENT', 'CLOSED'].includes(reviewReport.status) && (
              <div className="space-y-3 pt-3 border-t border-slate-200">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Ghi chú / Lý do (bắt buộc khi Yêu cầu bổ sung hoặc Từ chối)
                  </label>
                  <textarea
                    rows={2}
                    value={reviewReason}
                    onChange={(e) => setReviewReason(e.target.value)}
                    placeholder="Nhập lý do từ chối hoặc thông tin cần người dân bổ sung..."
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>

                <div className="flex flex-wrap gap-2 justify-end">
                  {reviewReport.status === 'SUBMITTED' && (
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => handleReceptionDecision('UNDER_REVIEW')}
                      className="px-3 py-2 text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg"
                    >
                      Chuyển Đang kiểm tra
                    </button>
                  )}
                  {reviewReport.status !== 'REJECTED' && (
                    <>
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => handleReceptionDecision('NEED_MORE_INFO')}
                        className="px-3 py-2 text-xs font-medium bg-amber-100 hover:bg-amber-200 text-amber-900 rounded-lg"
                      >
                        Yêu cầu bổ sung
                      </button>
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => handleReceptionDecision('REJECTED')}
                        className="px-3 py-2 text-xs font-medium bg-red-100 hover:bg-red-200 text-red-900 rounded-lg"
                      >
                        Từ chối phản ánh
                      </button>
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => handleReceptionDecision('VERIFIED')}
                        className="px-4 py-2 text-xs font-medium bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg"
                      >
                        Xác minh hợp lệ
                      </button>
                    </>
                  )}
                  {reviewReport.status === 'REJECTED' && (
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => handleReceptionDecision('CLOSED')}
                      className="px-4 py-2 text-xs font-medium bg-slate-800 text-white rounded-lg"
                    >
                      Đóng phản ánh đã từ chối
                    </button>
                  )}
                </div>
              </div>
            )}
          </>
        )}
      </SlideOverDrawer>

      {/* CREATE INCIDENT MODAL */}
      {showCreateIncident && (
        <div className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 max-w-lg w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <Layers className="w-5 h-5 text-blue-700" />
                Khởi tạo Hồ sơ Sự cố ({selectedReportIds.length} phản ánh)
              </h3>
              <button
                type="button"
                onClick={() => setShowCreateIncident(false)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateIncident} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Tên sự cố xác minh
                </label>
                <input
                  type="text"
                  required
                  value={incTitle}
                  onChange={(e) => setIncTitle(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Mô tả kỹ thuật sự cố
                </label>
                <textarea
                  rows={3}
                  required
                  value={incDesc}
                  onChange={(e) => setIncDesc(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Mức độ nghiêm trọng
                  </label>
                  <select
                    value={incSeverity}
                    onChange={(e) => setIncSeverity(e.target.value as SeverityLevel)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    {Object.entries(SEVERITY_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Mức độ ưu tiên
                  </label>
                  <select
                    value={incPriority}
                    onChange={(e) => setIncPriority(e.target.value as PriorityLevel)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    {Object.entries(PRIORITY_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Cam kết thời gian xử lý (SLA)
                </label>
                <select
                  value={incSlaId}
                  onChange={(e) => setIncSlaId(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  {options.slas.map((s) => (
                    <option key={s._id} value={s._id}>
                      {s.name} ({s.resolutionHours} giờ)
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowCreateIncident(false)}
                  className="px-4 py-2 text-sm text-slate-700 border border-slate-300 rounded-lg"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg"
                >
                  Xác minh & Tạo Sự cố
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* INCIDENT DETAIL SLIDE-OVER DRAWER */}
      <SlideOverDrawer
        open={Boolean(incidentDetail)}
        onClose={() => setIncidentDetail(null)}
        title={incidentDetail?.incident.title || ''}
        subtitle={
          incidentDetail
            ? `${incidentDetail.incident.incidentCode} · ${incidentDetail.incident.areaId?.name} · ${incidentDetail.incident.categoryId?.name}`
            : ''
        }
        widthClass="max-w-3xl"
      >
        {incidentDetail && (
          <>
            <div className="flex flex-wrap items-center gap-3">
              <StatusBadge type="INCIDENT" status={incidentDetail.incident.status} />
              <SeverityBadge severity={incidentDetail.incident.severity} />
              <PriorityBadge priority={incidentDetail.incident.priority} />
              <span className="text-xs text-slate-600 tabular-nums">
                Hạn SLA: {formatDateTime(incidentDetail.incident.slaDueAt)}
              </span>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-700">
              {incidentDetail.incident.description}
              <div className="text-xs text-slate-500 mt-2">
                Địa điểm: {incidentDetail.incident.locationAddress}
              </div>
            </div>

            <div>
              <h4 className="text-sm font-semibold text-slate-900 mb-2 flex items-center gap-1.5">
                <FolderGit2 className="w-4 h-4 text-slate-500" />
                Phản ánh liên kết ({incidentDetail.linkedReports?.length || 0})
              </h4>
              <div className="space-y-2">
                {incidentDetail.linkedReports?.map((lr: any) => (
                  <div
                    key={lr._id}
                    className="p-3 border border-slate-200 rounded-lg flex items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <span className="font-mono font-semibold text-slate-900">{lr.reportCode}</span>
                      <span className="mx-2 text-slate-400">·</span>
                      <span className="text-slate-800">{lr.title}</span>
                      <span className="mx-2 text-slate-400">·</span>
                      <span className="text-slate-500">{lr.reporterId?.fullName}</span>
                    </div>
                    <StatusBadge type="REPORT" status={lr.status} />
                  </div>
                ))}
              </div>
            </div>

            <div>
              <h4 className="text-sm font-semibold text-slate-900 mb-2 flex items-center gap-1.5">
                <CheckSquare className="w-4 h-4 text-slate-500" />
                Danh sách Công việc xử lý ({incidentDetail.workOrders?.length || 0})
              </h4>
              {incidentDetail.workOrders?.length === 0 ? (
                <p className="text-xs text-slate-500 italic">
                  Chưa có Work Order nào được giao cho sự cố này.
                </p>
              ) : (
                <div className="space-y-2">
                  {incidentDetail.workOrders.map((wo: any) => (
                    <div
                      key={wo._id}
                      className="p-3 border border-slate-200 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                    >
                      <div>
                        <div className="font-medium text-slate-900">
                          <span className="font-mono mr-2">{wo.workOrderCode}</span>
                          {wo.title}
                        </div>
                        <div className="text-slate-500 mt-0.5">
                          Đơn vị: {wo.executionUnitId?.name || 'Chưa phân công'} · Tiến độ:{' '}
                          <span className="font-mono">{wo.progressPercent}%</span>
                        </div>
                      </div>
                      <StatusBadge type="WORK_ORDER" status={wo.status} />
                    </div>
                  ))}
                </div>
              )}
            </div>

            {isCoordinator && incidentDetail.incident.status !== 'CLOSED' && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-4 border-t border-slate-200">
                <form
                  onSubmit={handleCreateWorkOrder}
                  className="p-4 border border-slate-200 rounded-xl space-y-3"
                >
                  <div className="text-sm font-semibold text-slate-900">
                    Tạo & Giao Work Order mới
                  </div>
                  <input
                    type="text"
                    required
                    value={woTitle}
                    onChange={(e) => setWoTitle(e.target.value)}
                    placeholder="Tên công việc..."
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                  <textarea
                    rows={2}
                    required
                    value={woDesc}
                    onChange={(e) => setWoDesc(e.target.value)}
                    placeholder="Mô tả phạm vi thi công..."
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={woUnitId}
                      onChange={(e) => setWoUnitId(e.target.value)}
                      className="px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                    >
                      {options.executionUnits.map((u) => (
                        <option key={u._id} value={u._id}>
                          {u.name}
                        </option>
                      ))}
                    </select>
                    <select
                      value={woPriority}
                      onChange={(e) => setWoPriority(e.target.value as PriorityLevel)}
                      className="px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                    >
                      {Object.entries(PRIORITY_LABELS).map(([k, v]) => (
                        <option key={k} value={k}>
                          Ưu tiên: {v}
                        </option>
                      ))}
                    </select>
                  </div>
                  <input
                    type="text"
                    value={woInstructions}
                    onChange={(e) => setWoInstructions(e.target.value)}
                    placeholder="Lưu ý kỹ thuật..."
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-2 text-xs font-medium bg-blue-700 hover:bg-blue-800 text-white rounded-lg"
                  >
                    Tạo & Giao công việc
                  </button>
                </form>

                <div className="p-4 border border-slate-200 rounded-xl space-y-3 flex flex-col justify-between">
                  <div className="space-y-2">
                    <div className="text-sm font-semibold text-slate-900">
                      Đóng hồ sơ Sự cố
                    </div>
                    <p className="text-xs text-slate-500">
                      Chỉ được phép đóng khi 100% Work Order bắt buộc đều đã đạt{' '}
                      <strong>APPROVED</strong>.
                    </p>
                    <textarea
                      rows={2}
                      value={closureNote}
                      onChange={(e) => setClosureNote(e.target.value)}
                      placeholder="Ghi chú kết luận đóng hồ sơ..."
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleCloseIncident}
                    className="w-full py-2 text-xs font-medium bg-slate-900 hover:bg-slate-800 text-white rounded-lg"
                  >
                    Đóng hồ sơ Sự cố
                  </button>
                </div>
              </div>
            )}

            {isCoordinator && incidentDetail.incident.status === 'CLOSED' && (
              <div className="p-4 border border-slate-200 rounded-xl flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
                <input
                  type="text"
                  value={reopenReason}
                  onChange={(e) => setReopenReason(e.target.value)}
                  placeholder="Nhập lý do nếu cần mở lại sự cố..."
                  className="flex-1 px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleReopenIncident}
                  className="px-4 py-2 text-xs font-medium bg-amber-600 hover:bg-amber-700 text-white rounded-lg whitespace-nowrap"
                >
                  Mở lại Sự cố
                </button>
              </div>
            )}
          </>
        )}
      </SlideOverDrawer>
    </div>
  );
}
