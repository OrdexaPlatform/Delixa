/**
 * Arabic Date Utilities for DELIXA Courier Workflow & Operations
 */

export function getTodayDateString(): string {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatDateToString(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function parseDateString(dateStr: string): Date {
  if (!dateStr) return new Date();
  const parts = dateStr.split('-');
  if (parts.length === 3) {
    return new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  }
  return new Date(dateStr);
}

const ARABIC_DAYS = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const ARABIC_MONTHS = [
  'يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو',
  'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'
];

export function getArabicDayName(dateStr: string): string {
  const d = parseDateString(dateStr);
  return ARABIC_DAYS[d.getDay()] || '';
}

export function formatArabicShortDate(dateStr: string): string {
  const d = parseDateString(dateStr);
  const day = d.getDate();
  const month = ARABIC_MONTHS[d.getMonth()] || '';
  return `${day} ${month}`;
}

export function formatArabicFullDate(dateStr: string): string {
  const d = parseDateString(dateStr);
  const dayName = ARABIC_DAYS[d.getDay()] || '';
  const day = d.getDate();
  const month = ARABIC_MONTHS[d.getMonth()] || '';
  const year = d.getFullYear();
  return `${dayName}، ${day} ${month} ${year}`;
}

export function getRelativeDayLabel(dateStr: string): string | null {
  const today = getTodayDateString();
  if (dateStr === today) return 'اليوم';

  const d = parseDateString(dateStr);
  const t = parseDateString(today);
  const diffDays = Math.round((d.getTime() - t.getTime()) / (1000 * 60 * 60 * 24));

  if (diffDays === 1) return 'غدًا';
  if (diffDays === 2) return 'بعد غد';
  if (diffDays === -1) return 'أمس';
  return null;
}

export interface DayOption {
  dateStr: string;
  dayName: string;
  shortDate: string;
  fullDate: string;
  relativeLabel: string | null;
  isToday: boolean;
}

export function getWorkDaysOptions(daysPast = 2, daysFuture = 5): DayOption[] {
  const todayStr = getTodayDateString();
  const baseDate = parseDateString(todayStr);
  const options: DayOption[] = [];

  for (let i = -daysPast; i <= daysFuture; i++) {
    const d = new Date(baseDate);
    d.setDate(baseDate.getDate() + i);
    const dateStr = formatDateToString(d);
    options.push({
      dateStr,
      dayName: getArabicDayName(dateStr),
      shortDate: formatArabicShortDate(dateStr),
      fullDate: formatArabicFullDate(dateStr),
      relativeLabel: getRelativeDayLabel(dateStr),
      isToday: dateStr === todayStr,
    });
  }

  return options;
}
