import React, { useEffect, useRef, useState } from 'react';
import { Lock } from 'lucide-react';

/**
 * Read-only mode for a company whose paid period ended (Rabeea, 2026-12-30).
 *
 * Every operational action looks closed before it is pressed: the button fades,
 * carries a tooltip, and a press explains why instead of firing. The server and
 * the database stay the real gate — this only stops the dead end of pressing a
 * button and getting an error back.
 *
 * Reading, filtering, printing and exporting stay untouched.
 */
const WRITE_WORDS = [
  'إنشاء',
  'إضافة',
  'استيراد ملف',
  'استيراد',
  'تعيين',
  'تعديل',
  'إلغاء الشحنة',
  'حذف',
  'إرسال',
  'حفظ',
  'رفض',
  'موافقة',
  'تحديث الحالة',
  'ترقية',
  'تأكيد',
  'تفعيل',
  'تسجيل الدخول للعميل',
  'رفع',
];

const ALLOW_WORDS = [
  'تصدير',
  'تجديد الاشتراك',
  'متابعة طلب الدفع',
  'تسجيل الخروج',
  'بحث',
  'تصفية',
  'فلتر',
  'عرض',
  'تفاصيل',
  'طباعة',
  'نسخ',
  'تحديث',
  'رجوع',
  'إغلاق',
  'فتح',
  'الكل',
  'اليوم',
  'أمس',
  'آخر',
  'هذا الشهر',
  'تاريخ مخصص',
  'كافة الفترات',
  'التالي',
  'السابق',
];

const TOOLTIP = 'التشغيل مقفول لحد تجديد الاشتراك';
const MESSAGE = 'التشغيل مقفول لحد تجديد الاشتراك — بياناتك متاحة للعرض والتصدير بس.';

const isWriteAction = (el: Element): boolean => {
  const label = (el.textContent || '').replace(/\s+/g, ' ').trim();
  if (!label) return false;
  if (ALLOW_WORDS.some((word) => label.includes(word))) return false;
  return WRITE_WORDS.some((word) => label.includes(word));
};

export const ReadOnlyLock: React.FC = () => {
  const [notice, setNotice] = useState<string | null>(null);
  const timer = useRef<number | null>(null);

  useEffect(() => {
    document.body.setAttribute('data-dx-readonly', '1');

    const mark = (root: ParentNode) => {
      root.querySelectorAll('button, a[role="button"], [role="button"]').forEach((el) => {
        if (el.hasAttribute('data-dx-write')) return;
        if (!isWriteAction(el)) return;
        el.setAttribute('data-dx-write', '1');
        el.setAttribute('aria-disabled', 'true');
        el.setAttribute('title', TOOLTIP);
      });
    };

    mark(document);

    const observer = new MutationObserver((mutations) => {
      mutations.forEach((mutation) => {
        mutation.addedNodes.forEach((node) => {
          if (node.nodeType === 1) {
            const el = node as Element;
            if (el.matches?.('button, a[role="button"], [role="button"]') && isWriteAction(el)) {
              el.setAttribute('data-dx-write', '1');
              el.setAttribute('aria-disabled', 'true');
              el.setAttribute('title', TOOLTIP);
            }
            mark(el);
          }
        });
      });
    });
    observer.observe(document.body, { childList: true, subtree: true });

    const onClick = (event: MouseEvent) => {
      const target = event.target as Element | null;
      const blocked = target?.closest?.('[data-dx-write="1"]');
      if (!blocked) return;
      event.preventDefault();
      event.stopPropagation();
      setNotice(MESSAGE);
      if (timer.current) window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setNotice(null), 2800);
    };

    document.addEventListener('click', onClick, true);

    return () => {
      observer.disconnect();
      document.removeEventListener('click', onClick, true);
      document.body.removeAttribute('data-dx-readonly');
      if (timer.current) window.clearTimeout(timer.current);
    };
  }, []);

  return (
    <>
      <style>{`
        body[data-dx-readonly="1"] [data-dx-write="1"]{
          opacity:.42 !important;
          cursor:not-allowed !important;
          filter:grayscale(.5);
          box-shadow:none !important;
        }
        body[data-dx-readonly="1"] [data-dx-write="1"]:hover{filter:grayscale(.5);}
      `}</style>
      {notice && (
        <div
          id="read-only-lock-notice"
          dir="rtl"
          style={{
            position: 'fixed',
            bottom: 84,
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 80,
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            maxWidth: '92vw',
            padding: '12px 16px',
            borderRadius: 14,
            background: '#171430',
            color: '#FFFFFF',
            fontSize: 12,
            fontWeight: 700,
            boxShadow: '0 12px 30px rgba(23,20,48,.35)',
          }}
        >
          <Lock style={{ width: 16, height: 16, flex: '0 0 auto', color: '#FBBF24' }} />
          <span>{notice}</span>
        </div>
      )}
    </>
  );
};

export default ReadOnlyLock;
