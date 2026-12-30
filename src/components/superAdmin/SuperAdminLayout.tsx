import React, { useState, useEffect } from 'react';
import {
  LayoutDashboard,
  Building2,
  Layers,
  Radio,
  BarChart3,
  Users2,
  FileText,
  Activity,
  Settings,
  LogOut,
  Search,
  Menu,
  Receipt,
  Bell,
  Plus,
} from 'lucide-react';
import { useSuperAdmin } from '../../contexts/SuperAdminContext';
import { AdminPwaBar } from './AdminPwaBar';
import { GlobalSearchModal } from './GlobalSearchModal';
import { safeFetchJson } from '../../utils/apiClient';

interface SuperAdminLayoutProps {
  children: React.ReactNode;
  activePath: string;
  onNavigate: (path: string) => void;
}

const navGroups = [
  {
    label: 'المنصة',
    items: [
      { id: 'nav-dashboard', label: 'نظرة عامة', path: '/super-admin/dashboard', icon: LayoutDashboard },
      { id: 'nav-payments', label: 'طلبات الدفع', path: '/super-admin/payments', icon: Receipt },
      { id: 'nav-companies', label: 'الشركات', path: '/super-admin/companies', icon: Building2 },
      { id: 'nav-online', label: 'الشركات النشطة الآن', path: '/super-admin/online', icon: Radio },
      { id: 'nav-analytics', label: 'الإيرادات والتحليلات', path: '/super-admin/analytics', icon: BarChart3 },
    ],
  },
  {
    label: 'الإدارة',
    items: [
      { id: 'nav-subscriptions', label: 'الباقات والاشتراكات', path: '/super-admin/subscriptions', icon: Layers },
      { id: 'nav-staff', label: 'فريق العمل', path: '/super-admin/staff', icon: Users2 },
      { id: 'nav-activity', label: 'سجل العمليات', path: '/super-admin/activity', icon: Activity },
      { id: 'nav-health', label: 'صحة النظام', path: '/super-admin/health', icon: FileText },
      { id: 'nav-settings', label: 'الإعدادات', path: '/super-admin/settings', icon: Settings },
    ],
  },
];

const pageTitle = (path: string) => {
  const all = navGroups.flatMap((g) => g.items);
  const hit = all.find((i) => path === i.path || path.startsWith(i.path + '/'));
  return hit?.label || 'لوحة المنصة';
};

const tabs = [
  { id: 'tab-overview', label: 'نظرة عامة', path: '/super-admin/dashboard', icon: LayoutDashboard },
  { id: 'tab-payments', label: 'طلبات الدفع', path: '/super-admin/payments', icon: Receipt },
  { id: 'tab-companies', label: 'الشركات', path: '/super-admin/companies', icon: Building2 },
  { id: 'tab-analytics', label: 'الإيرادات', path: '/super-admin/analytics', icon: BarChart3 },
];

/**
 * Admin shell built on design direction A: 250px sidebar on the right, a 62px
 * topbar, no shadows (borders and a cool grey background do the separating),
 * and a phone layout with its own 54px topbar and fixed bottom tabs.
 */
