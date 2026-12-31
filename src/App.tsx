import React, { useState, useEffect } from 'react';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { LanguageProvider } from './contexts/LanguageContext';
import { ToastProvider } from './contexts/ToastContext';
import { SuperAdminProvider, useSuperAdmin } from './contexts/SuperAdminContext';
import { usePlatformTracker } from './utils/platformTracker';
import { useCourierManifest } from './hooks/useCourierManifest';
import { Header } from './components/common/Header';
import { Sidebar } from './components/common/Sidebar';
import { AdminRouteGuard } from './components/auth/AdminRouteGuard';
import { SubscriptionPlansPage } from './pages/admin/SubscriptionPlansPage';
import { PaymentHistoryPage } from './pages/admin/PaymentHistoryPage';
import { PermissionGuard } from './components/auth/PermissionGuard';
import { CourierRouteGuard } from './components/auth/CourierRouteGuard';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { NotificationProvider } from './contexts/NotificationContext';
import { SupportWidget } from './components/common/SupportWidget';
import { safeFetchJson } from './utils/apiClient';

// Super Admin Components & Pages
import { SuperAdminRouteGuard } from './components/superAdmin/SuperAdminRouteGuard';
import { SuperAdminLayout } from './components/superAdmin/SuperAdminLayout';
import { CompanyLayout } from './components/admin/CompanyLayout';
import { trackPageView } from './lib/tracking';
import { SuperAdminLoginPage } from './pages/superAdmin/SuperAdminLoginPage';
import { SuperAdminDashboardPage } from './pages/superAdmin/SuperAdminDashboardPage';
import { SuperAdminCompaniesPage } from './pages/superAdmin/SuperAdminCompaniesPage';
import { SuperAdminCompanyDetailPage } from './pages/superAdmin/SuperAdminCompanyDetailPage';
import { SuperAdminSubscriptionsPage } from './pages/superAdmin/SuperAdminSubscriptionsPage';
import { SuperAdminPaymentsPage } from './pages/superAdmin/SuperAdminPaymentsPage';
import { SuperAdminOnlinePage } from './pages/superAdmin/SuperAdminOnlinePage';
import { SuperAdminAnalyticsPage } from './pages/superAdmin/SuperAdminAnalyticsPage';
import { SuperAdminStaffPage } from './pages/superAdmin/SuperAdminStaffPage';
import { SuperAdminActivityPage } from './pages/superAdmin/SuperAdminActivityPage';
import { SuperAdminHealthPage } from './pages/superAdmin/SuperAdminHealthPage';
import { SuperAdminSettingsPage } from './pages/superAdmin/SuperAdminSettingsPage';
import { MaintenanceModeView } from './components/MaintenanceModeView';

// Regular Shipping Company & Courier Pages
import { LandingPage } from './pages/LandingPage';
import { PricingPage } from './pages/public/PricingPage';
import { RegisterCompanyPage } from './pages/auth/RegisterCompanyPage';
import { AdminLoginPage } from './pages/auth/AdminLoginPage';
import { CourierLoginPage } from './pages/auth/CourierLoginPage';
import { ForgotPasswordPage } from './pages/auth/ForgotPasswordPage';
import { CustomerShipmentPage } from './pages/public/CustomerShipmentPage';
import { LegalPage } from './pages/public/LegalPage';
import { AdminDashboardPage } from './pages/admin/AdminDashboardPage';
import { MerchantsPage } from './pages/admin/MerchantsPage';
import { CouriersPage } from './pages/admin/CouriersPage';
import { OrdersFoundationPage } from './pages/admin/OrdersFoundationPage';
import { ShipmentImportsPage } from './pages/admin/ShipmentImportsPage';
import { ReturnsPage } from './pages/admin/ReturnsPage';
import { ReportsPage } from './pages/admin/ReportsPage';
import { ActivityLogPage } from './pages/admin/ActivityLogPage';
import { EmployeesPage } from './pages/admin/EmployeesPage';
import { CollectionsPage } from './pages/admin/CollectionsPage';
import { SettingsPage } from './pages/admin/SettingsPage';
import { CourierDashboardPage } from './pages/courier/CourierDashboardPage';
import { TutorialVideosPage } from './pages/help/TutorialVideosPage';
import { CourierOrdersPage } from './pages/courier/CourierOrdersPage';
import { CourierQRHandler } from './pages/courier/CourierQRHandler';
import { CourierOrderDetailPage } from './pages/courier/CourierOrderDetailPage';

