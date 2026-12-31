import React, { useState } from 'react';
import {
  CreditCard,
  Receipt,
  LayoutDashboard,
  Package,
  FileSpreadsheet,
  Banknote,
  RotateCcw,
  Store,
  Users,
  BarChart3,
  History,
  ShieldCheck,
  Settings,
  LogOut,
  Search,
  Menu,
  X,
  ChevronLeft,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { hasPermission } from '../../lib/permissions';

interface CompanyLayoutProps {
  children: React.ReactNode;
  activePath: string;
  onNavigate: (path: string) => void;
}

interface NavItem {
  id: string;
  label: string;
  path: string;
  icon: React.ElementType;
  permission?: string | string[];
}

const navGroups: { label: string; items: NavItem[] }[] = [
  {
    label: 'العمليات',
    items: [
      { id: 'nav-dashboard', label: 'نظرة عامة', path: '/dashboard', icon: LayoutDashboard, permission: 'dashboard.view' },
      { id: 'nav-orders', label: 'الشحنات', path: '/orders', icon: Package, permission: 'orders.view' },
      { id: 'nav-import-shipments', label: 'استيراد الشحنات', path: '/shipment-imports', icon: FileSpreadsheet, permission: 'orders.create' },
      { id: 'nav-collections', label: 'تحصيلات المناديب', path: '/collections', icon: Banknote, permission: 'courier_settlements.view' },
      { id: 'nav-returns', label: 'المرتجعات', path: '/returns', icon: RotateCcw, permission: 'returns.view' },
    ],
  },
  {
    label: 'الأطراف',
    items: [
      { id: 'nav-merchants', label: 'التجار', path: '/merchants', icon: Store, permission: ['merchants.view', 'merchant_settlements.view'] },
      { id: 'nav-couriers', label: 'المناديب', path: '/couriers', icon: Users, permission: 'couriers.view' },
    ],
  },
  {
    label: 'الإدارة',
    items: [
      { id: 'nav-subscription', label: 'الاشتراك والدفع', path: '/subscription', icon: CreditCard },
      { id: 'nav-payments', label: 'سجل المدفوعات', path: '/payments', icon: Receipt },
      { id: 'nav-reports', label: 'التقارير', path: '/reports', icon: BarChart3, permission: 'reports.view' },
      { id: 'nav-activity', label: 'سجل النشاطات', path: '/activity', icon: History, permission: 'company_settings.view' },
      { id: 'nav-employees', label: 'الموظفين', path: '/employees', icon: ShieldCheck, permission: 'employees.view' },
      { id: 'nav-settings', label: 'الإعدادات', path: '/settings', icon: Settings, permission: 'company_settings.view' },
    ],
  },
];

const tabs = [
  { id: 'tab-home', label: 'الرئيسية', path: '/dashboard', icon: LayoutDashboard },
  { id: 'tab-shipments', label: 'الشحنات', path: '/orders', icon: Package },
  { id: 'tab-couriers', label: 'المناديب', path: '/couriers', icon: Users },
  { id: 'tab-wallet', label: 'المحفظة', path: '/collections', icon: Banknote },
];

/**
 * Company workspace shell in design direction A: a 250px right-hand sidebar,
 * a 62px topbar, and a phone layout with its own 54px topbar and fixed bottom
 * tabs plus a "more" sheet for the remaining sections.
 */
export const CompanyLayout: React.FC<CompanyLayoutProps> = ({ children, activePath, onNavigate }) => {
  const { session, logout } = useAuth();
  const [moreOpen, setMoreOpen] = useState(false);

  const profile = session?.profile;
  const allowed = navGroups.map((group) => ({
    ...group,
    items: group.items.filter((item) => {
      if (!item.permission) return true;
      if (Array.isArray(item.permission)) return item.permission.some((p) => hasPermission(profile, p));
      return hasPermission(profile, item.permission);
    }),
  })).filter((group) => group.items.length > 0);

  const allItems = allowed.flatMap((g) => g.items);
  const current = allItems.find((i) => activePath === i.path || activePath.startsWith(i.path + '/'));
  const pageTitle = current?.label || 'لوحة الشركة';

  const companyName = (profile as any)?.company_name || (profile as any)?.companies?.name || 'شركتي';
  const userName = profile?.full_name || session?.user?.email || 'مستخدم';
  const initials = userName.split(' ').filter(Boolean).slice(0, 2).map((w: string) => w[0]).join('');

  const go = (path: string) => {
    setMoreOpen(false);
    onNavigate(path);
  };

  const isTabActive = (path: string) => activePath === path || activePath.startsWith(path + '/');

  return (
    <div className="dxa dx3" dir="rtl">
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
              <div className="brand-sub">منصة إدارة الشحن</div>
            </div>
          </div>

          {allowed.map((group) => (
            <React.Fragment key={group.label}>
              <div className="nav-label">{group.label}</div>
              <nav className="nav">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const on = isTabActive(item.path);
                  return (
                    <a
                      key={item.id}
                      id={item.id}
                      href={item.path}
                      onClick={(e) => { e.preventDefault(); go(item.path); }}
                      className={on ? 'on' : ''}
                    >
                      <Icon />
                      {item.label}
                    </a>
                  );
                })}
              </nav>
            </React.Fragment>
          ))}

          <div className="sysbox">
            <div className="sys-dot" />
            <div>
              <div className="sys-t">{companyName}</div>
              <div className="sys-s">حساب نشط</div>
            </div>
          </div>

          <div className="sidebar-foot">
            <div className="who">
              <div className="avatar">{initials}</div>
              <div>
                <div className="who-t">{userName}</div>
                <div className="who-s">مسؤول الشركة</div>
              </div>
              <button
                onClick={async () => { await logout('admin'); onNavigate('/login'); }}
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
            <div className="page-title">{pageTitle}</div>
            <div className="crumb">/ {companyName}</div>
            <button className="search" onClick={() => go('/orders')} type="button">
              <Search />
              ابحث عن شحنة أو تاجر
            </button>
          </header>

          <div className="content">{children}</div>
        </div>
      </div>

      <nav className="mtabs">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              id={tab.id}
              onClick={() => go(tab.path)}
              className={isTabActive(tab.path) ? 'on' : ''}
            >
              <Icon />
              <span>{tab.label}</span>
            </button>
          );
        })}
        <button id="tab-more" onClick={() => setMoreOpen(true)}>
          <Menu />
          <span>المزيد</span>
        </button>
      </nav>

      {moreOpen && (
        <div className="dxa-sheet-wrap" onClick={() => setMoreOpen(false)}>
          <div className="dxa-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="dxa-sheet-head">
              <span>كل الأقسام</span>
              <button className="icon-btn" onClick={() => setMoreOpen(false)} aria-label="إغلاق">
                <X style={{ width: 14, height: 14 }} />
              </button>
            </div>
            {allItems.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  onClick={() => go(item.path)}
                  className={`dxa-sheet-row${isTabActive(item.path) ? ' on' : ''}`}
                >
                  <Icon />
                  <span>{item.label}</span>
                  <ChevronLeft style={{ width: 14, height: 14, marginInlineStart: 'auto' }} />
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

export default CompanyLayout;
