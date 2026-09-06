import fs from 'fs';
let code = fs.readFileSync('src/pages/admin/EmployeesPage.tsx', 'utf-8');

// Add email state
code = code.replace(
  `const [username, setUsername] = useState('');\n  const [password, setPassword] = useState('');\n  const [phone, setPhone] = useState('');`,
  `const [username, setUsername] = useState('');\n  const [email, setEmail] = useState('');\n  const [password, setPassword] = useState('');\n  const [phone, setPhone] = useState('');`
);

// Reset email in form opening
code = code.replace(
  `setUsername('');\n    setPassword('');\n    setPhone('');`,
  `setUsername('');\n    setEmail('');\n    setPassword('');\n    setPhone('');`
);

// Populate email in edit
code = code.replace(
  `setUsername(emp.username || '');\n    setPhone(emp.phone || '');`,
  `setUsername(emp.username || '');\n    setEmail(emp.email || '');\n    setPhone(emp.phone || '');`
);

// Add email to request payload
code = code.replace(
  `            username,\n            password,\n            phone,`,
  `            username,\n            email,\n            password,\n            phone,`
);
code = code.replace(
  `            phone,\n            status,`,
  `            email,\n            phone,\n            status,`
);

// Add email input field in UI, after username
const usernameInput = `                  </div>
                )}
                {!editingEmployee && (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-2">كلمة المرور</label>`;
                    
const withEmailInput = `                  </div>
                )}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-2">البريد الإلكتروني (اختياري)</label>
                  <input
                    type="email"
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500"
                  />
                </div>
                {!editingEmployee && (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-2">كلمة المرور</label>`;
                    
code = code.replace(usernameInput, withEmailInput);

// Remove the hardcoded helper text below username input
code = code.replace(
  `{username && (
                      <p className="text-[10px] text-emerald-600 mt-1 font-medium text-left" dir="ltr">
                        {username}@employee.delixa.app
                      </p>
                    )}`,
  ``
);

fs.writeFileSync('src/pages/admin/EmployeesPage.tsx', code);
