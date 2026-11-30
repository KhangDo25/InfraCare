import React, { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  Bell,
  Building2,
  ClipboardCheck,
  FileText,
  Layers,
  LogOut,
  Menu,
  Settings,
  Wrench,
  X,
} from 'lucide-react';
import { ROLE_LABELS, type RoleCode } from '../shared/constants';
import { apiFetch, setAuthToken, type AuthUser } from './lib/api';
import { IntroScreen } from './components/IntroScreen';
import { LoginPage } from './components/LoginPage';
import { CitizenWorkspace } from './components/CitizenWorkspace';
import { OperationsWorkspace } from './components/OperationsWorkspace';
import { FieldWorkspace } from './components/FieldWorkspace';
import { ManagerWorkspace } from './components/ManagerWorkspace';
import { AdminWorkspace } from './components/AdminWorkspace';
import { formatDateTime } from './components/StatusBadge';

const INTRO_SESSION_KEY = 'infracare_intro_seen';

function getWorkspaceAreaLabel(roleCode: RoleCode): string {
  switch (roleCode) {
    case 'CITIZEN':
      return 'Cổng Người dân';
    case 'RECEPTION_STAFF':
      return 'Tiếp nhận Phản ánh';
    case 'COORDINATOR':
      return 'Điều phối Sự cố';
    case 'EXECUTION_UNIT':
      return 'Thi công Hiện trường';
    case 'INSPECTOR':
      return 'Giám sát Nghiệm thu';
    case 'MANAGER':
      return 'Dashboard Lãnh đạo';
    case 'ADMIN':
      return 'Quản trị Hệ thống';
  }
}

function WorkspaceIcon({ roleCode }: { roleCode: RoleCode }) {
  switch (roleCode) {
    case 'CITIZEN':
      return <FileText className="w-4 h-4" />;
    case 'RECEPTION_STAFF':
    case 'COORDINATOR':
      return <Layers className="w-4 h-4" />;
    case 'EXECUTION_UNIT':
      return <Wrench className="w-4 h-4" />;
    case 'INSPECTOR':
      return <ClipboardCheck className="w-4 h-4" />;
    case 'MANAGER':
      return <BarChart3 className="w-4 h-4" />;
    case 'ADMIN':
      return <Settings className="w-4 h-4" />;
  }
}

