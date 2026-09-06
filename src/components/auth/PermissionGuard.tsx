import React from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { ShieldAlert } from 'lucide-react';
import { hasPermission } from '../../lib/permissions';

interface PermissionGuardProps {
  children: React.ReactNode;
  permission?: string | string[];
  fallback?: React.ReactNode;
}

export const PermissionGuard: React.FC<PermissionGuardProps> = ({ children, permission, fallback }) => {
  const { session } = useAuth();

  if (!permission) return <>{children}</>;

  const hasAccess = Array.isArray(permission) 
    ? permission.some(p => hasPermission(session?.profile, p))
    : hasPermission(session?.profile, permission);

  if (hasAccess) {
    return <>{children}</>;
  }

  if (fallback !== undefined) {
    return <>{fallback}</>;
  }

  return (
    <div className="p-8 flex items-center justify-center min-h-[50vh]">
      <div className="bg-white p-8 rounded-2xl shadow-sm text-center max-w-md border border-slate-200">
        <div className="w-16 h-16 bg-red-50 text-red-600 rounded-xl flex items-center justify-center mx-auto mb-4">
          <ShieldAlert className="w-8 h-8" />
        </div>
        <h1 className="text-xl font-black text-slate-900 mb-2">عفواً، لا تملك الصلاحية</h1>
        <p className="text-sm text-slate-500">
          لا تملك الصلاحيات الكافية ({permission}) لعرض هذه الصفحة أو الميزة. يرجى التواصل مع إدارة الشركة.
        </p>
      </div>
    </div>
  );
};
