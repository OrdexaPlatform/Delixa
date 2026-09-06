import fs from 'fs';
let code = fs.readFileSync('server/app.ts', 'utf-8');

const oldUpdate = `const { full_name, phone, status, permissions, username } = req.body;`;
const newUpdate = `const { full_name, phone, status, permissions, username, email } = req.body;`;
code = code.replace(oldUpdate, newUpdate);

const oldUpdateInsert = `username: username ? username.trim().toLowerCase() : undefined,
        phone: phone || '',
        status: status || 'active',
        permissions: permissions || []`;
const newUpdateInsert = `username: username ? username.trim().toLowerCase() : undefined,
        email: email ? email.trim().toLowerCase() : null,
        phone: phone || '',
        status: status || 'active',
        permissions: permissions || []`;
code = code.replace(oldUpdateInsert, newUpdateInsert);

fs.writeFileSync('server/app.ts', code);
