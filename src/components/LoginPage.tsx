import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Building2,
  ChevronDown,
  Lock,
  Mail,
  Phone,
  Search,
  UserPlus,
  X,
} from 'lucide-react';
import { ROLE_LABELS, type RoleCode } from '../../shared/constants';
import { apiFetch, setAuthToken, type AuthUser } from '../lib/api';
import { AmbientCityMapCanvas } from './DarkCityMap';
import { formatDateTime, StatusBadge } from './StatusBadge';

interface DemoAccount {
  fullName: string;
  email: string;
  roleCode: RoleCode;
}

interface PublicStats {
  totalReports: number;
  activeIncidents: number;
  resolvedIncidents: number;
  overdueWorkOrders: number;
  slaRate: number;
}

export function LoginPage({ onAuthenticated }: { onAuthenticated: (user: AuthUser) => void }) {
  const [mode, setMode] = useState<'LOGIN' | 'REGISTER'>('LOGIN');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [showDemoMenu, setShowDemoMenu] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [demoAccounts, setDemoAccounts] = useState<DemoAccount[]>([]);
  const [stats, setStats] = useState<PublicStats | null>(null);

  // Public tracking modal
  const [showTrackModal, setShowTrackModal] = useState(false);
  const [trackCode, setTrackCode] = useState('PA-2026-0001');
  const [trackResult, setTrackResult] = useState<any | null>(null);
  const [trackError, setTrackError] = useState('');
  const [tracking, setTracking] = useState(false);

  useEffect(() => {
    apiFetch<{ accounts: DemoAccount[] }>('/api/auth/demo-accounts')
      .then((res) => setDemoAccounts(res.accounts || []))
      .catch(() => {});

    apiFetch<PublicStats>('/api/public/stats')
      .then((res) => setStats(res))
      .catch(() => {});
  }, []);

  function handleSelectDemo(acc: DemoAccount) {
    setEmail(acc.email);
    setPassword('InfraCare@2026');
    setMode('LOGIN');
    setError('');
    setShowDemoMenu(false);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (mode === 'LOGIN') {
        const res = await apiFetch<{ token: string; user: AuthUser }>('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email, password }),
        });
        setAuthToken(res.token);
        onAuthenticated(res.user);
      } else {
        const res = await apiFetch<{ token: string; user: AuthUser }>('/api/auth/register', {
          method: 'POST',
          body: JSON.stringify({ fullName, email, phone, password }),
        });
        setAuthToken(res.token);
        onAuthenticated(res.user);
      }
    } catch (err: any) {
      setError(err?.message || 'Đăng nhập thất bại.');
    } finally {
      setLoading(false);
    }
  }

  async function handleTrackLookup(e: React.FormEvent) {
    e.preventDefault();
    setTracking(true);
    setTrackError('');
    setTrackResult(null);
    try {
      const res = await apiFetch<{ report: any }>(
        `/api/public/track?code=${encodeURIComponent(trackCode.trim())}`
      );
      setTrackResult(res.report);
    } catch (err: any) {
      setTrackError(err?.message || 'Không tìm thấy phản ánh.');
    } finally {
      setTracking(false);
    }
  }

  return (
    <div className="relative min-h-screen text-white flex flex-col overflow-x-hidden">
      <AmbientCityMapCanvas />

      {/* Frosted Glass Top Header */}
      <header className="relative z-20 h-16 border-b border-white/10 bg-slate-950/60 backdrop-blur-xl px-4 sm:px-8 flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-2.5 shrink-0">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-blue-500 to-cyan-400 flex items-center justify-center shadow-[0_0_16px_rgba(56,189,248,0.35)]">
            <Building2 className="w-4 h-4 text-slate-950" />
          </div>
          <span className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap">
            InfraCare
          </span>
        </div>

        <div className="hidden md:flex items-center gap-2 px-3 py-1 rounded-full bg-white/5 border border-white/10 text-xs text-slate-200 whitespace-nowrap">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
          <span>Hệ thống giám sát hạ tầng 24/7</span>
        </div>

        <button
          type="button"
          onClick={() => setShowTrackModal(true)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-cyan-200 hover:text-white bg-white/5 hover:bg-white/10 border border-white/15 rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <Search className="w-3.5 h-3.5" />
          Tra cứu phản ánh
        </button>
      </header>

      {/* Main Asymmetric 60 / 40 Command Layout */}
      <main className="relative z-10 flex-1 flex items-center px-4 sm:px-8 py-8 lg:py-12">
        <div className="max-w-6xl w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          {/* Left 60% (7 cols): Headline + 3 Staggered Glassmorphism Bento Cards */}
          <div className="lg:col-span-7 space-y-7">
            <div className="space-y-2.5">
              <h1 className="font-display text-3xl sm:text-4xl lg:text-[42px] font-bold tracking-tight text-white leading-[1.15] text-balance">
                Quản trị Hạ tầng Đô thị Thông minh
              </h1>
              <p className="text-sm sm:text-base text-slate-300 max-w-xl">
                Điều phối sự cố đa đơn vị theo thời gian thực trên nền tảng dữ liệu tập trung.
              </p>
            </div>

            {/* 3 Staggered Bento Glassmorphism Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Bento Card 1: Live Processing Status */}
              <div className="bg-slate-900/65 backdrop-blur-md border border-white/10 rounded-xl p-4 shadow-xl space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-300 font-medium flex items-center gap-1.5">
                    <Activity className="w-3.5 h-3.5 text-cyan-400" />
                    Trạng thái xử lý trực tuyến
                  </span>
                  <span className="font-mono text-cyan-300 tabular-nums">
                    {stats ? `${stats.slaRate}% SLA` : '—'}
                  </span>
                </div>
                <div className="flex items-baseline justify-between">
                  <span className="text-2xl font-bold font-mono tabular-nums text-white">
                    {stats ? stats.totalReports : '—'}
                  </span>
                  <span className="text-xs text-slate-400 tabular-nums">
                    {stats ? `${stats.resolvedIncidents} sự cố hoàn tất` : 'Đang đồng bộ'}
                  </span>
                </div>
                <div className="h-1.5 w-full bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-blue-500 to-cyan-400 rounded-full transition-all duration-500"
                    style={{ width: `${stats ? stats.slaRate : 75}%` }}
                  />
                </div>
              </div>

              {/* Bento Card 2: Real-time SLA Alert */}
              <div className="sm:translate-y-3 bg-slate-900/65 backdrop-blur-md border border-white/10 rounded-xl p-4 shadow-xl space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-300 font-medium flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
                    Cảnh báo SLA thời gian thực
                  </span>
                  <span className="font-mono text-amber-300 tabular-nums">
                    {stats ? `${stats.overdueWorkOrders} quá hạn` : '—'}
                  </span>
                </div>
                <div className="flex items-baseline justify-between">
                  <span className="text-2xl font-bold font-mono tabular-nums text-white">
                    {stats ? stats.activeIncidents : '—'}
                  </span>
                  <span className="text-xs text-slate-400">Sự cố đang điều phối</span>
                </div>
                <div className="flex items-center gap-3 text-[11px] text-slate-300">
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-rose-500" /> Khẩn cấp
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-amber-400" /> Đang thi công
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-emerald-400" /> Đã duyệt
                  </span>
                </div>
              </div>

              {/* Bento Card 3: Closed-Loop Pipeline */}
              <div className="sm:col-span-2 bg-slate-900/65 backdrop-blur-md border border-white/10 rounded-xl p-4 shadow-xl flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs font-medium text-slate-300">Luồng nghiệp vụ khép kín</span>
                <div className="flex items-center gap-2 text-xs font-mono">
                  <span className="px-2.5 py-1 rounded-md bg-blue-500/15 border border-blue-400/30 text-blue-200">
                    Report
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-500" />
                  <span className="px-2.5 py-1 rounded-md bg-amber-500/15 border border-amber-400/30 text-amber-200">
                    Incident
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-500" />
                  <span className="px-2.5 py-1 rounded-md bg-emerald-500/15 border border-emerald-400/30 text-emerald-200">
                    Work Order
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Right 40% (5 cols): Dark Glass Auth Card */}
          <div className="lg:col-span-5">
            <div className="bg-slate-900/80 backdrop-blur-xl border border-white/10 shadow-2xl rounded-2xl p-6 sm:p-7 max-w-md w-full mx-auto">
              <div className="flex items-center gap-1 p-1 bg-slate-950/70 border border-white/10 rounded-lg mb-5">
                <button
                  type="button"
                  onClick={() => {
                    setMode('LOGIN');
                    setError('');
                  }}
                  className={`flex-1 py-2 px-3 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                    mode === 'LOGIN'
                      ? 'bg-slate-800 text-white shadow-sm'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Đăng nhập
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('REGISTER');
                    setError('');
                    setShowDemoMenu(false);
                  }}
                  className={`flex-1 py-2 px-3 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                    mode === 'REGISTER'
                      ? 'bg-slate-800 text-white shadow-sm'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Đăng ký Người dân
                </button>
              </div>

              {error && (
                <div className="mb-4 p-3 rounded-lg bg-rose-500/15 border border-rose-400/30 text-xs text-rose-200">
                  {error}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-3.5">
                {mode === 'REGISTER' && (
                  <>
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">
                        Họ và tên
                      </label>
                      <div className="relative">
                        <UserPlus className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                        <input
                          type="text"
                          required
                          value={fullName}
                          onChange={(e) => setFullName(e.target.value)}
                          placeholder="Nguyễn Văn A"
                          className="w-full pl-9 pr-3 py-2 text-sm bg-slate-950/70 border border-white/15 rounded-lg text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-cyan-400"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">
                        Số điện thoại
                      </label>
                      <div className="relative">
                        <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                        <input
                          type="text"
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          placeholder="0901234567"
                          className="w-full pl-9 pr-3 py-2 text-sm bg-slate-950/70 border border-white/15 rounded-lg text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-cyan-400"
                        />
                      </div>
                    </div>
                  </>
                )}

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Email</label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@infracare.vn"
                      className="w-full pl-9 pr-3 py-2 text-sm bg-slate-950/70 border border-white/15 rounded-lg text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-cyan-400"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Mật khẩu</label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Nhập mật khẩu"
                      className="w-full pl-9 pr-3 py-2 text-sm bg-slate-950/70 border border-white/15 rounded-lg text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-cyan-400"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 px-4 bg-gradient-to-r from-blue-600 to-cyan-500 hover:from-blue-500 hover:to-cyan-400 disabled:opacity-50 text-white text-sm font-semibold rounded-lg shadow-lg shadow-blue-600/25 transition-all"
                >
                  {loading
                    ? 'Đang xác thực...'
                    : mode === 'LOGIN'
                    ? 'Đăng nhập hệ thống'
                    : 'Tạo tài khoản Người dân'}
                </button>
              </form>

              {/* Collapsible Compact 7-Role Demo Switcher */}
              {mode === 'LOGIN' && demoAccounts.length > 0 && (
                <div className="mt-4 pt-3.5 border-t border-white/10 relative">
                  <button
                    type="button"
                    onClick={() => setShowDemoMenu((v) => !v)}
                    className="w-full flex items-center justify-between px-3 py-2 text-xs font-medium text-slate-300 hover:text-white bg-white/5 hover:bg-white/10 border border-white/10 rounded-lg transition-colors"
                  >
                    <span>Chuyển nhanh tài khoản Demo (7 vai trò)</span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 transition-transform ${
                        showDemoMenu ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  {showDemoMenu && (
                    <div className="mt-2 rounded-lg bg-slate-950 border border-white/15 divide-y divide-white/10 max-h-56 overflow-y-auto shadow-2xl">
                      {demoAccounts.map((acc) => (
                        <button
                          key={acc.email}
                          type="button"
                          onClick={() => handleSelectDemo(acc)}
                          className="w-full text-left px-3 py-2 hover:bg-blue-600/20 transition-colors flex items-center justify-between gap-2 text-xs"
                        >
                          <span className="font-medium text-slate-100 truncate">
                            {ROLE_LABELS[acc.roleCode] || acc.roleCode}
                          </span>
                          <span className="font-mono text-[11px] text-cyan-300 truncate">
                            {acc.email}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </main>

      {/* Public Report Lookup Modal */}
      {showTrackModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-white/15 text-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-white/10">
              <h3 className="text-base font-bold">Tra cứu tiến độ phản ánh</h3>
              <button
                type="button"
                onClick={() => setShowTrackModal(false)}
                className="p-1 text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleTrackLookup} className="flex gap-2">
              <input
                type="text"
                required
                value={trackCode}
                onChange={(e) => setTrackCode(e.target.value)}
                placeholder="Nhập mã phản ánh (VD: PA-2026-0001)"
                className="flex-1 px-3 py-2 text-sm font-mono bg-slate-950 border border-white/15 rounded-lg text-white"
              />
              <button
                type="submit"
                disabled={tracking}
                className="px-4 py-2 text-sm font-medium bg-gradient-to-r from-blue-600 to-cyan-500 text-white rounded-lg whitespace-nowrap"
              >
                {tracking ? 'Đang tìm...' : 'Tra cứu'}
              </button>
            </form>

            {trackError && (
              <div className="p-3 rounded-lg bg-rose-500/15 border border-rose-400/30 text-xs text-rose-200">
                {trackError}
              </div>
            )}

            {trackResult && (
              <div className="p-4 rounded-xl bg-slate-950/80 border border-white/10 space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-semibold text-cyan-300">
                    {trackResult.reportCode}
                  </span>
                  <StatusBadge type="REPORT" status={trackResult.status} />
                </div>
                <div className="text-sm font-medium text-white">{trackResult.title}</div>
                <div className="text-slate-400">
                  {trackResult.categoryId?.name} · {trackResult.areaId?.name}
                </div>
                {trackResult.incidentId && (
                  <div className="pt-2 border-t border-white/10 flex items-center justify-between">
                    <span className="text-slate-300">
                      Sự cố:{' '}
                      <strong className="font-mono text-white">
                        {trackResult.incidentId.incidentCode}
                      </strong>
                    </span>
                    <StatusBadge type="INCIDENT" status={trackResult.incidentId.status} />
                  </div>
                )}
                <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                  Cập nhật: {formatDateTime(trackResult.updatedAt)}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
