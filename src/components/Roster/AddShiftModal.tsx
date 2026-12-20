import React, { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X, Plus, Trash2, AlertCircle, Check, Calendar } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import CustomDatePicker from '../ui/CustomDatePicker';
import CustomTimePicker from '../ui/CustomTimePicker';
import { extractPlainNoteText } from './ShiftDetailsModal';

interface AddShiftModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: () => void;
  staffList: any[];
  clientList: any[];
  servicesList: any[];
  initialData?: any;
  holidays?: any[];
}

interface ServiceFormEntry {
  id?: number; // only if editing existing
  serviceId: string;
  qtyOverride?: number | string;
  rateOverride?: number | string;
  customName?: string;
}

export default function AddShiftModal({ isOpen, onClose, onSave, staffList, clientList, servicesList, initialData, holidays = [] }: AddShiftModalProps) {
  const { token, settings } = useAuth();
  
  const [staffId, setStaffId] = useState('');
  const [clientId, setClientId] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');
  const [durationStr, setDurationStr] = useState('');
  const [notes, setNotes] = useState('');
  const [servicesData, setServicesData] = useState<ServiceFormEntry[]>([]);

  const [showConflictsModal, setShowConflictsModal] = useState(false);
  const [conflictList, setConflictList] = useState<any[]>([]);

  const isHistorical = false;
  const isCompletedShift = initialData?.status === 'COMPLETED' || !!initialData?.isHistorical;
  const [progressNote, setProgressNote] = useState('');
  const [startOdometer, setStartOdometer] = useState('');
  const [endOdometer, setEndOdometer] = useState('');


  const [extraHolidays, setExtraHolidays] = useState<any[]>([]);
  const fetchedHolidayYearsRef = useRef<Set<string>>(new Set());

  const allHolidays = useMemo(() => {
    const map = new Map<string, any>();
    for (const h of [...holidays, ...extraHolidays]) {
      if (h?.date) {
        const key = `${String(h.date).slice(0, 10)}::${h.name || ''}`;
        if (!map.has(key)) map.set(key, h);
      }
    }
    return Array.from(map.values());
  }, [holidays, extraHolidays]);

  const activeStateKey = String(settings?.state || 'WA').replace(/['"]+/g, '').trim().toUpperCase() || 'WA';

  // Ensure Public Holidays are loaded for whichever year the user picks in Start Date
  useEffect(() => {
    if (!isOpen || !token || !startDate || !/^\d{4}-\d{2}-\d{2}/.test(startDate)) return;
    const yr = startDate.slice(0, 4);
    const hasYearInProps = holidays.some(h => h?.date && String(h.date).startsWith(yr));
    const cacheKey = `${activeStateKey}:${yr}`;
    if (hasYearInProps || fetchedHolidayYearsRef.current.has(cacheKey)) return;

    fetchedHolidayYearsRef.current.add(cacheKey);
    let cancelled = false;
    fetch(`/api/holidays?year=${yr}`, {
      headers: { Authorization: `Bearer ${token}` }
    })
      .then(res => (res.ok ? res.json() : null))
      .then(data => {
        if (!cancelled && data && Array.isArray(data.holidays)) {
          setExtraHolidays(prev => [...prev, ...data.holidays]);
        }
      })
      .catch(err => console.error('Failed to fetch holidays for year', yr, err));

    return () => {
      cancelled = true;
    };
  }, [isOpen, startDate, token, holidays, activeStateKey]);

  const isHomeCareServiceObj = (service: any, parsedRates?: Record<string, any>) => {
    const t = String(service?.type || '').trim().toUpperCase();
    if (t === 'HOME_CARE' || t === 'HOME CARE' || t === 'HCP') return true;
    if (
      parsedRates &&
      (parsedRates['Weekday'] !== undefined ||
        parsedRates['Saturday'] !== undefined ||
        parsedRates['Sunday'] !== undefined ||
        parsedRates['Public Holiday'] !== undefined)
    ) {
      return true;
    }
    return false;
  };

  const matchesAnyStandardRate = (val: number, service: any): boolean => {
    if (!service || isNaN(val)) return false;
    const approxEq = (a: number, b: number) => Math.abs(a - b) < 0.005;
    if (service.rate !== undefined && service.rate !== null && approxEq(val, Number(service.rate))) {
      return true;
    }
    if (service.rates_json) {
      try {
        const rates = typeof service.rates_json === 'string' ? JSON.parse(service.rates_json) : service.rates_json;
        if (rates && typeof rates === 'object') {
          for (const v of Object.values(rates)) {
            const num = Number(v);
            if (!isNaN(num) && approxEq(val, num)) return true;
          }
        }
      } catch {}
    }
    return false;
  };

  const getServiceDetailsForDate = (
    s: ServiceFormEntry,
    targetDate: string,
    holidayPool: any[] = allHolidays
  ): { rate: number; unit: string; name: string; rateTierLabel: string | null; isHomeCareMultiRate: boolean } => {
    if (s.serviceId === 'orientation') {
      return { rate: 0, unit: 'Hour', name: 'Orientation', rateTierLabel: null, isHomeCareMultiRate: false };
    }
    if (s.serviceId === 'custom') {
      return {
        rate: s.rateOverride !== undefined && s.rateOverride !== '' ? Number(s.rateOverride) : 0,
        unit: 'Hour',
        name: s.customName || 'Custom Service',
        rateTierLabel: null,
        isHomeCareMultiRate: false
      };
    }
    const service = servicesList.find(x => String(x.id) === String(s.serviceId));
    if (!service) return { rate: 0, unit: 'Hour', name: '', rateTierLabel: null, isHomeCareMultiRate: false };

    const baseRate = Number(service.rate || 0);
    let dayOfWeek = -1;
    let isPublicHoliday = false;

    if (targetDate) {
      const d = new Date(targetDate + 'T12:00:00');
      dayOfWeek = d.getDay();
      isPublicHoliday = holidayPool.some(h => h?.date && String(h.date).startsWith(targetDate));
    }

    let finalRate = baseRate;
    let rateTierLabel: string | null = null;
    let isHomeCareMultiRate = false;

    let parsedRates: Record<string, any> | null = null;
    if (service.rates_json) {
      try {
        parsedRates = typeof service.rates_json === 'string' ? JSON.parse(service.rates_json) : service.rates_json;
      } catch {}
    }

    if (parsedRates && isHomeCareServiceObj(service, parsedRates)) {
      isHomeCareMultiRate = true;
      if (isPublicHoliday && Number(parsedRates['Public Holiday']) > 0) {
        finalRate = Number(parsedRates['Public Holiday']);
        rateTierLabel = 'Public Holiday';
      } else if (dayOfWeek === 0 && Number(parsedRates['Sunday']) > 0) {
        finalRate = Number(parsedRates['Sunday']);
        rateTierLabel = 'Sunday';
      } else if (dayOfWeek === 6 && Number(parsedRates['Saturday']) > 0) {
        finalRate = Number(parsedRates['Saturday']);
        rateTierLabel = 'Saturday';
      } else if (Number(parsedRates['Weekday']) > 0) {
        finalRate = Number(parsedRates['Weekday']);
        rateTierLabel = 'Weekday';
      } else if (Number(parsedRates['Weekday (Non-Standard)']) > 0) {
        finalRate = Number(parsedRates['Weekday (Non-Standard)']);
        rateTierLabel = 'Weekday';
      }
    } else if (String(service.type || '').toUpperCase() === 'NDIS' && parsedRates) {
      const region = String(settings?.ndisRegion || 'NSW').replace(/['"]+/g, '').trim() || 'NSW';
      if (parsedRates[region] !== undefined && !isNaN(Number(parsedRates[region]))) {
        finalRate = Number(parsedRates[region]);
      }
    }

    if (
      finalRate === 0 &&
      (service.name?.toLowerCase().includes('provider travel') ||
        service.name?.toLowerCase().includes('activity based transport'))
    ) {
      finalRate = 1.00;
    }

    return {
      rate: finalRate,
      unit: service.unit || 'Hour',
      name: service.name || '',
      rateTierLabel,
      isHomeCareMultiRate
    };
  };

  useEffect(() => {
    if (isOpen) {
      setStaffId(initialData?.staffId || '');
      setClientId(initialData?.clientId || '');
      
      const today = new Date().toLocaleDateString('en-CA');
      const startD = initialData?.startDate || initialData?.date || today;
      const endD = initialData?.endDate || initialData?.date || today;
      const startT = initialData?.startTime || '';
      const endT = initialData?.endTime || '';

      setStartDate(startD);
      setEndDate(endD);
      setStartTime(startT);
      setEndTime(endT);
      
      let pNote = extractPlainNoteText(initialData?.progressNote || '');
      let cNotes = extractPlainNoteText(initialData?.notes || '');
      
      if (!pNote && cNotes.includes('[HISTORICAL]')) {
         cNotes = cNotes.replace('[HISTORICAL]', '').trim();
         pNote = cNotes;
         cNotes = '';
      }
      
      setNotes(cNotes || (initialData?.status === 'COMPLETED' ? pNote : ''));
      setProgressNote(pNote);
  
      setStartOdometer(initialData?.startOdometer ? Number(initialData.startOdometer).toString() : '');
      setEndOdometer(initialData?.endOdometer ? Number(initialData.endOdometer).toString() : '');
      
      let calculatedHours: number | null = null;
      if (startD && startT && endD && endT) {
         const start = new Date(`${startD}T${startT}:00`);
         const end = new Date(`${endD}T${endT}:00`);
         if (end >= start) {
            const h = (end.getTime() - start.getTime()) / (1000 * 60 * 60);
            calculatedHours = h;
            setDurationStr(h % 1 === 0 ? h.toString() : h.toFixed(2));
         } else {
            setDurationStr('');
         }
      } else {
         setDurationStr('');
      }
      
      const defaultQty = calculatedHours !== null ? (calculatedHours % 1 === 0 ? calculatedHours : Number(calculatedHours.toFixed(2))) : undefined;

      if (initialData?.servicesData && initialData.servicesData.length > 0) {
        setServicesData(initialData.servicesData.map((s: any) => {
          const sIdStr = String(s.serviceId || '');
          const matchedSrv = servicesList.find(x => String(x.id) === sIdStr);
          const sName = (matchedSrv?.name || s.serviceName || s.name || s.customName || '').toLowerCase();
          const isABT = sName.includes('activity based transport');
          const isPT = sName.includes('provider travel');
          const isCustomOrOrient = sIdStr === 'custom' || sIdStr === 'orientation';
          const rawQty = s.qtyOverride ?? s.qty;
          const resolvedQty = (isABT && (!rawQty || Number(rawQty) === 0) && Number(initialData?.abtKm) > 0)
            ? Number(initialData.abtKm)
            : rawQty;

          // Strip legacy auto-baked standard rates so day-of-week & Public Holiday rates stay dynamic.
          // Genuine custom rates (that do not match any standard catalog rate) are preserved.
          let cleanedRateOverride: number | string | undefined = s.rateOverride;
          if (
            !isCustomOrOrient &&
            !isABT &&
            !isPT &&
            matchedSrv &&
            s.rateOverride !== undefined &&
            s.rateOverride !== null &&
            s.rateOverride !== ''
          ) {
            const overrideNum = Number(s.rateOverride);
            const stdForStart = getServiceDetailsForDate({ ...s, serviceId: sIdStr }, startD, holidays).rate;
            if (
              !isNaN(overrideNum) &&
              (Math.abs(overrideNum - stdForStart) < 0.005 || matchesAnyStandardRate(overrideNum, matchedSrv))
            ) {
              cleanedRateOverride = '';
            }
          }

          return {
            ...s,
            serviceId: sIdStr,
            qtyOverride: resolvedQty,
            rateOverride: cleanedRateOverride
          };
        }));
      } else {
        setServicesData([
          {
            id: initialData?.id,
            serviceId: initialData?.serviceId || '',
            qtyOverride: defaultQty
          }
        ]);
      }
    }
  }, [isOpen, initialData]);

  const shiftHours = useMemo(() => {
    if (!startTime || !endTime || !startDate || !endDate) return 0;
    const start = new Date(`${startDate}T${startTime}:00`);
    const end = new Date(`${endDate}T${endTime}:00`);
    if (end < start) return 0;
    const diff = end.getTime() - start.getTime();
    return Math.max(0, diff / (1000 * 60 * 60));
  }, [startTime, endTime, startDate, endDate]);

  const matchedPublicHoliday = useMemo(() => {
    if (!startDate) return null;
    return allHolidays.find(h => h?.date && String(h.date).startsWith(startDate)) || null;
  }, [startDate, allHolidays]);

  const getServiceDetails = (s: ServiceFormEntry) => {
    return getServiceDetailsForDate(s, startDate, allHolidays);
  };

  const getNdisDayMismatchWarning = (s: ServiceFormEntry): string | null => {
    if (!startDate || !s.serviceId || s.serviceId === 'custom' || s.serviceId === 'orientation') return null;
    const service = servicesList.find(x => String(x.id) === String(s.serviceId));
    if (!service || String(service.type || '').toUpperCase() !== 'NDIS') return null;

    const nameLower = String(service.name || '').toLowerCase();
    const isItemPublicHoliday = nameLower.includes('public holiday');
    const isItemSunday = nameLower.includes('sunday');
    const isItemSaturday = nameLower.includes('saturday');
    const isItemWeekday = nameLower.includes('weekday');

    // Only warn when the NDIS service item explicitly encodes a day-of-week or Public Holiday tier
    if (!isItemPublicHoliday && !isItemSunday && !isItemSaturday && !isItemWeekday) return null;

    const d = new Date(startDate + 'T12:00:00');
    const dayOfWeek = d.getDay();
    const isShiftPH = Boolean(matchedPublicHoliday);
    const isShiftSun = !isShiftPH && dayOfWeek === 0;
    const isShiftSat = !isShiftPH && dayOfWeek === 6;
    const isShiftWeekday = !isShiftPH && dayOfWeek >= 1 && dayOfWeek <= 5;

    const itemDayLabel = isItemPublicHoliday
      ? 'Public Holiday'
      : isItemSunday
        ? 'Sunday'
        : isItemSaturday
          ? 'Saturday'
          : 'Weekday';

    if (isShiftPH && !isItemPublicHoliday) {
      return `Shift date is a Public Holiday (${matchedPublicHoliday.name}), but this NDIS service is a ${itemDayLabel} item. Consider switching to the Public Holiday NDIS line item.`;
    }
    if (isShiftSat && !isItemSaturday) {
      return `Shift date is a Saturday, but this NDIS service is a ${itemDayLabel} item. Consider switching to the Saturday NDIS line item.`;
    }
    if (isShiftSun && !isItemSunday) {
      return `Shift date is a Sunday, but this NDIS service is a ${itemDayLabel} item. Consider switching to the Sunday NDIS line item.`;
    }
    if (isShiftWeekday && !isItemWeekday) {
      return `Shift date is a Weekday, but this NDIS service is a ${itemDayLabel} item. Consider switching to a Weekday NDIS line item.`;
    }
    return null;
  };

  const selectedClient = useMemo(() => {
    return clientList.find(c => String(c.id) === clientId);
  }, [clientId, clientList]);

  const clientPersonalisedServices = useMemo(() => {
    const isHomeCareClient =
      selectedClient?.funding_type === 'HOME_CARE' ||
      selectedClient?.funding_type === 'Home Care' ||
      selectedClient?.funding_type === 'HCP';

    const isAtOrHmService = (s: any) => {
      const streamCodes = String(s?.funding_stream || '')
        .toUpperCase()
        .split(',')
        .map((c: string) => c.trim())
        .filter(Boolean);
      if (streamCodes.includes('AT') || streamCodes.includes('HM') || streamCodes.includes('AS')) return true;
      const grp = String(s?.service_group || '').trim().toLowerCase();
      return grp === 'equipment and products' || grp === 'home adjustments';
    };

    const selectedServiceIds = servicesData.map(s => Number(s.serviceId)).filter(id => !isNaN(id));

    if (isHomeCareClient) {
      const hcServices = servicesList.filter((s: any) =>
        s.type === 'HOME_CARE' ||
        s.type === 'Home Care' ||
        s.type === 'HCP' ||
        isAtOrHmService(s) ||
        selectedServiceIds.includes(s.id)
      );
      if (!selectedClient?.service_ids || selectedClient.service_ids.length === 0) {
        return hcServices.length > 0 ? hcServices : servicesList;
      }
      const allowedIds = new Set((selectedClient.service_ids || []).map((sid: any) => Number(sid)));
      return hcServices.filter((s: any) =>
        allowedIds.has(Number(s.id)) ||
        selectedServiceIds.includes(Number(s.id)) ||
        isAtOrHmService(s)
      );
    }

    if (!selectedClient || !selectedClient.service_ids || selectedClient.service_ids.length === 0) {
      return servicesList; // fallback to all if no client selected or format missing or empty
    }
    const allowedIds = new Set(selectedClient.service_ids.map((sid: any) => Number(sid)));
    // Also make sure to always include currently selected services in the modal so they aren't hidden
    return servicesList.filter(s => allowedIds.has(Number(s.id)) || selectedServiceIds.includes(Number(s.id)));
  }, [selectedClient, servicesList, servicesData]);

  const isMainShiftService = (s: ServiceFormEntry) => {
    const { name } = getServiceDetails(s);
    const lowerName = (name || '').toLowerCase();
    const isProviderTravel = lowerName.includes('provider travel');
    const isABT = lowerName.includes('activity based transport');
    return !isProviderTravel && !isABT;
  };

  const syncDurationAndServices = (newStartD: string, newStartT: string, newEndD: string, newEndT: string) => {
    if (newStartD && newStartT && newEndD && newEndT) {
      const start = new Date(`${newStartD}T${newStartT}:00`);
      const end = new Date(`${newEndD}T${newEndT}:00`);
      if (end >= start) {
        const diffHrs = (end.getTime() - start.getTime()) / (1000 * 60 * 60);
        const formattedDur = diffHrs % 1 === 0 ? diffHrs.toString() : parseFloat(diffHrs.toFixed(2)).toString();
        setDurationStr(formattedDur);

        const newQty = diffHrs % 1 === 0 ? diffHrs : parseFloat(diffHrs.toFixed(2));
        setServicesData(prev => prev.map(s => {
          if (isMainShiftService(s)) {
            return {
              ...s,
              qtyOverride: newQty
            };
          }
          return s;
        }));
        return;
      }
    }
    setDurationStr('');
  };

  if (!isOpen) return null;

  const handleAddServiceEntry = () => {
    const dur = parseFloat(durationStr);
    const initialQty = !isNaN(dur) && dur > 0 ? (dur % 1 === 0 ? dur : parseFloat(dur.toFixed(2))) : undefined;
    setServicesData(prev => [
      ...prev,
      { serviceId: '', qtyOverride: initialQty }
    ]);
  };

  const handleRemoveServiceEntry = (index: number) => {
    setServicesData(prev => prev.filter((_, i) => i !== index));
  };

  const updateServiceEntry = (index: number, field: keyof ServiceFormEntry, value: string) => {
    setServicesData(prev => {
      const copy = [...prev];
      copy[index] = { ...copy[index], [field]: value };
      if (field === 'serviceId') {
        const entry = copy[index];
        // Reset rate override when switching services so the newly chosen service's standard rate applies
        entry.rateOverride = '';
        const dur = parseFloat(durationStr);
        if (!isNaN(dur) && dur > 0 && isMainShiftService(entry)) {
          entry.qtyOverride = dur % 1 === 0 ? dur : parseFloat(dur.toFixed(2));
        }
      }
      return copy;
    });
  };

  const handleStartTimeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
     const newStartT = e.target.value;
     setStartTime(newStartT);
     syncDurationAndServices(startDate, newStartT, endDate, endTime);
  };

  const handleStartDateChange = (e: React.ChangeEvent<HTMLInputElement>) => {
     const newStartD = e.target.value;
     const prevStartD = startDate;
     setStartDate(newStartD);

     // Automatically shift End Date by the same day offset (keeps same-day shifts on the new day,
     // and shifts overnight shifts by the same delta)
     let nextEndD = endDate;
     if (newStartD) {
       if (prevStartD && endDate) {
         const prevS = new Date(`${prevStartD}T12:00:00`);
         const prevE = new Date(`${endDate}T12:00:00`);
         const daySpanMs = Math.max(0, prevE.getTime() - prevS.getTime());
         const newE = new Date(new Date(`${newStartD}T12:00:00`).getTime() + daySpanMs);
         nextEndD = newE.toLocaleDateString('en-CA');
       } else {
         nextEndD = newStartD;
       }
       setEndDate(nextEndD);
     }

     // Clear any stale standard-rate override that matched the previous date so the new day's rate applies immediately
     if (prevStartD && newStartD && prevStartD !== newStartD) {
       setServicesData(prev =>
         prev.map(s => {
           if (
             !s.serviceId ||
             s.serviceId === 'custom' ||
             s.serviceId === 'orientation' ||
             s.rateOverride === undefined ||
             s.rateOverride === null ||
             s.rateOverride === ''
           ) {
             return s;
           }
           const srv = servicesList.find(x => String(x.id) === String(s.serviceId));
           const lowerName = String(srv?.name || '').toLowerCase();
           if (lowerName.includes('provider travel') || lowerName.includes('activity based transport')) {
             return s;
           }
           const overrideNum = Number(s.rateOverride);
           const prevStdRate = getServiceDetailsForDate(s, prevStartD, allHolidays).rate;
           if (
             !isNaN(overrideNum) &&
             (Math.abs(overrideNum - prevStdRate) < 0.005 || (srv && matchesAnyStandardRate(overrideNum, srv)))
           ) {
             return { ...s, rateOverride: '' };
           }
           return s;
         })
       );
     }

     syncDurationAndServices(newStartD, startTime, nextEndD, endTime);
  };

  const handleDurationChange = (e: React.ChangeEvent<HTMLInputElement>) => {
     const val = e.target.value;
     setDurationStr(val);
     const hrs = parseFloat(val);
     if (!isNaN(hrs) && hrs >= 0) {
         if (startDate && startTime) {
             const start = new Date(`${startDate}T${startTime}:00`);
             const end = new Date(start.getTime() + hrs * 60 * 60 * 1000);
             setEndDate(end.toLocaleDateString('en-CA'));
             setEndTime(end.toTimeString().slice(0, 5));
         }
         const newQty = hrs % 1 === 0 ? hrs : parseFloat(hrs.toFixed(2));
         setServicesData(prev => prev.map(s => {
           if (isMainShiftService(s)) {
             return {
               ...s,
               qtyOverride: newQty
             };
           }
           return s;
         }));
     }
  };

  const handleEndTimeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
     const newEndT = e.target.value;
     setEndTime(newEndT);
     syncDurationAndServices(startDate, startTime, endDate, newEndT);
  };

  const handleEndDateChange = (e: React.ChangeEvent<HTMLInputElement>) => {
     const newEndD = e.target.value;
     setEndDate(newEndD);
     syncDurationAndServices(startDate, startTime, newEndD, endTime);
  };

  const saveData = async (ignoreConflicts = false) => {
    if (!clientId || !startDate || !endTime) {
      alert("Please select client, start date, and times.");
      return;
    }

    if (servicesData.length === 0) {
      alert("Please add at least one service.");
      return;
    }

    const start = new Date(`${startDate}T${startTime}:00`);
    const end = new Date(`${endDate}T${endTime}:00`);

    if (start >= end) {
      alert("Start time must be before end time.");
      return;
    }

    // Validate all services
    const isEditing = !!initialData?.id;
    for (const s of servicesData) {
      if (!s.serviceId) {
        alert("Please select a service for all entries.");
        return;
      }
    }

    try {
      const url = isEditing ? `/api/shifts/${initialData?.id}` : '/api/shifts';
      const method = isEditing ? 'PUT' : 'POST';

      const bodyData: any = {
        is_historical: isHistorical,
        progress_note: isCompletedShift ? (notes || progressNote) : progressNote,
        start_odometer: startOdometer ? Math.round(Number(startOdometer)) : null,
        end_odometer: endOdometer ? Math.round(Number(endOdometer)) : null,

        staffId: staffId ? parseInt(staffId) : null,
        clientId: parseInt(clientId),
        serviceId: servicesData.length > 0 ? parseInt(servicesData[0].serviceId) : null,
        startTime: start.toISOString(),
        endTime: end.toISOString(),
        notes: notes,
        servicesData: servicesData.map(s => {
            const { rate, unit, name } = getServiceDetails(s);
            const isProviderTravel = name.toLowerCase().includes('provider travel');
            const isABT = name.toLowerCase().includes('activity based transport');
            const isTravelOrTransport = isProviderTravel || isABT;
            const isCustomService = s.serviceId === 'custom';
            const isOrientation = s.serviceId === 'orientation';
            const canEditTravelQty = isHistorical || (isCompletedShift && isABT);
            const effectiveQty = (isTravelOrTransport && !canEditTravelQty) ? 0 : (s.qtyOverride !== undefined && s.qtyOverride !== '' ? Number(s.qtyOverride) : (isABT ? 0 : (unit === 'Hour' ? shiftHours : 1)));
            const hasExplicitOverride =
              s.rateOverride !== undefined &&
              s.rateOverride !== null &&
              s.rateOverride !== '' &&
              !isNaN(Number(s.rateOverride));
            // Only persist rateOverride when it's a custom service, orientation, travel/ABT,
            // or an explicit custom rate that differs from the standard day-of-week/Public Holiday rate.
            let persistedRateOverride: number | undefined = undefined;
            if (isOrientation) {
              persistedRateOverride = 0;
            } else if (isCustomService || isTravelOrTransport) {
              persistedRateOverride = hasExplicitOverride ? Number(s.rateOverride) : rate;
            } else if (hasExplicitOverride && Math.abs(Number(s.rateOverride) - rate) >= 0.005) {
              persistedRateOverride = Number(s.rateOverride);
            }
            const entryPayload: any = {
                ...s,
                serviceId: isCustomService ? 'custom' : (isOrientation ? 'orientation' : (s.serviceId ? parseInt(s.serviceId, 10) : null)),
                customName: isOrientation ? 'Orientation' : s.customName,
                serviceName: isOrientation ? 'Orientation' : (name || s.customName || ''),
                name: isOrientation ? 'Orientation' : (name || s.customName || ''),
                qtyOverride: effectiveQty,
            };
            if (persistedRateOverride !== undefined) {
              entryPayload.rateOverride = persistedRateOverride;
            } else {
              delete entryPayload.rateOverride;
            }
            return entryPayload;
        }),
        ignoreConflicts
      };

      if (!isEditing) {
        bodyData.status = 'DRAFT';
      }

      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify(bodyData)
      });

      if (res.status === 409) {
        const data = await res.json();
        setConflictList(data.conflicts || []);
        setShowConflictsModal(true);
        return;
      }

      if (res.ok) {
        onSave();
        onClose();
        // Reset state
        setStaffId('');
        setClientId('');
        setStartDate('');
        setEndDate('');
        setStartTime('');
        setEndTime('');
        setDurationStr('');
        setNotes('');
        setServicesData([]);
      } else {
        alert(`Failed to save one or more shifts.`);
      }
    } catch (err) {
      console.error(err);
      alert("An error occurred");
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    saveData(false);
  };

  const handleBackgroundClick = (e: React.MouseEvent) => {
    if (e.target === e.currentTarget) {
      // Background was clicked directly, not the modal content.
      // But we don't have an auto-close on background for this modal by default.
      // We can trigger onClose() if desired, but previously it just stopped propagation.
    }
  };

  return (
    <div className="fixed inset-0 bg-black/60 flex justify-center items-start z-50 p-4 overflow-y-auto custom-scrollbar" onClick={handleBackgroundClick}>
      <div className="bg-[#111111] border-t border-white/[0.05] rounded-xl p-6 shadow-lg relative max-w-[1200px] w-full text-zinc-100 flex flex-col my-10 shrink-0 h-fit">
        <div className="flex justify-between items-center mb-6">
          <h2 className="text-xl font-semibold text-white tracking-tight mb-4">{initialData?.id ? 'Edit Shift' : 'Add Shift(s)'}</h2>
          <button onClick={onClose} className="text-zinc-400 hover:text-white transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 flex flex-col">
          <div className="flex flex-col md:flex-row gap-4 pr-2 pb-4">
            
            {/* Left Column: Core Info */}
            <div className="md:w-[320px] shrink-0 space-y-4">
              

              <div>
                <label className="block text-[12px] font-medium text-zinc-400 mb-1.5">Staff Member (Optional)</label>
                <select 
                  value={staffId}
                  onChange={e => setStaffId(e.target.value)}
                  className="w-full bg-black/40 border border-white/[0.08] rounded-md px-3 py-2 text-[13px] text-white outline-none focus:border-brand-blue transition-colors placeholder-zinc-600"
                >
                  <option value="">Unassigned</option>
                  {staffId && !staffList.some(s => String(s.id) === String(staffId)) && (
                    <option value={staffId}>
                      {initialData?.staffName && initialData.staffName !== 'Unassigned'
                        ? `${initialData.staffName} (Suspended)`
                        : `Staff #${staffId}`}
                    </option>
                  )}
                  {staffList.map(s => (
                    <option key={s.id} value={s.id}>
                      {s.first_name || s.firstName} {s.last_name || s.lastName}
                      {s.is_external ? ` (${s.external_provider || 'Mable'})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[12px] font-medium text-zinc-400 mb-1.5">Client *</label>
                <select 
                  required
                  value={clientId}
                  onChange={e => {
                    setClientId(e.target.value);
                    // Optionally reset selected services since they may not apply to new client
                    if (e.target.value !== clientId && !initialData?.id) {
                      setServicesData([{ serviceId: '' }]);
                    }
                  }}
                  className="w-full bg-black/40 border border-white/[0.08] rounded-md px-3 py-2 text-[13px] text-white outline-none focus:border-brand-blue transition-colors placeholder-zinc-600"
                >
                  <option value="">Select Client</option>
                  {clientId && !clientList.some(c => String(c.id) === String(clientId)) && (
                    <option value={clientId}>
                      {initialData?.clientName ? initialData.clientName : `Client #${clientId}`}
                    </option>
                  )}
                  {clientList.map(c => (
                    <option key={c.id} value={c.id}>{c.first_name || c.firstName} {c.last_name || c.lastName}</option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[12px] font-medium text-zinc-400 mb-1.5">Start Date *</label>
                  <CustomDatePicker 
                    position="bottom"
                    required
                    value={startDate}
                    onChange={handleStartDateChange}
                    className="w-full bg-black/40 border border-white/[0.08] rounded-md px-3 py-2 text-[13px] text-white outline-none focus:border-brand-blue transition-colors placeholder-zinc-600"
                  />
                </div>
                <div>
                  <label className="block text-[12px] font-medium text-zinc-400 mb-1.5">End Date *</label>
                  <CustomDatePicker 
                    position="bottom"
                    required
                    value={endDate}
                    onChange={handleEndDateChange}
                    className="w-full bg-black/40 border border-white/[0.08] rounded-md px-3 py-2 text-[13px] text-white outline-none focus:border-brand-blue transition-colors placeholder-zinc-600"
                  />
                </div>
              </div>

              {matchedPublicHoliday && (
                <div className="flex items-center gap-2 px-3 py-2 rounded-md bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs">
                  <Calendar className="w-3.5 h-3.5 shrink-0 text-amber-400" />
                  <span>
                    <strong className="font-semibold">Public Holiday ({activeStateKey}):</strong> {matchedPublicHoliday.name}
                  </span>
                </div>
              )}

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-[12px] font-medium text-zinc-400 mb-1.5">Start Time *</label>
                  <CustomTimePicker
                    name="startTime"
                    required
                    value={startTime}
                    onChange={handleStartTimeChange}
                    className="w-full bg-black/40 border border-white/[0.08] rounded-md px-3 py-2 text-[13px] text-white outline-none focus:border-brand-blue transition-colors placeholder-zinc-600"
                  />
                </div>
                <div>
                  <label className="block text-[12px] font-medium text-zinc-400 mb-1.5">Duration (hr)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={durationStr}
                    onChange={handleDurationChange}
                    className="w-full bg-black/40 border border-white/[0.08] rounded-md px-3 py-2 text-[13px] text-white outline-none focus:border-brand-blue transition-colors placeholder-zinc-600"
                  />
                </div>
                <div>
                  <label className="block text-[12px] font-medium text-zinc-400 mb-1.5">End Time *</label>
                  <CustomTimePicker
                    name="endTime"
                    required
                    value={endTime}
                    onChange={handleEndTimeChange}
                    className="w-full bg-black/40 border border-white/[0.08] rounded-md px-3 py-2 text-[13px] text-white outline-none focus:border-brand-blue transition-colors placeholder-zinc-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[12px] font-medium text-zinc-400 mb-1.5">{isCompletedShift ? 'Progress Notes / Shift Notes' : 'Notes'}</label>
                <textarea 
                  value={notes}
                  onChange={e => setNotes(e.target.value)}
                  rows={isCompletedShift ? 4 : 3}
                  className="w-full bg-black/40 border border-white/[0.08] rounded-md px-3 py-2 text-[13px] text-white outline-none focus:border-brand-blue transition-colors placeholder-zinc-600"
                  placeholder={isCompletedShift ? "Enter progress note for this completed shift..." : "Optional notes for shift..."}
                />
              </div>
            </div>

            {/* Right Column: Multiple Services */}
            <div className="flex-1 border-t md:border-t-0 md:border-l border-white/[0.08] md:pl-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-medium text-zinc-300">Services for Shift</h3>
                <button 
                  type="button"
                  onClick={handleAddServiceEntry}
                  className="text-xs flex items-center px-2 py-1 bg-zinc-800 hover:bg-zinc-700 text-white rounded transition-colors"
                >
                  <Plus className="w-3 h-3 mr-1" /> Add Service
                </button>
              </div>

              <div className="space-y-3">
                {servicesData.map((s, index) => {
                  const { rate, unit, name, rateTierLabel } = getServiceDetails(s);
                  const ndisWarning = getNdisDayMismatchWarning(s);
                  
                  const isProviderTravel = name.toLowerCase().includes('provider travel');
                  const isABT = name.toLowerCase().includes('activity based transport');
                  const isTravelOrTransport = isProviderTravel || isABT;
                  const canEditTravelQty = isHistorical || (isCompletedShift && isABT);
                  
                  const hasCustomRate =
                    s.serviceId !== 'custom' &&
                    s.serviceId !== 'orientation' &&
                    s.rateOverride !== undefined &&
                    s.rateOverride !== null &&
                    s.rateOverride !== '' &&
                    Math.abs(Number(s.rateOverride) - rate) >= 0.005;

                  const effectiveQty = (isTravelOrTransport && !canEditTravelQty) ? 0 : (s.qtyOverride !== undefined && s.qtyOverride !== '' ? Number(s.qtyOverride) : (isABT ? 0 : (unit === 'Hour' ? shiftHours : 1)));
                  const effectiveRate = (s.rateOverride !== undefined && s.rateOverride !== '') ? Number(s.rateOverride) : rate;
                  const subtotal = effectiveQty * effectiveRate;
                  
                  return (
                    <div key={index} className="bg-[#09090b] p-4 rounded-md border border-white/[0.08] relative flex flex-col pr-12">
                      {servicesData.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveServiceEntry(index)}
                          className="absolute right-4 top-4 text-zinc-500 hover:text-red-400 transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                      
                      <div className="w-full mb-3">
                        <select
                          required
                          value={String(s.serviceId || '')}
                          onChange={(e) => updateServiceEntry(index, 'serviceId', e.target.value)}
                          className="w-full bg-black/40 border border-white/[0.08] rounded-md px-3 py-2 text-[13px] text-white outline-none focus:border-brand-blue transition-colors placeholder-zinc-600"
                        >
                          <option value="">-- Choose Personalised Service --</option>
                          <option value="orientation">-- Orientation --</option>
                          <option value="custom">-- Custom Service --</option>
                          {clientPersonalisedServices.map(cs => (
                            <option key={cs.id} value={String(cs.id)}>{cs.name} ({cs.code})</option>
                          ))}
                        </select>
                        {s.serviceId === 'custom' && (
                          <div className="mt-2">
                            <label className="block text-[12px] font-medium text-zinc-400 mb-1.5">Custom Service Name *</label>
                            <input
                              type="text"
                              required
                              value={s.customName || ''}
                              onChange={(e) => updateServiceEntry(index, 'customName', e.target.value)}
                              placeholder="e.g. Manual Claim (2025)"
                              className="w-full bg-[#09090b] border border-white/[0.12] rounded-md px-3 py-2 text-[13px] text-white outline-none focus:border-brand-teal transition-colors placeholder-zinc-600"
                            />
                          </div>
                        )}
                        {clientId && selectedClient?.service_ids?.length === 0 && (
                          <p className="text-xs text-amber-500 mt-1">Showing all services (no personalised services set up).</p>
                        )}
                        {ndisWarning && (
                          <div className="mt-2 flex items-start gap-2 px-3 py-2 rounded-md bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs">
                            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
                            <span>{ndisWarning}</span>
                          </div>
                        )}
                      </div>
                      
                      {s.serviceId && (
                        <div className="w-full bg-black/40 border border-white/[0.08] rounded-md px-3 py-2 text-[13px] text-white outline-none focus:border-brand-blue transition-colors placeholder-zinc-600">
                          <div className="flex items-center space-x-4">
                            <div>
                              <span className="text-zinc-500 text-xs block">Unit</span>
                              <span className="text-zinc-300">{unit}</span>
                            </div>
                            <div>
                              <div className="flex items-center gap-1.5">
                                <span className="text-zinc-500 text-xs">Rate</span>
                                {hasCustomRate ? (
                                  <button
                                    type="button"
                                    onClick={() => updateServiceEntry(index, 'rateOverride', '')}
                                    className="text-[10px] text-amber-400 hover:text-amber-300 underline"
                                    title={`Reset to standard ${rateTierLabel || ''} rate ($${rate.toFixed(2)})`}
                                  >
                                    Custom · Reset
                                  </button>
                                ) : rateTierLabel ? (
                                  <span
                                    className={`text-[10px] font-medium ${
                                      rateTierLabel === 'Public Holiday'
                                        ? 'text-amber-400'
                                        : rateTierLabel === 'Saturday' || rateTierLabel === 'Sunday'
                                          ? 'text-brand-teal'
                                          : 'text-zinc-400'
                                    }`}
                                  >
                                    ({rateTierLabel})
                                  </span>
                                ) : null}
                              </div>
                              <input 
                                type="number"
                                min="0.00"
                                step="0.01"
                                value={s.rateOverride !== undefined && s.rateOverride !== null ? s.rateOverride : ''}
                                onChange={(e) => updateServiceEntry(index, 'rateOverride', e.target.value)}
                                placeholder={`${rate.toFixed(2)}`}
                                disabled={s.serviceId === 'orientation'}
                                className="w-24 bg-[#09090b] border border-white/[0.12] rounded px-1 py-0.5 text-zinc-200 placeholder:text-zinc-300 focus:border-brand-teal outline-none"
                              />
                            </div>
                            <div>
                              <span className="text-zinc-500 text-xs block">{isABT ? 'Qty (KM)' : 'Qty'}</span>
                              {isTravelOrTransport && !canEditTravelQty ? (
                                <span className="text-zinc-500 italic">Auto</span>
                              ) : (
                                <input 
                                  type="number"
                                  min="0"
                                  step="0.01"
                                  value={s.qtyOverride !== undefined && s.qtyOverride !== null ? s.qtyOverride : ''}
                                  onChange={(e) => updateServiceEntry(index, 'qtyOverride', e.target.value)}
                                  placeholder={effectiveQty.toFixed(2)}
                                  className="w-20 bg-[#09090b] border border-white/[0.12] rounded px-1 py-0.5 text-zinc-300 focus:border-brand-teal outline-none"
                                />
                              )}
                            </div>
                          </div>
                          
                          {isTravelOrTransport && !canEditTravelQty ? (
                             <div className="text-left md:text-right flex-1 md:ml-4">
                               <span className="inline-block px-2 py-1 bg-indigo-900/40 text-brand-teal rounded border border-brand-teal/30 text-xs">
                                 {isProviderTravel 
                                   ? 'Auto-calculated via roster gaps upon save.' 
                                   : 'Calculated post-shift via worker waypoints.'}
                               </span>
                             </div>
                          ) : (
                            <div className="text-left md:text-right">
                              <span className="text-zinc-500 text-xs block">Subtotal</span>
                              <span className="text-brand-teal font-medium">${subtotal.toFixed(2)}</span>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

          </div>

          <div className="pt-4 border-t border-white/[0.08] flex justify-between items-center space-x-2 mt-auto">
            <div className="flex flex-col sm:flex-row sm:items-center space-y-3 sm:space-y-0 sm:space-x-6">
              <div className="text-lg font-medium text-white">
                Total Amount: <span className="text-brand-teal">${servicesData.reduce((acc, s) => {
                  const { rate, unit, name } = getServiceDetails(s);
                  const isProviderTravel = name.toLowerCase().includes('provider travel');
                  const isABT = name.toLowerCase().includes('activity based transport');
                  const canEditTravelQty = isHistorical || (isCompletedShift && isABT);
                  if ((isProviderTravel || isABT) && !canEditTravelQty) return acc;
                  const effectiveQty = s.qtyOverride !== undefined && s.qtyOverride !== '' ? Number(s.qtyOverride) : (isABT ? 0 : (unit === 'Hour' ? shiftHours : 1));
                  const effectiveRate = s.rateOverride !== undefined && s.rateOverride !== '' ? Number(s.rateOverride) : rate;
                  return acc + (effectiveQty * effectiveRate);
                }, 0).toFixed(2)}</span>
              </div>
            </div>
            <div className="flex space-x-2 shrink-0">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-[13px] font-medium text-zinc-400 hover:text-white transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 bg-brand-blue hover:bg-brand-teal text-white text-[13px] font-medium rounded-md transition-colors"
              >
                Save Shift{servicesData.length > 1 ? 's' : ''}
              </button>
            </div>
          </div>
        </form>
      </div>

      {showConflictsModal && createPortal(
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-[9999] flex items-center justify-center p-4">
          <div className="bg-[#121214] border border-white/[0.08] rounded-xl shadow-2xl max-w-2xl w-full flex flex-col max-h-[90vh]">
            <div className="p-5 border-b border-white/[0.08] flex justify-between items-center bg-[#18181b] rounded-t-xl shrink-0">
              <div className="flex items-center">
                <AlertCircle className="w-5 h-5 text-amber-500 mr-2.5" />
                <h3 className="text-xl font-bold text-white tracking-tight">Roster Conflicts Warning</h3>
              </div>
              <button type="button" onClick={() => setShowConflictsModal(false)} className="text-zinc-500 hover:text-white transition-colors">
                <X className="w-5 h-5" />
              </button>
            </div>
            
            <div className="p-5 overflow-y-auto custom-scrollbar flex-1 space-y-6 bg-[#09090b]">
              <div className="text-sm text-zinc-300">
                Please review the items below. Proceeding will save the shift despite the following conflicts with the selected staff member.
              </div>

              {conflictList.length > 0 && (
                <div className="space-y-3">
                  <h4 className="text-sm font-semibold text-amber-400 uppercase tracking-wider flex items-center">
                    <AlertCircle className="w-4 h-4 mr-1.5" />
                    Staff Booking Conflicts ({conflictList.length})
                  </h4>
                  <div className="bg-[#121214] border border-white/[0.05] rounded-lg p-3">
                    <ul className="space-y-2 max-h-40 overflow-y-auto custom-scrollbar pr-2">
                      {conflictList.map((c: any, i: number) => (
                        <li key={i} className="flex flex-col bg-amber-500/10 border border-amber-500/20 p-2.5 rounded-md">
                          <span className="text-sm font-medium text-amber-100">{c.date} ({c.startTime} - {c.endTime})</span>
                          <span className="text-xs text-amber-300/80 mt-0.5">{c.message}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}
            </div>

            <div className="p-5 border-t border-white/[0.08] bg-[#18181b] rounded-b-xl shrink-0 flex justify-end space-x-3">
              <button
                type="button"
                onClick={() => setShowConflictsModal(false)}
                className="px-4 py-2 text-[13px] font-medium text-zinc-400 hover:text-white hover:bg-white/[0.05] rounded-md transition-all"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowConflictsModal(false);
                  saveData(true);
                }}
                className="px-5 py-2 bg-rose-600/90 hover:bg-rose-500 text-white text-[13px] font-medium rounded-md transition-all flex items-center shadow-[0_0_15px_rgba(225,29,72,0.3)] hover:shadow-[0_0_20px_rgba(225,29,72,0.5)] border border-rose-500/50"
              >
                <Check className="w-4 h-4 mr-1.5" />
                Ignore & Save
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}

