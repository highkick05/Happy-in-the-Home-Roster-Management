import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Views, View } from 'react-big-calendar';
import { format } from 'date-fns/format';
import { startOfWeek } from 'date-fns/startOfWeek';
import { endOfWeek } from 'date-fns/endOfWeek';
import { addDays } from 'date-fns/addDays';
import { isSameDay } from 'date-fns/isSameDay';
import { ChevronLeft, ChevronRight, ChevronDown, Calendar as CalendarIcon } from 'lucide-react';

interface RosterDateJumpPickerProps {
  currentDate: Date;
  view: View | string;
  fallbackLabel: string;
  weekStartsOn: number;
  holidayByDateMap: Map<string, any>;
  onSelectDate: (targetDate: Date) => void;
}

const MONTH_SHORT_NAMES = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

const WEEKDAY_SHORT_LABELS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

export default function RosterDateJumpPicker({
  currentDate,
  view,
  fallbackLabel,
  weekStartsOn,
  holidayByDateMap,
  onSelectDate,
}: RosterDateJumpPickerProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [browsedYear, setBrowsedYear] = useState<number>(() => currentDate.getFullYear());
  const [browsedMonth, setBrowsedMonth] = useState<number>(() => currentDate.getMonth());
  const [showYearGrid, setShowYearGrid] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  // Sync browsed month/year whenever popover opens
  useEffect(() => {
    if (isOpen) {
      setBrowsedYear(currentDate.getFullYear());
      setBrowsedMonth(currentDate.getMonth());
      setShowYearGrid(false);
    }
  }, [isOpen, currentDate]);

  // Close on outside click or Escape key
  useEffect(() => {
    if (!isOpen) return;

    const handleMouseDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  // Format center title consistently across Month, Week, Day, and Agenda views (always showing the year)
  const formattedTitle = useMemo(() => {
    if (!currentDate || isNaN(currentDate.getTime())) return fallbackLabel;

    if (view === Views.MONTH) {
      return format(currentDate, 'MMMM yyyy');
    }

    if (view === Views.WEEK) {
      const wStart = startOfWeek(currentDate, { weekStartsOn: weekStartsOn as any });
      const wEnd = endOfWeek(currentDate, { weekStartsOn: weekStartsOn as any });
      if (wStart.getFullYear() !== wEnd.getFullYear()) {
        return `${format(wStart, 'MMM d, yyyy')} – ${format(wEnd, 'MMM d, yyyy')}`;
      }
      if (wStart.getMonth() !== wEnd.getMonth()) {
        return `${format(wStart, 'MMM d')} – ${format(wEnd, 'MMM d, yyyy')}`;
      }
      return `${format(wStart, 'MMMM d')} – ${format(wEnd, 'd, yyyy')}`;
    }

    if (view === Views.DAY) {
      return format(currentDate, 'EEEE, MMM d, yyyy');
    }

    return fallbackLabel;
  }, [currentDate, view, fallbackLabel, weekStartsOn]);

  const activeDayHoliday = useMemo(() => {
    if (view !== Views.DAY || !currentDate) return null;
    return holidayByDateMap.get(format(currentDate, 'yyyy-MM-dd')) || null;
  }, [view, currentDate, holidayByDateMap]);

  const orderedWeekdays = useMemo(() => {
    const labels: string[] = [];
    for (let i = 0; i < 7; i++) {
      labels.push(WEEKDAY_SHORT_LABELS[(weekStartsOn + i) % 7]);
    }
    return labels;
  }, [weekStartsOn]);

  // Build 6 weeks of dates for the mini calendar in Week / Day / Agenda views
  const calendarWeeks = useMemo(() => {
    const firstOfMonth = new Date(browsedYear, browsedMonth, 1);
    const gridStart = startOfWeek(firstOfMonth, { weekStartsOn: weekStartsOn as any });
    const weeks: Date[][] = [];
    let cursor = gridStart;
    for (let w = 0; w < 6; w++) {
      const weekDays: Date[] = [];
      for (let d = 0; d < 7; d++) {
        weekDays.push(cursor);
        cursor = addDays(cursor, 1);
      }
      // Skip 6th row if every day in it belongs to next month
      if (w === 5 && weekDays[0].getMonth() !== browsedMonth) {
        break;
      }
      weeks.push(weekDays);
    }
    return weeks;
  }, [browsedYear, browsedMonth, weekStartsOn]);

  const yearGridBase = useMemo(() => browsedYear - 4, [browsedYear]);
  const yearOptions = useMemo(
    () => Array.from({ length: 12 }, (_, idx) => yearGridBase + idx),
    [yearGridBase]
  );

  const activeWeekStart = useMemo(
    () => startOfWeek(currentDate, { weekStartsOn: weekStartsOn as any }),
    [currentDate, weekStartsOn]
  );

  const today = new Date();

  const handleJump = (target: Date) => {
    onSelectDate(target);
    setIsOpen(false);
  };

  return (
    <div ref={containerRef} className="relative flex items-center justify-center my-0.5 md:my-0 flex-1 order-2">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        title="Click to jump to another month, week, or year"
        aria-expanded={isOpen}
        className={`inline-flex flex-wrap items-center justify-center gap-x-1.5 gap-y-0.5 px-2.5 py-1 rounded-lg border text-xs sm:text-sm md:text-base font-bold tracking-tight transition-colors cursor-pointer tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal ${
          isOpen
            ? 'bg-white/[0.08] border-brand-teal/50 text-white'
            : 'bg-transparent hover:bg-white/[0.05] border-transparent hover:border-border-subtle text-zinc-100'
        }`}
      >
        <CalendarIcon className="w-3.5 h-3.5 text-brand-teal shrink-0 opacity-85" />
        <span>{formattedTitle}</span>
        {activeDayHoliday && (
          <>
            <span aria-hidden="true" className="mx-1 text-amber-500/60 font-normal">·</span>
            <span className="text-amber-300 font-semibold">{activeDayHoliday.name}</span>
          </>
        )}
        <ChevronDown
          className={`w-3.5 h-3.5 text-zinc-400 shrink-0 transition-transform duration-150 ${
            isOpen ? 'rotate-180 text-brand-teal' : ''
          }`}
        />
      </button>

      {isOpen && (
        <div className="absolute left-1/2 -translate-x-1/2 top-full mt-1.5 z-[75] w-[min(310px,calc(100vw-24px))] bg-[#121214] border border-white/[0.12] rounded-xl shadow-2xl p-3 text-left select-none">
          {/* Year Navigation Bar */}
          <div className="flex items-center justify-between pb-2.5 mb-2.5 border-b border-white/[0.08]">
            <button
              type="button"
              onClick={() => setBrowsedYear((y) => (showYearGrid ? y - 12 : y - 1))}
              aria-label={showYearGrid ? 'Previous years' : 'Previous year'}
              className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/[0.06] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => setShowYearGrid((prev) => !prev)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-sm font-semibold text-white hover:bg-white/[0.06] transition-colors tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal"
              title="Choose year"
            >
              <span>
                {showYearGrid
                  ? `${yearOptions[0]} – ${yearOptions[yearOptions.length - 1]}`
                  : browsedYear}
              </span>
              <ChevronDown
                className={`w-3.5 h-3.5 text-zinc-400 transition-transform duration-150 ${
                  showYearGrid ? 'rotate-180 text-brand-teal' : ''
                }`}
              />
            </button>

            <button
              type="button"
              onClick={() => setBrowsedYear((y) => (showYearGrid ? y + 12 : y + 1))}
              aria-label={showYearGrid ? 'Next years' : 'Next year'}
              className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/[0.06] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {showYearGrid ? (
            /* 12-Year Quick Grid */
            <div className="grid grid-cols-3 gap-1.5 py-1">
              {yearOptions.map((yr) => {
                const isSelectedYear = yr === browsedYear;
                const isCurrentRealYear = yr === today.getFullYear();
                return (
                  <button
                    key={yr}
                    type="button"
                    onClick={() => {
                      setBrowsedYear(yr);
                      setShowYearGrid(false);
                    }}
                    className={`py-2 px-2 rounded-lg text-xs font-semibold tabular-nums transition-colors whitespace-nowrap ${
                      isSelectedYear
                        ? 'bg-brand-teal text-zinc-950'
                        : isCurrentRealYear
                          ? 'bg-white/[0.04] text-brand-teal border border-brand-teal/40 hover:bg-white/[0.08]'
                          : 'text-zinc-200 hover:bg-white/[0.06] hover:text-white'
                    }`}
                  >
                    {yr}
                  </button>
                );
              })}
            </div>
          ) : view === Views.MONTH ? (
            /* Month View: Direct 1-Click 12-Month Grid */
            <div className="grid grid-cols-3 gap-1.5 py-1">
              {MONTH_SHORT_NAMES.map((mName, mIdx) => {
                const isActiveMonth =
                  currentDate.getFullYear() === browsedYear &&
                  currentDate.getMonth() === mIdx;
                const isTodayMonth =
                  today.getFullYear() === browsedYear &&
                  today.getMonth() === mIdx;
                return (
                  <button
                    key={mName}
                    type="button"
                    onClick={() => handleJump(new Date(browsedYear, mIdx, 1))}
                    className={`py-2.5 px-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                      isActiveMonth
                        ? 'bg-brand-teal text-zinc-950'
                        : isTodayMonth
                          ? 'bg-white/[0.04] text-brand-teal border border-brand-teal/40 hover:bg-white/[0.08]'
                          : 'text-zinc-200 hover:bg-white/[0.06] hover:text-white'
                    }`}
                  >
                    {mName}
                  </button>
                );
              })}
            </div>
          ) : (
            /* Week / Day / Agenda Views: Compact Month Selector + Mini Calendar */
            <div>
              {/* 12-Month Quick Selector (6x2) */}
              <div className="grid grid-cols-6 gap-1 pb-2.5 mb-2.5 border-b border-white/[0.08]">
                {MONTH_SHORT_NAMES.map((mName, mIdx) => {
                  const isBrowsed = mIdx === browsedMonth;
                  return (
                    <button
                      key={mName}
                      type="button"
                      onClick={() => setBrowsedMonth(mIdx)}
                      className={`py-1 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap ${
                        isBrowsed
                          ? 'bg-brand-teal text-zinc-950'
                          : 'text-zinc-300 hover:bg-white/[0.06] hover:text-white'
                      }`}
                    >
                      {mName}
                    </button>
                  );
                })}
              </div>

              {/* Weekday Column Headers */}
              <div className="grid grid-cols-7 gap-0.5 mb-1 text-center">
                {orderedWeekdays.map((wd) => (
                  <span key={wd} className="text-[10px] font-semibold text-zinc-500 py-0.5">
                    {wd}
                  </span>
                ))}
              </div>

              {/* Mini Calendar Rows */}
              {view === Views.WEEK ? (
                <div className="space-y-0.5">
                  {calendarWeeks.map((weekDays) => {
                    const rowWeekStart = weekDays[0];
                    const isCurrentWeek = isSameDay(rowWeekStart, activeWeekStart);
                    return (
                      <button
                        key={rowWeekStart.toISOString()}
                        type="button"
                        onClick={() => handleJump(rowWeekStart)}
                        className={`w-full grid grid-cols-7 gap-0.5 py-1 px-0.5 rounded-lg transition-colors cursor-pointer ${
                          isCurrentWeek
                            ? 'bg-brand-teal/20 ring-1 ring-brand-teal/50'
                            : 'hover:bg-white/[0.07]'
                        }`}
                      >
                        {weekDays.map((day) => {
                          const inMonth = day.getMonth() === browsedMonth;
                          const isTodayDate = isSameDay(day, today);
                          const holiday = holidayByDateMap.get(format(day, 'yyyy-MM-dd'));
                          return (
                            <span
                              key={day.toISOString()}
                              title={holiday ? `${holiday.name} (Public Holiday)` : undefined}
                              className={`text-[11px] py-0.5 text-center rounded tabular-nums ${
                                isTodayDate
                                  ? 'font-bold text-brand-teal underline underline-offset-2'
                                  : holiday
                                    ? 'font-semibold text-amber-300'
                                    : inMonth
                                      ? 'font-medium text-zinc-200'
                                      : 'text-zinc-600'
                              }`}
                            >
                              {day.getDate()}
                            </span>
                          );
                        })}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="space-y-0.5">
                  {calendarWeeks.map((weekDays) => (
                    <div key={weekDays[0].toISOString()} className="grid grid-cols-7 gap-0.5">
                      {weekDays.map((day) => {
                        const inMonth = day.getMonth() === browsedMonth;
                        const isSelectedDay = isSameDay(day, currentDate);
                        const isTodayDate = isSameDay(day, today);
                        const holiday = holidayByDateMap.get(format(day, 'yyyy-MM-dd'));
                        return (
                          <button
                            key={day.toISOString()}
                            type="button"
                            onClick={() => handleJump(day)}
                            title={holiday ? `${format(day, 'd MMM yyyy')} — ${holiday.name}` : format(day, 'd MMM yyyy')}
                            className={`py-1.5 rounded-md text-[11px] text-center tabular-nums transition-colors cursor-pointer ${
                              isSelectedDay
                                ? 'bg-brand-teal text-zinc-950 font-bold'
                                : isTodayDate
                                  ? 'bg-white/[0.05] text-brand-teal font-bold ring-1 ring-brand-teal/40 hover:bg-white/[0.1]'
                                  : holiday
                                    ? 'text-amber-300 font-semibold bg-amber-500/10 hover:bg-amber-500/20'
                                    : inMonth
                                      ? 'text-zinc-200 font-medium hover:bg-white/[0.08] hover:text-white'
                                      : 'text-zinc-600 hover:bg-white/[0.05] hover:text-zinc-400'
                            }`}
                          >
                            {day.getDate()}
                          </button>
                        );
                      })}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Footer Bar */}
          <div className="flex items-center justify-between pt-2.5 mt-2.5 border-t border-white/[0.08]">
            <span className="text-[11px] text-zinc-400">
              {showYearGrid
                ? 'Choose a year'
                : view === Views.MONTH
                  ? 'Select a month'
                  : view === Views.WEEK
                    ? 'Select a week'
                    : view === Views.DAY
                      ? 'Select a day'
                      : 'Select start date'}
            </span>
            <button
              type="button"
              onClick={() => handleJump(new Date())}
              className="px-2.5 py-1 rounded-md text-[11px] font-semibold text-brand-teal bg-brand-teal/10 hover:bg-brand-teal/20 transition-colors whitespace-nowrap shrink-0"
            >
              Today
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