export const SuperAdminLayout: React.FC<SuperAdminLayoutProps> = ({ children, activePath, onNavigate }) => {
  const { admin, logout, token } = useSuperAdmin();
  const [searchOpen, setSearchOpen] = useState(false);
  const [pendingCount, setPendingCount] = useState(0);
  const [seenCount, setSeenCount] = useState<number>(() => {
    const raw = Number(localStorage.getItem('delixa_admin_pending_seen') || '0');
    return Number.isFinite(raw) ? raw : 0;
  });

  // Live pending-payment count for the sidebar and the bottom tab. It clears the
  // moment the payments page is opened and comes back with the next request.
  useEffect(() => {
    if (!token) return;
    let alive = true;
    const load = async () => {
      const res = await safeFetchJson<any>('/api/super-admin/payment-requests?status=pending', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!alive) return;
      const count = res.ok
        ? Number(res.data?.counts?.pending ?? (res.data?.requests?.length || 0))
        : 0;
      setPendingCount(count);
    };
    load();
    const timer = window.setInterval(load, 20000);
    const onFocus = () => load();
    window.addEventListener('focus', onFocus);
    return () => {
      alive = false;
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocus);
    };
  }, [token]);

  useEffect(() => {
    if (activePath !== '/super-admin/payments') return;
    setSeenCount(pendingCount);
    try { localStorage.setItem('delixa_admin_pending_seen', String(pendingCount)); } catch { /* ignore */ }
  }, [activePath, pendingCount]);

  const badgeCount = Math.max(0, pendingCount - seenCount);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const initials = (admin?.full_name || 'ربيع')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join('');

  return (
    <div className="dxa" dir="rtl">
      <div className="app">
        <aside className="sidebar">
          <div className="brand">
            <div className="mark">
              <svg viewBox="0 0 20 20" fill="none">
                <path d="M10 2.6 16.4 6.3v7.4L10 17.4 3.6 13.7V6.3L10 2.6Z" stroke="#fff" strokeWidth="1.5" />
                <path d="M3.9 6.5 10 10.1l6.1-3.6M10 10.3v6.8" stroke="#fff" strokeWidth="1.5" />
              </svg>
            </div>
            <div>
              <div className="brand-name">ديليكسا</div>
              <div className="brand-sub">DELYXA CLOUD</div>
            </div>
          </div>

          {navGroups.map((group) => (
            <React.Fragment key={group.label}>
              <div className="nav-label">{group.label}</div>
              <nav className="nav">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const isActive = activePath === item.path || activePath.startsWith(item.path + '/');
                  return (
                    <a
                      key={item.id}
                      id={item.id}
                      href={item.path}
                      onClick={(e) => { e.preventDefault(); onNavigate(item.path); }}
                      className={isActive ? 'on' : ''}
                    >
                      <Icon />
                      {item.label}
                      {item.path === '/super-admin/payments' && badgeCount > 0 && (
                        <span className="nav-badge num">{badgeCount}</span>
                      )}
                    </a>
                  );
                })}
              </nav>
            </React.Fragment>
          ))}

          <div className="sysbox">
            <div className="sys-dot" />
            <div>
              <div className="sys-t">كل الأنظمة تعمل</div>
              <div className="sys-s">آخر فحص الآن</div>
            </div>
          </div>

          <div className="sidebar-foot">
            <div className="who">
              <div className="avatar">{initials}</div>
              <div>
                <div className="who-t">{admin?.full_name || 'مدير المنصة'}</div>
                <div className="who-s">مدير المنصة</div>
              </div>
              <button
                onClick={async () => { await logout(); onNavigate('/super-admin/login'); }}
                className="icon-btn"
                style={{ marginInlineStart: 'auto', width: 26, height: 26 }}
                aria-label="تسجيل الخروج"
              >
                <LogOut style={{ width: 13, height: 13 }} />
              </button>
            </div>
          </div>
        </aside>

        <div className="main">
          <header className="topbar">
            <div className="page-title">{pageTitle(activePath)}</div>
            <div className="crumb">/ الأدمن</div>
            <button className="search" onClick={() => setSearchOpen(true)} type="button">
              <Search />
              ابحث عن شركة أو طلب دفع
              <span className="kbd">⌘K</span>
            </button>
            <button className="icon-btn" onClick={() => onNavigate('/super-admin/payments')} aria-label="الإشعارات">
              <Bell />
            </button>
            <button className="icon-btn dxa-m-only" onClick={() => onNavigate('/super-admin/payments')} aria-label="جديد">
              <Plus />
            </button>
          </header>

          <div className="content">
            <AdminPwaBar />
            {children}
          </div>
        </div>
      </div>

      <nav className="mtabs">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activePath === tab.path || activePath.startsWith(tab.path + '/');
          return (
            <button
              key={tab.id}
              id={tab.id}
              onClick={() => onNavigate(tab.path)}
              className={isActive ? 'on' : ''}
            >
              <Icon />
              <span>{tab.label}</span>
              {tab.path === '/super-admin/payments' && badgeCount > 0 && (
                <span className="tab-badge num">{badgeCount}</span>
              )}
            </button>
          );
        })}
        <button id="tab-more" onClick={() => onNavigate('/super-admin/settings')}>
          <Menu />
          <span>المزيد</span>
        </button>
      </nav>

      <GlobalSearchModal isOpen={searchOpen} onClose={() => setSearchOpen(false)} onNavigate={onNavigate} />
    </div>
  );
};

export default SuperAdminLayout;
