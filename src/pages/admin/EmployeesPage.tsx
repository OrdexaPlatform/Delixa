import React, { useState, useEffect } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { supabase } from '../../lib/supabase';
import { Plus, Edit2, KeyRound, ShieldAlert, Check, X, ShieldCheck } from 'lucide-react';
import { safeFetchJson } from '../../utils/apiClient';
import { PERMISSION_MODULES, hasPermission } from '../../lib/permissions';

export const EmployeesPage: React.FC = () => {
  const { session } = useAuth();
  const [employees, setEmployees] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);
  const [editingEmployee, setEditingEmployee] = useState<any | null>(null);
  
  // Form State
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [status, setStatus] = useState('active');
  const [selectedPermissions, setSelectedPermissions] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchEmployees();
  }, [session]);

  const fetchEmployees = async () => {
    if (!session?.company?.id) return;
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('company_id', session.company.id)
        .eq('role', 'admin')
        .order('created_at', { ascending: true });
        
      if (!error && data) {
        setEmployees(data);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const openAddModal = () => {
    setEditingEmployee(null);
    setFullName('');
    setUsername('');
    setEmail('');
    setPassword('');
    setPhone('');
    setStatus('active');
    setSelectedPermissions([]);
    setError(null);
    setIsModalOpen(true);
  };

  const openEditModal = (emp: any) => {
    setEditingEmployee(emp);
    setFullName(emp.full_name || '');
    setUsername(''); // Cannot edit username easily
    setPassword(''); // Hidden
    setPhone(emp.phone || '');
    setStatus(emp.status || 'active');
    setSelectedPermissions(emp.permissions || []);
    setError(null);
    setIsModalOpen(true);
  };

  const openPasswordModal = (emp: any) => {
    setEditingEmployee(emp);
    setPassword('');
    setError(null);
    setIsPasswordModalOpen(true);
  };

  const togglePermission = (permId: string) => {
    if (selectedPermissions.includes(permId)) {
      setSelectedPermissions(selectedPermissions.filter(p => p !== permId));
    } else {
      setSelectedPermissions([...selectedPermissions, permId]);
    }
  };

  const toggleModulePermissions = (moduleId: string, enable: boolean) => {
    const mod = PERMISSION_MODULES.find(m => m.id === moduleId);
    if (!mod) return;
    const modPerms = mod.permissions.map(p => p.id);
    if (enable) {
      const newPerms = new Set([...selectedPermissions, ...modPerms]);
      setSelectedPermissions(Array.from(newPerms));
    } else {
      setSelectedPermissions(selectedPermissions.filter(p => !modPerms.includes(p)));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    
    try {
      const { data: authData } = await supabase.auth.getSession();
      const token = authData.session?.access_token;
      
      if (editingEmployee) {
        const { ok, data } = await safeFetchJson<any>(`/api/admin/update-employee/${editingEmployee.id}`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`
          },
          body: JSON.stringify({
            full_name: fullName,
            email,
            phone,
            status,
            permissions: selectedPermissions
          })
        });
        
        if (ok && data?.success) {
          setIsModalOpen(false);
          fetchEmployees();
        } else {
          setError(data?.error || 'فشل تحديث بيانات الموظف');
        }
      } else {
        const { ok, data } = await safeFetchJson<any>('/api/admin/create-employee', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`
          },
          body: JSON.stringify({
            full_name: fullName,
            username,
            email,
            password,
            phone,
            company_id: session?.company?.id,
            permissions: selectedPermissions
          })
        });
        
        if (ok && data?.success) {
          setIsModalOpen(false);
          fetchEmployees();
        } else {
          setError(data?.error || 'فشل إنشاء حساب الموظف');
        }
      }
    } catch (err: any) {
      setError('حدث خطأ غير متوقع');
    } finally {
      setSubmitting(false);
    }
  };
  
  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password) return setError('كلمة المرور مطلوبة');
    
    setSubmitting(true);
    setError(null);
    try {
      const { data: authData } = await supabase.auth.getSession();
      const { ok, data } = await safeFetchJson<any>(`/api/admin/reset-employee-password/${editingEmployee.id}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${authData.session?.access_token}`
        },
        body: JSON.stringify({ password })
      });
      
      if (ok && data?.success) {
        setIsPasswordModalOpen(false);
      } else {
        setError(data?.error || 'فشل تغيير كلمة المرور');
      }
    } catch (err) {
      setError('حدث خطأ غير متوقع');
    } finally {
      setSubmitting(false);
    }
  };

  const canManage = hasPermission(session?.profile, 'employees.edit') || session?.profile.is_owner;
  const canCreate = hasPermission(session?.profile, 'employees.create') || session?.profile.is_owner;

  return (
    <div className="p-6">
      <div className="flex justify-between items-center mb-6">
        <div>
          <h1 className="text-2xl font-black text-slate-900">إدارة الموظفين</h1>
          <p className="text-sm text-slate-500 mt-1">التحكم في حسابات موظفي الشركة وصلاحياتهم</p>
        </div>
        {canCreate && (
          <button onClick={openAddModal} className="flex items-center gap-2 bg-slate-900 text-white px-4 py-2 rounded-xl text-sm font-bold hover:bg-slate-800 transition-colors">
            <Plus className="w-4 h-4" />
            إضافة موظف
          </button>
        )}
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-right">
            <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
              <tr>
                <th className="px-6 py-4">اسم الموظف</th>
                <th className="px-6 py-4">رقم الهاتف</th>
                <th className="px-6 py-4">النوع</th>
                <th className="px-6 py-4">الحالة</th>
                <th className="px-6 py-4">تاريخ الإنشاء</th>
                {canManage && <th className="px-6 py-4">إجراءات</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {employees.map(emp => (
                <tr key={emp.id} className="hover:bg-slate-50/50 transition-colors">
                  <td className="px-6 py-4 font-bold text-slate-900 flex items-center gap-3">
                    <div className="w-8 h-8 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold">
                      {emp.full_name.charAt(0)}
                    </div>
                    {emp.full_name}
                  </td>
                  <td className="px-6 py-4 text-slate-600">{emp.phone || '-'}</td>
                  <td className="px-6 py-4">
                    {emp.is_owner ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-amber-100 text-amber-800">
                        <ShieldAlert className="w-3.5 h-3.5" />
                        مدير النظام
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-slate-100 text-slate-700">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        موظف
                      </span>
                    )}
                  </td>
                  <td className="px-6 py-4">
                    {emp.status === 'active' ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-emerald-100 text-emerald-700">
                        نشط
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-red-100 text-red-700">
                        معطل
                      </span>
                    )}
                  </td>
                  <td className="px-6 py-4 text-slate-500">
                    {new Date(emp.created_at).toLocaleDateString('ar-EG')}
                  </td>
                  {canManage && (
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => openEditModal(emp)}
                          className="p-2 text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors"
                          title="تعديل الصلاحيات"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        {!emp.is_owner && hasPermission(session?.profile, 'employees.reset_password') && (
                          <button
                            onClick={() => openPasswordModal(emp)}
                            className="p-2 text-slate-400 hover:text-amber-600 hover:bg-amber-50 rounded-lg transition-colors"
                            title="تغيير كلمة المرور"
                          >
                            <KeyRound className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  )}
                </tr>
              ))}
              {employees.length === 0 && !loading && (
                <tr>
                  <td colSpan={6} className="px-6 py-8 text-center text-slate-500">لا يوجد موظفين حالياً</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-start justify-center p-4 sm:p-6 bg-slate-900/50 backdrop-blur-sm overflow-y-auto" style={{ alignItems: "flex-start" }}>
          <div className="bg-white rounded-3xl w-full max-w-4xl shadow-2xl flex flex-col relative my-4 sm:my-8" style={{ maxHeight: "calc(100vh - 4rem)" }}>
            <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center bg-white z-20 shrink-0 rounded-t-3xl">
              <h2 className="text-lg font-bold text-slate-900">{editingEmployee ? 'تعديل موظف' : 'إضافة موظف جديد'}</h2>
              <button onClick={() => setIsModalOpen(false)} className="p-2 text-slate-400 hover:bg-slate-100 rounded-xl">
                <X className="w-5 h-5" />
              </button>
            </div>
            
            <div className="overflow-y-auto p-6 grow relative">
              <form id="employee-form" onSubmit={handleSubmit}>
              {error && (
                <div className="mb-6 p-4 bg-red-50 text-red-700 rounded-xl text-sm font-semibold border border-red-100 flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4" />
                  {error}
                </div>
              )}
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-2">اسم الموظف بالكامل</label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={e => setFullName(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500"
                  />
                </div>
                {!editingEmployee && (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-2">اسم المستخدم (للدخول)</label>
                    <input
                      type="text"
                      required
                      value={username}
                      onChange={e => setUsername(e.target.value.trim().toLowerCase())}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500"
                    />
                    
                  </div>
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
                    <label className="block text-xs font-bold text-slate-700 mb-2">كلمة المرور</label>
                    <input
                      type="password"
                      required
                      value={password}
                      onChange={e => setPassword(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500"
                    />
                  </div>
                )}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-2">رقم الهاتف (اختياري)</label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={e => setPhone(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500"
                  />
                </div>
                {editingEmployee && !editingEmployee.is_owner && hasPermission(session?.profile, 'employees.disable') && (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-2">حالة الحساب</label>
                    <select
                      value={status}
                      onChange={e => setStatus(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500"
                    >
                      <option value="active">نشط</option>
                      <option value="disabled">معطل</option>
                    </select>
                  </div>
                )}
              </div>

              {(!editingEmployee || !editingEmployee.is_owner) && (
                <div>
                  <div className="flex justify-between items-end mb-4">
                    <h3 className="text-base font-bold text-slate-900">صلاحيات الموظف</h3>
                    <span className="text-xs font-semibold text-slate-500 bg-slate-100 px-3 py-1 rounded-lg">
                      {selectedPermissions.length} صلاحيات محددة
                    </span>
                  </div>
                  
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {PERMISSION_MODULES.map(module => {
                      const allSelected = module.permissions.every(p => selectedPermissions.includes(p.id));
                      const someSelected = module.permissions.some(p => selectedPermissions.includes(p.id));
                      
                      return (
                        <div key={module.id} className="border border-slate-200 rounded-xl p-4 bg-white">
                          <div className="flex justify-between items-center mb-3 pb-3 border-b border-slate-100">
                            <h4 className="text-sm font-bold text-slate-800">{module.name}</h4>
                            <button
                              type="button"
                              onClick={() => toggleModulePermissions(module.id, !allSelected)}
                              className={`text-xs font-bold ${allSelected ? 'text-red-600' : 'text-emerald-600'}`}
                            >
                              {allSelected ? 'إلغاء الكل' : 'تحديد الكل'}
                            </button>
                          </div>
                          <div className="space-y-2">
                            {module.permissions.map(perm => (
                              <label key={perm.id} className="flex items-center gap-2 cursor-pointer group" onClick={(e) => { e.preventDefault(); togglePermission(perm.id); }}>
                                <div className={`w-4 h-4 rounded border flex items-center justify-center transition-colors ${selectedPermissions.includes(perm.id) ? 'bg-emerald-600 border-emerald-600 text-white' : 'border-slate-300 bg-white group-hover:border-emerald-500'}`}>
                                  {selectedPermissions.includes(perm.id) && <Check className="w-3 h-3" />}
                                </div>
                                <span className="text-xs text-slate-700 font-medium select-none">{perm.name}</span>
                              </label>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
              
            </form>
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
            </div>
          </div>
        </div>
      )}

      {isPasswordModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm">
          <div className="bg-white rounded-3xl w-full max-w-sm shadow-2xl overflow-hidden p-6">
            <h2 className="text-lg font-bold text-slate-900 mb-4">تغيير كلمة المرور</h2>
            <form onSubmit={handlePasswordSubmit}>
              {error && (
                <div className="mb-4 p-3 bg-red-50 text-red-700 rounded-xl text-xs font-semibold border border-red-100">
                  {error}
                </div>
              )}
              <div className="mb-4">
                <label className="block text-xs font-bold text-slate-700 mb-2">كلمة المرور الجديدة</label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm outline-none focus:border-emerald-500"
                />
              </div>
              <div className="flex justify-end gap-2 mt-6">
                <button
                  type="button"
                  onClick={() => setIsPasswordModalOpen(false)}
                  className="px-4 py-2 text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-xl"
                >
                  {submitting ? 'جاري الحفظ...' : 'تأكيد التغيير'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
