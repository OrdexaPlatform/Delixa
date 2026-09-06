import fs from 'fs';
let code = fs.readFileSync('src/components/common/Sidebar.tsx', 'utf-8');

if (!code.includes("import { hasPermission } from '../../lib/permissions'")) {
  code = code.replace("import { DelixaLogo } from './DelixaLogo';", "import { DelixaLogo } from './DelixaLogo';\nimport { hasPermission } from '../../lib/permissions';");
  
  // Update adminNavItems to filter based on permissions
  const replacement = `
  const allAdminNavItems: NavItem[] = [
    { id: 'nav-dashboard', path: '/dashboard', label: t.navDashboard, icon: LayoutDashboard, permission: 'dashboard.view' },
    { id: 'nav-orders', path: '/orders', label: t.navOrders, icon: Package, permission: 'orders.view' },
    { id: 'nav-import-shipments', path: '/shipment-imports', label: t.navImportShipments || 'استيراد الشحنات (Excel)', icon: FileSpreadsheet, permission: 'orders.create' },
    { id: 'nav-collections', path: '/collections', label: t.navCollections || 'تحصيلات المناديب', icon: Banknote, permission: 'courier_settlements.view' },
    { id: 'nav-merchants', path: '/merchants', label: t.navMerchants, icon: Store, permission: 'merchants.view' },
    { id: 'nav-couriers', path: '/couriers', label: t.navCouriers, icon: Users, permission: 'couriers.view' },
    { id: 'nav-returns', path: '/returns', label: t.navReturns, icon: RotateCcw, permission: 'returns.view' },
    { id: 'nav-reports', path: '/reports', label: t.navReports, icon: BarChart3, permission: 'reports.view' },
    { id: 'nav-activity', path: '/activity', label: t.navActivity || 'سجل النشاطات', icon: History, permission: 'company_settings.view' },
    { id: 'nav-employees', path: '/employees', label: 'الموظفين', icon: ShieldCheck, permission: 'employees.view' },
    { id: 'nav-settings', path: '/settings', label: t.navSettings, icon: Settings, permission: 'company_settings.view' },
  ];

  const adminNavItems = allAdminNavItems.filter(item => {
    if (!item.permission) return true;
    return hasPermission(session?.profile, item.permission);
  });
  `;

  // We need to carefully replace the existing adminNavItems
  code = code.replace(/const adminNavItems: NavItem\[\] = \[[\s\S]*?\];/m, replacement);
  
  // also add permission to NavItem interface
  code = code.replace(/comingSoon\?: boolean;/g, "comingSoon?: boolean;\n  permission?: string;");
  
  fs.writeFileSync('src/components/common/Sidebar.tsx', code);
}
