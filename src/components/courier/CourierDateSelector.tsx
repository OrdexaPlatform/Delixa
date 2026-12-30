import React, { useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight, Sparkles } from 'lucide-react';
import { 
  getTodayDateString, 
  getWorkDaysOptions, 
  formatArabicFullDate, 
  DayOption 
} from '../../utils/dateUtils';

interface CourierDateSelectorProps {
  selectedDate: string;
  onSelectDate: (dateStr: string) => void;
  shipmentCountByDate?: Record<string, number>;
}

export const CourierDateSelector: React.FC<CourierDateSelectorProps> = ({
  selectedDate,
  onSelectDate,
  shipmentCountByDate = {},
}) => {
  const [showCalendarInput, setShowCalendarInput] = useState(false);
  const todayStr = getTodayDateString();
  const daysOptions = getWorkDaysOptions(2, 4);

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 p-3 sm:p-4 shadow-xs">
      <div className="flex items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
            <Calendar className="w-4 h-4" />
          </div>
          <div>
            <div className="text-xs font-bold text-slate-500 font-medium">يوم العمل المحدد</div>
            <div className="text-sm font-black text-slate-900">
              {formatArabicFullDate(selectedDate)}
              {selectedDate === todayStr && (
                <span className="ms-2 inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold bg-blue-100 text-blue-800">
                  اليوم الحالي
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Quick Back to Today Button if not today */}
        {selectedDate !== todayStr && (
          <button
            type="button"
            onClick={() => onSelectDate(todayStr)}
            className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition-all shadow-xs flex items-center gap-1.5 cursor-pointer min-h-[38px]"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>العودة لليوم</span>
          </button>
        )}
      </div>

      {/* Horizontal Days Scroll / Buttons */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-thin">
        {daysOptions.map((opt) => {
          const isSelected = opt.dateStr === selectedDate;
          const count = shipmentCountByDate[opt.dateStr] || 0;

          return (
            <button
              key={opt.dateStr}
              type="button"
              onClick={() => onSelectDate(opt.dateStr)}
              className={`flex-1 min-w-[95px] sm:min-w-[110px] p-2.5 rounded-xl border text-center transition-all cursor-pointer select-none min-h-[56px] flex flex-col items-center justify-center ${
                isSelected
                  ? 'bg-blue-600 border-blue-600 text-white shadow-sm ring-2 ring-blue-600/20'
                  : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
              }`}
            >
              <div className="flex items-center gap-1">
                <span className={`text-xs font-black ${isSelected ? 'text-white' : 'text-slate-900'}`}>
                  {opt.relativeLabel || opt.dayName}
                </span>
                {opt.isToday && (
                  <span className={`w-1.5 h-1.5 rounded-full ${isSelected ? 'bg-amber-300' : 'bg-blue-600'}`} />
                )}
              </div>
              <div className="flex items-center justify-between w-full mt-1 px-1">
                <span className={`text-[10px] ${isSelected ? 'text-blue-100' : 'text-slate-500 font-medium'}`}>
                  {opt.shortDate}
                </span>
                {count > 0 ? (
                  <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold font-mono ${
                    isSelected ? 'bg-white/20 text-white' : 'bg-blue-100 text-blue-700'
                  }`}>
                    {count}
                  </span>
                ) : (
                  <span className={`text-[10px] ${isSelected ? 'text-blue-200' : 'text-slate-500 font-medium'}`}>
                    -
                  </span>
                )}
              </div>
            </button>
          );
        })}

        {/* Custom Calendar Date Picker Button */}
        <div className="relative shrink-0">
          <label className="flex flex-col items-center justify-center min-w-[70px] h-[56px] p-2 rounded-xl border border-dashed border-slate-300 hover:border-blue-500 bg-slate-50 hover:bg-blue-50/50 text-slate-600 hover:text-blue-700 transition cursor-pointer">
            <Calendar className="w-4 h-4 mb-0.5" />
            <span className="text-[10px] font-bold">تاريخ آخر</span>
            <input
              type="date" lang="ar-EG"
              value={selectedDate}
              onChange={(e) => {
                if (e.target.value) {
                  onSelectDate(e.target.value);
                }
              }}
              className="sr-only"
            />
          </label>
        </div>
      </div>
    </div>
  );
};
