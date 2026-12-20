import React from 'react';
import { X, Trash2, CheckCircle, Edit, Cast, Undo2, ArrowDown, FileText, Copy, Radio, MapPin, Info, Car } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { ShiftEvent } from './types';
import BroadcastShiftModal from './BroadcastShiftModal';

interface ShiftDetailsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: () => void;
  shift: ShiftEvent | null;
  onEdit?: (shift: ShiftEvent) => void;
  onCopy?: (shift: ShiftEvent) => void;
  servicesList?: any[];
  holidays?: any[];
}

export function decodeHtmlAndStripTags(html: string): string {
  if (!html) return '';
  return html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>\s*<p[^>]*>/gi, '\n\n')
    .replace(/<[^>]*>?/gm, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'");
}

export function extractPlainNoteText(rawNote?: string | null): string {
  if (!rawNote) return '';
  const trimmed = String(rawNote).trim();
  if (trimmed.startsWith('{') && trimmed.includes('"blocks"')) {
    try {
      const data = JSON.parse(trimmed);
      if (data && Array.isArray(data.blocks)) {
        const lines = data.blocks
          .map((block: any) => {
            if (!block || !block.data) return '';
            if (block.type === 'paragraph' || block.type === 'header') {
              return decodeHtmlAndStripTags(String(block.data.text || ''));
            }
            if (block.type === 'list' && Array.isArray(block.data.items)) {
              const isOrdered = block.data.style === 'ordered';
              return block.data.items
                .map((item: any, idx: number) => {
                  const itemStr = typeof item === 'string' ? item : String(item?.content || item?.text || '');
                  const cleanItem = decodeHtmlAndStripTags(itemStr);
                  return isOrdered ? `${idx + 1}. ${cleanItem}` : `• ${cleanItem}`;
                })
                .join('\n');
            }
            return '';
          })
          .filter((t: string) => t.trim().length > 0);
        return lines.join('\n\n');
      }
    } catch (e) {
      // Fallback if not valid JSON
    }
  }
  if (/<[a-z][\s\S]*>/i.test(trimmed) || /&(?:nbsp|amp|lt|gt|quot|#39|apos);/i.test(trimmed)) {
    return decodeHtmlAndStripTags(trimmed);
  }
  return String(rawNote);
}

export function renderShiftProgressNote(rawNote?: string | null): React.ReactNode {
  if (!rawNote) return null;
  const trimmed = String(rawNote).trim();
  if (trimmed.startsWith('{') && trimmed.includes('"blocks"')) {
    try {
      const data = JSON.parse(trimmed);
      if (data && Array.isArray(data.blocks)) {
        return (
          <div className="space-y-2 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_li]:mb-1">
            {data.blocks.map((block: any, idx: number) => {
              if (!block || !block.data) return null;
              if (block.type === 'paragraph') {
                return <p key={idx} dangerouslySetInnerHTML={{ __html: block.data.text || '' }} />;
              }
              if (block.type === 'header') {
                const Tag = (`h${block.data.level || 3}`) as any;
                return <Tag key={idx} className="font-bold text-white" dangerouslySetInnerHTML={{ __html: block.data.text || '' }} />;
              }
              if (block.type === 'list' && Array.isArray(block.data.items)) {
                const ListTag = block.data.style === 'ordered' ? 'ol' : 'ul';
                return (
                  <ListTag key={idx}>
                    {block.data.items.map((item: any, i: number) => {
                      const itemHtml = typeof item === 'string' ? item : String(item?.content || item?.text || '');
                      return <li key={i} dangerouslySetInnerHTML={{ __html: itemHtml }} />;
                    })}
                  </ListTag>
                );
              }
              if (block.type === 'image' && block.data.file?.url) {
                return (
                  <div key={idx} className="my-2 flex flex-col items-start">
                    <img src={block.data.file.url} alt="Progress Note Attachment" className="rounded-lg max-w-full h-auto max-h-80 border border-white/10" />
                  </div>
                );
              }
              return <p key={idx}>{extractPlainNoteText(JSON.stringify(block))}</p>;
            })}
          </div>
        );
      }
    } catch (e) {
      // Fallback to plain text below
    }
  }
  return extractPlainNoteText(rawNote);
}

export default function ShiftDetailsModal({ isOpen, onClose, onSave, shift, onEdit, onCopy, servicesList = [], holidays }: ShiftDetailsModalProps) {
  const { token, user, settings } = useAuth();
  const [showCancelPrompt, setShowCancelPrompt] = React.useState(false);
  const [showProgressNotePrompt, setShowProgressNotePrompt] = React.useState(false);
  const [progressNoteText, setProgressNoteText] = React.useState('');
  const [isEditingAbt, setIsEditingAbt] = React.useState(false);
  const [isSavingAbt, setIsSavingAbt] = React.useState(false);
  const [didTransport, setDidTransport] = React.useState(false);
  const [waypoints, setWaypoints] = React.useState<{name: string, placeId?: string, coords?: number[] | string}[]>([]);
  const [returnedHome, setReturnedHome] = React.useState(false);
  const [searchQuery, setSearchQuery] = React.useState('');
  const [searchResults, setSearchResults] = React.useState<any[]>([]);
  const routeLogDetailsRef = React.useRef<HTMLDetailsElement>(null);
  const [cancelReason, setCancelReason] = React.useState('');
  const [clientGaveNotice, setClientGaveNotice] = React.useState(true);
  const [staffAttended, setStaffAttended] = React.useState(false);
  const [staffPayHours, setStaffPayHours] = React.useState('2');
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [internalHolidays, setInternalHolidays] = React.useState<any[]>([]);
  const [showBroadcastModal, setShowBroadcastModal] = React.useState(false);

  const restoreAbtFromShift = React.useCallback((targetShift: ShiftEvent | null) => {
    let restoredWaypoints: {name: string, placeId?: string, coords?: number[] | string}[] = [];
    let restoredReturnedHome = false;
    let restoredDidTransport = false;

    if (targetShift && targetShift.status === 'COMPLETED' && targetShift.transportRouteLog) {
      try {
        const parsedLog = JSON.parse(targetShift.transportRouteLog);
        const abt = parsedLog?.abt;
        if (abt && (Number(targetShift.abtKm) > 0 || Number(abt.distance) > 0)) {
          const legs: any[] = Array.isArray(abt.legs) ? abt.legs : [];
          const rawWaypoints: any[] = Array.isArray(abt.waypoints) ? abt.waypoints : [];
          if (legs.length > 0) {
            const targetStops = legs.map((l: any) => (l.description || '').split(' → ')[1]?.trim()).filter(Boolean);
            const lastStop = targetStops[targetStops.length - 1] || '';
            if (lastStop.startsWith('Client Home')) {
              restoredReturnedHome = true;
            }
            const communityStops = restoredReturnedHome ? targetStops.slice(0, -1) : targetStops;
            restoredWaypoints = communityStops.map((stopStr: string, idx: number) => {
              const withoutCoords = stopStr.replace(/\s*\[[\d.,\s-]+\]\s*$/, '').trim();
              let cleanName = withoutCoords;
              if (withoutCoords.startsWith('Community (') && withoutCoords.endsWith(')')) {
                cleanName = withoutCoords.slice('Community ('.length, -1).trim();
              }
              const savedWp = rawWaypoints[idx + 1];
              if (savedWp && typeof savedWp === 'object' && !Array.isArray(savedWp) && savedWp.placeId) {
                return { name: cleanName, placeId: savedWp.placeId };
              } else if (Array.isArray(savedWp)) {
                return { name: cleanName, coords: savedWp };
              }
              return { name: cleanName };
            });
            if (restoredWaypoints.length > 0) {
              restoredDidTransport = true;
            }
          }
        }
      } catch (e) {}
    }

    setDidTransport(restoredDidTransport);
    setReturnedHome(restoredReturnedHome);
    setWaypoints(restoredWaypoints);
    setSearchQuery('');
    setSearchResults([]);
  }, []);

  React.useEffect(() => {
    if (!isOpen) {
      setShowCancelPrompt(false);
      setShowProgressNotePrompt(false);
      setProgressNoteText('');
      setIsEditingAbt(false);
      setIsSavingAbt(false);
      setDidTransport(false);
      setWaypoints([]);
      setReturnedHome(false);
      setSearchQuery('');
      setSearchResults([]);
      setCancelReason('');
      setClientGaveNotice(true);
      setStaffAttended(false);
      setStaffPayHours('2');
      setIsSubmitting(false);
    } else if (shift) {
      restoreAbtFromShift(shift);
      if (shift.start && shift.end) {
        const scheduledHrs = Math.max(0, (new Date(shift.end).getTime() - new Date(shift.start).getTime()) / 3600000);
        if (scheduledHrs > 0) {
          setStaffPayHours(Number(scheduledHrs.toFixed(2)).toString());
        } else {
          setStaffPayHours('2');
        }
      }
    }
  }, [isOpen, shift, restoreAbtFromShift]);

  React.useEffect(() => {
    if (!isOpen || !shift?.start) return;
    const year = new Date(shift.start).getFullYear();
    const yearPrefix = String(year);
    const hasYearInProp = Array.isArray(holidays) && holidays.some((h: any) => h?.date && String(h.date).startsWith(yearPrefix));
    if (hasYearInProp) {
      setInternalHolidays(holidays || []);
    } else {
      fetch(`/api/holidays?year=${year}`, {
        headers: {
          Authorization: `Bearer ${token}`
        }
      })
        .then(res => res.json())
        .then(data => {
          setInternalHolidays(data.holidays || []);
        })
        .catch(err => {
          console.error("Failed to fetch holidays in ShiftDetailsModal:", err);
        });
    }
  }, [isOpen, shift, holidays, token]);

  if (!isOpen || !shift) return null;

  const formatLocationString = (str: string) => {
    if (!str) return null;
    const parsed = str.split(/(\[[\d.,\s-]+\])/);
    
    return (
      <span className="whitespace-pre-wrap flex-1 text-sm leading-relaxed">
        {parsed.map((part, idx) => {
          if (part.startsWith('[') && part.endsWith(']')) {
            return (
              <span key={idx} className="text-[11px] text-zinc-500 ml-1 font-mono opacity-50 block sm:inline mt-1">
                {part}
              </span>
            );
          }
          if (part.includes('(') && part.includes(')')) {
            const openIdx = part.indexOf('(');
            const closeIdx = part.lastIndexOf(')');
            if (openIdx !== -1 && closeIdx !== -1 && openIdx < closeIdx) {
              const prefix = part.slice(0, openIdx).trim();
              const address = part.slice(openIdx + 1, closeIdx);
              const suffix = part.slice(closeIdx + 1);
              
              return (
                <span key={idx} className="flex flex-col">
                  {prefix && <span className="font-semibold uppercase text-white text-base tracking-tight">{prefix}</span>}
                  <span className="text-zinc-400 text-xs mt-0.5 opacity-80">{address}{suffix}</span>
                </span>
              );
            }
          }
          return <span key={idx} className="text-zinc-300">{part}</span>;
        })}
      </span>
    );
  };

  const renderFormattedDescription = (desc: string, distance?: number | null, calculatedAt?: string, durationMins?: number | null) => {
    if (!desc) return null;

    if (desc.includes(' → ')) {
      const parts = desc.split('\n');
      const title = parts[0]?.trim();
      const locations = parts[parts.length - 1]?.split(' → ') || [];
      
      return (
        <div className="flex flex-col mt-1">
          {title && <span className="text-xs font-bold text-brand-green/80 mb-4 uppercase tracking-wider">{title}</span>}
          <div className="flex flex-col relative before:absolute before:inset-y-[12px] before:left-[11px] before:w-[2px] before:bg-zinc-800/80">
            {locations.map((loc, i) => {
              const isStart = i === 0;
              const isEnd = i === locations.length - 1;
              let label = isStart ? 'START' : isEnd ? 'END' : 'WAYPOINT';

              return (
                <div key={i} className="flex gap-4 items-start relative z-10 mb-6 last:mb-0">
                  <div className="flex flex-col items-center">
                    <div className="w-[24px] h-[24px] rounded-full bg-[#121214] border-2 border-brand-green/50 flex items-center justify-center mt-0.5 shrink-0 z-10">
                      <div className="w-2 h-2 rounded-full bg-brand-green" />
                    </div>
                    {!isEnd && (
                      <div className="text-zinc-600 mt-2 bg-[#121214]/50 z-10 rounded-full flex items-center justify-center w-5 h-5">
                        <ArrowDown className="w-3.5 h-3.5 text-zinc-500" strokeWidth={3} />
                      </div>
                    )}
                  </div>
                  <div className="flex flex-col flex-1 min-w-0 pt-0.5">
                    <span className="text-[10px] uppercase text-brand-green/70 font-bold tracking-wider leading-none mb-1">{label}</span>
                    {formatLocationString(loc)}
                  </div>
                </div>
              );
            })}
          </div>
          {distance != null && (
            <div className="flex justify-between items-center mt-6 pt-4 border-t border-white/[0.08]/60 pl-8">
              <div className="flex gap-3">
                <span className="text-sm font-black text-brand-green bg-brand-green/10 px-4 py-2 rounded-lg border border-brand-green/30 shadow-sm shadow-brand-green/10">
                  {distance.toFixed(2)} km
                </span>
                {durationMins != null && durationMins > 0 && (
                   <span className="text-sm font-black text-zinc-300 bg-zinc-800/50 px-4 py-2 rounded-lg border border-white/10 shadow-sm">
                     {durationMins.toFixed(0)} mins
                   </span>
                )}
              </div>
              {calculatedAt && (
                <span className="text-[10px] text-zinc-600 font-medium">Calculated: {new Date(calculatedAt).toLocaleString()}</span>
              )}
            </div>
          )}
        </div>
      );
    }
    
    if (desc.includes(' to ')) {
      const [from, to] = desc.split(' to ');
      const isConsecutive = from.includes('50% Apportionment') && to.toLowerCase().includes('next client');
      const isReturn = to.toLowerCase().includes('staff home');

      return (
        <div className="flex flex-col gap-5 pl-1 mt-1 relative before:absolute before:inset-y-[12px] before:left-[11px] before:w-[2px] before:bg-zinc-800/80">
          <div className="flex gap-4 items-start relative z-10">
            <div className="flex flex-col items-center shrink-0">
              <div className="w-[24px] h-[24px] rounded-full bg-[#121214] border-2 border-brand-teal/50 flex items-center justify-center mt-0.5 shrink-0 z-10">
                <div className="w-2 h-2 rounded-full bg-indigo-400" />
              </div>
              <div className="text-zinc-600 mt-2 bg-[#121214]/50 z-10 rounded-full flex items-center justify-center w-5 h-5">
                <ArrowDown className="w-3.5 h-3.5 text-zinc-500" strokeWidth={3} />
              </div>
            </div>
            <div className="flex flex-col flex-1 min-w-0 pt-0.5">
              <span className="text-[10px] uppercase text-brand-teal/70 font-bold tracking-wider leading-none mb-1">From</span>
              {formatLocationString(from)}
            </div>
          </div>
          <div className="flex gap-4 items-start relative z-10">
            <div className="flex flex-col items-center shrink-0">
              <div className="w-[24px] h-[24px] rounded-full bg-[#121214] border-2 border-brand-teal/50 flex items-center justify-center mt-0.5 shrink-0 z-10">
                <div className="w-2 h-2 rounded-full bg-indigo-400" />
              </div>
            </div>
            <div className="flex flex-col flex-1 min-w-0 pt-0.5">
               {isConsecutive ? (
                 <>
                   <span className="text-[10px] uppercase text-brand-teal/70 font-bold tracking-wider leading-none mb-1 text-left block">
                     TO: NEXT CLIENT HOME
                   </span>
                   {formatLocationString(to.replace(/Next Client/i, 'Client').trim())}
                   <span className="mt-2 inline-flex items-center px-2 py-1 rounded text-[10px] font-bold bg-brand-teal/10 text-brand-teal border border-brand-teal/20 w-max">
                     (Consecutive Shift - Distance Split 50%)
                   </span>
                 </>
               ) : isReturn ? (
                 <>
                   <span className="text-[10px] uppercase text-brand-teal/70 font-bold tracking-wider leading-none mb-1 text-left block">
                     TO: STAFF HOME (Return trip)
                   </span>
                   {formatLocationString(to.replace(/\(Return trip\)/i, '').trim())}
                 </>
               ) : (
                 <>
                   <span className="text-[10px] uppercase text-brand-teal/70 font-bold tracking-wider leading-none mb-1 text-left block">
                     To
                   </span>
                   {formatLocationString(to)}
                 </>
               )}
            </div>
          </div>
          {distance != null && (
            <div className="flex justify-between items-center mt-2 pt-4 border-t border-white/[0.08]/60 pl-8">
              <div className="flex gap-3">
                <span className="text-sm font-black text-brand-teal bg-indigo-500/10 px-4 py-2 rounded-lg border border-brand-teal/30 shadow-sm shadow-brand-teal/10">
                  {distance.toFixed(2)} km
                </span>
                {durationMins != null && durationMins > 0 && (
                   <span className="text-sm font-black text-zinc-300 bg-zinc-800/50 px-4 py-2 rounded-lg border border-white/10 shadow-sm">
                     {durationMins.toFixed(0)} mins
                   </span>
                )}
              </div>
              {calculatedAt && (
                <span className="text-[10px] text-zinc-600 font-medium">Calculated: {new Date(calculatedAt).toLocaleString()}</span>
              )}
            </div>
          )}
        </div>
      );
    }

    return (
      <div className="flex flex-col">
        {formatLocationString(desc)}
        {distance != null && distance > 0 && (
          <div className="mt-3 flex gap-3">
             <span className="text-xs font-black text-brand-teal bg-indigo-500/10 px-3 py-1.5 rounded-md border border-brand-teal/20">
               {distance.toFixed(2)} km
             </span>
             {durationMins != null && durationMins > 0 && (
                <span className="text-xs font-black text-zinc-400 bg-zinc-800/50 px-3 py-1.5 rounded-md border border-white/5">
                  {durationMins.toFixed(0)} mins
                </span>
             )}
          </div>
        )}
      </div>
    );
  };

  const handleUpdateStatus = async (status: string) => {
    try {
      const isRespite = shift.isRespiteWrapper;
      const isUncancellingShift = !isRespite && shift.status === 'CANCELLED' && status === 'PUBLISHED';
      const isUncompletingShift = !isRespite && shift.status === 'COMPLETED' && status === 'PUBLISHED';
      const isUndoingStartShift = !isRespite && shift.status === 'IN_PROGRESS' && status === 'PUBLISHED';
      const endpoint = isRespite 
        ? `/api/respite-bookings/${shift.respiteData?.id}/status` 
        : isUncancellingShift
          ? `/api/shifts/${shift.id}/uncancel`
          : isUncompletingShift
            ? `/api/shifts/${shift.id}/uncomplete`
            : isUndoingStartShift
              ? `/api/shifts/${shift.id}/undo-start`
              : `/api/shifts/${shift.id}`;

      const payload: Record<string, any> = { status };
      if (isUncancellingShift) {
        const currentNotes = String(shift.notes || '').trim();
        if (currentNotes.startsWith('Cancelled:') || currentNotes === 'Cancelled by staff') {
          payload.notes = '';
        }
      }

      const res = await fetch(endpoint, {
        method: (isUncancellingShift || isUncompletingShift || isUndoingStartShift) ? 'POST' : 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify(payload)
      });
      if (res.ok) {
        onSave();
        onClose();
        window.dispatchEvent(new CustomEvent('refresh-notifications'));
        if (status === 'COMPLETED') {
          // just close smoothly
        }
      } else {
        const err = await res.json();
        alert(`Failed to update status: ${err.error || 'Unknown error'}`);
      }
    } catch (e) {
      console.error(e);
      alert(`Error updating status: ${e}`);
    }
  };

  const handleGenerateInvoice = async () => {
    setIsSubmitting(true);
    try {
      const isRespite = shift.isRespiteWrapper;
      const endpoint = isRespite 
        ? `/api/invoices/respite/${shift.respiteData?.id}/generate` 
        : `/api/invoices/${shift.id}/generate`;

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        }
      });
      if (res.ok) {
        alert('Invoice generated successfully!');
        onSave();
        onClose();
        window.dispatchEvent(new CustomEvent('refresh-notifications'));
      } else {
        const err = await res.json();
        alert(`Failed to generate invoice: ${err.error || 'Unknown error'}`);
      }
    } catch (e) {
      console.error(e);
      alert(`Error generating invoice: ${e}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async () => {
    try {
      const isRespite = shift.isRespiteWrapper;
      const endpoint = isRespite 
        ? `/api/respite-bookings/${shift.respiteData?.id}` 
        : `/api/shifts/${shift.id}`;

      const res = await fetch(endpoint, {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${token}`
        }
      });
      if (res.ok) {
        onSave();
        onClose();
      } else {
        alert('Failed to delete shift');
      }
    } catch (e) {
      console.error(e);
    }
  };


  const handleSaveProgressNote = async () => {
    setIsSubmitting(true);
    try {
      const isRespite = shift.isRespiteWrapper;
      const endpoint = isRespite 
        ? `/api/respite-bookings/${shift.respiteData?.id}` 
        : `/api/shifts/${shift.id}`;

      const res = await fetch(endpoint, {
        method: 'PUT',
        headers: { 
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}` 
        },
        body: JSON.stringify({ notes: progressNoteText, progress_note: progressNoteText })
      });
      if (res.ok) {
        setShowProgressNotePrompt(false);
        onSave(); // this refetches the events
      } else {
        const err = await res.json();
        alert(`Failed to save progress note: ${err.error || 'Unknown error'}`);
      }
    } catch (e) {
      console.error(e);
      alert('Error saving progress note');
    } finally {
      setIsSubmitting(false);
    }
  };

  const searchLocation = async (query: string) => {
    setSearchQuery(query);
    if (!query || query.length < 3) {
      setSearchResults([]);
      return;
    }
    try {
      const res = await fetch(`/api/places/autocomplete?input=${encodeURIComponent(query)}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      setSearchResults(data.suggestions || []);
    } catch (e) {
      console.error(e);
    }
  };

  const addWaypoint = (suggestion: any) => {
    const placeId = suggestion.placePrediction.placeId;
    const text = suggestion.placePrediction.text.text;
    setWaypoints([...waypoints, { name: text, placeId }]);
    setSearchQuery('');
    setSearchResults([]);
  };

  const handleSaveAbtKm = async () => {
    if (shift.isRespiteWrapper) return;
    if (didTransport && waypoints.length === 0) {
      alert("Please add at least 1 destination if you transported the client.");
      return;
    }
    setIsSavingAbt(true);
    try {
      const resolvedWaypoints = didTransport
        ? [
            'CLIENT_HOME',
            ...waypoints.map(wp => ({ placeId: wp.placeId, coords: wp.coords, address: wp.name })),
            ...(returnedHome ? ['CLIENT_HOME'] : [])
          ]
        : null;

      const res = await fetch(`/api/shifts/${shift.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ abtCoordinates: resolvedWaypoints })
      });
      if (res.ok) {
        setIsEditingAbt(false);
        onSave();
      } else {
        const err = await res.json();
        alert(`Failed to update Activity Based Transport: ${err.error || 'Unknown error'}`);
      }
    } catch (e) {
      console.error(e);
      alert('Error updating Activity Based Transport');
    } finally {
      setIsSavingAbt(false);
    }
  };

  const handleCancelShift = async () => {
    if (!cancelReason.trim()) {
      alert("Please provide a reason for cancellation.");
      return;
    }
    if (staffAttended && (!staffPayHours || isNaN(Number(staffPayHours)) || Number(staffPayHours) <= 0)) {
      alert("Please enter valid hours to pay the staff member.");
      return;
    }
    setIsSubmitting(true);
    try {
      const isRespite = shift.isRespiteWrapper;
      const endpoint = isRespite 
        ? `/api/respite-bookings/${shift.respiteData?.id}/status` 
        : `/api/shifts/${shift.id}/cancel`;

      const method = isRespite ? 'PUT' : 'POST';
      const body = isRespite
        ? { status: 'CANCELLED' }
        : {
            reason: cancelReason,
            clientGaveNotice,
            staffAttended,
            staffPayHours: staffAttended ? Number(staffPayHours) : 0,
          };

      const res = await fetch(endpoint, {
        method,
        headers: { 
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}` 
        },
        body: JSON.stringify(body)
      });
      if (res.ok) {
        onSave();
        onClose();
        window.dispatchEvent(new CustomEvent('refresh-notifications'));
      } else {
        const err = await res.json();
        alert(`Failed to cancel shift: ${err.error || 'Unknown error'}`);
      }
    } catch (e) {
      console.error(e);
      alert('Error cancelling shift');
    } finally {
      setIsSubmitting(false);
    }
  };

  const isAdmin = user?.role === 'ADMIN';
  const isAssignedStaff = user?.id === shift.staffId;
  const canEdit = isAdmin; // Staff cannot edit shifts anymore
  const isUnassigned = !shift.staffId || shift.staffName === 'Unassigned' || !shift.staffName;

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4 sm:p-4">
      <div 
        className="bg-[#121214] border border-white/[0.08] rounded-2xl p-5 sm:p-4 max-w-full sm:max-w-2xl lg:max-w-3xl w-full text-zinc-100 flex flex-col max-h-[90vh] sm:max-h-[85vh] overflow-hidden shadow-2xl transition-all" 
      >
        <div className="flex justify-between items-center mb-5 md:mb-6 shrink-0">
          <h2 className="text-xl font-semibold text-white tracking-tight mb-4">Shift Details</h2>
          <button onClick={onClose} className="p-2 text-zinc-400 hover:text-white transition-colors rounded-md hover:bg-white/[0.04]">
            <X className="w-5 h-5 md:w-6 md:h-6 text-zinc-300" />
          </button>
        </div>

        <div className="overflow-y-auto custom-scrollbar flex-1 pr-1 sm:pr-2 pb-2">
          {showCancelPrompt ? (
            <div className="space-y-6 outline-none animate-in opacity-100">
              <div className="flex flex-col gap-4">
                <div className="space-y-4">
                  <h3 className="text-xl font-semibold border-b border-red-500/30 text-red-100 pb-3 mb-4">Cancel Shift</h3>
                  <div className="bg-red-500/10 border border-red-500/20 rounded-xl p-4 text-sm text-red-200 leading-relaxed shadow-sm">
                    You are cancelling this shift as an administrator. This action will cancel the shift and save the cancellation reason into the progress notes using the assigned staff member's name and designation.
                  </div>
                </div>
                
                <div className="space-y-4 flex flex-col">
                  <div>
                    <div className="mb-4 bg-zinc-800/40 p-3 sm:p-4 rounded-xl border border-white/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
                      <span className="text-sm md:text-base font-medium text-zinc-200">
                        Did the client give {settings?.cancellationNoticePeriod || '24'} hours' notice?
                      </span>
                      <div className="flex items-center gap-2 w-full sm:w-auto">
                        <button 
                          type="button"
                          onClick={() => setClientGaveNotice(true)}
                          className={`flex-1 sm:flex-none py-2 px-6 text-sm font-bold rounded-lg transition-all ${clientGaveNotice ? 'bg-brand-teal text-zinc-950 shadow-md ring-2 ring-brand-teal/50' : 'bg-zinc-700/50 text-zinc-400 hover:bg-zinc-700 hover:text-white'}`}
                        >
                          Yes
                        </button>
                        <button 
                          type="button"
                          onClick={() => setClientGaveNotice(false)}
                          className={`flex-1 sm:flex-none py-2 px-6 text-sm font-bold rounded-lg transition-all ${!clientGaveNotice ? 'bg-red-500 text-white shadow-md ring-2 ring-red-500/50' : 'bg-zinc-700/50 text-zinc-400 hover:bg-zinc-700 hover:text-white'}`}
                        >
                          No
                        </button>
                      </div>
                    </div>

                    <div className="mb-5 bg-zinc-800/40 p-3 sm:p-4 rounded-xl border border-white/[0.08] flex flex-col gap-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
                        <span className="text-sm md:text-base font-medium text-zinc-200">
                          Did staff member attend the clients house?
                        </span>
                        <div className="flex items-center gap-2 w-full sm:w-auto">
                          <button 
                            type="button"
                            onClick={() => setStaffAttended(true)}
                            className={`flex-1 sm:flex-none py-2 px-6 text-sm font-bold rounded-lg transition-all ${staffAttended ? 'bg-brand-teal text-zinc-950 shadow-md ring-2 ring-brand-teal/50' : 'bg-zinc-700/50 text-zinc-400 hover:bg-zinc-700 hover:text-white'}`}
                          >
                            Yes
                          </button>
                          <button 
                            type="button"
                            onClick={() => setStaffAttended(false)}
                            className={`flex-1 sm:flex-none py-2 px-6 text-sm font-bold rounded-lg transition-all ${!staffAttended ? 'bg-red-500 text-white shadow-md ring-2 ring-red-500/50' : 'bg-zinc-700/50 text-zinc-400 hover:bg-zinc-700 hover:text-white'}`}
                          >
                            No
                          </button>
                        </div>
                      </div>

                      {staffAttended && (
                        <div className="pt-3 border-t border-white/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-in fade-in">
                          <label className="text-xs sm:text-sm font-medium text-zinc-300">
                            How many hours to pay staff member?
                          </label>
                          <div className="flex items-center gap-2">
                            <input
                              type="number"
                              min="0.25"
                              step="0.25"
                              value={staffPayHours}
                              onChange={e => setStaffPayHours(e.target.value)}
                              className="w-28 bg-[#09090b] border border-white/[0.12] rounded-lg px-3 py-1.5 text-sm font-bold text-white text-right focus:outline-none focus:border-brand-teal focus:ring-1 focus:ring-brand-teal"
                            />
                            <span className="text-xs sm:text-sm font-semibold text-zinc-400">hrs</span>
                          </div>
                        </div>
                      )}
                    </div>

                    <label className="block text-sm md:text-base font-semibold text-zinc-300 mb-2">Reason for Cancellation</label>
                    <textarea 
                      rows={4} 
                      className="w-full bg-[#09090b] border border-white/[0.08] rounded-xl p-4 text-sm md:text-base text-white focus:outline-none focus:border-red-500 focus:ring-1 focus:ring-red-500 shadow-inner resize-none"
                      placeholder="E.g., Client sick, Support worker unavailable"
                      value={cancelReason}
                      onChange={e => setCancelReason(e.target.value)}
                    />
                  </div>
                </div>
              </div>
            </div>
          ) : showProgressNotePrompt ? (
            <div className="space-y-6 outline-none animate-in opacity-100">
              <div className="flex flex-col gap-4">
                <div className="space-y-4">
                  <h3 className="text-xl font-semibold border-b border-brand-teal/30 text-brand-teal pb-3 mb-4">Progress Note</h3>
                  <div className="bg-brand-teal/10 border border-brand-teal/20 rounded-xl p-4 text-sm text-brand-teal leading-relaxed shadow-sm">
                    Enter the progress note for this shift. This will be saved directly to the shift's details.
                  </div>
                </div>
                
                <div className="space-y-4 flex flex-col">
                  <div>
                    <label className="block text-sm md:text-base font-semibold text-zinc-300 mb-2">Note content</label>
                    <textarea 
                      rows={6} 
                      className="w-full bg-[#09090b] border border-white/[0.08] rounded-xl p-4 text-sm md:text-base text-white focus:outline-none focus:border-brand-teal focus:ring-1 focus:ring-brand-teal shadow-inner resize-none custom-scrollbar"
                      placeholder="Optional notes for shift..."
                      value={progressNoteText}
                      onChange={e => setProgressNoteText(e.target.value)}
                    />
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 md:gap-5 mb-6">
            <div className="bg-zinc-800/30 p-3 sm:p-4 rounded-xl border border-white/[0.08]/80">
              <p className="text-xs md:text-sm text-zinc-500 font-medium mb-1 uppercase tracking-wide">Client</p>
              <p className="font-bold text-zinc-200">{shift.clientName}</p>
            </div>
            <div className="bg-zinc-800/30 p-3 sm:p-4 rounded-xl border border-white/[0.08]/80">
              <p className="text-xs md:text-sm text-zinc-500 font-medium mb-1 uppercase tracking-wide">Staff</p>
              <p className="font-bold text-zinc-200">
                {shift.isRespiteWrapper && shift.respiteData?.shifts
                  ? Array.from(new Set(shift.respiteData.shifts.map((s: any) => `${s.staff_first_name} ${s.staff_last_name}`))).join(', ')
                  : shift.staffName}
              </p>
            </div>
            <div className="bg-zinc-800/30 p-3 sm:p-4 rounded-xl border border-white/[0.08]/80">
              <p className="text-xs md:text-sm text-zinc-500 font-medium mb-1 uppercase tracking-wide">Status</p>
              <span className={`inline-block px-3 py-1 mt-1 text-xs font-bold uppercase tracking-wider rounded-full shadow-sm ${
                shift.status === 'DRAFT' ? 'bg-zinc-800 text-zinc-300 border border-white/[0.12]' :
                shift.status === 'PUBLISHED' ? 'bg-indigo-500/20 text-brand-teal border border-brand-teal/30' :
                shift.status === 'COMPLETED' ? 'bg-brand-green/20 text-brand-green border border-brand-green/30' :
                shift.status === 'IN_PROGRESS' || shift.status === 'PENDING_SYNC' ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30' :
                'bg-red-500/20 text-red-400 border border-red-500/30'
              }`}>
                {shift.status.replace('_', ' ')}
              </span>
            </div>
            <div className="bg-zinc-800/30 p-3 sm:p-4 rounded-xl border border-white/[0.08]/80">
              <p className="text-xs md:text-sm text-zinc-500 font-medium mb-1 uppercase tracking-wide">Date & Time</p>
              <p className="font-bold text-zinc-200">{new Date(shift.start).toLocaleDateString('en-GB').replace(/\//g, '-')}</p>
              <p className="text-sm text-zinc-400 mt-0.5">{new Date(shift.start).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})} - {new Date(shift.end).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}</p>
            </div>
            
            {shift.status === 'COMPLETED' && !shift.isRespiteWrapper && !shift.staffIsExternal && (() => {
              const isHCP = shift.fundingType === 'HOME_CARE' || shift.fundingType === 'Home Care' || shift.fundingType === 'HCP';
              const shiftServiceItems = Array.isArray(shift.servicesData) ? shift.servicesData : [];
              const resolveSrvName = (sd: any) => {
                const srv = servicesList.find((s: any) => String(s.id) === String(sd?.serviceId));
                return String(srv?.name || sd?.serviceName || sd?.customName || sd?.name || '').toLowerCase();
              };
              const hasProviderTravelService = isHCP || shiftServiceItems.some((sd: any) => {
                const n = resolveSrvName(sd);
                return n.includes('provider travel') || n.includes('travel - provider');
              }) || String(shift.serviceName || '').toLowerCase().includes('provider travel');
              const hasABTService = isHCP || isAdmin || Number(shift.abtKm || 0) > 0 || shiftServiceItems.some((sd: any) => {
                const n = resolveSrvName(sd);
                return n.includes('activity based transport') || n.includes('activity-based transport');
              }) || String(shift.serviceName || '').toLowerCase().includes('activity based transport');

              if (!hasProviderTravelService && !hasABTService) return null;

              let parsedLog: any = null;
              if (shift.transportRouteLog) {
                try { parsedLog = JSON.parse(shift.transportRouteLog); } catch(e) {}
              }
              const km = hasProviderTravelService
                ? (isHCP ? Number(shift.homeCareTravelKm || shift.providerTravelKm || 0) : Number(shift.providerTravelKm || 0))
                : 0;
              const title = isHCP ? 'Home Care Travel (Client Gap)' : 'Provider Travel (To/From Shift)';
              const legMins = isHCP
                ? (parsedLog?.homeCareTravel?.legs || []).reduce((sum: number, l: any) => sum + (Number(l.durationMins) || 0), 0)
                : (parsedLog?.providerTravel?.legs || []).reduce((sum: number, l: any) => sum + (Number(l.durationMins) || 0), 0);
              const mins = hasProviderTravelService
                ? (Number(shift.providerTravelMinutes) || (isHCP ? Number(parsedLog?.homeCareTravel?.minutes) : Number(parsedLog?.providerTravel?.minutes)) || legMins || 0)
                : 0;
              const abtServiceOverride = shiftServiceItems.reduce((acc: number, sd: any) => {
                const n = resolveSrvName(sd);
                if ((n.includes('activity based transport') || n.includes('activity-based transport')) && Number(sd?.qtyOverride) > 0) {
                  return Number(sd.qtyOverride);
                }
                return acc;
              }, 0);
              const abtKmVal = hasABTService
                ? Number(shift.abtKm || abtServiceOverride || parsedLog?.abt?.distance || 0)
                : 0;

              return (
              <div className="col-span-1 sm:col-span-2 lg:col-span-4 pt-4 mt-2 border-t border-white/[0.08]/80">
                 <div className="bg-indigo-900/20 rounded-xl p-3.5 shadow-sm border border-indigo-500/20">
                   <div className="flex items-center justify-between mb-2.5">
                     <h4 className="text-xs md:text-sm font-bold text-indigo-100 uppercase tracking-wide flex items-center">
                       <Car className="w-4 h-4 mr-1.5 text-brand-teal shrink-0" /> TRAVEL ALLOWANCE
                     </h4>
                     {isAdmin && hasABTService && (
                       <button
                         type="button"
                         onClick={() => {
                           const nextEditing = !isEditingAbt;
                           if (nextEditing) {
                             restoreAbtFromShift(shift);
                           }
                           setIsEditingAbt(nextEditing);
                           if (routeLogDetailsRef.current) {
                             routeLogDetailsRef.current.open = false;
                           }
                         }}
                         className={`px-3 py-1.5 rounded-lg font-bold text-xs flex items-center gap-1.5 shrink-0 border transition-all shadow-sm ${
                           isEditingAbt
                             ? 'bg-brand-teal text-zinc-950 border-brand-teal ring-2 ring-brand-teal/30'
                             : 'bg-zinc-800 hover:bg-zinc-700 text-zinc-100 border-white/[0.12]'
                         }`}
                         title="Edit Client Transport"
                       >
                         <Edit className="w-3.5 h-3.5" />
                         <span>{isEditingAbt ? 'Editing' : 'Edit'}</span>
                       </button>
                     )}
                   </div>

                   <div className="space-y-3 mb-2">
                     <div className={`grid grid-cols-1 ${hasProviderTravelService && hasABTService ? 'sm:grid-cols-2' : ''} gap-2.5`}>
                       {hasProviderTravelService && (
                         <div className={`p-3 rounded-xl border flex flex-col justify-center ${km > 0 ? 'bg-indigo-950/40 border-brand-teal/30' : 'bg-zinc-900/60 border-white/[0.08]'}`}>
                           <p className="text-[11px] font-bold text-brand-teal/90 uppercase tracking-wider mb-1">
                             {title}
                           </p>
                           <div className="flex items-baseline gap-2.5 flex-wrap">
                             <span className="text-lg font-extrabold text-white">
                               {km.toFixed(2)} <span className="text-xs font-medium text-brand-teal">km</span>
                             </span>
                             <span className="text-xs font-bold text-brand-teal bg-brand-teal/15 px-2 py-0.5 rounded-md border border-brand-teal/30">
                               {Math.round(mins)} mins
                             </span>
                           </div>
                         </div>
                       )}
                       {hasABTService && (
                         <div className={`p-3 rounded-xl border flex flex-col justify-center ${abtKmVal > 0 ? 'bg-brand-green/10 border-brand-green/30' : 'bg-zinc-900/60 border-white/[0.08]'}`}>
                           <p className="text-[11px] font-bold text-brand-green/90 uppercase tracking-wider mb-1">
                             Activity Based Transport (Client Travel)
                           </p>
                           <div className="flex items-baseline gap-2.5 flex-wrap">
                             <span className="text-lg font-extrabold text-white">
                               {abtKmVal.toFixed(2)} <span className="text-xs font-medium text-brand-green">km</span>
                             </span>
                           </div>
                         </div>
                       )}
                     </div>

                     {(() => {
                       let log: any = null;
                       if (shift.transportRouteLog) {
                         try { log = JSON.parse(shift.transportRouteLog); } catch(e) {}
                       }
                       
                       let breakdownArr: string[] = [];
                       if (shift.travelBreakdown) {
                         try { breakdownArr = JSON.parse(shift.travelBreakdown); } catch(e) {}
                       }

                       const hasProviderLegs = hasProviderTravelService && log?.providerTravel?.legs && log.providerTravel.legs.length > 0 && !isHCP;
                       const hasHomeCareLegs = hasProviderTravelService && log?.homeCareTravel?.legs && log.homeCareTravel.legs.length > 0;
                       const hasAbtLog = hasABTService && !!log?.abt;
                       const hasAnyLogContent = (hasProviderTravelService && breakdownArr.length > 0) || hasProviderLegs || hasHomeCareLegs || hasAbtLog;

                       return (
                         <div className="w-full bg-[#09090b]/90 px-3.5 py-2.5 rounded-xl border border-white/[0.1] shadow-inner">
                           <details ref={routeLogDetailsRef} className="group">
                              <summary className="text-xs sm:text-sm font-semibold text-zinc-200 cursor-pointer flex items-center hover:text-white transition-colors outline-none list-none py-0.5">
                                <span className="flex-1">View Transport Route Log</span>
                                <div className="w-6 h-6 rounded-full bg-zinc-800 flex items-center justify-center shrink-0 group-open:rotate-180 transition-transform">
                                  <ArrowDown className="w-3.5 h-3.5 text-zinc-400" />
                                </div>
                              </summary>
                              <div className="mt-3 space-y-3 pt-3 border-t border-white/[0.08]">
                                {hasProviderTravelService && breakdownArr && breakdownArr.length > 0 && (
                                  <div className="bg-[#121214] p-3.5 rounded-xl border border-white/[0.08]">
                                    <span className="text-[11px] font-bold text-brand-teal/80 mb-2.5 uppercase tracking-wider block">Calculated Travel Journey:</span>
                                    <div className="space-y-2">
                                      {breakdownArr.map((item, idx) => {
                                        const isZero = item.includes('0km') || item.includes('Ignored');
                                        return (
                                          <div key={idx} className={`text-xs sm:text-sm ${isZero ? 'text-zinc-500 italic' : 'text-zinc-200'}`}>
                                            {item}
                                          </div>
                                        );
                                      })}
                                    </div>
                                  </div>
                                )}
                                {hasProviderLegs && (
                                  <div className="bg-[#121214] p-3.5 rounded-xl border border-white/[0.08]">
                                    <span className="text-[11px] font-bold text-brand-teal/80 mb-3 uppercase tracking-wider block">Provider Travel (To/From Shift):</span>
                                    <div className="space-y-4">
                                      {log.providerTravel.legs.map((leg: any, i: number) => (
                                        <div key={i}>
                                          {renderFormattedDescription(leg.description, leg.distance, undefined, leg.durationMins)}
                                        </div>
                                      ))}
                                    </div>
                                    <div className="flex flex-col sm:flex-row justify-between sm:items-center mt-4 pt-3 border-t border-white/[0.08] gap-2">
                                      <span className="inline-flex items-center px-3 py-1.5 bg-brand-blue text-white text-xs font-bold rounded-md w-max">
                                        {shift.providerTravelKm != null ? shift.providerTravelKm.toFixed(2) : log.providerTravel.legs.reduce((sum: number, leg: any) => sum + (leg.distance || 0), 0).toFixed(2)} km
                                      </span>
                                      {log.providerTravel.calculatedAt && (
                                        <span className="text-[10px] text-zinc-500 font-medium">Calculated: {new Date(log.providerTravel.calculatedAt).toLocaleString()}</span>
                                      )}
                                    </div>
                                  </div>
                                )}

                                {hasHomeCareLegs && (() => {
                                  const hcTotalMins = Number(shift.providerTravelMinutes) || Number(log.homeCareTravel.minutes) || log.homeCareTravel.legs.reduce((sum: number, leg: any) => sum + (Number(leg.durationMins) || 0), 0);
                                  return (
                                  <div className="bg-[#121214] p-3.5 rounded-xl border border-white/[0.08]">
                                    <span className="text-[11px] font-bold text-brand-teal/80 mb-3 uppercase tracking-wider block">Home Care Travel Route:</span>
                                    <div className="space-y-4">
                                      {log.homeCareTravel.legs.map((leg: any, i: number) => {
                                        if (leg.distance === 0 && leg.description && leg.description.includes('Private Commute')) {
                                          return (
                                            <div key={i} className="text-xs sm:text-sm text-zinc-400 italic">
                                              {leg.description}
                                            </div>
                                          );
                                        }
                                        if (leg.distance === 0) return null;
                                        return (
                                          <div key={i}>
                                            {renderFormattedDescription(leg.description, leg.distance, undefined, leg.durationMins || hcTotalMins)}
                                          </div>
                                        );
                                      })}
                                    </div>
                                    <div className="flex flex-col sm:flex-row justify-between sm:items-center mt-4 pt-3 border-t border-white/[0.08] gap-2">
                                      <div className="flex flex-wrap items-center gap-2">
                                        <span className="inline-flex items-center px-3 py-1.5 bg-brand-blue text-white text-xs font-bold rounded-md">
                                          {shift.homeCareTravelKm != null ? shift.homeCareTravelKm.toFixed(2) : log.homeCareTravel.legs.reduce((sum: number, leg: any) => sum + (leg.distance || 0), 0).toFixed(2)} km
                                        </span>
                                        {hcTotalMins > 0 && (
                                          <span className="inline-flex items-center px-3 py-1.5 bg-zinc-800 text-brand-teal border border-brand-teal/30 text-xs font-bold rounded-md">
                                            {Math.round(hcTotalMins)} mins
                                          </span>
                                        )}
                                      </div>
                                      {log.homeCareTravel.calculatedAt && (
                                        <span className="text-[10px] text-zinc-500 font-medium">Calculated: {new Date(log.homeCareTravel.calculatedAt).toLocaleString()}</span>
                                      )}
                                    </div>
                                  </div>
                                  );
                                })()}

                                {hasABTService && (
                                  hasAbtLog ? (
                                    <div className="bg-[#121214] p-3.5 rounded-xl border border-white/[0.08]">
                                      <span className="text-[11px] font-bold text-brand-green/80 mb-3 uppercase tracking-wider block">Activity Based Transport (ABT):</span>
                                      {log.abt.legs && log.abt.legs.length > 0 ? (
                                        <div className="space-y-4">
                                          {log.abt.legs.map((leg: any, i: number) => (
                                            <div key={i}>
                                              {renderFormattedDescription(leg.description, leg.distance, undefined, leg.durationMins)}
                                            </div>
                                          ))}
                                        </div>
                                      ) : (
                                        <div>{renderFormattedDescription(log.abt.description || 'Activity Based Transport', log.abt.distance, log.abt.calculatedAt, log.abt.minutes)}</div>
                                      )}
                                      <div className="flex flex-col sm:flex-row justify-between sm:items-center mt-4 pt-3 border-t border-white/[0.08] gap-2">
                                        <span className="inline-flex items-center px-3 py-1.5 bg-brand-green/20 text-brand-green text-xs font-black rounded-md border border-brand-green/30 w-max">
                                          {log.abt.distance != null ? Number(log.abt.distance).toFixed(2) : Number(abtKmVal).toFixed(2)} km
                                        </span>
                                        {log.abt.calculatedAt && (
                                          <span className="text-[10px] text-zinc-500 font-medium">Calculated: {new Date(log.abt.calculatedAt).toLocaleString()}</span>
                                        )}
                                      </div>
                                    </div>
                                  ) : (
                                    <div className="bg-[#121214] p-3 rounded-xl border border-white/[0.08] text-xs text-zinc-400 italic">
                                      No client transport (Activity Based Transport) recorded for this shift.
                                    </div>
                                  )
                                )}

                                {!hasAnyLogContent && !hasABTService && (
                                  <div className="text-xs text-zinc-400 italic">
                                    No billable travel route log recorded for this shift.
                                  </div>
                                )}
                              </div>
                           </details>
                         </div>
                       );
                     })()}
                   </div>

                   {hasABTService && isEditingAbt && (
                     <div className="pt-3 mt-3 border-t border-indigo-500/30 animate-in fade-in">
                       <div className="flex justify-between items-center">
                         <div className="flex flex-col pr-4">
                           <label className="text-sm md:text-base text-indigo-200 font-semibold leading-snug">Did you perform any travel for the client?</label>
                           <span className="text-xs text-indigo-300/70 mt-1">(Will update or replace any previous transport entered)</span>
                         </div>
                         <button 
                           type="button"
                           onClick={() => setDidTransport(!didTransport)}
                           className={`relative inline-flex h-7 w-12 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-300 ease-in-out focus:outline-none focus:ring-2 focus:ring-brand-teal focus:ring-offset-2 focus:ring-offset-zinc-900 shadow-inner ${didTransport ? 'bg-indigo-500' : 'bg-zinc-700'}`}
                         >
                           <span className={`pointer-events-none inline-block h-6 w-6 transform rounded-full bg-white shadow-md ring-0 transition duration-300 ease-in-out ${didTransport ? 'translate-x-5' : 'translate-x-0'}`} />
                         </button>
                       </div>

                       {didTransport && (
                         <div className="space-y-3 pt-3 mt-3 border-t border-brand-teal/20">
                           <div className="flex items-start bg-indigo-500/10 border border-brand-teal/20 rounded-lg p-2.5">
                             <Info className="w-4 h-4 text-brand-teal flex-shrink-0 mt-0.5 mr-2" />
                             <p className="text-[11px] md:text-xs text-indigo-200 leading-snug font-medium">
                               Client's Home is automatically your starting point. Add destinations below.
                             </p>
                           </div>
                           <div className="relative">
                             <div className="flex items-center space-x-3 bg-[#09090b] border border-white/[0.12]/80 rounded-xl px-3 focus-within:border-brand-teal focus-within:ring-1 focus-within:ring-brand-teal transition-shadow shadow-inner">
                               <MapPin className="text-brand-teal w-5 h-5 flex-shrink-0" />
                               <input 
                                 type="text" 
                                 placeholder="Search destination address..." 
                                 className="w-full bg-transparent border-none py-3 text-sm md:text-base text-white focus:outline-none focus:ring-0"
                                 value={searchQuery}
                                 onChange={e => searchLocation(e.target.value)}
                               />
                             </div>
                             
                             {searchResults.length > 0 && (
                               <ul className="absolute z-20 w-full mt-2 bg-zinc-800 border border-white/[0.12] rounded-xl shadow-2xl max-h-56 overflow-y-auto divide-y divide-zinc-700/50 font-medium">
                                 {searchResults.map((res: any, idx: number) => (
                                   <li 
                                     key={idx} 
                                     className="px-4 py-3 hover:bg-zinc-700 cursor-pointer text-sm md:text-base transition-colors text-zinc-200 hover:text-white"
                                     onClick={() => addWaypoint(res)}
                                   >
                                     <div className="flex flex-col">
                                       <span className="truncate">{res.placePrediction.text.text}</span>
                                     </div>
                                   </li>
                                 ))}
                               </ul>
                             )}
                           </div>

                           <div className="space-y-2.5 max-h-48 overflow-y-auto pr-1 custom-scrollbar">
                             {waypoints.map((wp: any, idx: number) => (
                               <div key={idx} className="w-full bg-black/40 border border-white/[0.08] rounded-md px-3 py-2 text-[13px] text-white outline-none focus:border-brand-blue transition-colors placeholder-zinc-600 flex items-center justify-between">
                                 <span className="text-sm md:text-base truncate mr-3 text-zinc-300 font-medium flex items-center min-w-0">
                                    <span className="flex-shrink-0 w-6 h-6 bg-indigo-500/20 text-brand-teal rounded-full flex items-center justify-center text-xs mr-3 font-bold">{idx + 1}</span>
                                    <span className="truncate">{wp.name}</span>
                                 </span>
                                 <button
                                   type="button"
                                   onClick={() => setWaypoints(waypoints.filter((_: any, i: number) => i !== idx))}
                                   className="p-2 text-zinc-400 hover:text-white transition-colors rounded-md hover:bg-white/[0.04] shrink-0"
                                 >
                                   <Trash2 className="w-4 h-4 md:w-5 md:h-5" />
                                 </button>
                               </div>
                             ))}
                           </div>
                           
                           <div className="flex justify-between items-center bg-[#09090b]/80 p-3 rounded-xl mt-2 shadow-sm">
                             <label className="text-sm md:text-base text-zinc-300 font-medium pr-4 leading-snug">Did you return to clients home?</label>
                             <button 
                               type="button"
                               onClick={() => setReturnedHome(!returnedHome)}
                               className={`relative inline-flex h-7 w-12 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-300 ease-in-out focus:outline-none focus:ring-2 focus:ring-brand-teal focus:ring-offset-2 focus:ring-offset-zinc-900 shadow-inner ${returnedHome ? 'bg-indigo-500' : 'bg-zinc-700'}`}
                             >
                               <span className={`pointer-events-none inline-block h-6 w-6 transform rounded-full bg-white shadow-md ring-0 transition duration-300 ease-in-out ${returnedHome ? 'translate-x-5' : 'translate-x-0'}`} />
                             </button>
                           </div>
                         </div>
                       )}

                       <div className="flex justify-end items-center gap-2.5 pt-3 mt-3 border-t border-indigo-500/20">
                         <button
                           type="button"
                           onClick={() => {
                             restoreAbtFromShift(shift);
                             setIsEditingAbt(false);
                           }}
                           disabled={isSavingAbt}
                           className="px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold bg-zinc-800 hover:bg-zinc-700 text-zinc-200 border border-white/10 transition-colors"
                         >
                           Cancel
                         </button>
                         <button
                           type="button"
                           onClick={handleSaveAbtKm}
                           disabled={isSavingAbt}
                           className="px-5 py-2 rounded-lg text-xs sm:text-sm font-bold bg-brand-green hover:bg-brand-green/90 text-white shadow-sm transition-colors disabled:opacity-50"
                         >
                           {isSavingAbt ? 'Saving...' : 'Save Transport'}
                         </button>
                       </div>
                     </div>
                   )}
                 </div>
              </div>
              );
            })()}
          </div>
          
          {!shift.isRespiteWrapper && (isAdmin || shift.notes || shift.progressNote) && (
            <div className="pt-4 mt-2 border-t border-white/[0.08]/80">
              <div className="flex items-center justify-between gap-2 mb-3">
                <p className="text-sm md:text-base font-bold text-zinc-300">Progress Note</p>
                {canEdit && shift.status !== 'CANCELLED' && (
                  <button
                    type="button"
                    onClick={() => {
                      setProgressNoteText(extractPlainNoteText(shift.notes || shift.progressNote || ''));
                      setShowProgressNotePrompt(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-brand-teal/15 hover:bg-brand-teal/25 text-brand-teal border border-brand-teal/30 transition-colors"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    {(shift.notes || shift.progressNote) ? 'Edit Progress Note' : '+ Add Progress Note'}
                  </button>
                )}
              </div>
              {(shift.notes || shift.progressNote) ? (
                <div className="bg-[#09090b]/90 p-4 rounded-xl border border-white/[0.08] text-sm text-zinc-200 whitespace-pre-wrap leading-relaxed shadow-inner">
                  {renderShiftProgressNote(shift.notes || shift.progressNote)}
                </div>
              ) : (
                <div className="bg-zinc-800/30 p-3.5 rounded-xl border border-white/[0.06] text-xs text-zinc-500 italic">
                  No progress note recorded for this shift yet.
                </div>
              )}
            </div>
          )}

          {isAdmin && (shift.serviceId || (shift.servicesData && shift.servicesData.length > 0)) && !shift.isRespiteWrapper && (
            <div className="pt-5 mt-5 border-t border-white/[0.08]/80">
              <p className="text-sm md:text-base font-bold text-zinc-300 mb-4">Billing Information</p>
              
              {(() => {
                const isHCPBilling = shift.fundingType === 'HOME_CARE' || shift.fundingType === 'Home Care' || shift.fundingType === 'HCP';
                const rawSData = (shift.servicesData && shift.servicesData.length > 0) 
                  ? shift.servicesData 
                  : [{ serviceId: shift.serviceId }];
                const sData = isHCPBilling
                  ? rawSData.filter((sd: any) => {
                      const srv = servicesList.find(s => String(s.id) === String(sd?.serviceId));
                      const n = String(srv?.name || sd?.serviceName || sd?.customName || sd?.name || '').toLowerCase();
                      return !n.includes('activity based transport') && !n.includes('activity-based transport') && !n.includes('provider travel') && !n.includes('travel - provider');
                    })
                  : rawSData;

                let grandTotal = 0;

                return (
                  <div className="space-y-3">
                    {sData.map((sd: any, idx: number) => {
                      const sIdStr = String(sd.serviceId);
                      const fullService = servicesList.find(s => String(s.id) === sIdStr);
                      const isOrient = sIdStr.toLowerCase().includes('orientation') || String(sd.customName).toLowerCase() === 'orientation' || String(shift.serviceName).toLowerCase() === 'orientation';
                      const serviceName = isOrient ? 'Orientation' : (fullService ? fullService.name : (sd.serviceName || sd.customName || sd.name || (idx === 0 ? shift.serviceName : 'Unknown Service')));

                      const lowerName = (serviceName || '').toLowerCase();
                      const codeLower = `${sd.serviceCode || ''} ${fullService?.code || ''}`.toLowerCase();
                      const isProviderTravel = lowerName.includes('provider travel') || lowerName.includes('travel - provider') || codeLower.includes('travel');
                      const isABT = lowerName.includes('activity based transport') || lowerName.includes('activity-based transport') || lowerName.includes('activity based') || lowerName === 'abt';
                      const isTravelOrTransport = isProviderTravel || isABT;

                      const unit = isTravelOrTransport ? 'KM' : (fullService ? (fullService.unit || 'Hour') : (sd.serviceUnit || (idx === 0 ? shift.serviceUnit : 'Hour')));
                      const serviceType = (sd.serviceType || (idx === 0 ? shift.serviceType : undefined)) || (fullService ? fullService.type : 'Unknown');
                      const ratesJson = isTravelOrTransport ? null : ((sd.serviceRatesJson || (idx === 0 ? shift.serviceRatesJson : null)) || (fullService ? fullService.rates_json : null));

                      const startMs = new Date(shift.start).getTime();
                      const endMs = new Date(shift.end).getTime();
                      const hours = Math.max(0, (endMs - startMs) / (1000 * 60 * 60));
                      
                      let baseRate = Number(
                        (sd.serviceRate !== undefined && sd.serviceRate !== null)
                          ? sd.serviceRate
                          : (idx === 0 && shift.serviceRate !== undefined && shift.serviceRate !== null)
                            ? shift.serviceRate
                            : (fullService ? fullService.rate : 0)
                      );
                      let dayOfWeek = new Date(shift.start).getDay();
                      let finalRate = baseRate;
                      
                      const startDateObj = new Date(shift.start);
                      const yyyy = startDateObj.getFullYear();
                      const mm = String(startDateObj.getMonth() + 1).padStart(2, '0');
                      const dd = String(startDateObj.getDate()).padStart(2, '0');
                      const dateStr = `${yyyy}-${mm}-${dd}`;
                      const isPublicHoliday = internalHolidays.some((h: any) => h.date && h.date.startsWith(dateStr));
                      
                      if (isTravelOrTransport) {
                        // Hardened Rate Protection: Pinned to NDIA $1.00/KM standard allowance unless a custom override is explicitly provided
                        let travelRate = 1.00;
                        if (sd.rateOverride !== undefined && sd.rateOverride !== null && sd.rateOverride !== '' && !isNaN(Number(sd.rateOverride))) {
                          travelRate = Number(sd.rateOverride);
                        } else if (fullService && Number(fullService.rate) > 0 && Number(fullService.rate) <= 10) {
                          travelRate = Number(fullService.rate);
                        }
                        finalRate = travelRate;
                      } else if (ratesJson) {
                         try {
                            const rates = typeof ratesJson === 'string' ? JSON.parse(ratesJson) : ratesJson;
                            const normalizedType = String(serviceType || '').trim().toUpperCase();
                            const isHomeCareType =
                              normalizedType === 'HOME_CARE' ||
                              normalizedType === 'HOME CARE' ||
                              normalizedType === 'HCP' ||
                              rates['Weekday'] !== undefined ||
                              rates['Saturday'] !== undefined ||
                              rates['Sunday'] !== undefined ||
                              rates['Public Holiday'] !== undefined;
                            if (isHomeCareType) {
                              if (isPublicHoliday && Number(rates['Public Holiday']) > 0) finalRate = Number(rates['Public Holiday']);
                              else if (dayOfWeek === 0 && Number(rates['Sunday']) > 0) finalRate = Number(rates['Sunday']);
                              else if (dayOfWeek === 6 && Number(rates['Saturday']) > 0) finalRate = Number(rates['Saturday']);
                              else if (Number(rates['Weekday']) > 0) finalRate = Number(rates['Weekday']);
                              else if (Number(rates['Weekday (Non-Standard)']) > 0) finalRate = Number(rates['Weekday (Non-Standard)']);
                            } else if (normalizedType === 'NDIS') {
                              const region = String(settings?.ndisRegion || 'NSW').replace(/['"]+/g, '').trim() || 'NSW';
                              if (rates[region] !== undefined && !isNaN(Number(rates[region]))) finalRate = Number(rates[region]);
                            }
                         } catch(e) {}
                      }

                      if (!isTravelOrTransport && sd.rateOverride !== undefined && sd.rateOverride !== null && sd.rateOverride !== '') {
                        finalRate = Number(sd.rateOverride);
                      }
                      
                      const rawQty = (sd.qtyOverride !== undefined && sd.qtyOverride !== null && sd.qtyOverride !== '') ? Number(sd.qtyOverride) : (unit === 'Hour' ? hours : 1);
                      const qty = (isABT && rawQty === 0 && Number(shift.abtKm) > 0) ? Number(shift.abtKm) : rawQty;
                      const subtotal = qty * finalRate;
                      grandTotal += subtotal;

                      return (
                        <div key={idx} className="bg-[#121214] p-4 rounded-xl border border-white/[0.08] flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-sm hover:border-white/[0.12] transition-colors">
                          <div className="flex-1 min-w-0 pr-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm md:text-base font-bold text-white break-words">
                                {serviceName}
                              </span>
                              {isTravelOrTransport && (
                                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-brand-teal/20 text-brand-teal border border-brand-teal/30 whitespace-nowrap" title="NDIA Standard Travel Protection Active ($1.00/KM)">
                                  Protected $1/KM
                                </span>
                              )}
                            </div>
                            {fullService?.code && (
                              <span className="text-xs text-zinc-400 font-mono block mt-1">
                                {fullService.code}
                              </span>
                            )}
                          </div>

                          <div className="flex items-center justify-between md:justify-end gap-6 sm:gap-8 pt-3 md:pt-0 border-t md:border-t-0 border-white/[0.06] shrink-0 text-left md:text-right">
                            <div>
                              <span className="block text-[11px] uppercase tracking-wider text-zinc-500 font-medium">Duration/Qty</span>
                              <span className="text-sm md:text-base font-semibold text-zinc-200">{qty.toFixed(2)} {unit}</span>
                            </div>
                            <div>
                              <span className="block text-[11px] uppercase tracking-wider text-zinc-500 font-medium">Rate</span>
                              <span className="text-sm md:text-base font-semibold text-zinc-200">${finalRate.toFixed(2)} / {unit}</span>
                            </div>
                            <div className="min-w-[90px] text-right">
                              <span className="block text-[11px] uppercase tracking-wider text-zinc-400 font-medium">Total</span>
                              <span className="text-base md:text-lg font-bold text-brand-teal">${subtotal.toFixed(2)}</span>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                    {sData.length > 1 && (
                       <div className="flex justify-between items-center p-4 md:p-5 bg-indigo-900/10 rounded-xl border border-brand-teal/30 font-bold mt-4 shadow-sm">
                         <span className="text-brand-teal uppercase tracking-widest text-sm">Grand Total</span>
                         <span className="text-brand-teal text-xl md:text-2xl">${grandTotal.toFixed(2)}</span>
                       </div>
                    )}
                  </div>
                );
              })()}
            </div>
          )}
          {shift.isRespiteWrapper && shift.respiteData?.shifts && (
            <div className="pt-5 mt-5 border-t border-white/[0.08]/80">
              <p className="text-sm md:text-base font-bold text-zinc-300 mb-4">Respite Information</p>
              <div className="bg-[#121214] p-4 md:p-5 rounded-xl border border-white/[0.08] text-sm md:text-base mb-4 shadow-sm">
                <div className="flex justify-between mb-2">
                  <span className="text-zinc-500 font-medium">Days Configured:</span>
                  <span className="text-zinc-200 font-bold">
                    {Array.from(new Set(shift.respiteData.shifts.map((s: any) => new Date(s.start_time).toLocaleDateString()))).length} Day(s)
                  </span>
                </div>
                <div className="flex justify-between mb-2">
                  <span className="text-zinc-500 font-medium">Shifts Mapped:</span>
                  <span className="text-zinc-200 font-bold">{shift.respiteData.shifts.length}</span>
                </div>
                <div className="mt-4 pt-4 border-t border-white/[0.08]/50 text-xs md:text-sm text-zinc-400 leading-relaxed font-medium">
                  Open Edit Booking Details to see billing and specific breakdown.
                </div>
              </div>
            </div>
          )}
          </>
        )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 mt-6 pt-5 border-t border-white/[0.08]/80 shrink-0">
          {showCancelPrompt ? (
            <>
              <button 
                onClick={() => setShowCancelPrompt(false)}
                className="w-full py-3 bg-zinc-800 hover:bg-zinc-700 text-white rounded-xl font-medium text-sm md:text-base transition-colors border border-white/[0.12] shadow-sm animate-in fade-in"
              >
                Back
              </button>
              <button 
                onClick={handleCancelShift}
                disabled={isSubmitting || !cancelReason.trim()}
                className="w-full sm:col-span-2 py-3 bg-red-600 hover:bg-red-500 text-white rounded-xl font-bold text-sm md:text-base flex justify-center items-center transition-colors shadow-md disabled:opacity-50 animate-in fade-in"
              >
                {isSubmitting ? <span className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin"/> : "Confirm Cancel"}
              </button>
            </>
          ) : showProgressNotePrompt ? (
            <>
              <button 
                onClick={() => setShowProgressNotePrompt(false)}
                className="w-full py-3 bg-zinc-800 hover:bg-zinc-700 text-white rounded-xl font-medium text-sm md:text-base transition-colors border border-white/[0.12] shadow-sm animate-in fade-in"
              >
                Back
              </button>
              <button 
                onClick={handleSaveProgressNote}
                disabled={isSubmitting}
                className="w-full sm:col-span-2 py-3 bg-brand-teal hover:bg-brand-teal/80 text-zinc-950 rounded-xl font-bold text-sm md:text-base flex justify-center items-center transition-colors shadow-md disabled:opacity-50 animate-in fade-in"
              >
                {isSubmitting ? <span className="w-5 h-5 border-2 border-zinc-950/30 border-t-zinc-950 rounded-full animate-spin"/> : "Save Note"}
              </button>
            </>
          ) : (
            <>
              {canEdit && shift.status !== 'CANCELLED' && (
                <button 
                  onClick={() => {
                     setProgressNoteText(extractPlainNoteText(shift.notes || shift.progressNote || ''));
                     setShowProgressNotePrompt(true);
                  }}
                  className="w-full flex items-center justify-center px-4 py-3 bg-brand-teal/20 hover:bg-brand-teal/30 text-brand-teal rounded-xl text-sm md:text-base font-bold transition-all shadow-md border border-brand-teal/30 animate-in fade-in"
                >
                  <FileText className="w-5 h-5 mr-2" />
                  Progress Note
                </button>
              )}
              {canEdit && shift.status !== 'COMPLETED' && shift.status !== 'CANCELLED' && (
                <button 
                  onClick={() => handleUpdateStatus('COMPLETED')}
                  className="w-full flex items-center justify-center px-4 py-3 bg-brand-green/80 hover:bg-brand-green text-white rounded-xl text-sm md:text-base font-bold transition-all shadow-md active:scale-95"
                >
                  <CheckCircle className="w-5 h-5 mr-2" />
                  Mark Completed
                </button>
              )}

              {isAdmin && (shift.status === 'COMPLETED' || shift.status === 'CANCELLED') && (
                <button 
                  onClick={handleGenerateInvoice}
                  disabled={isSubmitting}
                  className="w-full flex items-center justify-center px-4 py-3 bg-brand-teal/90 hover:bg-brand-teal text-zinc-950 rounded-xl text-sm md:text-base font-bold transition-all shadow-md active:scale-95 disabled:opacity-50"
                >
                  {isSubmitting ? (
                    <span className="w-5 h-5 border-2 border-zinc-950/30 border-t-zinc-950 rounded-full animate-spin mr-2" />
                  ) : (
                    <FileText className="w-5 h-5 mr-2 text-zinc-950" />
                  )}
                  Create Invoice
                </button>
              )}

              {isAdmin && (
                <button 
                  onClick={() => {
                     onClose();
                     if (onEdit) onEdit(shift);
                  }}
                  className="w-full flex items-center justify-center px-4 py-3 bg-zinc-800 hover:bg-zinc-700 text-white rounded-xl text-sm md:text-base font-bold transition-all shadow-sm active:scale-95"
                >
                  <Edit className="w-5 h-5 mr-2 text-zinc-400" />
                  {shift.isRespiteWrapper ? "Edit Booking" : "Edit Shift"}
                </button>
              )}

              {isAdmin && (
                <button 
                  onClick={() => {
                     onClose();
                     if (onCopy) onCopy(shift);
                  }}
                  className="w-full flex items-center justify-center px-4 py-3 bg-brand-teal/10 hover:bg-brand-teal/20 border border-brand-teal/30 text-brand-teal rounded-xl text-sm md:text-base font-bold transition-all shadow-sm active:scale-95"
                >
                  <Copy className="w-5 h-5 mr-2 text-brand-teal/70" />
                  {shift.isRespiteWrapper ? "Copy Booking" : "Copy Shift"}
                </button>
              )}
              
              {isAdmin && shift.status === 'DRAFT' && (
                <button 
                  onClick={() => handleUpdateStatus('PUBLISHED')}
                  className="w-full flex items-center justify-center px-4 py-3 bg-brand-blue hover:bg-indigo-500 text-white rounded-xl text-sm md:text-base font-bold transition-all shadow-md active:scale-95"
                >
                  <Cast className="w-5 h-5 mr-2" />
                  {shift.isRespiteWrapper ? "Publish Booking" : "Publish Shift"}
                </button>
              )}

              {isAdmin && shift.status === 'PUBLISHED' && (
                <button 
                  onClick={() => handleUpdateStatus('DRAFT')}
                  className="w-full flex items-center justify-center px-4 py-3 bg-amber-500/10 border border-amber-500/20 hover:bg-amber-500/20 text-amber-500 rounded-xl text-sm md:text-base font-bold transition-all active:scale-95"
                >
                  <Undo2 className="w-5 h-5 mr-2 shrink-0" />
                  {shift.isRespiteWrapper ? "Unpublish Booking" : "Unpublish Shift"}
                </button>
              )}

              {isAdmin && shift.status === 'IN_PROGRESS' && (
                <button 
                  onClick={() => handleUpdateStatus('PUBLISHED')}
                  className="w-full flex items-center justify-center px-4 py-3 bg-amber-500/10 border border-amber-500/30 hover:bg-amber-500/20 text-amber-400 rounded-xl text-sm md:text-base font-bold transition-all shadow-sm active:scale-95"
                >
                  <Undo2 className="w-5 h-5 mr-2 shrink-0" />
                  Unmark In Progress
                </button>
              )}

              {isAdmin && shift.status === 'COMPLETED' && (
                <button 
                  onClick={() => handleUpdateStatus('PUBLISHED')}
                  className="w-full flex items-center justify-center px-4 py-3 bg-amber-500/10 border border-amber-500/30 hover:bg-amber-500/20 text-amber-400 rounded-xl text-sm md:text-base font-bold transition-all shadow-sm active:scale-95"
                >
                  <Undo2 className="w-5 h-5 mr-2 shrink-0" />
                  Unmark Completed
                </button>
              )}

              {isAdmin && shift.status === 'CANCELLED' && (
                <button 
                  onClick={() => handleUpdateStatus('PUBLISHED')}
                  className="w-full flex items-center justify-center px-4 py-3 bg-amber-500/10 border border-amber-500/30 hover:bg-amber-500/20 text-amber-400 rounded-xl text-sm md:text-base font-bold transition-all shadow-sm active:scale-95"
                >
                  <Undo2 className="w-5 h-5 mr-2 shrink-0" />
                  {shift.isRespiteWrapper ? "Uncancel Booking" : "Uncancel Shift"}
                </button>
              )}

              {canEdit && shift.status !== 'CANCELLED' && shift.status !== 'COMPLETED' && (
                <button 
                  onClick={() => setShowCancelPrompt(true)}
                  className="w-full flex items-center justify-center px-4 py-3 border border-red-500/30 text-red-100 hover:bg-red-500/10 rounded-xl text-sm md:text-base font-bold transition-all active:scale-95"
                >
                  <X className="w-5 h-5 mr-2" />
                  Cancel
                </button>
              )}

              {isAdmin && isUnassigned && !shift.isRespiteWrapper && (
                <button 
                  onClick={() => setShowBroadcastModal(true)}
                  className="w-full flex items-center justify-center px-4 py-3 bg-purple-600/20 hover:bg-purple-600/30 border border-purple-500/40 text-purple-300 rounded-xl text-sm md:text-base font-bold transition-all shadow-sm active:scale-95"
                >
                  <Radio className="w-5 h-5 mr-2 text-purple-400" />
                  Broadcast Shift
                </button>
              )}

              {isAdmin && (
                <button 
                  onClick={handleDelete}
                  className="w-full flex items-center justify-center px-4 py-3 border border-red-600/50 hover:bg-red-600 text-red-500 hover:text-white rounded-xl text-sm md:text-base font-bold transition-all shadow-sm active:scale-95"
                >
                  <Trash2 className="w-5 h-5 mr-2" />
                  {shift.isRespiteWrapper ? "Delete Booking" : "Delete"}
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {showBroadcastModal && (
        <BroadcastShiftModal
          isOpen={showBroadcastModal}
          onClose={() => setShowBroadcastModal(false)}
          shift={shift}
          onBroadcastSuccess={() => {
            setShowBroadcastModal(false);
            if (onSave) onSave();
          }}
        />
      )}
    </div>
  );
}