const AppRouter: React.FC = () => {
  const { adminSession, courierSession, loading } = useAuth();
  const { session: superAdminSession } = useSuperAdmin();
  const [currentPath, setCurrentPath] = useState<string>(() => {
    return window.location.pathname || '/';
  });
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // One page view per navigation, stored server-side for the analytics page.
  useEffect(() => {
    if (currentPath) trackPageView(currentPath);
  }, [currentPath]);
  const [platformSettings, setPlatformSettings] = useState<{
    maintenance_mode?: boolean;
    maintenance_message?: string;
    support_email?: string;
    support_phone?: string;
  }>({});

  const navigate = (path: string) => {
    setMobileMenuOpen(false);
    window.history.pushState({}, '', path);
    setCurrentPath(path);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Courier app routes get their own manifest (own id / start_url / scope / icons)
  const isCourierRoute =
    currentPath === '/courier' ||
    currentPath.startsWith('/courier/') ||
    currentPath === '/login/courier' ||
    currentPath === '/courier-login';
  useCourierManifest(isCourierRoute);

  // Determine current active company & user role for analytics/presence heartbeat
  const currentCompanyId = adminSession?.company?.id || courierSession?.company?.id || null;
  const currentCompanyName = adminSession?.company?.name || courierSession?.company?.name || null;
  const currentRole = adminSession ? 'admin' : courierSession ? 'courier' : 'visitor';

  // Initialize Platform Analytics & Presence Heartbeat Tracker
  usePlatformTracker({
    companyId: currentCompanyId,
    companyName: currentCompanyName,
    userRole: currentRole,
    currentPath,
  });

  useEffect(() => {
    const handlePopState = () => {
      setCurrentPath(window.location.pathname);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Fetch Public Platform Settings (for maintenance mode check)
  useEffect(() => {
    safeFetchJson<any>('/api/platform/public-settings')
      .then(({ ok, data }) => {
        if (ok && data?.success && data?.settings) {
          setPlatformSettings(data.settings);
        }
      })
      .catch(() => {});
  }, [currentPath]);

  // Isolated redirect for regular company/courier login screens
  useEffect(() => {
    if (!loading) {
      const isAdminLogin = currentPath === '/login' || currentPath === '/login/admin' || currentPath === '/admin-login';
      const isCourierLogin = currentPath === '/login/courier' || currentPath === '/courier-login' || currentPath === '/courier/login';

      if (isAdminLogin && adminSession && adminSession.profile.role === 'admin') {
        navigate('/admin/dashboard');
      } else if (isCourierLogin && courierSession && courierSession.profile.role === 'courier') {
        navigate('/courier/dashboard');
      }
    }
  }, [adminSession, courierSession, loading, currentPath]);

  // -------------------------------------------------------------
  // SUPER ADMIN ROUTES (Completely Isolated Platform Management)
  // -------------------------------------------------------------
  if (currentPath.startsWith('/super-admin')) {
    if (currentPath === '/super-admin' || currentPath === '/super-admin/login') {
      if (superAdminSession) {
        return (
          <SuperAdminLayout activePath="/super-admin/dashboard" onNavigate={navigate}>
            <SuperAdminDashboardPage onNavigate={navigate} />
          </SuperAdminLayout>
        );
      }
      return <SuperAdminLoginPage onNavigate={navigate} />;
    }

    return (
      <SuperAdminRouteGuard onNavigate={navigate}>
        <SuperAdminLayout activePath={currentPath} onNavigate={navigate}>
          {currentPath === '/super-admin/dashboard' && <SuperAdminDashboardPage onNavigate={navigate} />}
          {currentPath === '/super-admin/companies' && <SuperAdminCompaniesPage onNavigate={navigate} />}
          {currentPath.startsWith('/super-admin/companies/') && (
            <SuperAdminCompanyDetailPage
              companyId={currentPath.replace('/super-admin/companies/', '')?.split('?')[0]}
              onNavigate={navigate}
            />
          )}
          {currentPath === '/super-admin/subscriptions' && <SuperAdminSubscriptionsPage onNavigate={navigate} />}
          {currentPath === '/super-admin/payments' && <SuperAdminPaymentsPage onNavigate={navigate} />}
          {currentPath === '/super-admin/online' && <SuperAdminOnlinePage onNavigate={navigate} />}
          {currentPath === '/super-admin/analytics' && <SuperAdminAnalyticsPage onNavigate={navigate} />}
          {currentPath === '/super-admin/staff' && <SuperAdminStaffPage onNavigate={navigate} />}
          {currentPath === '/super-admin/activity' && <SuperAdminActivityPage onNavigate={navigate} />}
          {currentPath === '/super-admin/health' && <SuperAdminHealthPage onNavigate={navigate} />}
          {currentPath === '/super-admin/settings' && <SuperAdminSettingsPage onNavigate={navigate} />}
        </SuperAdminLayout>
      </SuperAdminRouteGuard>
    );
  }

  // -------------------------------------------------------------
  // MAINTENANCE MODE CHECK (For regular visitors/companies)
  // -------------------------------------------------------------
  if (platformSettings.maintenance_mode && !superAdminSession) {
    return (
      <MaintenanceModeView
        message={platformSettings.maintenance_message}
        supportEmail={platformSettings.support_email}
        supportPhone={platformSettings.support_phone}
        onGoToSuperAdmin={() => navigate('/super-admin/login')}
      />
    );
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-3 border-blue-600 border-t-transparent rounded-xl animate-spin" />
          <span className="text-xs font-bold text-slate-500 font-medium">جاري تحميل نظام Delixa...</span>
        </div>
      </div>
    );
  }

  // 1. Public Customer Tracking & Confirmation Pages (/c/:token, /s/:token, /track/:token, /confirm/:token)
  if (
    currentPath.startsWith('/c/') ||
    currentPath.startsWith('/s/') ||
    currentPath.startsWith('/confirm/') ||
    currentPath.startsWith('/track/')
  ) {
    const token = currentPath.replace(/^\/(c|s|confirm|track)\//, '')?.split('?')[0];
    return <CustomerShipmentPage token={token} navigate={navigate} />;
  }
  if (
    currentPath === '/c' ||
    currentPath === '/s' ||
    currentPath === '/confirm' ||
    currentPath === '/track'
  ) {
    return <CustomerShipmentPage token="" navigate={navigate} />;
  }

  // 2. Landing, Pricing & Registration Pages
  if (currentPath === '/' || currentPath === '') {
    return <LandingPage navigate={navigate} />;
  }
  if (currentPath === '/pricing') {
    return <PricingPage navigate={navigate} />;
  }
  if (currentPath === '/terms') {
    return <LegalPage doc="terms" navigate={navigate} />;
  }
  if (currentPath === '/privacy') {
    return <LegalPage doc="privacy" navigate={navigate} />;
  }
  if (currentPath === '/refund-policy') {
    return <LegalPage doc="refund" navigate={navigate} />;
  }
  if (currentPath === '/videos' || currentPath === '/help/videos') {
    return <TutorialVideosPage navigate={navigate} publicView />;
  }
  if (currentPath === '/register' || currentPath === '/register-company') {
    return <RegisterCompanyPage navigate={navigate} />;
  }
  if (currentPath === '/forgot-password') {
    return <ForgotPasswordPage navigate={navigate} />;
  }

  // 3. Dedicated Login Pages
  if (currentPath === '/login' || currentPath === '/login/admin' || currentPath === '/admin-login') {
    return <AdminLoginPage navigate={navigate} />;
  }
  if (currentPath === '/login/courier' || currentPath === '/courier-login' || currentPath === '/courier/login') {
    return <CourierLoginPage navigate={navigate} />;
  }

  // 4. Authenticated Application Layout.
  // Company area renders inside the design-direction-A shell (sidebar + topbar
  // + mobile bottom tabs). The courier area keeps the legacy header/sidebar.
  const workspace = (
    <>
        {/* Admin Routes with Strict AdminRouteGuard */}
          {(currentPath === '/dashboard' || currentPath === '/admin/dashboard' || currentPath === '/admin') && (
            <AdminRouteGuard navigate={navigate}>
              <PermissionGuard permission="dashboard.view">
                <AdminDashboardPage navigate={navigate} />
              </PermissionGuard>
            </AdminRouteGuard>
          )}

          {(currentPath === '/subscription' || currentPath === '/admin/subscription') && (
            <AdminRouteGuard navigate={navigate}>
              <SubscriptionPlansPage navigate={navigate} />
            </AdminRouteGuard>
          )}

          {(currentPath === '/payments' || currentPath === '/admin/payments') && (
            <AdminRouteGuard navigate={navigate}>
              <PaymentHistoryPage navigate={navigate} />
            </AdminRouteGuard>
          )}

          {(currentPath === '/merchants' || currentPath === '/admin/merchants') && (
            <AdminRouteGuard navigate={navigate}>
              <PermissionGuard permission={["merchants.view", "merchant_settlements.view"]}>
                <MerchantsPage />
              </PermissionGuard>
            </AdminRouteGuard>
          )}

          {(currentPath === '/couriers' || currentPath === '/admin/couriers') && (
            <AdminRouteGuard navigate={navigate}>
              <PermissionGuard permission="couriers.view">
                <CouriersPage />
              </PermissionGuard>
            </AdminRouteGuard>
          )}

          {(currentPath === '/orders' || currentPath === '/admin/orders') && (
            <AdminRouteGuard navigate={navigate}>
              <PermissionGuard permission="orders.view">
                <OrdersFoundationPage />
              </PermissionGuard>
            </AdminRouteGuard>
          )}

          {(currentPath === '/shipment-imports' || currentPath === '/admin/shipment-imports') && (
            <AdminRouteGuard navigate={navigate}>
              <PermissionGuard permission="orders.create">
                <ShipmentImportsPage />
              </PermissionGuard>
            </AdminRouteGuard>
          )}

          {(currentPath.startsWith('/orders/') || currentPath.startsWith('/admin/orders/')) && (
            <AdminRouteGuard navigate={navigate}>
              <OrdersFoundationPage
                initialOrderId={
                  currentPath.startsWith('/admin/orders/')
                    ? currentPath.replace('/admin/orders/', '')?.split('?')[0]
                    : currentPath.replace('/orders/', '')?.split('?')[0]
                }
              />
            </AdminRouteGuard>
          )}

          {(currentPath === '/collections' || currentPath === '/admin/collections') && (
            <AdminRouteGuard navigate={navigate}>
              <PermissionGuard permission="courier_settlements.view">
                <CollectionsPage navigate={navigate} />
              </PermissionGuard>
            </AdminRouteGuard>
          )}

          {(currentPath === '/returns' || currentPath === '/admin/returns') && (
            <AdminRouteGuard navigate={navigate}>
              <PermissionGuard permission="returns.view">
                <ReturnsPage />
              </PermissionGuard>
            </AdminRouteGuard>
          )}

          {(currentPath === '/reports' || currentPath === '/admin/reports') && (
            <AdminRouteGuard navigate={navigate}>
              <PermissionGuard permission="reports.view">
                <ReportsPage />
              </PermissionGuard>
            </AdminRouteGuard>
          )}

          {(currentPath === '/activity' || currentPath === '/admin/activity') && (
            <AdminRouteGuard navigate={navigate}>
              <PermissionGuard permission="company_settings.view">
                <ActivityLogPage navigate={navigate} />
              </PermissionGuard>
            </AdminRouteGuard>
          )}

          {(currentPath === '/settings' || currentPath === '/admin/settings') && (
            <AdminRouteGuard navigate={navigate}>
              <PermissionGuard permission="company_settings.view">
                <SettingsPage />
              </PermissionGuard>
            </AdminRouteGuard>
          )}
          {(currentPath === '/employees' || currentPath === '/admin/employees') && (
            <AdminRouteGuard navigate={navigate}>
              <PermissionGuard permission="employees.view">
                <EmployeesPage />
              </PermissionGuard>
            </AdminRouteGuard>
          )}

          {/* Courier Routes with Strict CourierRouteGuard */}
          {currentPath.startsWith('/courier/qr/') && (
            <CourierRouteGuard navigate={navigate}>
              <CourierQRHandler
                token={currentPath.replace('/courier/qr/', '').split('?')[0]}
                navigate={navigate}
              />
            </CourierRouteGuard>
          )}
  
          {(currentPath === '/courier/dashboard' || currentPath === '/courier') && (
            <CourierRouteGuard navigate={navigate}>
              <CourierDashboardPage navigate={navigate} />
            </CourierRouteGuard>
          )}

          {currentPath === '/courier/orders' && (
            <CourierRouteGuard navigate={navigate}>
              <CourierOrdersPage navigate={navigate} />
            </CourierRouteGuard>
          )}

          {currentPath === '/courier/returns' && (
            <CourierRouteGuard navigate={navigate}>
              <CourierDashboardPage navigate={navigate} />
            </CourierRouteGuard>
          )}

          {currentPath.startsWith('/courier/orders/') && (
            <CourierRouteGuard navigate={navigate}>
              <CourierOrderDetailPage
                orderId={currentPath.replace('/courier/orders/', '')?.split('?')[0]}
                navigate={navigate}
              />
            </CourierRouteGuard>
          )}

          {/* Fallback 404 Route for unrecognized internal paths */}
          {![
            '/dashboard', '/admin/dashboard', '/admin',
            '/subscription', '/admin/subscription',
            '/payments', '/admin/payments',
            '/videos',
            '/orders', '/admin/orders',
            '/shipment-imports', '/admin/shipment-imports',
            '/merchants', '/admin/merchants',
            '/couriers', '/admin/couriers',
            '/collections', '/admin/collections',
            '/returns', '/admin/returns',
            '/reports', '/admin/reports',
            '/activity', '/admin/activity',
            '/settings', '/admin/settings',
            '/employees', '/admin/employees',
            '/courier', '/courier/dashboard',
            '/courier/orders', '/courier/returns'
          ].includes(currentPath) &&
            !currentPath.startsWith('/orders/') &&
            !currentPath.startsWith('/admin/orders/') &&
            !currentPath.startsWith('/courier/orders/') && (
              <div className="min-h-[50vh] flex flex-col items-center justify-center text-center p-8 bg-white border border-slate-200 rounded-2xl">
                <h2 className="text-xl font-bold text-slate-800 mb-2">الصفحة المطلوبة غير موجودة</h2>
                <p className="text-sm text-slate-500 font-medium mb-6">لم يتم العثور على المسار: <code className="bg-slate-100 px-2 py-1 rounded text-blue-600">{currentPath}</code></p>
                <button
                  onClick={() => navigate(adminSession ? '/admin/dashboard' : courierSession ? '/courier/dashboard' : '/')}
                  className="px-6 py-2.5 bg-[#2563EB] hover:bg-[#1D4ED8] shadow-[0_4px_12px_rgba(37,99,235,0.2)] hover:shadow-[0_4px_16px_rgba(37,99,235,0.3)] hover:-translate-y-0.5 transition-all duration-200 text-white rounded-xl text-xs font-bold transition shadow-sm"
                >
                  العودة إلى لوحة التحكم
                </button>
              </div>
            )}
    </>
  );

  // '/couriers' is the company's courier list, not the courier app: match the
  // courier area exactly so it does not swallow the company page.
  const isCourierArea = currentPath === '/courier' || currentPath.startsWith('/courier/');
  if (!isCourierArea) {
    return (
      <CompanyLayout activePath={currentPath} onNavigate={navigate}>
        {workspace}
      </CompanyLayout>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col antialiased">
      <Header
        navigate={navigate}
        currentPath={currentPath}
        onToggleMobileMenu={() => setMobileMenuOpen(prev => !prev)}
      />
      <div className="flex-1 flex max-w-7xl w-full mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-6 gap-6">
        <Sidebar
          currentPath={currentPath}
          navigate={navigate}
          mobileOpen={mobileMenuOpen}
          onCloseMobile={() => setMobileMenuOpen(false)}
        />
        <main className="flex-1 min-w-0 pb-16 md:pb-6">{workspace}</main>
      </div>
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <LanguageProvider>
        <ToastProvider>
          <AuthProvider>
            <SuperAdminProvider>
              <NotificationProvider>
                <AppRouter />
                <SupportWidget />
              </NotificationProvider>
            </SuperAdminProvider>
          </AuthProvider>
        </ToastProvider>
      </LanguageProvider>
    </ErrorBoundary>
  );
}
