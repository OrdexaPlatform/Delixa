import fs from 'fs';
let code = fs.readFileSync('src/pages/auth/AdminLoginPage.tsx', 'utf-8');

code = code.replace(/let parsedEmail = email.*?const res = await loginAdmin\(parsedEmail, password\);/s, 'const res = await loginAdmin(email.trim().toLowerCase(), password);');

fs.writeFileSync('src/pages/auth/AdminLoginPage.tsx', code);
