import React, { useEffect, useState } from 'react';
import { BarChart3, CheckCircle2, Clock, FileText, Filter, Layers } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { formatDateTime, StatusBadge } from './StatusBadge';
import { KpiSparkCard } from './UiPrimitives';

interface MasterOptions {
  categories: Array<{ _id: string; name: string }>;
  areas: Array<{ _id: string; name: string }>;
}

export function ManagerWorkspace({ options }: { options: MasterOptions }) {
  const [data, setData] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [areaId, setAreaId] = useState('');
  const [categoryId, setCategoryId] = useState('');

  async function loadSummary() {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (from) params.set('from', from);
      if (to) params.set('to', to);
      if (areaId) params.set('areaId', areaId);
      if (categoryId) params.set('categoryId', categoryId);

      const res = await apiFetch<any>(`/api/dashboard/summary?${params.toString()}`);
      setData(res);
    } catch (err: any) {
      setError(err?.message || 'Không thể tải báo cáo thống kê.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadSummary();
  }, []);

  const verifiedReportsCount = data
    ? (data.reportsByStatus?.VERIFIED || 0) +
      (data.reportsByStatus?.LINKED_TO_INCIDENT || 0) +
      (data.reportsByStatus?.CLOSED || 0)
    : 0;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900">
          Dashboard Điều hành & Thống kê Hạ tầng
        </h2>
      </div>

      {/* Filter Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          loadSummary();
        }}
        className="bg-white border border-slate-200/90 rounded-xl p-4 shadow-xs grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end"
      >
        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">Từ ngày</label>
          <input
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">Đến ngày</label>
          <input
            type="date"
            value={to}
            onChange={(e) => setTo(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">Khu vực</label>
          <select
            value={areaId}
            onChange={(e) => setAreaId(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
          >
            <option value="">Tất cả khu vực</option>
            {options.areas.map((a) => (
              <option key={a._id} value={a._id}>
                {a.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">Loại hạ tầng</label>
          <select
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
          >
            <option value="">Tất cả loại hạ tầng</option>
            {options.categories.map((c) => (
              <option key={c._id} value={c._id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        <div className="flex gap-2">
          <button
            type="submit"
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-blue-700 hover:bg-blue-800 text-white text-sm font-medium rounded-lg whitespace-nowrap"
          >
            <Filter className="w-4 h-4" />
            Lọc số liệu
          </button>
          <button
            type="button"
            onClick={() => {
              setFrom('');
              setTo('');
              setAreaId('');
              setCategoryId('');
              setTimeout(() => loadSummary(), 0);
            }}
            className="px-3 py-2 border border-slate-200 hover:bg-slate-50 text-slate-700 text-sm rounded-lg"
          >
            Đặt lại
          </button>
        </div>
      </form>

      {error && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800">
          {error}
        </div>
      )}

      {loading || !data ? (
        <div className="bg-white border border-slate-200/90 rounded-xl shadow-xs p-12 text-center text-sm text-slate-500">
          Đang tổng hợp số liệu từ MongoDB...
        </div>
      ) : (
        <>
          {/* 4 KPI Sparkline Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <KpiSparkCard
              label="Tổng Phản ánh (Report)"
              value={data.kpis.totalReports}
              sublabel={`Đã xác minh/gắn sự cố: ${verifiedReportsCount}`}
              icon={<FileText className="w-4 h-4" />}
              accentClass="text-blue-700 bg-blue-50 border-blue-200"
              strokeColor="#2563EB"
              sparkPoints={[3, 4, 5, 4, 6, 7, Math.max(data.kpis.totalReports, 1)]}
            />
            <KpiSparkCard
              label="Hồ sơ Sự cố (Incident)"
              value={data.kpis.totalIncidents}
              sublabel={`Đang mở: ${data.kpis.activeIncidents} · Đã đóng: ${data.kpis.closedIncidents}`}
              icon={<Layers className="w-4 h-4" />}
              accentClass="text-amber-700 bg-amber-50 border-amber-200"
              strokeColor="#D97706"
              sparkPoints={[1, 2, 2, 3, 2, 4, Math.max(data.kpis.totalIncidents, 1)]}
            />
            <KpiSparkCard
              label="Tỷ lệ đúng hạn SLA"
              value={`${data.kpis.slaComplianceRate}%`}
              sublabel={`Công việc quá hạn: ${data.kpis.overdueWorkOrdersCount}`}
              icon={<Clock className="w-4 h-4" />}
              accentClass={
                data.kpis.overdueWorkOrdersCount > 0
                  ? 'text-rose-700 bg-rose-50 border-rose-200'
                  : 'text-cyan-700 bg-cyan-50 border-cyan-200'
              }
              strokeColor={data.kpis.overdueWorkOrdersCount > 0 ? '#E11D48' : '#0284C7'}
              sparkPoints={[78, 82, 80, 85, 88, 86, Math.max(data.kpis.slaComplianceRate, 1)]}
            />
            <KpiSparkCard
              label="Tỷ lệ Nghiệm thu đạt"
              value={`${data.kpis.inspectionPassRate}%`}
              sublabel={`Tổng lượt kiểm tra: ${data.kpis.totalInspections}`}
              icon={<CheckCircle2 className="w-4 h-4" />}
              accentClass="text-emerald-700 bg-emerald-50 border-emerald-200"
              strokeColor="#059669"
              sparkPoints={[70, 76, 84, 82, 90, 92, Math.max(data.kpis.inspectionPassRate, 1)]}
            />
          </div>

          {/* Unit Performance Table */}
          <div className="bg-white border border-slate-200/90 rounded-xl shadow-xs overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-blue-700" />
              <h3 className="text-sm font-bold text-slate-900">Hiệu suất các Đơn vị Xử lý</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4">Mã ĐV</th>
                    <th className="py-3 px-4">Tên Đơn vị xử lý</th>
                    <th className="py-3 px-4 text-right">Tổng việc được giao</th>
                    <th className="py-3 px-4 text-right">Đang xử lý</th>
                    <th className="py-3 px-4 text-right">Đã nghiệm thu đạt</th>
                    <th className="py-3 px-4 text-right">Phải làm lại</th>
                    <th className="py-3 px-4 text-right">Quá hạn SLA</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-sm">
                  {data.unitPerformance.map((u: any) => (
                    <tr key={u.unitId} className="hover:bg-slate-50">
                      <td className="py-3 px-4 font-mono text-xs text-slate-700">{u.code}</td>
                      <td className="py-3 px-4 font-medium text-slate-900">{u.name}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">
                        {u.totalAssigned}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-blue-700">
                        {u.activeCount}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-emerald-700 font-semibold">
                        {u.approvedCount}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-amber-700">
                        {u.reworkCount}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-red-700 font-semibold">
                        {u.overdueCount}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Area & Category Breakdown */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white border border-slate-200/90 rounded-xl shadow-xs p-5 space-y-3">
              <h3 className="text-sm font-bold text-slate-900">Sự cố theo Khu vực</h3>
              <div className="space-y-3">
                {data.areaBreakdown.map((a: any) => {
                  const pct =
                    data.kpis.totalIncidents > 0
                      ? Math.round((a.total / data.kpis.totalIncidents) * 100)
                      : 0;
                  return (
                    <div key={a.areaId} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="font-medium text-slate-800">{a.name}</span>
                        <span className="font-mono tabular-nums text-slate-600">
                          {a.total} sự cố ({a.closed} đã đóng)
                        </span>
                      </div>
                      <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-blue-700 rounded-full"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="bg-white border border-slate-200/90 rounded-xl shadow-xs p-5 space-y-3">
              <h3 className="text-sm font-bold text-slate-900">Sự cố theo Loại hạ tầng</h3>
              <div className="space-y-3">
                {data.categoryBreakdown.map((c: any) => {
                  const pct =
                    data.kpis.totalIncidents > 0
                      ? Math.round((c.total / data.kpis.totalIncidents) * 100)
                      : 0;
                  return (
                    <div key={c.categoryId} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="font-medium text-slate-800">{c.name}</span>
                        <span className="font-mono tabular-nums text-slate-600">
                          {c.total} sự cố ({c.closed} đã đóng)
                        </span>
                      </div>
                      <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-slate-800 rounded-full"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Overdue WorkOrders Alert Table */}
          <div className="bg-white border border-slate-200/90 rounded-xl shadow-xs overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                Công việc Quá hạn SLA cần đôn đốc ({data.overdueWorkOrders.length})
              </h3>
            </div>
            {data.overdueWorkOrders.length === 0 ? (
              <div className="p-6 text-sm text-slate-500 text-center">
                Không có công việc nào đang quá hạn SLA trong phạm vi bộ lọc.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-600">
                      <th className="py-3 px-4">Mã CV</th>
                      <th className="py-3 px-4">Công việc</th>
                      <th className="py-3 px-4">Đơn vị phụ trách</th>
                      <th className="py-3 px-4">Hạn SLA</th>
                      <th className="py-3 px-4">Trạng thái</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-sm">
                    {data.overdueWorkOrders.map((wo: any) => (
                      <tr key={wo._id} className="hover:bg-slate-50">
                        <td className="py-3 px-4 font-mono text-xs font-semibold text-red-700">
                          {wo.workOrderCode}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-medium text-slate-900">{wo.title}</div>
                          <div className="text-xs text-slate-500">Sự cố: {wo.incidentCode}</div>
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-700">
                          {wo.executionUnitName}
                        </td>
                        <td className="py-3 px-4 text-xs font-mono text-red-700 tabular-nums">
                          {formatDateTime(wo.slaDueAt)}
                        </td>
                        <td className="py-3 px-4">
                          <StatusBadge type="WORK_ORDER" status={wo.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
