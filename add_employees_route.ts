import fs from 'fs';
let code = fs.readFileSync('src/App.tsx', 'utf-8');

if (!code.includes('import { EmployeesPage }')) {
  code = code.replace(
    /import \{ ActivityLogPage \} from '\.\/pages\/admin\/ActivityLogPage';/,
    "import { ActivityLogPage } from './pages/admin/ActivityLogPage';\nimport { EmployeesPage } from './pages/admin/EmployeesPage';"
  );
  
  code = code.replace(
    /<Route path="\/settings" element=\{<SettingsPage \/>\} \/>/,
    "<Route path=\"/settings\" element={<SettingsPage />} />\n                <Route path=\"/employees\" element={<EmployeesPage />} />"
  );
  
  fs.writeFileSync('src/App.tsx', code);
}
