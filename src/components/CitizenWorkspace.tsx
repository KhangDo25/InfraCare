import React, { useEffect, useState } from 'react';
import { CheckCircle2, Clock, FilePlus2, FileText, Map, Search, Table2, Upload, X } from 'lucide-react';
import { REPORT_STATUS_LABELS, type ReportStatus } from '../../shared/constants';
import { apiFetch, uploadImages, type UploadedFileMeta } from '../lib/api';
import { HotspotMapView, type MapPinItem } from './DarkCityMap';
import { formatDateTime, StatusBadge } from './StatusBadge';
import { KpiSparkCard, SlideOverDrawer } from './UiPrimitives';

interface MasterOptions {
  categories: Array<{ _id: string; name: string; code: string }>;
  areas: Array<{ _id: string; name: string; district: string }>;
}

export function CitizenWorkspace({ options }: { options: MasterOptions }) {
  const [reports, setReports] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [viewMode, setViewMode] = useState<'TABLE' | 'MAP'>('TABLE');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  // Create modal
  const [showCreate, setShowCreate] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [areaId, setAreaId] = useState('');
  const [locationAddress, setLocationAddress] = useState('');
  const [uploadedFiles, setUploadedFiles] = useState<UploadedFileMeta[]>([]);
  const [submitting, setSubmitting] = useState(false);

  // Slide-over Detail & Supplement
  const [selectedReport, setSelectedReport] = useState<any | null>(null);
  const [supplementText, setSupplementText] = useState('');
  const [supplementAddress, setSupplementAddress] = useState('');
  const [supplementFiles, setSupplementFiles] = useState<UploadedFileMeta[]>([]);

  async function loadReports() {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: '10',
      });
      if (search.trim()) params.set('search', search.trim());
      if (statusFilter) params.set('status', statusFilter);

      const res = await apiFetch<{ reports: any[]; pagination: any }>(
        `/api/reports?${params.toString()}`
      );
      setReports(res.reports || []);
      setTotalPages(res.pagination?.totalPages || 1);
      setTotal(res.pagination?.total || 0);
    } catch (err: any) {
      setError(err?.message || 'Không thể tải danh sách phản ánh.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadReports();
  }, [page, statusFilter]);

  useEffect(() => {
    if (!categoryId && options.categories.length > 0) {
      setCategoryId(options.categories[0]._id);
    }
    if (!areaId && options.areas.length > 0) {
      setAreaId(options.areas[0]._id);
    }
  }, [options]);

  async function handleFileSelect(
    e: React.ChangeEvent<HTMLInputElement>,
    target: 'create' | 'supplement'
  ) {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    try {
      const uploaded = await uploadImages(files);
      if (target === 'create') {
        setUploadedFiles((prev) => [...prev, ...uploaded].slice(0, 5));
      } else {
        setSupplementFiles((prev) => [...prev, ...uploaded].slice(0, 5));
      }
    } catch (err: any) {
      setError(err?.message || 'Tải ảnh lên thất bại.');
    } finally {
      e.target.value = '';
    }
  }

  async function handleCreateSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      await apiFetch('/api/reports', {
        method: 'POST',
        body: JSON.stringify({
          title,
          description,
          categoryId,
          areaId,
          locationAddress,
          attachments: uploadedFiles,
        }),
      });
      setShowCreate(false);
      setTitle('');
      setDescription('');
      setLocationAddress('');
      setUploadedFiles([]);
      setPage(1);
      await loadReports();
    } catch (err: any) {
      setError(err?.message || 'Không thể gửi phản ánh.');
    } finally {
      setSubmitting(false);
    }
  }

  async function openDetail(id: string) {
    try {
      const res = await apiFetch<{ report: any }>(`/api/reports/${id}`);
      setSelectedReport(res.report);
      setSupplementText('');
      setSupplementAddress(res.report.locationAddress || '');
      setSupplementFiles([]);
    } catch (err: any) {
      setError(err?.message || 'Không thể mở chi tiết phản ánh.');
    }
  }

  async function handleSupplementSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedReport) return;
    setSubmitting(true);
    setError('');
    try {
      await apiFetch(`/api/reports/${selectedReport._id}/supplement`, {
        method: 'PATCH',
        body: JSON.stringify({
          supplementText,
          locationAddress: supplementAddress,
          attachments: supplementFiles,
        }),
      });
      setSelectedReport(null);
      await loadReports();
    } catch (err: any) {
      setError(err?.message || 'Không thể bổ sung thông tin.');
    } finally {
      setSubmitting(false);
    }
  }

  const needInfoCount = reports.filter((r) => r.status === 'NEED_MORE_INFO').length;
  const completedCount = reports.filter((r) =>
    ['VERIFIED', 'LINKED_TO_INCIDENT', 'CLOSED'].includes(r.status)
  ).length;

  const mapItems: MapPinItem[] = reports.map((r) => ({
    id: r._id,
    code: r.reportCode,
    title: r.title,
    subtitle: `${r.locationAddress} · ${r.categoryId?.name || ''}`,
    areaName: r.areaId?.name,
    statusLabel: REPORT_STATUS_LABELS[r.status as ReportStatus] || r.status,
    tone:
      r.status === 'REJECTED' || r.status === 'NEED_MORE_INFO'
        ? 'danger'
        : ['VERIFIED', 'LINKED_TO_INCIDENT', 'CLOSED'].includes(r.status)
        ? 'emerald'
        : 'amber',
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <h2 className="text-xl font-bold text-slate-900">Phản ánh hạ tầng của tôi</h2>
        <button
          type="button"
          onClick={() => setShowCreate(true)}
          className="inline-flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-700 hover:to-blue-800 text-white text-sm font-medium rounded-lg shadow-sm whitespace-nowrap shrink-0 transition-all"
        >
          <FilePlus2 className="w-4 h-4" />
          Gửi phản ánh mới
        </button>
      </div>

      {/* KPI Sparkline Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <KpiSparkCard
          label="Tổng phản ánh đã gửi"
          value={total}
          sublabel="Dữ liệu đồng bộ MongoDB"
          icon={<FileText className="w-4 h-4" />}
          accentClass="text-blue-700 bg-blue-50 border-blue-200"
          strokeColor="#2563EB"
          sparkPoints={[2, 3, 4, 4, 5, 6, Math.max(total, 1)]}
        />
        <KpiSparkCard
          label="Cần bổ sung thông tin"
          value={needInfoCount}
          sublabel="Đang chờ phản hồi của bạn"
          icon={<Clock className="w-4 h-4" />}
          accentClass="text-amber-700 bg-amber-50 border-amber-200"
          strokeColor="#D97706"
          sparkPoints={[1, 2, 1, 1, 2, 1, needInfoCount]}
        />
        <KpiSparkCard
          label="Đã xác minh / Gắn sự cố"
          value={completedCount}
          sublabel="Đang được cơ quan xử lý"
          icon={<CheckCircle2 className="w-4 h-4" />}
          accentClass="text-emerald-700 bg-emerald-50 border-emerald-200"
          strokeColor="#059669"
          sparkPoints={[1, 2, 2, 3, 4, 4, Math.max(completedCount, 1)]}
        />
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800">
          {error}
        </div>
      )}

      {/* Search, Filter & View Switcher */}
      <div className="bg-white border border-slate-200/90 rounded-xl p-3.5 shadow-xs flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setPage(1);
            loadReports();
          }}
          className="flex items-center gap-2 flex-1 max-w-md"
        >
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm theo mã phản ánh, tiêu đề, địa chỉ..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
          <button
            type="submit"
            className="px-3 py-2 text-sm font-medium bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg whitespace-nowrap"
          >
            Tìm
          </button>
        </form>

        <div className="flex flex-wrap items-center gap-3">
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white text-slate-700"
          >
            <option value="">Tất cả trạng thái</option>
            <option value="SUBMITTED">Đã gửi phản ánh</option>
            <option value="UNDER_REVIEW">Đang kiểm tra</option>
            <option value="NEED_MORE_INFO">Cần bổ sung thông tin</option>
            <option value="VERIFIED">Đã xác minh hợp lệ</option>
            <option value="LINKED_TO_INCIDENT">Đã gắn sự cố</option>
            <option value="REJECTED">Từ chối</option>
            <option value="CLOSED">Đã đóng</option>
          </select>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setViewMode('TABLE')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                viewMode === 'TABLE'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Table2 className="w-3.5 h-3.5" />
              Dạng Bảng
            </button>
            <button
              type="button"
              onClick={() => setViewMode('MAP')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                viewMode === 'MAP'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Map className="w-3.5 h-3.5" />
              Bản đồ điểm nóng
            </button>
          </div>
        </div>
      </div>

      {viewMode === 'MAP' ? (
        <HotspotMapView items={mapItems} onSelectItem={openDetail} />
      ) : (
        <div className="bg-white border border-slate-200/90 rounded-xl shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Mã PA</th>
                  <th className="py-3 px-4">Tiêu đề & Vị trí</th>
                  <th className="py-3 px-4">Loại hạ tầng</th>
                  <th className="py-3 px-4">Trạng thái</th>
                  <th className="py-3 px-4">Sự cố liên kết</th>
                  <th className="py-3 px-4">Ngày gửi</th>
                  <th className="py-3 px-4 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {loading ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-slate-500">
                      Đang tải danh sách phản ánh...
                    </td>
                  </tr>
                ) : reports.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-slate-500">
                      Chưa có phản ánh nào phù hợp bộ lọc.
                    </td>
                  </tr>
                ) : (
                  reports.map((r) => (
                    <tr
                      key={r._id}
                      onClick={() => openDetail(r._id)}
                      className="hover:bg-slate-50 cursor-pointer transition-colors"
                    >
                      <td className="py-3 px-4 font-mono text-xs font-semibold text-slate-900 whitespace-nowrap">
                        {r.reportCode}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-900">{r.title}</div>
                        <div className="text-xs text-slate-500">
                          {r.locationAddress} · {r.areaId?.name || '—'}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-slate-700">{r.categoryId?.name || '—'}</td>
                      <td className="py-3 px-4">
                        <StatusBadge type="REPORT" status={r.status} />
                      </td>
                      <td className="py-3 px-4">
                        {r.incidentId ? (
                          <div className="space-y-1">
                            <span className="font-mono text-xs text-slate-700 block">
                              {r.incidentId.incidentCode}
                            </span>
                            <StatusBadge type="INCIDENT" status={r.incidentId.status} />
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">Chưa lập sự cố</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 tabular-nums whitespace-nowrap">
                        {formatDateTime(r.createdAt)}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openDetail(r._id);
                          }}
                          className="px-3 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-50 border border-blue-200 rounded-md whitespace-nowrap"
                        >
                          {r.status === 'NEED_MORE_INFO' ? 'Bổ sung' : 'Chi tiết'}
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="px-4 py-3 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
            <span className="tabular-nums">
              Trang {page} / {totalPages}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="px-3 py-1.5 border border-slate-200 rounded hover:bg-slate-50 disabled:opacity-40"
              >
                Trước
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="px-3 py-1.5 border border-slate-200 rounded hover:bg-slate-50 disabled:opacity-40"
              >
                Sau
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create Report Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 max-w-xl w-full max-h-[90vh] overflow-y-auto p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-4 border-b border-slate-200 mb-4">
              <h3 className="text-lg font-bold text-slate-900">Gửi phản ánh sự cố hạ tầng</h3>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Tiêu đề phản ánh
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ví dụ: Hố ga mất nắp trước cổng trường..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Loại hạ tầng
                  </label>
                  <select
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    {options.categories.map((c) => (
                      <option key={c._id} value={c._id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Khu vực
                  </label>
                  <select
                    value={areaId}
                    onChange={(e) => setAreaId(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    {options.areas.map((a) => (
                      <option key={a._id} value={a._id}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Địa chỉ / Vị trí cụ thể
                </label>
                <input
                  type="text"
                  required
                  value={locationAddress}
                  onChange={(e) => setLocationAddress(e.target.value)}
                  placeholder="Số nhà, tên đường, nút giao..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Mô tả hiện trạng chi tiết
                </label>
                <textarea
                  required
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Mô tả mức độ hư hỏng, thời điểm phát hiện..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Hình ảnh hiện trường (tối đa 5 ảnh)
                </label>
                <label className="inline-flex items-center gap-2 px-3 py-2 border border-slate-300 rounded-lg text-sm text-slate-700 hover:bg-slate-50 cursor-pointer">
                  <Upload className="w-4 h-4" />
                  Chọn ảnh tải lên
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    multiple
                    onChange={(e) => handleFileSelect(e, 'create')}
                    className="hidden"
                  />
                </label>
                {uploadedFiles.length > 0 && (
                  <div className="mt-3 grid grid-cols-3 gap-2">
                    {uploadedFiles.map((f, idx) => (
                      <div key={idx} className="relative border border-slate-200 rounded-lg overflow-hidden">
                        <img
                          src={f.url}
                          alt={f.fileName}
                          referrerPolicy="no-referrer"
                          className="w-full h-20 object-cover"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setUploadedFiles((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="absolute top-1 right-1 bg-slate-900/70 text-white rounded p-0.5"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg disabled:opacity-50"
                >
                  {submitting ? 'Đang gửi...' : 'Gửi phản ánh'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Slide-over Detail & Supplement Drawer */}
      <SlideOverDrawer
        open={Boolean(selectedReport)}
        onClose={() => setSelectedReport(null)}
        title={selectedReport?.title || ''}
        subtitle={
          selectedReport
            ? `${selectedReport.reportCode} · ${formatDateTime(selectedReport.createdAt)}`
            : ''
        }
      >
        {selectedReport && (
          <>
            <div className="flex flex-wrap items-center gap-3">
              <StatusBadge type="REPORT" status={selectedReport.status} />
              <span className="text-xs text-slate-600">
                {selectedReport.categoryId?.name} · {selectedReport.areaId?.name} ·{' '}
                {selectedReport.locationAddress}
              </span>
            </div>

            <div className="text-sm text-slate-700 leading-relaxed bg-slate-50 border border-slate-200 rounded-xl p-4">
              {selectedReport.description}
              {selectedReport.supplementText && (
                <div className="mt-3 pt-3 border-t border-slate-200">
                  <div className="text-xs font-semibold text-slate-800 mb-1">
                    Thông tin đã bổ sung:
                  </div>
                  <p className="text-sm text-slate-700 whitespace-pre-line">
                    {selectedReport.supplementText}
                  </p>
                </div>
              )}
            </div>

            {selectedReport.status === 'REJECTED' && selectedReport.rejectionReason && (
              <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-900">
                <div className="font-semibold mb-1">Lý do từ chối tiếp nhận:</div>
                {selectedReport.rejectionReason}
              </div>
            )}

            {selectedReport.incidentId && (
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="text-xs font-semibold text-slate-600">
                  Hồ sơ sự cố đang xử lý
                </div>
                <div className="flex items-center justify-between gap-2">
                  <div className="text-sm font-medium text-slate-900">
                    {selectedReport.incidentId.incidentCode} — {selectedReport.incidentId.title}
                  </div>
                  <StatusBadge type="INCIDENT" status={selectedReport.incidentId.status} />
                </div>
              </div>
            )}

            {selectedReport.attachments?.length > 0 && (
              <div>
                <div className="text-xs font-semibold text-slate-700 mb-2">
                  Hình ảnh đính kèm ({selectedReport.attachments.length})
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {selectedReport.attachments.map((att: any) => (
                    <a
                      key={att._id}
                      href={att.url}
                      target="_blank"
                      rel="noreferrer"
                      className="block border border-slate-200 rounded-lg overflow-hidden"
                    >
                      <img
                        src={att.url}
                        alt={att.fileName}
                        referrerPolicy="no-referrer"
                        className="w-full h-28 object-cover"
                      />
                    </a>
                  ))}
                </div>
              </div>
            )}

            {selectedReport.status === 'NEED_MORE_INFO' && (
              <form
                onSubmit={handleSupplementSubmit}
                className="p-4 rounded-xl bg-amber-50 border border-amber-200 space-y-3"
              >
                <div className="text-sm font-semibold text-amber-900">
                  Yêu cầu bổ sung từ Nhân viên tiếp nhận:
                </div>
                <p className="text-sm text-amber-800">{selectedReport.needMoreInfoNote}</p>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Cập nhật địa chỉ (nếu cần)
                  </label>
                  <input
                    type="text"
                    value={supplementAddress}
                    onChange={(e) => setSupplementAddress(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Nội dung bổ sung
                  </label>
                  <textarea
                    required
                    rows={3}
                    value={supplementText}
                    onChange={(e) => setSupplementText(e.target.value)}
                    placeholder="Nhập thêm chi tiết vị trí, mốc nhận biết..."
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                  />
                </div>

                <div className="flex items-center justify-between gap-3">
                  <label className="inline-flex items-center gap-2 px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-medium text-slate-700 cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    Thêm ảnh ({supplementFiles.length})
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      multiple
                      onChange={(e) => handleFileSelect(e, 'supplement')}
                      className="hidden"
                    />
                  </label>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-4 py-2 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg disabled:opacity-50"
                  >
                    {submitting ? 'Đang gửi...' : 'Gửi bổ sung thông tin'}
                  </button>
                </div>
              </form>
            )}
          </>
        )}
      </SlideOverDrawer>
    </div>
  );
}
