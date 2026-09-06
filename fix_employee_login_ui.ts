import fs from 'fs';
let code = fs.readFileSync('src/pages/admin/EmployeesPage.tsx', 'utf-8');

// Change the hint for username to show the full email
code = code.replace(
  /<label className="block text-xs font-bold text-slate-700 mb-2">اسم المستخدم \(للدخول\)<\/label>/,
  '<label className="block text-xs font-bold text-slate-700 mb-2">اسم المستخدم (للدخول)</label>'
);
code = code.replace(
  /onChange=\{e => setUsername\(e\.target\.value\.trim\(\)\.toLowerCase\(\)\)\}/,
  'onChange={e => setUsername(e.target.value.trim().toLowerCase())}'
);
code = code.replace(
  /className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500"/,
  'className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500"'
);

// Actually, let's just add a small text hint below the username input
if (!code.includes('employee.delixa.app')) {
  code = code.replace(
    /onChange=\{e => setUsername\(e\.target\.value\.trim\(\)\.toLowerCase\(\)\)\}\s+className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2\.5 text-sm outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500"\s*\/>/,
    `onChange={e => setUsername(e.target.value.trim().toLowerCase())}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500"
                    />
                    {username && (
                      <p className="text-[10px] text-emerald-600 mt-1 font-medium text-left" dir="ltr">
                        {username}@employee.delixa.app
                      </p>
                    )}`
  );
  fs.writeFileSync('src/pages/admin/EmployeesPage.tsx', code);
}
