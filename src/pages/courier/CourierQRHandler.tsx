import React, { useEffect, useState } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { db } from '../../lib/db';
import { safeFetchJson } from '../../utils/apiClient';
import { supabase } from '../../lib/supabase';
import { Truck, AlertTriangle, ArrowRight } from 'lucide-react';

interface CourierQRHandlerProps {
  token: string;
  navigate: (path: string) => void;
}

export const CourierQRHandler: React.FC<CourierQRHandlerProps> = ({ token, navigate }) => {
  const { courierSession } = useAuth();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    const resolveQR = async () => {
      try {
        if (!courierSession || !courierSession.courier || !courierSession.company) {
          setError('يجب تسجيل الدخول كمندوب أولاً.');
          setLoading(false);
          return;
        }

        // Resolved on the server, which checks that this shipment belongs to the
        // courier's own company and is assigned to them.
        const { data: sess } = await supabase.auth.getSession();
        const accessToken = sess?.session?.access_token;
        if (!accessToken) {
          setError('يجب تسجيل الدخول كمندوب أولاً.');
          setLoading(false);
          return;
        }

        const { ok, data } = await safeFetchJson<any>(
          `/api/courier/resolve-token/${encodeURIComponent(token)}`,
          { headers: { Authorization: `Bearer ${accessToken}` } }
        );

        if (!mounted) return;

        if (ok && data?.success && data?.order_id) {
          navigate(`/courier/orders/${data.order_id}`);
        } else {
          setLoading(false);
          setError(data?.error || 'هذه الشحنة ليست تابعة لك');
        }
      } catch (err) {
        if (mounted) {
          setLoading(false);
          setError('فشل في الاتصال بالخادم.');
        }
      }
    };
    resolveQR();
    return () => { mounted = false; };
  }, [token, courierSession, navigate]);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-4 border-emerald-600 border-t-transparent rounded-xl animate-spin" />
          <p className="text-sm font-semibold text-slate-600">جاري التحقق من بيانات الشحنة...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4" dir="rtl">
      <div className="w-full max-w-sm bg-white border border-slate-200 rounded-3xl p-6 text-center shadow-xl">
        <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-rose-50 border border-rose-100 text-rose-600 mb-4">
          <AlertTriangle className="w-8 h-8" />
        </div>
        <h1 className="text-xl font-black text-slate-900 mb-2">{error || 'حدث خطأ'}</h1>
        <button
          onClick={() => navigate('/courier/dashboard')}
          className="mt-6 w-full py-3 px-4 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-sm font-bold transition flex items-center justify-center gap-2"
        >
          <span>العودة للوحة التحكم</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
