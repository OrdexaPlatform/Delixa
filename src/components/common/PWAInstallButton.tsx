import React, { useState } from 'react';
import { usePWAInstall } from '../../hooks/usePWAInstall';
import { Download } from 'lucide-react';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        onClick={install}
        className="flex items-center justify-center gap-2 w-full mt-4 rounded-xl px-4 py-3 text-sm font-bold shadow transition active:scale-[0.98]"
        style={{ backgroundColor: '#0f172a', color: '#ffffff' }}
      >
        <Download className="w-4 h-4" />
        تثبيت تطبيق DELIXA
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          onClick={() => setShowIOSGuide(true)}
          className="flex items-center justify-center gap-2 w-full mt-4 rounded-xl border-2 px-4 py-3 text-sm font-bold transition active:scale-[0.98]"
          style={{ backgroundColor: '#ffffff', borderColor: '#e2e8f0', color: '#0f172a' }}
        >
          <Download className="w-4 h-4 text-slate-500" />
          تثبيت تطبيق DELIXA
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4">
            <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl">
              <h3 className="text-lg font-black text-slate-900">تثبيت التطبيق على iPhone / iPad</h3>
              <div className="mt-4 text-sm text-slate-600 space-y-3 font-medium leading-relaxed">
                <p>1. اضغط على زر <strong>مشاركة (Share)</strong> في شريط متصفح سفاري أسفل الشاشة.</p>
                <p>2. اسحب لأسفل واضغط على <strong>إضافة للشاشة الرئيسية (Add to Home Screen)</strong>.</p>
              </div>
              <button
                onClick={() => setShowIOSGuide(false)}
                className="mt-6 w-full rounded-xl bg-slate-100 py-3 text-sm font-bold text-slate-800 hover:bg-slate-200 transition"
              >
                حسناً، فهمت
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
