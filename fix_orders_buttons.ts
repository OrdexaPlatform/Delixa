import fs from 'fs';
let code = fs.readFileSync('src/pages/admin/OrdersFoundationPage.tsx', 'utf-8');

if (!code.includes('import { hasPermission }')) {
  code = code.replace(
    /import \{ useAuth \} from '\.\.\/\.\.\/contexts\/AuthContext';/,
    "import { useAuth } from '../../contexts/AuthContext';\nimport { hasPermission } from '../../lib/permissions';"
  );
  
  // Create Order Button
  code = code.replace(
    /<button\s+onClick=\{openAddModal\}\s+className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-xl text-sm font-bold transition-all shadow-sm">/,
    `{hasPermission(session?.profile, 'orders.create') && (
      <button onClick={openAddModal} className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-xl text-sm font-bold transition-all shadow-sm">`
  );
  code = code.replace(
    /إضافة شحنة\s*<\/button>/,
    "إضافة شحنة\n          </button>\n        )}"
  );
  
  // Delete Button
  code = code.replace(
    /<button\s+onClick=\{handleDeleteSelected\}\s+className="flex items-center gap-2 px-3 py-1\.5 text-sm font-bold text-red-600 bg-red-50 hover:bg-red-100 rounded-lg transition-colors">/,
    `{hasPermission(session?.profile, 'orders.delete') && (
      <button onClick={handleDeleteSelected} className="flex items-center gap-2 px-3 py-1.5 text-sm font-bold text-red-600 bg-red-50 hover:bg-red-100 rounded-lg transition-colors">`
  );
  code = code.replace(
    /حذف المحددة\s*<\/button>/,
    "حذف المحددة\n          </button>\n        )}"
  );

  // Quick Action Buttons inside the table
  // Assign Courier
  code = code.replace(
    /<button\s+onClick=\{[(][)] => openAssignModal[(]order[)][]}\s+title="تعيين مندوب"\s+className="p-1\.5 text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors"\s*>/g,
    `{hasPermission(session?.profile, 'orders.assign_courier') && (
      <button onClick={() => openAssignModal(order)} title="تعيين مندوب" className="p-1.5 text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors">`
  );
  // We need to carefully balance the brackets. It's better to just do manual check or a simpler replace.
  
  fs.writeFileSync('src/pages/admin/OrdersFoundationPage.tsx', code);
}
