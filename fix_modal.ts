import fs from 'fs';
let code = fs.readFileSync('src/pages/admin/EmployeesPage.tsx', 'utf-8');

const oldModalTop = `<div className="overflow-y-auto p-6 grow relative">
              <form onSubmit={handleSubmit}>`;
const newModalTop = `<div className="overflow-y-auto p-6 grow relative">
              <form id="employee-form" onSubmit={handleSubmit}>`;
code = code.replace(oldModalTop, newModalTop);

const oldFooter = `              <div className="mt-8 flex justify-end gap-3 sticky bottom-0 bg-white pt-4 pb-2 border-t border-slate-100 z-10">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-6 py-2.5 text-sm font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-6 py-2.5 text-sm font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-xl transition-colors disabled:opacity-50"
                >
                  {submitting ? 'جاري الحفظ...' : 'حفظ التغييرات'}
                </button>
              </div>
            </form>
            </div>`;
const newFooter = `            </form>
            </div>
            
            <div className="px-6 py-4 border-t border-slate-100 flex justify-end gap-3 shrink-0 bg-white rounded-b-3xl">
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="px-6 py-2.5 text-sm font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors"
              >
                إلغاء
              </button>
              <button
                type="submit"
                form="employee-form"
                disabled={submitting}
                className="px-6 py-2.5 text-sm font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-xl transition-colors disabled:opacity-50"
              >
                {submitting ? 'جاري الحفظ...' : 'حفظ التغييرات'}
              </button>
            </div>`;
code = code.replace(oldFooter, newFooter);

fs.writeFileSync('src/pages/admin/EmployeesPage.tsx', code);