export default function App() {
  const [showIntro, setShowIntro] = useState<boolean>(() => {
    try {
      return window.sessionStorage.getItem(INTRO_SESSION_KEY) !== '1';
    } catch {
      return true;
    }
  });
  const [user, setUser] = useState<AuthUser | null>(null);
  const [options, setOptions] = useState<any>({
    categories: [],
    areas: [],
    executionUnits: [],
    slas: [],
    assets: [],
  });
  const [notifications, setNotifications] = useState<any[]>([]);
  const [showNotif, setShowNotif] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleIntroComplete = useCallback(() => {
    try {
      window.sessionStorage.setItem(INTRO_SESSION_KEY, '1');
    } catch {
      // Ignore storage access errors
    }
    setShowIntro(false);
  }, []);

  async function loadOptions() {
    try {
      const res = await apiFetch<any>('/api/master/options');
      setOptions(res);
    } catch {
      // Ignore if unauthenticated
    }
  }

  async function loadNotifications() {
    try {
      const res = await apiFetch<{ notifications: any[] }>('/api/notifications');
      setNotifications(res.notifications || []);
    } catch {
      // Ignore
    }
  }

  useEffect(() => {
    if (user) {
      loadOptions();
      loadNotifications();
    }
  }, [user]);

  async function markAllRead() {
    await apiFetch('/api/notifications/read-all', { method: 'PATCH' });
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
  }

  function handleLogout() {
    setAuthToken(null);
    setUser(null);
    setNotifications([]);
    setShowNotif(false);
  }

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  return (
    <>
      {showIntro && <IntroScreen onComplete={handleIntroComplete} />}

      {!user ? (
        <LoginPage onAuthenticated={setUser} />
      ) : (
        <div className="min-h-screen bg-slate-100/80 flex">
          {/* Dark Command Sidebar (#090D16) */}
          <aside className="hidden lg:flex lg:w-64 lg:flex-col bg-[#090D16] text-slate-200 border-r border-slate-800/80 shrink-0">
            <div className="h-16 px-5 flex items-center gap-3 border-b border-white/10">
              <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-blue-500 to-cyan-400 flex items-center justify-center shrink-0 shadow-[0_0_14px_rgba(56,189,248,0.3)]">
                <Building2 className="w-4 h-4 text-slate-950" />
              </div>
              <span className="font-display text-lg font-bold text-white whitespace-nowrap shrink-0">
                InfraCare
              </span>
            </div>

            <div className="p-4 flex-1 space-y-2">
              <div className="px-3 py-2.5 rounded-xl bg-gradient-to-r from-blue-600/25 to-cyan-500/15 border border-cyan-400/30 text-white text-sm font-medium flex items-center gap-2.5">
                <span className="text-cyan-300">
                  <WorkspaceIcon roleCode={user.roleCode} />
                </span>
                <span className="truncate">{ROLE_LABELS[user.roleCode]}</span>
              </div>
            </div>

            <div className="p-4 border-t border-white/10 space-y-3">
              <div className="text-xs px-1">
                <div className="font-semibold text-white truncate">{user.fullName}</div>
                <div className="text-slate-400 truncate font-mono text-[11px]">{user.email}</div>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-medium text-slate-200 transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" />
                Đăng xuất
              </button>
            </div>
          </aside>

          {/* Mobile Drawer */}
          {mobileMenuOpen && (
            <div className="fixed inset-0 z-50 lg:hidden flex">
              <div className="w-64 bg-[#090D16] text-white p-5 flex flex-col justify-between border-r border-white/10">
                <div>
                  <div className="flex items-center justify-between mb-6">
                    <span className="font-display text-lg font-bold">InfraCare</span>
                    <button type="button" onClick={() => setMobileMenuOpen(false)}>
                      <X className="w-5 h-5 text-slate-400" />
                    </button>
                  </div>
                  <div className="px-3 py-2.5 rounded-xl bg-blue-600/25 border border-cyan-400/30 text-sm font-medium">
                    {ROLE_LABELS[user.roleCode]}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-white/10 text-xs font-medium"
                >
                  <LogOut className="w-4 h-4" />
                  Đăng xuất
                </button>
              </div>
              <div className="flex-1 bg-slate-950/60" onClick={() => setMobileMenuOpen(false)} />
            </div>
          )}

          {/* Main Workspace Area */}
          <div className="flex-1 flex flex-col min-w-0">
            <header className="h-16 bg-white/95 backdrop-blur-sm border-b border-slate-200/90 px-4 sm:px-6 flex items-center justify-between gap-8 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(true)}
                  className="lg:hidden p-2 text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  <Menu className="w-5 h-5" />
                </button>
                <div className="text-sm font-semibold text-slate-900 truncate">
                  {getWorkspaceAreaLabel(user.roleCode)}
                </div>
              </div>

              <div className="flex items-center gap-3 shrink-0 relative">
                <button
                  type="button"
                  onClick={() => {
                    setShowNotif((s) => !s);
                    if (!showNotif) loadNotifications();
                  }}
                  className="relative p-2 text-slate-600 hover:bg-slate-100 rounded-lg border border-slate-200 transition-colors"
                  aria-label="Thông báo"
                >
                  <Bell className="w-4 h-4" />
                  {unreadCount > 0 && (
                    <span className="absolute -top-1.5 -right-1.5 bg-rose-600 text-white text-[10px] font-mono font-bold px-1.5 py-0.2 rounded-full tabular-nums">
                      {unreadCount}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleLogout}
                  className="px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-lg whitespace-nowrap shrink-0 transition-colors"
                >
                  Đổi tài khoản
                </button>

                {showNotif && (
                  <div className="absolute right-0 top-12 w-80 sm:w-96 bg-white border border-slate-200 rounded-xl shadow-xl z-40 overflow-hidden">
                    <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between bg-slate-50">
                      <span className="text-xs font-bold text-slate-900">
                        Thông báo ({unreadCount} chưa đọc)
                      </span>
                      <button
                        type="button"
                        onClick={markAllRead}
                        className="text-xs font-medium text-blue-700 hover:underline"
                      >
                        Đánh dấu đã đọc
                      </button>
                    </div>
                    <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                      {notifications.length === 0 ? (
                        <div className="p-6 text-center text-xs text-slate-500">
                          Chưa có thông báo mới.
                        </div>
                      ) : (
                        notifications.map((n) => (
                          <div
                            key={n._id}
                            className={`p-3 text-xs ${n.isRead ? 'bg-white' : 'bg-blue-50/50'}`}
                          >
                            <div className="font-semibold text-slate-900">{n.title}</div>
                            <p className="text-slate-600 mt-0.5">{n.message}</p>
                            <div className="text-[11px] text-slate-400 font-mono mt-1 tabular-nums">
                              {formatDateTime(n.createdAt)}
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>
            </header>

            <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
              {user.roleCode === 'CITIZEN' && <CitizenWorkspace options={options} />}
              {(user.roleCode === 'RECEPTION_STAFF' || user.roleCode === 'COORDINATOR') && (
                <OperationsWorkspace roleCode={user.roleCode} options={options} />
              )}
              {(user.roleCode === 'EXECUTION_UNIT' || user.roleCode === 'INSPECTOR') && (
                <FieldWorkspace roleCode={user.roleCode} />
              )}
              {user.roleCode === 'MANAGER' && <ManagerWorkspace options={options} />}
              {user.roleCode === 'ADMIN' && <AdminWorkspace onOptionsChanged={loadOptions} />}
            </main>
          </div>
        </div>
      )}
    </>
  );
}
