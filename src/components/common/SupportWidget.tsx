import React, { useState } from 'react';
import { MessageCircle, Phone, Mail, X, HeadphonesIcon } from 'lucide-react';

export const SupportWidget: React.FC = () => {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <div className="fixed bottom-6 right-6 z-[9999] print:hidden" dir="rtl">
      {/* Popup */}
      {isOpen && (
        <div className="absolute bottom-16 right-0 w-72 sm:w-80 bg-white rounded-2xl shadow-2xl border border-slate-100 overflow-hidden mb-2 animate-in fade-in slide-in-from-bottom-4 duration-200">
          <div className="bg-blue-600 p-4 text-white flex justify-between items-center">
            <div>
              <h3 className="font-bold text-lg leading-tight">دعم DELIXA</h3>
              <p className="text-blue-100 text-xs font-medium mt-0.5">نحن هنا لمساعدتك</p>
            </div>
            <button 
              onClick={() => setIsOpen(false)}
              className="text-blue-200 hover:text-white transition-colors focus:outline-none focus:ring-2 focus:ring-blue-300 rounded-lg p-1"
              aria-label="إغلاق دعم DELIXA"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <div className="p-4 flex flex-col gap-3">
            {/* WhatsApp */}
            <a 
              href="https://wa.me/201027428959" 
              target="_blank" 
              rel="noopener noreferrer"
              className="flex items-center gap-3 p-3 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-100 text-emerald-700 transition-colors group focus:outline-none focus:ring-2 focus:ring-emerald-300"
              aria-label="تواصل معنا عبر واتساب"
            >
              <div className="w-10 h-10 rounded-full bg-emerald-100 flex items-center justify-center group-hover:bg-emerald-200 transition-colors shrink-0">
                <MessageCircle className="w-5 h-5" />
              </div>
              <div className="flex flex-col">
                <span className="text-xs text-emerald-600 font-bold mb-0.5">واتساب</span>
                <span className="font-bold text-sm tracking-wide" dir="ltr">01027428959</span>
              </div>
            </a>

            {/* Phone */}
            <a 
              href="tel:+201120687989" 
              className="flex items-center gap-3 p-3 rounded-xl bg-blue-50 hover:bg-blue-100 border border-blue-100 text-blue-700 transition-colors group focus:outline-none focus:ring-2 focus:ring-blue-300"
              aria-label="اتصل بنا هاتفيًا"
            >
              <div className="w-10 h-10 rounded-full bg-blue-100 flex items-center justify-center group-hover:bg-blue-200 transition-colors shrink-0">
                <Phone className="w-5 h-5" />
              </div>
              <div className="flex flex-col">
                <span className="text-xs text-blue-600 font-bold mb-0.5">اتصال هاتفي</span>
                <span className="font-bold text-sm tracking-wide" dir="ltr">01120687989</span>
              </div>
            </a>

            {/* Email */}
            <a 
              href="mailto:delixa.support@gmail.com" 
              className="flex items-center gap-3 p-3 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 transition-colors group focus:outline-none focus:ring-2 focus:ring-slate-300"
              aria-label="تواصل معنا عبر البريد الإلكتروني"
            >
              <div className="w-10 h-10 rounded-full bg-slate-200 flex items-center justify-center group-hover:bg-slate-300 transition-colors shrink-0">
                <Mail className="w-5 h-5" />
              </div>
              <div className="flex flex-col">
                <span className="text-xs text-slate-500 font-bold mb-0.5">البريد الإلكتروني</span>
                <span className="font-bold text-xs">delixa.support@gmail.com</span>
              </div>
            </a>
          </div>
        </div>
      )}

      {/* Floating Button */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="w-14 h-14 bg-blue-600 hover:bg-blue-700 text-white rounded-full shadow-lg hover:shadow-xl flex items-center justify-center transition-all hover:scale-105 active:scale-95 focus:outline-none focus:ring-4 focus:ring-blue-300 focus:ring-opacity-50"
        aria-label="فتح دعم DELIXA"
        title="دعم DELIXA"
        aria-expanded={isOpen}
      >
        {isOpen ? <X className="w-6 h-6" /> : <HeadphonesIcon className="w-6 h-6" />}
      </button>
    </div>
  );
};
