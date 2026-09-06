import fs from 'fs';
let code = fs.readFileSync('src/pages/auth/AdminLoginPage.tsx', 'utf-8');

code = code.replace(
  /type="email"/,
  'type="text" // Can be email or username'
);

code = code.replace(
  /const normalizedEmail = email\.trim\(\)\.toLowerCase\(\);/,
  `let normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail.includes('@')) {
      normalizedEmail = \`\${normalizedEmail}@employee.delixa.app\`;
    }`
);

// We need to also update AuthContext because AuthContext also has normalization
// Wait, AuthContext's loginAdmin takes 'email', and it normalizes it. It's safer to do it in AdminLoginPage before calling loginAdmin.
// Actually, I can just modify AdminLoginPage to pass the normalized email.

code = code.replace(
  /await loginAdmin\(email, password\)/,
  'await loginAdmin(normalizedEmail, password)'
);

fs.writeFileSync('src/pages/auth/AdminLoginPage.tsx', code);
