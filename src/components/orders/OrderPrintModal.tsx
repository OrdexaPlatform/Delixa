import React from 'react';
import QRCode from 'react-qr-code';
import { Order, Merchant, Courier } from '../../types';
import { useLanguage } from '../../contexts/LanguageContext';
import { Printer, Package, User, MapPin, Truck, Calendar, X } from 'lucide-react';
import { DelixaLogo } from '../common/DelixaLogo';
import { governorateLabelAr } from '../../lib/labels.mjs';

interface OrderPrintModalProps {
  isOpen: boolean;
  onClose: () => void;
  order: Order | null;
  merchant: Merchant | null;
  courier: Courier | null;
}

export const OrderPrintModal: React.FC<OrderPrintModalProps> = ({
  isOpen,
  onClose,
  order,
  merchant,
  courier,
}) => {
  const { t } = useLanguage();
  
  if (!isOpen || !order) return null;

  // Make sure we have a tracking/confirmation token
  const token = order.confirmation_token || order.id;
  const qrUrl = `${window.location.origin}/courier/qr/${token}`;

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm print:bg-white print:p-0 print:backdrop-blur-none">
      <div className="relative w-full max-w-2xl bg-white rounded-2xl shadow-2xl overflow-y-auto max-h-[90vh] print:max-w-none print:shadow-none print:rounded-none print:max-h-none print:overflow-visible">
        
        {/* Controls - Hidden in print */}
        <div className="sticky top-0 z-10 flex items-center justify-between p-4 bg-slate-50 border-b border-slate-200 print:hidden">
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Printer className="w-4 h-4 text-blue-600" />
            <span>طباعة بوليصة الشحن</span>
          </h2>
          <div className="flex items-center gap-2">
            <button
              onClick={handlePrint}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition flex items-center gap-2 cursor-pointer shadow-lg shadow-blue-600/20"
            >
              <Printer className="w-4 h-4" />
              <span>طباعة الان</span>
            </button>
            <button
              onClick={onClose}
              className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-200 rounded-xl transition cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Printable Content */}
        <div className="p-8 bg-white print:p-0" dir="rtl">
          
          {/* Header */}
          <div className="flex items-start justify-between border-b-2 border-slate-900 pb-6 mb-6">
            <div>
              <div className="flex items-center gap-2 mb-2">
                <DelixaLogo className="w-8 h-8 text-blue-600" />
                <span className="text-2xl font-black text-slate-900 tracking-tight">DELIXA</span>
              </div>
              <div className="text-xs font-bold text-slate-600">بوليصة شحن وتوصيل الطلبات</div>
              <div className="mt-4 space-y-1">
                <div className="text-sm">
                  <span className="text-slate-500">رقم الطلب: </span>
                  <span className="font-bold text-slate-900">{order.order_number}</span>
                </div>
                <div className="text-sm">
                  <span className="text-slate-500">التاريخ: </span>
                  <span className="font-bold text-slate-900">{new Date(order.created_at).toLocaleDateString('ar-EG')}</span>
                </div>
              </div>
            </div>
            
            <div className="flex flex-col items-center p-3 border-2 border-slate-900 rounded-xl">
              <QRCode value={qrUrl} size={100} level="H" />
              <span className="text-[10px] font-bold text-slate-900 mt-2">امسح لفتح الشحنة (خاص بالمندوب)</span>
            </div>
          </div>

          {/* Details Grid */}
          <div className="grid grid-cols-2 gap-8 mb-8">
            
            {/* Sender / Merchant */}
            <div className="space-y-4">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2 border-b border-slate-200 pb-2">
                <Package className="w-4 h-4 text-slate-500" />
                <span>بيانات المرسل (المتجر)</span>
              </h3>
              <div className="space-y-2">
                <div className="text-sm">
                  <span className="text-slate-500 block mb-1">اسم المتجر</span>
                  <span className="font-black text-slate-900 text-lg">{merchant?.store_name || '—'}</span>
                </div>
                {/* 
                  CRITICAL: Do NOT show merchant phone, address, or email here.
                  Only the store name is allowed to protect merchant privacy.
                */}
              </div>
            </div>

            {/* Receiver / Customer */}
            <div className="space-y-4">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2 border-b border-slate-200 pb-2">
                <User className="w-4 h-4 text-slate-500" />
                <span>بيانات المستلم (العميل)</span>
              </h3>
              <div className="space-y-2">
                <div className="text-sm">
                  <span className="text-slate-500 block mb-1">اسم العميل</span>
                  <span className="font-bold text-slate-900">{order.customer_name}</span>
                </div>
                <div className="text-sm">
                  <span className="text-slate-500 block mb-1">رقم الهاتف</span>
                  <span className="font-bold text-slate-900" dir="ltr">{order.customer_phone}</span>
                </div>
                <div className="text-sm flex items-start gap-1">
                  <MapPin className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                  <span className="font-bold text-slate-900 leading-tight">{governorateLabelAr(order.governorate)} - {order.city_area}<br/>{order.customer_address}</span>
                </div>
                {order.customer_landmark && (
                  <div className="text-xs text-slate-600 bg-slate-50 p-2 rounded border border-slate-100">
                    علامة مميزة: {order.customer_landmark}
                  </div>
                )}
              </div>
            </div>

          </div>

          {/* Financials & Courier */}
          <div className="grid grid-cols-2 gap-8 mb-8">
            <div className="p-4 border-2 border-slate-900 rounded-xl bg-slate-50/50">
              <div className="text-sm text-slate-500 font-bold mb-1">المبلغ المطلوب تحصيله</div>
              <div className="text-3xl font-black text-slate-900">{Number(order.cod_amount).toLocaleString()} ج.م</div>
              <div className="text-xs text-slate-600 mt-2 font-medium">الرسوم تشمل الشحن والمنتجات</div>
            </div>

            <div className="space-y-3">
              <div className="flex items-center gap-3 p-3 border border-slate-200 rounded-xl">
                <Truck className="w-5 h-5 text-slate-400" />
                <div>
                  <div className="text-[10px] text-slate-500 font-bold">المندوب المسند إليه</div>
                  <div className="text-sm font-bold text-slate-900">
                    {courier?.full_name || 'لم يتم التعيين'}
                  </div>
                </div>
              </div>

              {order.delivery_date && (
                <div className="flex items-center gap-3 p-3 border border-slate-200 rounded-xl">
                  <Calendar className="w-5 h-5 text-slate-400" />
                  <div>
                    <div className="text-[10px] text-slate-500 font-bold">موعد التسليم المتوقع</div>
                    <div className="text-sm font-bold text-slate-900">
                      {new Date(order.delivery_date).toLocaleDateString('ar-EG')}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Notes */}
          {(order.notes || order.customer_note) && (
            <div className="border border-slate-200 rounded-xl p-4">
              <h3 className="text-xs font-bold text-slate-900 mb-2">ملاحظات الشحنة</h3>
              {order.notes && <p className="text-sm text-slate-700">{order.notes}</p>}
              {order.customer_note && <p className="text-sm text-rose-700 mt-2 font-medium">ملاحظة العميل: {order.customer_note}</p>}
            </div>
          )}

          {/* Footer Signature */}
          <div className="mt-12 flex items-center justify-between border-t border-slate-200 pt-6 text-sm font-bold text-slate-400">
            <div>توقيع المستلم: ...............................</div>
            <div>تاريخ الاستلام: ...... / ...... / 202...</div>
          </div>
          
        </div>
      </div>
    </div>
  );
};
