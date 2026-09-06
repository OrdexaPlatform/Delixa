import fs from 'fs';
let code = fs.readFileSync('src/App.tsx', 'utf-8');

code = code.replace(
  /'\/settings', '\/admin\/settings',/,
  `'/settings', '/admin/settings',\n            '/employees', '/admin/employees',`
);

fs.writeFileSync('src/App.tsx', code);
