export const PERMISSION_MODULES = [
  {
    id: 'dashboard',
    name: 'لوحة التحكم',
    permissions: [{ id: 'dashboard.view', name: 'عرض لوحة التحكم' }],
  },
  {
    id: 'orders',
    name: 'الشحنات والطلبات',
    permissions: [
      { id: 'orders.view', name: 'عرض الشحنات' },
      { id: 'orders.create', name: 'إنشاء شحنة' },
      { id: 'orders.edit', name: 'تعديل شحنة' },
      { id: 'orders.delete', name: 'حذف شحنة' },
      { id: 'orders.assign_courier', name: 'تعيين مندوب' },
      { id: 'orders.change_status', name: 'تغيير الحالة' },
      { id: 'orders.add_note', name: 'إضافة ملاحظة' },
      { id: 'orders.print', name: 'طباعة بوليصة' },
    ],
  },
  {
    id: 'couriers',
    name: 'المناديب',
    permissions: [
      { id: 'couriers.view', name: 'عرض المناديب' },
      { id: 'couriers.create', name: 'إضافة مندوب' },
      { id: 'couriers.edit', name: 'تعديل مندوب' },
      { id: 'couriers.disable', name: 'تعطيل مندوب' },
      { id: 'couriers.assign_orders', name: 'إسناد شحنات لمندوب' },
    ],
  },
  {
    id: 'merchants',
    name: 'التجار',
    permissions: [
      { id: 'merchants.view', name: 'عرض التجار' },
      { id: 'merchants.create', name: 'إضافة تاجر' },
      { id: 'merchants.edit', name: 'تعديل تاجر' },
      { id: 'merchants.disable', name: 'تعطيل تاجر' },
    ],
  },
  {
    id: 'returns',
    name: 'المرتجعات',
    permissions: [
      { id: 'returns.view', name: 'عرض المرتجعات' },
      { id: 'returns.create', name: 'إنشاء مرتجع' },
      { id: 'returns.edit', name: 'تعديل مرتجع' },
      { id: 'returns.cancel', name: 'إلغاء مرتجع' },
      { id: 'returns.print', name: 'طباعة مرتجع' },
    ],
  },
  {
    id: 'settlements',
    name: 'التسويات والحسابات',
    permissions: [
      { id: 'merchant_settlements.view', name: 'عرض تسويات التجار' },
      { id: 'merchant_settlements.create', name: 'إنشاء تسوية تاجر' },
      { id: 'merchant_settlements.edit', name: 'تعديل تسوية تاجر' },
      { id: 'courier_settlements.view', name: 'عرض تسويات المناديب' },
      { id: 'courier_settlements.create', name: 'إنشاء تسوية مندوب' },
      { id: 'courier_settlements.edit', name: 'تعديل تسوية مندوب' },
    ],
  },
  {
    id: 'shipping_settings',
    name: 'إعدادات الشحن',
    permissions: [
      { id: 'shipping_settings.view', name: 'عرض إعدادات الشحن' },
      { id: 'shipping_settings.edit', name: 'تعديل إعدادات الشحن' },
    ],
  },
  {
    id: 'reports',
    name: 'التقارير',
    permissions: [
      { id: 'reports.view', name: 'عرض التقارير' },
      { id: 'reports.export', name: 'تصدير التقارير (Excel/PDF)' },
    ],
  },
  {
    id: 'employees',
    name: 'الموظفين',
    permissions: [
      { id: 'employees.view', name: 'عرض الموظفين' },
      { id: 'employees.create', name: 'إنشاء موظف' },
      { id: 'employees.edit', name: 'تعديل بيانات موظف' },
      { id: 'employees.disable', name: 'تعطيل موظف' },
      { id: 'employees.reset_password', name: 'إعادة تعيين كلمة مرور موظف' },
      { id: 'employees.permissions', name: 'إدارة صلاحيات موظف' },
    ],
  },
  {
    id: 'company_settings',
    name: 'إعدادات الشركة',
    permissions: [
      { id: 'company_settings.view', name: 'عرض إعدادات الشركة' },
      { id: 'company_settings.edit', name: 'تعديل إعدادات الشركة' },
    ],
  },
];

export const hasPermission = (profile: any, permission: string): boolean => {
  if (!profile) return false;
  if (profile.role === 'super_admin') return true;
  if (profile.role === 'admin') {
    // A company admin is the owner unless the record explicitly says otherwise.
    // Missing/null is_owner must never lock an admin out.
    if (profile.is_owner !== false) return true;
    // Explicitly restricted admin (employee with a permission list).
    if (Array.isArray(profile.permissions) && profile.permissions.length > 0) {
      return profile.permissions.includes(permission);
    }
    // is_owner === false with no permission list at all: nothing restricts this
    // account, so it keeps full access rather than being locked out of the app.
    return true;
  }
  return false;
};
