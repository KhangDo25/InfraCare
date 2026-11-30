import React, { useEffect, useState } from 'react';
import { Activity, Database, Lock, Shield, Unlock, UserPlus, Users } from 'lucide-react';
import { ROLE_CODES, ROLE_LABELS, type RoleCode } from '../../shared/constants';
import { apiFetch } from '../lib/api';
import { formatDateTime } from './StatusBadge';
import { KpiSparkCard } from './UiPrimitives';

export function AdminWorkspace({ onOptionsChanged }: { onOptionsChanged: () => void }) {
  const [tab, setTab] = useState<'USERS' | 'ROLES' | 'CATALOG' | 'AUDIT'>('USERS');
  const [overview, setOverview] = useState<any | null>(null);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [auditPage, setAuditPage] = useState(1);
  const [auditTotalPages, setAuditTotalPages] = useState(1);
  const [auditTotal, setAuditTotal] = useState(0);
  const [auditEntityFilter, setAuditEntityFilter] = useState('');
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // New user form
  const [uName, setUName] = useState('');
  const [uEmail, setUEmail] = useState('');
  const [uPhone, setUPhone] = useState('');
  const [uPassword, setUPassword] = useState('');
  const [uRole, setURole] = useState<RoleCode>('RECEPTION_STAFF');
  const [uUnitId, setUUnitId] = useState('');

  // New catalog forms
  const [catCode, setCatCode] = useState('');
  const [catName, setCatName] = useState('');
  const [catSla, setCatSla] = useState(24);
  const [areaCode, setAreaCode] = useState('');
  const [areaName, setAreaName] = useState('');
  const [areaDistrict, setAreaDistrict] = useState('');
  const [unitCode, setUnitCode] = useState('');
  const [unitName, setUnitName] = useState('');
  const [unitPhone, setUnitPhone] = useState('');

  async function loadOverview() {
    setError('');
    try {
      const res = await apiFetch<any>('/api/master/admin/overview');
      setOverview(res);
      if (!uUnitId && res.executionUnits?.length > 0) {
        setUUnitId(res.executionUnits[0]._id);
      }
    } catch (err: any) {
      setError(err?.message || 'Không thể tải dữ liệu quản trị.');
    }
  }

  async function loadAuditLogs() {
    try {
      const params = new URLSearchParams({ page: String(auditPage), limit: '15' });
      if (auditEntityFilter) params.set('entityType', auditEntityFilter);
      const res = await apiFetch<{ logs: any[]; pagination: any }>(
        `/api/master/admin/audit-logs?${params.toString()}`
      );
      setAuditLogs(res.logs || []);
      setAuditTotalPages(res.pagination?.totalPages || 1);
      setAuditTotal(res.pagination?.total || 0);
    } catch (err: any) {
      setError(err?.message || 'Không thể tải AuditLog.');
    }
  }

  useEffect(() => {
    loadOverview();
    loadAuditLogs();
  }, []);

  useEffect(() => {
    if (tab === 'AUDIT') {
      loadAuditLogs();
    }
  }, [tab, auditPage, auditEntityFilter]);

  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    try {
      await apiFetch('/api/master/admin/users', {
        method: 'POST',
        body: JSON.stringify({
          fullName: uName,
          email: uEmail,
          phone: uPhone,
          password: uPassword,
          roleCode: uRole,
          executionUnitId: uRole === 'EXECUTION_UNIT' ? uUnitId : null,
        }),
      });
      setUName('');
      setUEmail('');
      setUPhone('');
      setUPassword('');
      setSuccessMsg('Đã tạo tài khoản người dùng mới.');
      await loadOverview();
    } catch (err: any) {
      setError(err?.message || 'Không thể tạo tài khoản.');
    }
  }

  async function handleToggleUserActive(user: any) {
    setError('');
    try {
      await apiFetch(`/api/master/admin/users/${user._id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !user.isActive }),
      });
      setSuccessMsg(
        user.isActive ? `Đã khóa tài khoản ${user.email}` : `Đã mở khóa ${user.email}`
      );
      await loadOverview();
    } catch (err: any) {
      setError(err?.message || 'Không thể thay đổi trạng thái tài khoản.');
    }
  }

  async function handleCreateCategory(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    try {
      await apiFetch('/api/master/admin/categories', {
        method: 'POST',
        body: JSON.stringify({ code: catCode, name: catName, defaultSlaHours: catSla }),
      });
      setCatCode('');
      setCatName('');
      setSuccessMsg('Đã thêm loại hạ tầng mới.');
      await loadOverview();
      onOptionsChanged();
    } catch (err: any) {
      setError(err?.message || 'Không thể tạo loại hạ tầng.');
    }
  }

  async function handleCreateArea(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    try {
      await apiFetch('/api/master/admin/areas', {
        method: 'POST',
        body: JSON.stringify({ code: areaCode, name: areaName, district: areaDistrict }),
      });
      setAreaCode('');
      setAreaName('');
      setAreaDistrict('');
      setSuccessMsg('Đã thêm khu vực mới.');
      await loadOverview();
      onOptionsChanged();
    } catch (err: any) {
      setError(err?.message || 'Không thể tạo khu vực.');
    }
  }

  async function handleCreateUnit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    try {
      await apiFetch('/api/master/admin/execution-units', {
        method: 'POST',
        body: JSON.stringify({ code: unitCode, name: unitName, contactPhone: unitPhone }),
      });
      setUnitCode('');
      setUnitName('');
      setUnitPhone('');
      setSuccessMsg('Đã thêm đơn vị xử lý mới.');
      await loadOverview();
      onOptionsChanged();
    } catch (err: any) {
      setError(err?.message || 'Không thể tạo đơn vị xử lý.');
    }
  }

  const activeUsersCount = overview
    ? overview.users.filter((u: any) => u.isActive).length
    : 0;
  const catalogTotalCount = overview
    ? overview.categories.length + overview.areas.length + overview.executionUnits.length
    : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <h2 className="text-xl font-bold text-slate-900">Quản trị Hệ thống & Phân quyền</h2>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg self-start">
          {[
            ['USERS', 'Tài khoản'],
            ['ROLES', 'Vai trò & Quyền'],
            ['CATALOG', 'Danh mục nền'],
            ['AUDIT', 'Nhật ký AuditLog'],
          ].map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key as any)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                tab === key
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* KPI Sparkline Strip */}
      {overview && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <KpiSparkCard
            label="Tài khoản người dùng"
            value={overview.users.length}
            sublabel={`${activeUsersCount} tài khoản đang hoạt động`}
            icon={<Users className="w-4 h-4" />}
            accentClass="text-blue-700 bg-blue-50 border-blue-200"
            strokeColor="#2563EB"
            sparkPoints={[4, 5, 5, 6, 6, 7, Math.max(overview.users.length, 1)]}
          />
          <KpiSparkCard
            label="Vai trò RBAC"
            value={overview.roles.length}
            sublabel="Phân quyền tác nhân tách biệt"
            icon={<Shield className="w-4 h-4" />}
            accentClass="text-indigo-700 bg-indigo-50 border-indigo-200"
            strokeColor="#4F46E5"
            sparkPoints={[7, 7, 7, 7, 7, 7, overview.roles.length]}
          />
          <KpiSparkCard
            label="Danh mục nền tảng"
            value={catalogTotalCount}
            sublabel={`${overview.categories.length} loại · ${overview.areas.length} khu vực · ${overview.executionUnits.length} đơn vị`}
            icon={<Database className="w-4 h-4" />}
            accentClass="text-cyan-700 bg-cyan-50 border-cyan-200"
            strokeColor="#0284C7"
            sparkPoints={[6, 8, 9, 10, 11, 11, Math.max(catalogTotalCount, 1)]}
          />
          <KpiSparkCard
            label="Bản ghi AuditLog"
            value={auditTotal}
            sublabel="Truy vết thao tác bất biến"
            icon={<Activity className="w-4 h-4" />}
            accentClass="text-emerald-700 bg-emerald-50 border-emerald-200"
            strokeColor="#059669"
            sparkPoints={[5, 8, 12, 16, 20, 24, Math.max(auditTotal, 1)]}
          />
        </div>
      )}

      {error && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800">
          {error}
        </div>
      )}
      {successMsg && (
        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-800">
          {successMsg}
        </div>
      )}

      {!overview ? (
        <div className="p-10 text-center text-sm text-slate-500 bg-white border border-slate-200/90 rounded-xl shadow-xs">
          Đang tải dữ liệu quản trị...
        </div>
      ) : (
        <>
          {/* TAB 1: USERS */}
          {tab === 'USERS' && (
            <div className="space-y-6">
              <form
                onSubmit={handleCreateUser}
                className="bg-white border border-slate-200/90 rounded-xl shadow-xs p-5 space-y-4"
              >
                <div className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <UserPlus className="w-4 h-4 text-blue-700" />
                  Tạo tài khoản nhân sự / đơn vị mới
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  <input
                    type="text"
                    required
                    value={uName}
                    onChange={(e) => setUName(e.target.value)}
                    placeholder="Họ và tên"
                    className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                  <input
                    type="email"
                    required
                    value={uEmail}
                    onChange={(e) => setUEmail(e.target.value)}
                    placeholder="Email đăng nhập"
                    className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                  <input
                    type="text"
                    value={uPhone}
                    onChange={(e) => setUPhone(e.target.value)}
                    placeholder="Số điện thoại"
                    className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={uPassword}
                    onChange={(e) => setUPassword(e.target.value)}
                    placeholder="Mật khẩu (>= 6 ký tự)"
                    className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                  <select
                    value={uRole}
                    onChange={(e) => setURole(e.target.value as RoleCode)}
                    className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    {ROLE_CODES.map((rc) => (
                      <option key={rc} value={rc}>
                        {ROLE_LABELS[rc]} ({rc})
                      </option>
                    ))}
                  </select>
                  {uRole === 'EXECUTION_UNIT' && (
                    <select
                      value={uUnitId}
                      onChange={(e) => setUUnitId(e.target.value)}
                      className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                    >
                      {overview.executionUnits.map((unit: any) => (
                        <option key={unit._id} value={unit._id}>
                          {unit.name}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    className="px-4 py-2 text-sm font-medium bg-blue-700 hover:bg-blue-800 text-white rounded-lg"
                  >
                    Tạo tài khoản
                  </button>
                </div>
              </form>

              <div className="bg-white border border-slate-200/90 rounded-xl shadow-xs overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-600">
                        <th className="py-3 px-4">Họ tên & Email</th>
                        <th className="py-3 px-4">Vai trò</th>
                        <th className="py-3 px-4">Đơn vị trực thuộc</th>
                        <th className="py-3 px-4">Trạng thái</th>
                        <th className="py-3 px-4 text-right">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 text-sm">
                      {overview.users.map((u: any) => (
                        <tr key={u._id} className="hover:bg-slate-50">
                          <td className="py-3 px-4">
                            <div className="font-medium text-slate-900">{u.fullName}</div>
                            <div className="text-xs text-slate-500 font-mono">{u.email}</div>
                          </td>
                          <td className="py-3 px-4 text-xs font-medium text-slate-800">
                            {ROLE_LABELS[u.roleCode as RoleCode] || u.roleCode}
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-600">
                            {u.executionUnitId?.name || '—'}
                          </td>
                          <td className="py-3 px-4">
                            <span
                              className={`inline-flex px-2 py-0.5 rounded border text-xs font-medium ${
                                u.isActive
                                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                  : 'bg-red-50 text-red-800 border-red-200'
                              }`}
                            >
                              {u.isActive ? 'Đang hoạt động' : 'Đã khóa'}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right">
                            <button
                              type="button"
                              onClick={() => handleToggleUserActive(u)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium border border-slate-200 hover:bg-slate-100 rounded-md"
                            >
                              {u.isActive ? (
                                <>
                                  <Lock className="w-3.5 h-3.5 text-red-600" />
                                  Khóa
                                </>
                              ) : (
                                <>
                                  <Unlock className="w-3.5 h-3.5 text-emerald-600" />
                                  Mở khóa
                                </>
                              )}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: ROLES & PERMISSIONS */}
          {tab === 'ROLES' && (
            <div className="bg-white border border-slate-200/90 rounded-xl shadow-xs overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex items-center gap-2">
                <Shield className="w-4 h-4 text-blue-700" />
                <h3 className="text-sm font-bold text-slate-900">
                  Ma trận 7 Vai trò & Phân quyền RBAC
                </h3>
              </div>
              <div className="divide-y divide-slate-200">
                {overview.roles.map((r: any) => (
                  <div
                    key={r._id}
                    className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div>
                      <div className="font-semibold text-sm text-slate-900">
                        {r.name}{' '}
                        <span className="font-mono text-xs text-slate-500">({r.code})</span>
                      </div>
                      <p className="text-xs text-slate-600 mt-0.5">{r.description}</p>
                    </div>
                    <div className="text-xs font-mono text-slate-700">
                      {(r.permissionCodes || []).join(' · ')}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 3: CATALOGS */}
          {tab === 'CATALOG' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Categories */}
              <div className="bg-white border border-slate-200/90 rounded-xl shadow-xs p-5 space-y-4">
                <h3 className="text-sm font-bold text-slate-900">Loại hạ tầng đô thị</h3>
                <form onSubmit={handleCreateCategory} className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    required
                    value={catCode}
                    onChange={(e) => setCatCode(e.target.value)}
                    placeholder="Mã (VD: CAT-BRIDGE)"
                    className="w-32 px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
                  />
                  <input
                    type="text"
                    required
                    value={catName}
                    onChange={(e) => setCatName(e.target.value)}
                    placeholder="Tên loại hạ tầng"
                    className="flex-1 px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
                  />
                  <input
                    type="number"
                    min={1}
                    value={catSla}
                    onChange={(e) => setCatSla(Number(e.target.value))}
                    className="w-20 px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
                  />
                  <button
                    type="submit"
                    className="px-3 py-1.5 text-xs font-medium bg-blue-700 text-white rounded-lg"
                  >
                    Thêm
                  </button>
                </form>
                <div className="divide-y divide-slate-200 text-xs">
                  {overview.categories.map((c: any) => (
                    <div key={c._id} className="py-2 flex items-center justify-between">
                      <div>
                        <span className="font-mono font-semibold mr-2">{c.code}</span>
                        <span>{c.name}</span>
                      </div>
                      <span className="font-mono text-slate-500">SLA {c.defaultSlaHours}h</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Areas */}
              <div className="bg-white border border-slate-200/90 rounded-xl shadow-xs p-5 space-y-4">
                <h3 className="text-sm font-bold text-slate-900">Khu vực quản lý</h3>
                <form onSubmit={handleCreateArea} className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    required
                    value={areaCode}
                    onChange={(e) => setAreaCode(e.target.value)}
                    placeholder="Mã (AREA-Q5)"
                    className="w-28 px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
                  />
                  <input
                    type="text"
                    required
                    value={areaName}
                    onChange={(e) => setAreaName(e.target.value)}
                    placeholder="Tên khu vực"
                    className="flex-1 px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
                  />
                  <input
                    type="text"
                    required
                    value={areaDistrict}
                    onChange={(e) => setAreaDistrict(e.target.value)}
                    placeholder="Quận/Huyện"
                    className="w-28 px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
                  />
                  <button
                    type="submit"
                    className="px-3 py-1.5 text-xs font-medium bg-blue-700 text-white rounded-lg"
                  >
                    Thêm
                  </button>
                </form>
                <div className="divide-y divide-slate-200 text-xs">
                  {overview.areas.map((a: any) => (
                    <div key={a._id} className="py-2 flex items-center justify-between">
                      <div>
                        <span className="font-mono font-semibold mr-2">{a.code}</span>
                        <span>{a.name}</span>
                      </div>
                      <span className="text-slate-500">{a.district}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Execution Units */}
              <div className="bg-white border border-slate-200/90 rounded-xl shadow-xs p-5 space-y-4 lg:col-span-2">
                <h3 className="text-sm font-bold text-slate-900">Đơn vị xử lý / Nhà thầu</h3>
                <form onSubmit={handleCreateUnit} className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    required
                    value={unitCode}
                    onChange={(e) => setUnitCode(e.target.value)}
                    placeholder="Mã đơn vị (UNIT-04)"
                    className="w-36 px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
                  />
                  <input
                    type="text"
                    required
                    value={unitName}
                    onChange={(e) => setUnitName(e.target.value)}
                    placeholder="Tên đơn vị xử lý"
                    className="flex-1 min-w-52 px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
                  />
                  <input
                    type="text"
                    required
                    value={unitPhone}
                    onChange={(e) => setUnitPhone(e.target.value)}
                    placeholder="Số điện thoại"
                    className="w-36 px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
                  />
                  <button
                    type="submit"
                    className="px-3 py-1.5 text-xs font-medium bg-blue-700 text-white rounded-lg"
                  >
                    Thêm đơn vị
                  </button>
                </form>
                <div className="divide-y divide-slate-200 text-xs">
                  {overview.executionUnits.map((u: any) => (
                    <div key={u._id} className="py-2 flex items-center justify-between">
                      <div>
                        <span className="font-mono font-semibold mr-2">{u.code}</span>
                        <span className="font-medium text-slate-800">{u.name}</span>
                      </div>
                      <span className="font-mono text-slate-600">{u.contactPhone}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: AUDIT LOG */}
          {tab === 'AUDIT' && (
            <div className="space-y-4">
              <div className="bg-white border border-slate-200/90 rounded-xl shadow-xs p-4 flex items-center justify-between">
                <span className="text-sm font-semibold text-slate-900">
                  Nhật ký kiểm toán hệ thống (AuditLog)
                </span>
                <select
                  value={auditEntityFilter}
                  onChange={(e) => {
                    setAuditEntityFilter(e.target.value);
                    setAuditPage(1);
                  }}
                  className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
                >
                  <option value="">Tất cả thực thể</option>
                  <option value="Report">Report</option>
                  <option value="Incident">Incident</option>
                  <option value="WorkOrder">WorkOrder</option>
                  <option value="User">User</option>
                </select>
              </div>

              <div className="bg-white border border-slate-200/90 rounded-xl shadow-xs overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-600">
                        <th className="py-3 px-4">Thời gian</th>
                        <th className="py-3 px-4">Người thực hiện</th>
                        <th className="py-3 px-4">Hành động</th>
                        <th className="py-3 px-4">Thực thể</th>
                        <th className="py-3 px-4">Ghi chú / Lý do</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 text-xs">
                      {auditLogs.map((log) => (
                        <tr key={log._id} className="hover:bg-slate-50">
                          <td className="py-3 px-4 font-mono tabular-nums whitespace-nowrap text-slate-600">
                            {formatDateTime(log.createdAt)}
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-medium text-slate-900">
                              {log.actorId?.fullName || 'Hệ thống'}
                            </div>
                            <div className="text-slate-500 font-mono">{log.actorRole}</div>
                          </td>
                          <td className="py-3 px-4 font-mono font-semibold text-blue-800">
                            {log.action}
                          </td>
                          <td className="py-3 px-4 text-slate-700">{log.entityType}</td>
                          <td className="py-3 px-4 text-slate-600">{log.reason || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="px-4 py-3 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
                  <span className="tabular-nums">
                    Trang {auditPage} / {auditTotalPages}
                  </span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={auditPage <= 1}
                      onClick={() => setAuditPage((p) => p - 1)}
                      className="px-3 py-1 border border-slate-200 rounded disabled:opacity-40"
                    >
                      Trước
                    </button>
                    <button
                      type="button"
                      disabled={auditPage >= auditTotalPages}
                      onClick={() => setAuditPage((p) => p + 1)}
                      className="px-3 py-1 border border-slate-200 rounded disabled:opacity-40"
                    >
                      Sau
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
