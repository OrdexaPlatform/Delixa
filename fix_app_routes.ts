import fs from 'fs';
let code = fs.readFileSync('src/App.tsx', 'utf-8');

if (!code.includes('import { PermissionGuard }')) {
  code = code.replace(
    /import \{ AdminRouteGuard \} from '\.\/components\/auth\/AdminRouteGuard';/,
    "import { AdminRouteGuard } from './components/auth/AdminRouteGuard';\nimport { PermissionGuard } from './components/auth/PermissionGuard';"
  );

  code = code.replace(/<Route path="\/dashboard" element=\{<AdminDashboardPage \/>\} \/>/g, '<Route path="/dashboard" element={<PermissionGuard permission="dashboard.view"><AdminDashboardPage /></PermissionGuard>} />');
  code = code.replace(/<Route path="\/orders" element=\{<OrdersFoundationPage \/>\} \/>/g, '<Route path="/orders" element={<PermissionGuard permission="orders.view"><OrdersFoundationPage /></PermissionGuard>} />');
  code = code.replace(/<Route path="\/shipment-imports" element=\{<ShipmentImportsPage \/>\} \/>/g, '<Route path="/shipment-imports" element={<PermissionGuard permission="orders.create"><ShipmentImportsPage /></PermissionGuard>} />');
  code = code.replace(/<Route path="\/merchants" element=\{<MerchantsPage \/>\} \/>/g, '<Route path="/merchants" element={<PermissionGuard permission="merchants.view"><MerchantsPage /></PermissionGuard>} />');
  code = code.replace(/<Route path="\/couriers" element=\{<CouriersPage \/>\} \/>/g, '<Route path="/couriers" element={<PermissionGuard permission="couriers.view"><CouriersPage /></PermissionGuard>} />');
  code = code.replace(/<Route path="\/returns" element=\{<ReturnsPage \/>\} \/>/g, '<Route path="/returns" element={<PermissionGuard permission="returns.view"><ReturnsPage /></PermissionGuard>} />');
  code = code.replace(/<Route path="\/reports" element=\{<ReportsPage \/>\} \/>/g, '<Route path="/reports" element={<PermissionGuard permission="reports.view"><ReportsPage /></PermissionGuard>} />');
  code = code.replace(/<Route path="\/activity" element=\{<ActivityLogPage \/>\} \/>/g, '<Route path="/activity" element={<PermissionGuard permission="company_settings.view"><ActivityLogPage /></PermissionGuard>} />');
  code = code.replace(/<Route path="\/employees" element=\{<EmployeesPage \/>\} \/>/g, '<Route path="/employees" element={<PermissionGuard permission="employees.view"><EmployeesPage /></PermissionGuard>} />');
  code = code.replace(/<Route path="\/settings" element=\{<SettingsPage \/>\} \/>/g, '<Route path="/settings" element={<PermissionGuard permission="company_settings.view"><SettingsPage /></PermissionGuard>} />');

  fs.writeFileSync('src/App.tsx', code);
}
