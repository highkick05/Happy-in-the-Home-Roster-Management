import React from 'react';
import { format, addDays, subDays, startOfDay } from 'date-fns';

export default function CustomAgenda({ events, date, length, localizer, components, onSelectEvent }: any) {
  const startOfDayDate = startOfDay(date);
  const end = addDays(startOfDayDate, length || 30);
  const inRange = events.filter((e: any) => e.start >= startOfDayDate && e.start < end);
  
  const groups: Record<string, { date: Date; events: any[] }> = {};
  inRange.sort((a: any, b: any) => a.start.getTime() - b.start.getTime()).forEach((e: any) => {
    const dayKey = format(e.start, 'EEEE, d MMMM yyyy');
    if (!groups[dayKey]) groups[dayKey] = { date: e.start, events: [] };
    groups[dayKey].events.push(e);
  });

  const groupedEvents = Object.keys(groups).map(key => ({
    dateLabel: key,
    date: groups[key].date,
    events: groups[key].events
  }));

  const AgendaEvent = components?.agenda?.event || components?.event || (({ event }: any) => <div>{event.title}</div>);
  const getHoliday = components?.agenda?.getHoliday || components?.getHoliday;

  return (
    <div className="h-full overflow-y-auto p-2 sm:p-3 md:p-6 custom-agenda-view bg-zinc-950/20">
      {groupedEvents.length === 0 ? (
        <div className="flex items-center justify-center p-4 md:p-8 text-zinc-500 font-medium bg-black/20 rounded-xl border border-white/5 mx-2 md:mx-0">
          No shifts found starting from {format(date, 'd MMM yyyy')} for the next {length || 30} days.
        </div>
      ) : (
        groupedEvents.map(group => {
          const holiday = typeof getHoliday === 'function' ? getHoliday(group.date) : null;
          return (
            <div key={group.dateLabel} className="flex flex-col gap-1.5 sm:gap-2 md:gap-3 mb-3 sm:mb-4 md:mb-6 relative">
              <h2 className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-sm sm:text-base md:text-2xl font-bold tracking-tight text-brand-teal uppercase border-b border-zinc-800 pb-1 sm:pb-1.5 md:pb-2 mb-1 sm:mb-2">
                <span>{group.dateLabel}</span>
                {holiday && (
                  <>
                    <span aria-hidden="true" className="text-amber-500/60 font-normal">·</span>
                    <span className="text-amber-300 text-xs sm:text-sm md:text-lg font-semibold normal-case tracking-normal">
                      {holiday.name}
                    </span>
                  </>
                )}
              </h2>
              <div className="flex flex-col gap-1 sm:gap-1.5 md:gap-2">
                {group.events.map(event => (
                  <div key={event.id} onClick={() => onSelectEvent && onSelectEvent(event)} className="w-full">
                    <AgendaEvent event={event} />
                  </div>
                ))}
              </div>
            </div>
          );
        })
      )}
    </div>
  );
}

CustomAgenda.title = (start: Date, { localizer, length = 30 }: any) => {
  const end = addDays(start, length);
  return `${localizer.format(start, 'PP')} – ${localizer.format(end, 'PP')}`;
};

CustomAgenda.navigate = (date: Date, action: string, { length = 30 }: any) => {
  switch (action) {
    case 'PREV':
      return subDays(date, length);
    case 'NEXT':
      return addDays(date, length);
    default:
      return date;
  }
};
