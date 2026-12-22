import React, { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Plus, Trash2, Calendar, AlertCircle, X, History, Download, Edit2, Layers, CheckCircle2, Flame, ChevronLeft, ChevronRight, ChevronUp, ChevronDown, RotateCcw, Copy, Sparkles, Maximize2, Minimize2, Settings } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import CustomDatePicker from '../ui/CustomDatePicker';
import CustomTimePicker from '../ui/CustomTimePicker';
import {
  getCurrentFinancialYearAndQuarter,
  getFinancialYearQuarters,
  detectAtOrHmStreamType,
  calculateAtHmDrawdownWithCaps,
  getAtHmFeeConfigForClient
} from './HomeCareBudgetView';

interface ClientRosterTemplatesProps {
  client: any;
  isMaximized?: boolean;
  onToggleMaximize?: () => void;
  onClose?: () => void;
  glassSettings?: { transparency: number; blur: number };
  onChangeGlassSettings?: (next: { transparency: number; blur: number }) => void;
}

interface ServiceFormEntry {
  serviceId: string;
  qtyOverride?: number | string;
  rateOverride?: number | string;
  fundingStream?: string;
}

interface TemplateSettingItem {
  template_name: string;
  frequency: string;
  is_active: number;
  effective_start_date?: string | null;
  effective_end_date?: string | null;
  sort_order?: number;
  created_at?: string | null;
}

type ScheduleType = 'ONGOING' | 'FIXED' | 'ONE_OFF';

const DAYS_OF_WEEK = [
  'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'
];

const STANDARD_FUNDING_STREAM_LABELS: Record<string, string> = {
  ON: 'ON — Ongoing Funds',
  HC: 'HC — Home Care Account',
  RC: 'RC — Restorative Care Pathway',
  EL: 'EL — End-of-Life Pathway',
  AT: 'AT — Assistive Technology',
  HM: 'HM — Home Modifications',
  AS: 'AS — Allied Health & Therapeutic',
  VC: 'VC — Veterans Supplement',
  DC: 'DC — Dementia & Cognition Supplement'
};

const SHIFT_FREQUENCY_OPTIONS = [
  'Weekly',
  'Fortnightly',
  '3 Weekly',
  '1 Monthly',
  '2 Monthly',
  '3 Monthly',
  '6 Monthly',
  '12 Monthly'
];

const getWeeklyFrequencyMultiplier = (freq: string) => {
  if (freq === 'Fortnightly') return 1 / 2;
  if (freq === '3 Weekly') return 1 / 3;
  if (freq === '1 Monthly') return 1 / 4;
  if (freq === '2 Monthly') return 1 / 8;
  if (freq === '3 Monthly') return 1 / 13;
  if (freq === '6 Monthly') return 1 / 26;
  if (freq === '12 Monthly') return 1 / 52;
  return 1;
};

const getFrequencyBadgeStyle = (freq: string) => {
  if (freq === 'Weekly') return 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30';
  if (freq === 'Fortnightly') return 'bg-sky-500/15 text-sky-300 border-sky-500/30';
  if (freq === '3 Weekly') return 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30';
  return 'bg-fuchsia-500/15 text-fuchsia-300 border-fuchsia-500/30';
};

const round2 = (v: number) => Math.round((v + Number.EPSILON) * 100) / 100;

const formatDisplayDate = (dateStr?: string | null) => {
  if (!dateStr) return '';
  const clean = String(dateStr).split('T')[0];
  const parts = clean.split('-');
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  return clean;
};

const formatShortDate = (dateStr?: string | null) => {
  if (!dateStr) return '';
  const clean = String(dateStr).split('T')[0];
  const parts = clean.split('-');
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}/${parts[0].slice(-2)}`;
  }
  return clean;
};

const formatCurrency = (val: number) => {
  return new Intl.NumberFormat('en-AU', { style: 'currency', currency: 'AUD' }).format(val);
};

const parseFundingStreamCodes = (raw?: string | null): string[] => {
  if (!raw) return [];
  return String(raw)
    .split(',')
    .map(c => c.trim().toUpperCase())
    .filter(Boolean);
};

const getPrimaryFundingStreamCode = (raw?: string | null): string => {
  const codes = parseFundingStreamCodes(raw);
  // Strict rule: AT and HM services NEVER draw from ON
  if (codes.includes('HM')) return 'HM';
  if (codes.includes('AT')) return 'AT';
  if (codes.length === 0 || codes.includes('ON')) return 'ON';
  return codes.find(c => c !== 'HC') || codes[0] || 'ON';
};

const resolveShiftServiceFundingStream = (
  shiftSavedStream?: string | null,
  serviceDefaultStream?: string | null
): string => {
  const srvStream = String(serviceDefaultStream || 'ON,HC').toUpperCase();
  const savedStream = String(shiftSavedStream || '').trim().toUpperCase();
  // If the service in Home Care Pricing is linked to AT or HM, ensure a legacy saved 'ON' or 'ON,HC' doesn't override AT/HM into ON
  const srvAtHm = detectAtOrHmStreamType(srvStream);
  if (srvAtHm && (!savedStream || savedStream === 'ON' || savedStream === 'ON,HC')) {
    return srvStream;
  }
  if (!savedStream) return srvStream;
  if (savedStream === 'ON' && parseFundingStreamCodes(srvStream).includes('ON')) {
    return srvStream;
  }
  return savedStream;
};

export default function ClientRosterTemplates({
  client,
  isMaximized = false,
  onToggleMaximize,
  onClose,
  glassSettings: externalGlassSettings,
  onChangeGlassSettings
}: ClientRosterTemplatesProps) {
  const clientId = client?.id;
  const { token, user, settings } = useAuth();
  const [templates, setTemplates] = useState<any[]>([]);
  const [templateSettings, setTemplateSettings] = useState<Record<string, string>>({});
  const [templateSettingsList, setTemplateSettingsList] = useState<TemplateSettingItem[]>([]);
  const [servicesList, setServicesList] = useState<any[]>([]);
  const [staff, setStaff] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Backdrop Transparency & Blur Settings (controlled by ClientRosterModal or local fallback)
  const [internalGlassSettings, setInternalGlassSettings] = useState<{ transparency: number; blur: number }>(() => {
    try {
      const raw = localStorage.getItem('roster_builder_glass_settings_v2');
      if (raw) {
        const parsed = JSON.parse(raw);
        const parsedTransparency = Number(parsed.transparency);
        const parsedBlur = Number(parsed.blur);
        return {
          transparency: Math.min(
            85,
            Math.max(0, Number.isFinite(parsedTransparency) ? parsedTransparency : 10)
          ),
          blur: Math.min(24, Math.max(0, Number.isFinite(parsedBlur) ? parsedBlur : 0))
        };
      }
    } catch {
      // Ignore storage read issues
    }
    return { transparency: 10, blur: 0 };
  });
  const [showGlassSettingsPopover, setShowGlassSettingsPopover] = useState(false);
  const glassSettingsPopoverRef = useRef<HTMLDivElement | null>(null);

  const activeGlassSettings = externalGlassSettings ?? internalGlassSettings;
  const isGlassActive = activeGlassSettings.transparency > 0;
  const isGlassNonDefault =
    activeGlassSettings.transparency !== 10 || activeGlassSettings.blur !== 0;
  const updateGlassSettings = (next: { transparency: number; blur: number }) => {
    const clamped = {
      transparency: Math.min(85, Math.max(0, Math.round(next.transparency))),
      blur: Math.min(24, Math.max(0, Math.round(next.blur)))
    };
    if (onChangeGlassSettings) {
      onChangeGlassSettings(clamped);
    } else {
      setInternalGlassSettings(clamped);
      try {
        localStorage.setItem('roster_builder_glass_settings_v2', JSON.stringify(clamped));
      } catch {
        // Ignore storage write issues
      }
    }
  };

  useEffect(() => {
    if (!showGlassSettingsPopover) return;
    const handleOutsideClick = (e: MouseEvent) => {
      if (
        glassSettingsPopoverRef.current &&
        !glassSettingsPopoverRef.current.contains(e.target as Node)
      ) {
        setShowGlassSettingsPopover(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowGlassSettingsPopover(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [showGlassSettingsPopover]);

  // Home Care Quarterly Budget State
  const [freshClient, setFreshClient] = useState<any>(client);
  const [fundingRates, setFundingRates] = useState<any>(null);
  const [quarterLedgerItems, setQuarterLedgerItems] = useState<any[]>([]);

  const activeClient = freshClient || client;
  const isClientHomeCare =
    activeClient?.funding_type === 'HOME_CARE' ||
    activeClient?.funding_type === 'Home Care' ||
    activeClient?.funding_type === 'HCP';

  const timezone = settings?.timezone || 'Australia/Perth';
  const { currentFyStartYear, currentQuarterId, todayStr } = useMemo(
    () => getCurrentFinancialYearAndQuarter(timezone),
    [timezone]
  );

  const [selectedFyYear, setSelectedFyYear] = useState<number>(() => getCurrentFinancialYearAndQuarter(timezone).currentFyStartYear);
  const [selectedQuarterId, setSelectedQuarterId] = useState<number>(() => getCurrentFinancialYearAndQuarter(timezone).currentQuarterId);
  const [showQuarterDropdown, setShowQuarterDropdown] = useState(false);
  const [isBottomSummaryExpanded, setIsBottomSummaryExpanded] = useState(false);

  const availableFyYears = useMemo(
    () => [
      { year: currentFyStartYear - 2, label: `FY ${currentFyStartYear - 2}–${currentFyStartYear - 1}` },
      { year: currentFyStartYear - 1, label: `FY ${currentFyStartYear - 1}–${currentFyStartYear}` },
      { year: currentFyStartYear, label: `FY ${currentFyStartYear}–${currentFyStartYear + 1}` },
      { year: currentFyStartYear + 1, label: `FY ${currentFyStartYear + 1}–${currentFyStartYear + 2}` }
    ],
    [currentFyStartYear]
  );

  const selectedFyQuarters = useMemo(
    () => getFinancialYearQuarters(selectedFyYear),
    [selectedFyYear]
  );

  const activeQuarter = useMemo(() => {
    return selectedFyQuarters.find(q => q.id === selectedQuarterId) || selectedFyQuarters[0];
  }, [selectedFyQuarters, selectedQuarterId]);

  const isCurrentRealTimeQuarter =
    selectedFyYear === currentFyStartYear && selectedQuarterId === currentQuarterId;
  const isPastQuarter =
    selectedFyYear < currentFyStartYear ||
    (selectedFyYear === currentFyStartYear && selectedQuarterId < currentQuarterId);
  const isFutureQuarter =
    selectedFyYear > currentFyStartYear ||
    (selectedFyYear === currentFyStartYear && selectedQuarterId > currentQuarterId);

  const handleStepQuarter = (delta: -1 | 1) => {
    if (delta === -1) {
      if (selectedQuarterId > 1) {
        setSelectedQuarterId(prev => prev - 1);
      } else {
        setSelectedFyYear(prev => prev - 1);
        setSelectedQuarterId(4);
      }
    } else {
      if (selectedQuarterId < 4) {
        setSelectedQuarterId(prev => prev + 1);
      } else {
        setSelectedFyYear(prev => prev + 1);
        setSelectedQuarterId(1);
      }
    }
  };

  const handleResetToCurrentQuarter = () => {
    setSelectedFyYear(currentFyStartYear);
    setSelectedQuarterId(currentQuarterId);
    setShowQuarterDropdown(false);
  };

  // Generate drop down days based on settings start day (default Monday)
  const displayDaysOrder = useMemo(() => {
    const startDayName = settings?.invoicingStartDay || 'Monday';
    const startIndex = DAYS_OF_WEEK.indexOf(startDayName) !== -1 ? DAYS_OF_WEEK.indexOf(startDayName) : 1; // Default 1 (Monday)
    const order = [];
    for (let i = 0; i < 7; i++) {
      order.push((startIndex + i) % 7);
    }
    return order;
  }, [settings]);

  // New template form state
  const [daysOfWeek, setDaysOfWeek] = useState<number[]>([]);
  const [activeTemplateName, setActiveTemplateName] = useState('Default Template');
  const [editingTemplateId, setEditingTemplateId] = useState<number | null>(null);

  // Visual Template History, New Template & Revert Build Modal State
  const [showTemplateHistoryMenu, setShowTemplateHistoryMenu] = useState(false);
  const [showNewTemplateModal, setShowNewTemplateModal] = useState(false);
  const [newTemplateNameInput, setNewTemplateNameInput] = useState('');
  const [newTemplateEffectiveDate, setNewTemplateEffectiveDate] = useState('');
  const [newTemplateCopyCards, setNewTemplateCopyCards] = useState(true);
  const [creatingNewTemplate, setCreatingNewTemplate] = useState(false);
  const [updatingEffectiveDate, setUpdatingEffectiveDate] = useState(false);
  const [showRevertBuildModal, setShowRevertBuildModal] = useState(false);
  const [revertingBuild, setRevertingBuild] = useState(false);
  const [showClearTemplateModal, setShowClearTemplateModal] = useState(false);
  const [clearingTemplate, setClearingTemplate] = useState(false);
  const [boardViewMode, setBoardViewMode] = useState<'CALENDAR' | 'CARDS'>('CALENDAR');
  const calendarGridScrollRef = useRef<HTMLDivElement | null>(null);
  const lastScrolledKeyRef = useRef<string>('');
  const [dragSlotSelection, setDragSlotSelection] = useState<{
    dayIdx: number;
    anchorMins: number;
    currentMins: number;
    hasMoved: boolean;
  } | null>(null);
  const dragSlotRef = useRef<{
    dayIdx: number;
    anchorMins: number;
    currentMins: number;
    hasMoved: boolean;
    colElement: HTMLDivElement;
  } | null>(null);
  const calendarDayColRefs = useRef<Record<number, HTMLDivElement | null>>({});
  const suppressNextCardClickRef = useRef<boolean>(false);
  const [shiftCardDrag, setShiftCardDrag] = useState<{
    mode: 'MOVE' | 'RESIZE';
    shift: any;
    origDayIdx: number;
    origStartMins: number;
    origEndMins: number;
    targetDayIdx: number;
    targetStartMins: number;
    targetEndMins: number;
    hasMoved: boolean;
  } | null>(null);
  const shiftCardDragRef = useRef<{
    mode: 'MOVE' | 'RESIZE';
    shift: any;
    origDayIdx: number;
    origStartMins: number;
    origEndMins: number;
    durationMins: number;
    pointerOffsetMins: number;
    startClientX: number;
    startClientY: number;
    targetDayIdx: number;
    targetStartMins: number;
    targetEndMins: number;
    hasMoved: boolean;
  } | null>(null);
  const [columnsDraggedShiftId, setColumnsDraggedShiftId] = useState<number | null>(null);
  const [columnsDragOverDayIdx, setColumnsDragOverDayIdx] = useState<number | null>(null);
  const [savingDragShiftId, setSavingDragShiftId] = useState<number | null>(null);
  const [dragFeedback, setDragFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const dragFeedbackTimerRef = useRef<number | null>(null);
  const [cancelledShiftsInQuarter, setCancelledShiftsInQuarter] = useState<any[]>([]);
  const [quarterCalendarShifts, setQuarterCalendarShifts] = useState<
    Array<{
      id: number;
      date: string;
      startTime: string;
      endTime: string;
      status: string;
      staffName: string;
      serviceName: string;
    }>
  >([]);
  const [hoveredMiniCalDay, setHoveredMiniCalDay] = useState<{
    dateStr: string;
    x: number;
    y: number;
    shifts: Array<{
      id: number;
      date: string;
      startTime: string;
      endTime: string;
      status: string;
      staffName: string;
      serviceName: string;
    }>;
  } | null>(null);
  const [miniCalMonthOffset, setMiniCalMonthOffset] = useState<number>(0);
  const [rightSummaryTab, setRightSummaryTab] = useState<'ONE_OFF' | 'CANCELLED' | 'EXPIRED_FIXED'>('ONE_OFF');
  const [shiftStatusSummary, setShiftStatusSummary] = useState<{
    uncompletedShiftsCount: number;
    lockedShiftsCount: number;
    lockedShiftsInQuarterCount: number;
    lastLockedShiftDateInQuarter: string | null;
    lastLockedShiftDateOverall: string | null;
  }>({
    uncompletedShiftsCount: 0,
    lockedShiftsCount: 0,
    lockedShiftsInQuarterCount: 0,
    lastLockedShiftDateInQuarter: null,
    lastLockedShiftDateOverall: null
  });

  // Ordered list of visual Monday-Sunday templates (oldest on left -> current active on right)
  const visualTemplatesList = useMemo<TemplateSettingItem[]>(() => {
    const map = new Map<string, TemplateSettingItem>();
    templateSettingsList.forEach(item => {
      map.set(item.template_name, {
        template_name: item.template_name,
        frequency: item.frequency || 'Weekly',
        is_active: Number(item.is_active) === 1 ? 1 : 0,
        effective_start_date: item.effective_start_date || null,
        effective_end_date: item.effective_end_date || null,
        sort_order: Number(item.sort_order) || 0,
        created_at: item.created_at || null
      });
    });
    templates.forEach(t => {
      const tName = t.template_name || 'Default Template';
      if (!map.has(tName)) {
        map.set(tName, {
          template_name: tName,
          frequency: 'Weekly',
          is_active: map.size === 0 ? 1 : 0,
          effective_start_date: null,
          effective_end_date: null,
          sort_order: map.size + 1,
          created_at: null
        });
      }
    });
    if (map.size === 0) {
      map.set('Default Template', {
        template_name: 'Default Template',
        frequency: 'Weekly',
        is_active: 1,
        effective_start_date: null,
        effective_end_date: null,
        sort_order: 1,
        created_at: null
      });
    }
    const list = Array.from(map.values()).sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
    if (!list.some(x => x.is_active === 1) && list.length > 0) {
      list[list.length - 1].is_active = 1;
    }
    return list;
  }, [templateSettingsList, templates]);

  const liveActiveTemplateObj = useMemo(() => {
    return visualTemplatesList.find(t => t.is_active === 1) || visualTemplatesList[visualTemplatesList.length - 1];
  }, [visualTemplatesList]);

  const viewedTemplateIndex = useMemo(() => {
    const idx = visualTemplatesList.findIndex(t => t.template_name === activeTemplateName);
    return idx !== -1 ? idx : Math.max(0, visualTemplatesList.length - 1);
  }, [visualTemplatesList, activeTemplateName]);

  const viewedTemplateObj = useMemo(() => {
    return visualTemplatesList[viewedTemplateIndex] || liveActiveTemplateObj;
  }, [visualTemplatesList, viewedTemplateIndex, liveActiveTemplateObj]);

  const isViewingHistorical = Boolean(
    viewedTemplateObj &&
      liveActiveTemplateObj &&
      viewedTemplateObj.template_name !== liveActiveTemplateObj.template_name &&
      visualTemplatesList.length > 1
  );

  // Compute 1 day before a YYYY-MM-DD date string
  const getDayBeforeDateStr = (ymdStr?: string | null): string => {
    if (!ymdStr) return '';
    const clean = String(ymdStr).split('T')[0];
    const parts = clean.split('-').map(Number);
    if (parts.length !== 3 || parts.some(isNaN)) return '';
    const prevD = new Date(parts[0], parts[1] - 1, parts[2] - 1, 12, 0, 0);
    return `${prevD.getFullYear()}-${String(prevD.getMonth() + 1).padStart(2, '0')}-${String(prevD.getDate()).padStart(2, '0')}`;
  };

  // Resolve a template's effective end date within the active quarter:
  // - For older/past templates that are followed by a next template in visualTemplatesList: 1 day before the next template's effective_start_date
  // - For the current active / latest template: activeQuarter.endDateStr
  const resolveTemplateEffectiveEndStr = (
    tmpl: TemplateSettingItem | undefined | null,
    tmplStartStr: string
  ): string => {
    if (!tmpl) return activeQuarter.endDateStr;
    const idx = visualTemplatesList.findIndex(item => item.template_name === tmpl.template_name);
    const isHistoricalTmpl =
      Boolean(
        liveActiveTemplateObj &&
          tmpl.template_name !== liveActiveTemplateObj.template_name &&
          visualTemplatesList.length > 1
      );
    const nextTmpl =
      idx !== -1 && idx < visualTemplatesList.length - 1 ? visualTemplatesList[idx + 1] : null;

    if (isHistoricalTmpl || nextTmpl) {
      let candidateEnd = '';
      if (nextTmpl?.effective_start_date) {
        candidateEnd = getDayBeforeDateStr(nextTmpl.effective_start_date);
      } else if (tmpl.effective_end_date) {
        candidateEnd = String(tmpl.effective_end_date).split('T')[0];
      }
      if (
        candidateEnd &&
        candidateEnd >= tmplStartStr &&
        candidateEnd < activeQuarter.endDateStr
      ) {
        return candidateEnd;
      }
    }
    return activeQuarter.endDateStr;
  };

  // Schedule Type, Frequency & Date Range State for Add/Edit Shift Modal
  const [scheduleType, setScheduleType] = useState<ScheduleType>('ONGOING');
  const [shiftFrequency, setShiftFrequency] = useState<string>('Weekly');
  const [shiftStartDate, setShiftStartDate] = useState<string>('');
  const [shiftEndDate, setShiftEndDate] = useState<string>('');
  const [shiftOneOffDate, setShiftOneOffDate] = useState<string>('');

  const getShiftFrequency = (t: any) => {
    return t?.frequency || templateSettings[t?.template_name || 'Default Template'] || 'Weekly';
  };

  const currentTemplateList = useMemo(() => {
    const targetName = viewedTemplateObj?.template_name || activeTemplateName || 'Default Template';
    return templates.filter(t => (t.template_name || 'Default Template') === targetName);
  }, [templates, viewedTemplateObj, activeTemplateName]);

  useEffect(() => {
    if (daysOfWeek.length === 0 && displayDaysOrder.length > 0) {
      setDaysOfWeek([displayDaysOrder[0]]);
    }
  }, [displayDaysOrder]);

  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('17:00');
  const [staffId, setStaffId] = useState('');
  const [servicesData, setServicesData] = useState<ServiceFormEntry[]>([{ serviceId: '', fundingStream: 'ON' }]);

  // Generate roster state
  const [generateDuration, setGenerateDuration] = useState('Current Quarter');

  const getTodayInTimezone = (tz?: string) => {
    try {
      const parts = new Intl.DateTimeFormat('en-US', {
        timeZone: tz || Intl.DateTimeFormat().resolvedOptions().timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
      }).formatToParts(new Date());
      const y = parts.find(p => p.type === 'year')?.value;
      const m = parts.find(p => p.type === 'month')?.value;
      const d = parts.find(p => p.type === 'day')?.value;
      if (y && m && d) return `${y}-${m}-${d}`;
    } catch (e) {
      console.error('Timezone formatting error:', e);
    }
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  };

  const getEndOfMonthFromDateStr = (dateStr: string) => {
    const [y, m] = dateStr.split('-');
    const end = new Date(Number(y), Number(m), 0, 12, 0, 0);
    const yEnd = end.getFullYear();
    const mEnd = String(end.getMonth() + 1).padStart(2, '0');
    const dEnd = String(end.getDate()).padStart(2, '0');
    return `${yEnd}-${mEnd}-${dEnd}`;
  };

  const [generateStartDate, setGenerateStartDate] = useState(() => {
    return getTodayInTimezone(settings?.timezone);
  });
  const [generateEndDate, setGenerateEndDate] = useState(() => {
    return getEndOfMonthFromDateStr(getTodayInTimezone(settings?.timezone));
  });

  useEffect(() => {
    if (settings?.timezone && generateStartDate === getTodayInTimezone()) {
      const tzToday = getTodayInTimezone(settings.timezone);
      setGenerateStartDate(tzToday);
      setGenerateEndDate(getEndOfMonthFromDateStr(tzToday));
    }
  }, [settings?.timezone]);

  const computePresetEndDateFromStart = (startDateStr: string, presetVal: string): string => {
    if (!startDateStr) return '';
    const [y, m, d] = startDateStr.split('-').map(Number);
    if (!y || !m || !d) return '';
    const start = new Date(y, m - 1, d, 12, 0, 0);
    const addMonthsInclusive = (s: Date, monthsToAdd: number) => {
      if (s.getDate() === 1) {
        return new Date(s.getFullYear(), s.getMonth() + monthsToAdd, 0, 12, 0, 0);
      }
      const targetMonthLastDay = new Date(s.getFullYear(), s.getMonth() + monthsToAdd + 1, 0, 12, 0, 0).getDate();
      const clampedDay = Math.min(s.getDate(), targetMonthLastDay);
      const nextAnniv = new Date(s.getFullYear(), s.getMonth() + monthsToAdd, clampedDay, 12, 0, 0);
      nextAnniv.setDate(nextAnniv.getDate() - 1);
      return nextAnniv;
    };
    let end = new Date(start);
    if (presetVal === 'Week') {
      end.setDate(start.getDate() + 6);
    } else if (presetVal === 'Fortnight') {
      end.setDate(start.getDate() + 13);
    } else if (presetVal === 'Month') {
      end = addMonthsInclusive(start, 1);
    } else if (presetVal === '2 Months') {
      end = addMonthsInclusive(start, 2);
    } else if (presetVal === '3 Months') {
      end = addMonthsInclusive(start, 3);
    } else if (presetVal === '6 Months') {
      end = addMonthsInclusive(start, 6);
    } else if (presetVal === '9 Months') {
      end = addMonthsInclusive(start, 9);
    } else if (presetVal === '12 Months') {
      end = addMonthsInclusive(start, 12);
    }
    const yEnd = end.getFullYear();
    const mEnd = String(end.getMonth() + 1).padStart(2, '0');
    const dEnd = String(end.getDate()).padStart(2, '0');
    return `${yEnd}-${mEnd}-${dEnd}`;
  };

  const handleDurationChange = (val: string, baseStartOverride?: string) => {
    const prevDuration = generateDuration;
    setGenerateDuration(val);
    setGenerateError(null);
    const quarterEffectiveStart =
      baseStartOverride ||
      viewedTemplateObj?.effective_start_date ||
      activeQuarter.startDateStr;
    if (val === 'Current Quarter') {
      setGenerateStartDate(quarterEffectiveStart);
      setGenerateEndDate(activeQuarter.endDateStr);
      return;
    }
    let startCandidate = baseStartOverride || generateStartDate || todayStr || quarterEffectiveStart;
    if (
      !baseStartOverride &&
      prevDuration === 'Current Quarter' &&
      todayStr &&
      startCandidate < todayStr &&
      todayStr <= activeQuarter.endDateStr
    ) {
      startCandidate = todayStr;
    }
    if (!startCandidate) return;
    setGenerateStartDate(startCandidate);
    const nextEnd = computePresetEndDateFromStart(startCandidate, val);
    if (nextEnd) {
      setGenerateEndDate(nextEnd);
    }
  };

  const [generating, setGenerating] = useState(false);
  const [generateResult, setGenerateResult] = useState<any>(null);
  const [generateError, setGenerateError] = useState<string | null>(null);

  // Conflicts modal state
  const [showConflictsModal, setShowConflictsModal] = useState(false);
  const [showAddTemplateModal, setShowAddTemplateModal] = useState(false);
  const [showRunBuilderModal, setShowRunBuilderModal] = useState(false);
  const [runBuilderTemplate, setRunBuilderTemplate] = useState(activeTemplateName);
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [existingShiftsCount, setExistingShiftsCount] = useState(0);
  const [clearExisting, setClearExisting] = useState(false);
  const [clientConflictsList, setClientConflictsList] = useState<any[]>([]);
  const [resolvingConflicts, setResolvingConflicts] = useState(false);

  useEffect(() => {
    setFreshClient(client);
  }, [client]);

  useEffect(() => {
    setMiniCalMonthOffset(0);
    setHoveredMiniCalDay(null);
  }, [clientId, activeQuarter.startDateStr]);

  useEffect(() => {
    fetchData();
  }, [clientId, token, activeQuarter.startDateStr, activeQuarter.endDateStr]);

  const fetchData = async () => {
    if (!token || !clientId) return;
    if (templates.length === 0 && templateSettingsList.length === 0) {
      setLoading(true);
    }
    try {
      const [templatesRes, allServicesRes, staffRes, settingsRes, clientRes, ratesRes, ledgerRes, shiftSummaryRes] = await Promise.all([
        fetch(`/api/clients/${clientId}/roster-templates`, { headers: { Authorization: `Bearer ${token}` } }),
        fetch('/api/services', { headers: { Authorization: `Bearer ${token}` } }),
        fetch('/api/staff', { headers: { Authorization: `Bearer ${token}` } }),
        fetch(`/api/clients/${clientId}/template-settings`, { headers: { Authorization: `Bearer ${token}` } }),
        fetch(`/api/clients/${clientId}`, { headers: { Authorization: `Bearer ${token}` } }),
        fetch('/api/funding-rates', { headers: { Authorization: `Bearer ${token}` } }),
        fetch(`/api/clients/${clientId}/budget-ledger?startDate=${activeQuarter.startDateStr}&endDate=${activeQuarter.endDateStr}`, {
          headers: { Authorization: `Bearer ${token}` }
        }),
        fetch(`/api/clients/${clientId}/roster-templates/shift-status-summary?quarterStart=${activeQuarter.startDateStr}&quarterEnd=${activeQuarter.endDateStr}`, {
          headers: { Authorization: `Bearer ${token}` }
        })
      ]);
      if (templatesRes.ok) setTemplates(await templatesRes.json());
      if (settingsRes.ok) {
        const settingsData = await settingsRes.json();
        const settingsMap: Record<string, string> = {};
        if (Array.isArray(settingsData)) {
          settingsData.forEach((s: any) => {
            settingsMap[s.template_name] = s.frequency;
          });
          setTemplateSettingsList(settingsData);
          const activeRow =
            settingsData.find((s: any) => Number(s.is_active) === 1) ||
            settingsData[settingsData.length - 1];
          if (activeRow?.template_name) {
            setActiveTemplateName(prev => {
              const stillExists = settingsData.some((s: any) => s.template_name === prev);
              return stillExists && prev !== 'Default Template' ? prev : activeRow.template_name;
            });
          }
        }
        setTemplateSettings(settingsMap);
      }
      if (allServicesRes.ok) setServicesList(await allServicesRes.json());
      if (staffRes.ok) {
        const staffData = await staffRes.json();
        setStaff(staffData.filter((u: any) => u.role !== 'ADMIN'));
      }
      if (clientRes.ok) {
        setFreshClient(await clientRes.json());
      }
      if (ratesRes.ok) {
        setFundingRates(await ratesRes.json());
      }
      if (ledgerRes.ok) {
        const ledgerData = await ledgerRes.json();
        setQuarterLedgerItems(Array.isArray(ledgerData?.items) ? ledgerData.items : []);
      }
      if (shiftSummaryRes.ok) {
        const summaryData = await shiftSummaryRes.json();
        setShiftStatusSummary({
          uncompletedShiftsCount: Number(summaryData?.uncompletedShiftsCount) || 0,
          lockedShiftsCount: Number(summaryData?.lockedShiftsCount) || 0,
          lockedShiftsInQuarterCount: Number(summaryData?.lockedShiftsInQuarterCount) || 0,
          lastLockedShiftDateInQuarter: summaryData?.lastLockedShiftDateInQuarter || null,
          lastLockedShiftDateOverall: summaryData?.lastLockedShiftDateOverall || null
        });
        setCancelledShiftsInQuarter(
          Array.isArray(summaryData?.cancelledShiftsInQuarter)
            ? summaryData.cancelledShiftsInQuarter
            : []
        );
        setQuarterCalendarShifts(
          Array.isArray(summaryData?.quarterCalendarShifts)
            ? summaryData.quarterCalendarShifts
            : []
        );
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const clientPersonalisedServices = useMemo(() => {
    const clientServiceIds = activeClient?.service_ids || [];
    const selectedServiceIds = servicesData.map(s => Number(s.serviceId)).filter(id => !isNaN(id));

    if (isClientHomeCare) {
      const hcServices = servicesList.filter(s =>
        s.type === 'HOME_CARE' || s.type === 'Home Care' || s.type === 'HCP' ||
        Boolean(detectAtOrHmStreamType(s.funding_stream)) ||
        (s.rates_json && (typeof s.rates_json === 'string' ? s.rates_json.includes('Weekday') : (s.rates_json?.['Weekday'] !== undefined || s.rates_json?.['Weekday (Non-Standard)'] !== undefined)))
      );

      if (clientServiceIds.length > 0) {
        const assignedHc = hcServices.filter(s =>
          clientServiceIds.includes(s.id) ||
          selectedServiceIds.includes(s.id) ||
          Boolean(detectAtOrHmStreamType(s.funding_stream)) ||
          clientServiceIds.some((csId: any) => {
            const rawSrv = servicesList.find(x => x.id === csId);
            return rawSrv && (
              (rawSrv.code && s.code && rawSrv.code.trim().toLowerCase() === s.code.trim().toLowerCase()) ||
              (rawSrv.name && s.name && rawSrv.name.trim().toLowerCase() === s.name.trim().toLowerCase())
            );
          })
        );
        if (assignedHc.length > 0) return assignedHc;
      }
      return hcServices.length > 0 ? hcServices : servicesList;
    } else {
      const ndisServices = servicesList.filter(s => s.type === 'NDIS' || !s.type || selectedServiceIds.includes(s.id));
      if (clientServiceIds.length > 0) {
        const assignedNdis = ndisServices.filter(s => clientServiceIds.includes(s.id) || selectedServiceIds.includes(s.id));
        if (assignedNdis.length > 0) return assignedNdis;
      }
      return ndisServices.length > 0 ? ndisServices : servicesList;
    }
  }, [activeClient, isClientHomeCare, servicesList, servicesData]);

  const shiftHours = useMemo(() => {
    if (!startTime || !endTime) return 0;
    const start = new Date(`1970-01-01T${startTime}:00`);
    let end = new Date(`1970-01-01T${endTime}:00`);
    if (end < start) end = new Date(`1970-01-02T${endTime}:00`);
    const diff = end.getTime() - start.getTime();
    return Math.max(0, diff / (1000 * 60 * 60));
  }, [startTime, endTime]);

  const getServiceDetails = (serviceId: string, dayOfWeek: number, timeStr?: string) => {
    let service = servicesList.find(x => String(x.id) === String(serviceId));
    if (!service) return { rate: 0, unit: 'Hour', name: '', fundingStream: 'ON,HC' };

    if (isClientHomeCare && service.type !== 'HOME_CARE' && service.type !== 'Home Care' && service.type !== 'HCP') {
      const matchingHc = servicesList.find(s =>
        (s.type === 'HOME_CARE' || s.type === 'Home Care' || s.type === 'HCP' || (s.rates_json && (typeof s.rates_json === 'string' ? s.rates_json.includes('Weekday') : s.rates_json?.['Weekday'] !== undefined))) &&
        ((s.code && service.code && s.code.trim().toLowerCase() === service.code.trim().toLowerCase()) ||
         (s.name && service.name && s.name.trim().toLowerCase() === service.name.trim().toLowerCase()) ||
         (s.name && service.name && (s.name.toLowerCase().includes(service.name.toLowerCase()) || service.name.toLowerCase().includes(s.name.toLowerCase()))))
      );
      if (matchingHc) {
        service = matchingHc;
      }
    }

    let rates: Record<string, any> = {};
    if (typeof service.rates_json === 'string') {
      try {
        rates = JSON.parse(service.rates_json);
      } catch {
        rates = {};
      }
    } else if (service.rates_json && typeof service.rates_json === 'object') {
      rates = service.rates_json;
    }

    let baseRate = Number(service.rate) || 0;
    let finalRate = baseRate;

    const isHomeCareService = service.type === 'HOME_CARE' || service.type === 'Home Care' || service.type === 'HCP' || isClientHomeCare || rates['Weekday'] !== undefined || rates['Weekday (Non-Standard)'] !== undefined;

    if (isHomeCareService && (rates && Object.keys(rates).length > 0)) {
      const findRate = (...keysToFind: string[]): number | undefined => {
        for (const k of keysToFind) {
          if (rates[k] !== undefined && rates[k] !== null && rates[k] !== '' && !isNaN(Number(rates[k]))) {
            return Number(rates[k]);
          }
        }
        for (const k of keysToFind) {
          const lowerK = k.toLowerCase().replace(/[^a-z0-9]/g, '');
          for (const [rk, rv] of Object.entries(rates)) {
            if (rk.toLowerCase().replace(/[^a-z0-9]/g, '') === lowerK && rv !== undefined && rv !== null && rv !== '' && !isNaN(Number(rv))) {
              return Number(rv);
            }
          }
        }
        return undefined;
      };

      const weekdayRate = findRate('Weekday', 'Weekday (Standard)', 'Standard') ?? (baseRate > 0 ? baseRate : undefined);
      const nonStandardRate = findRate('Weekday (Non-Standard)', 'Non-Standard', 'Weekday Non Standard', 'Evening', 'Night') ?? weekdayRate;
      const saturdayRate = findRate('Saturday', 'Sat') ?? weekdayRate;
      const sundayRate = findRate('Sunday', 'Sun') ?? weekdayRate;

      const checkTime = timeStr || startTime;
      const isEveningOrNight = checkTime ? (checkTime >= '18:00' || checkTime < '06:00') : false;

      if (dayOfWeek === 0) {
        finalRate = sundayRate !== undefined && !isNaN(sundayRate) && sundayRate > 0 ? sundayRate : (weekdayRate ?? baseRate);
      } else if (dayOfWeek === 6) {
        finalRate = saturdayRate !== undefined && !isNaN(saturdayRate) && saturdayRate > 0 ? saturdayRate : (weekdayRate ?? baseRate);
      } else {
        if (isEveningOrNight && nonStandardRate !== undefined && !isNaN(nonStandardRate) && nonStandardRate > 0) {
          finalRate = nonStandardRate;
        } else {
          finalRate = weekdayRate !== undefined && !isNaN(weekdayRate) && weekdayRate > 0 ? weekdayRate : baseRate;
        }
      }
    } else if (service.type === 'NDIS' && rates && Object.keys(rates).length > 0) {
      const region = settings?.ndisRegion || 'NSW';
      if (rates[region] !== undefined && rates[region] !== null && rates[region] !== '') {
        finalRate = Number(rates[region]);
      }
    }

    if (finalRate === 0 && baseRate > 0) {
      finalRate = baseRate;
    }

    const rawFundingStream = service.funding_stream
      ? String(service.funding_stream).trim().toUpperCase()
      : finalRate > 0 || baseRate > 0
      ? 'ON,HC'
      : 'ON';
    return { rate: finalRate, unit: service.unit || 'Hour', name: service.name, fundingStream: rawFundingStream };
  };

  // Client fee percentages for Home Care shift drawdown (per-shift service consumption fees)
  const careCoordPercent = useMemo(() => {
    if (!isClientHomeCare) return 0;
    const defaultCC = fundingRates?.defaultCareCoordinationFee !== undefined ? Number(fundingRates.defaultCareCoordinationFee) : 20;
    return activeClient?.care_coordination_fee !== undefined && activeClient?.care_coordination_fee !== null && activeClient?.care_coordination_fee !== ''
      ? Number(activeClient.care_coordination_fee)
      : defaultCC;
  }, [isClientHomeCare, activeClient, fundingRates]);

  const serviceLoadingPercent = useMemo(() => {
    if (!isClientHomeCare) return 0;
    const defaultMgmt = fundingRates?.defaultManagementFee !== undefined ? Number(fundingRates.defaultManagementFee) : 10;
    return activeClient?.management_fee !== undefined && activeClient?.management_fee !== null && activeClient?.management_fee !== ''
      ? Number(activeClient.management_fee)
      : defaultMgmt;
  }, [isClientHomeCare, activeClient, fundingRates]);

  const clientParsedAdditionalStreams = useMemo(() => {
    let raw: any[] = [];
    try {
      if (activeClient?.additional_funding_streams) {
        raw = typeof activeClient.additional_funding_streams === 'string'
          ? JSON.parse(activeClient.additional_funding_streams)
          : activeClient.additional_funding_streams;
      }
    } catch {
      raw = [];
    }
    return Array.isArray(raw) ? raw : [];
  }, [activeClient]);

  const applyShiftDrawdownFees = (baseAmount: number, streamStr?: string | null) => {
    if (!isClientHomeCare) return baseAmount;
    const atHmType = detectAtOrHmStreamType(streamStr);
    if (atHmType) {
      return calculateAtHmDrawdownWithCaps(baseAmount, atHmType, clientParsedAdditionalStreams).total;
    }
    const cc = baseAmount * (careCoordPercent / 100);
    const sub = baseAmount + cc;
    const loading = sub * (serviceLoadingPercent / 100);
    return sub + loading;
  };

  // Helper to resolve excluded YYYY-MM-DD dates for a recurring template shift
  const getTemplateExcludedDatesSet = (t: any): Set<string> => {
    if (!t) return new Set<string>();
    if (Array.isArray(t.excluded_dates)) {
      return new Set<string>(
        t.excluded_dates
          .map((d: any) => String(d || '').split('T')[0])
          .filter(Boolean)
      );
    }
    if (typeof t.excluded_dates_json === 'string' && t.excluded_dates_json.trim()) {
      try {
        const parsed = JSON.parse(t.excluded_dates_json);
        if (Array.isArray(parsed)) {
          return new Set<string>(
            parsed
              .map((d: any) => String(d || '').split('T')[0])
              .filter(Boolean)
          );
        }
      } catch {}
    }
    return new Set<string>();
  };

  // Helper to count how many times a template shift occurs between rangeStartStr and rangeEndStr
  const countShiftOccurrencesInRange = (
    t: {
      day_of_week: number;
      schedule_type?: string;
      start_date?: string | null;
      end_date?: string | null;
      one_off_date?: string | null;
      excluded_dates?: string[] | null;
      excluded_dates_json?: string | null;
    },
    rangeStartStr: string,
    rangeEndStr: string,
    frequency: string
  ) => {
    if (!rangeStartStr || !rangeEndStr || rangeStartStr > rangeEndStr) return 0;
    const sType: ScheduleType = (t.schedule_type as ScheduleType) || 'ONGOING';

    if (sType === 'ONE_OFF') {
      const targetDate = t.one_off_date || t.start_date;
      if (!targetDate) return 1;
      return targetDate >= rangeStartStr && targetDate <= rangeEndStr ? 1 : 0;
    }

    const rawStart = (sType === 'FIXED' || sType === 'ONGOING') && t.start_date ? String(t.start_date).split('T')[0] : '';
    const rawEnd = sType === 'FIXED' && t.end_date ? String(t.end_date).split('T')[0] : '';
    const effectiveStartStr = rawStart && rawStart > rangeStartStr ? rawStart : rangeStartStr;
    const effectiveEndStr = rawEnd && rawEnd < rangeEndStr ? rawEnd : rangeEndStr;
    if (effectiveStartStr > effectiveEndStr) return 0;

    const excludedSet = getTemplateExcludedDatesSet(t);

    const [sy, sm, sd] = effectiveStartStr.split('-').map(Number);
    const [ey, em, ed] = effectiveEndStr.split('-').map(Number);
    const anchorStr = rawStart || rangeStartStr;
    const [ay, am, ad] = anchorStr.split('-').map(Number);

    const startD = new Date(sy, sm - 1, sd, 12, 0, 0);
    const endD = new Date(ey, em - 1, ed, 12, 0, 0);
    const anchorD = new Date(ay, am - 1, ad, 12, 0, 0);

    let count = 0;
    for (let d = new Date(startD); d <= endD; d.setDate(d.getDate() + 1)) {
      if (d.getDay() !== Number(t.day_of_week)) continue;
      const yStr = d.getFullYear();
      const mStr = String(d.getMonth() + 1).padStart(2, '0');
      const dStr = String(d.getDate()).padStart(2, '0');
      const dateStr = `${yStr}-${mStr}-${dStr}`;
      if (excludedSet.has(dateStr)) continue;

      const diffTime = d.getTime() - anchorD.getTime();
      const diffDays = Math.max(0, Math.round(diffTime / (1000 * 60 * 60 * 24)));
      const weekIndex = Math.floor(diffDays / 7);

      let isValidWeek = true;
      if (frequency === 'Fortnightly' && weekIndex % 2 !== 0) isValidWeek = false;
      else if (frequency === '3 Weekly' && weekIndex % 3 !== 0) isValidWeek = false;
      else if (frequency === '1 Monthly' && weekIndex % 4 !== 0) isValidWeek = false;
      else if (frequency === '2 Monthly' && weekIndex % 8 !== 0) isValidWeek = false;
      else if (frequency === '3 Monthly' && weekIndex % 13 !== 0) isValidWeek = false;
      else if (frequency === '6 Monthly' && weekIndex % 26 !== 0) isValidWeek = false;
      else if (frequency === '12 Monthly' && weekIndex % 52 !== 0) isValidWeek = false;

      if (isValidWeek) count++;
    }
    return count;
  };

  // Helper to list exact YYYY-MM-DD dates on which a template shift occurs within [rangeStartStr, rangeEndStr]
  const getShiftOccurrenceDatesInRange = (
    t: {
      day_of_week: number;
      schedule_type?: string;
      start_date?: string | null;
      end_date?: string | null;
      one_off_date?: string | null;
      excluded_dates?: string[] | null;
      excluded_dates_json?: string | null;
    },
    rangeStartStr: string,
    rangeEndStr: string,
    frequency: string
  ): string[] => {
    const sType: ScheduleType = ((t.schedule_type as ScheduleType) || 'ONGOING');
    if (sType === 'ONE_OFF') {
      const targetDate = (t.one_off_date || t.start_date || '').split('T')[0];
      if (!targetDate) return [];
      const [oy, om, od] = targetDate.split('-').map(Number);
      const oneOffD = new Date(oy, om - 1, od, 12, 0, 0);
      if (isNaN(oneOffD.getTime()) || oneOffD.getDay() !== Number(t.day_of_week)) return [];
      if (rangeStartStr && targetDate < rangeStartStr) return [];
      if (rangeEndStr && targetDate > rangeEndStr) return [];
      return [targetDate];
    }

    if (!rangeStartStr || !rangeEndStr || rangeStartStr > rangeEndStr) return [];
    const rawStart = (sType === 'FIXED' || sType === 'ONGOING') && t.start_date ? String(t.start_date).split('T')[0] : '';
    const rawEnd = sType === 'FIXED' && t.end_date ? String(t.end_date).split('T')[0] : '';
    const effectiveStartStr = rawStart && rawStart > rangeStartStr ? rawStart : rangeStartStr;
    const effectiveEndStr = rawEnd && rawEnd < rangeEndStr ? rawEnd : rangeEndStr;
    if (effectiveStartStr > effectiveEndStr) return [];

    const excludedSet = getTemplateExcludedDatesSet(t);

    const [sy, sm, sd] = effectiveStartStr.split('-').map(Number);
    const [ey, em, ed] = effectiveEndStr.split('-').map(Number);
    const anchorStr = rawStart || rangeStartStr;
    const [ay, am, ad] = anchorStr.split('-').map(Number);

    const startD = new Date(sy, sm - 1, sd, 12, 0, 0);
    const endD = new Date(ey, em - 1, ed, 12, 0, 0);
    const anchorD = new Date(ay, am - 1, ad, 12, 0, 0);

    const dates: string[] = [];
    for (let d = new Date(startD); d <= endD; d.setDate(d.getDate() + 1)) {
      if (d.getDay() !== Number(t.day_of_week)) continue;
      const yStr = d.getFullYear();
      const mStr = String(d.getMonth() + 1).padStart(2, '0');
      const dStr = String(d.getDate()).padStart(2, '0');
      const dateStr = `${yStr}-${mStr}-${dStr}`;
      if (excludedSet.has(dateStr)) continue;

      const diffTime = d.getTime() - anchorD.getTime();
      const diffDays = Math.max(0, Math.round(diffTime / (1000 * 60 * 60 * 24)));
      const weekIndex = Math.floor(diffDays / 7);

      let isValidWeek = true;
      if (frequency === 'Fortnightly' && weekIndex % 2 !== 0) isValidWeek = false;
      else if (frequency === '3 Weekly' && weekIndex % 3 !== 0) isValidWeek = false;
      else if (frequency === '1 Monthly' && weekIndex % 4 !== 0) isValidWeek = false;
      else if (frequency === '2 Monthly' && weekIndex % 8 !== 0) isValidWeek = false;
      else if (frequency === '3 Monthly' && weekIndex % 13 !== 0) isValidWeek = false;
      else if (frequency === '6 Monthly' && weekIndex % 26 !== 0) isValidWeek = false;
      else if (frequency === '12 Monthly' && weekIndex % 52 !== 0) isValidWeek = false;

      if (isValidWeek) {
        dates.push(dateStr);
      }
    }
    return dates;
  };

  // Helper to identify timeless/manual-invoice or cancelled one-off cards that should not participate in shift time-clash checks
  const isNonClashingBillingCard = (t: any): boolean => {
    if (!t) return false;
    if (Boolean(t.is_manual_invoice) || (t.start_time === '00:00' && t.end_time === '00:00')) {
      return true;
    }
    const sType = String(t.schedule_type || 'ONGOING').toUpperCase();
    const linkedStatus = t.linked_shift_status ? String(t.linked_shift_status).toUpperCase() : '';
    if (sType === 'ONE_OFF' && linkedStatus === 'CANCELLED') {
      return true;
    }
    return false;
  };

  // Helper to check if two HH:mm time intervals overlap
  const doShiftTimesOverlap = (startA: string, endA: string, startB: string, endB: string): boolean => {
    if (!startA || !endA || !startB || !endB) return false;
    if ((startA === '00:00' && endA === '00:00') || (startB === '00:00' && endB === '00:00')) {
      return false;
    }
    const toMins = (hhmm: string) => {
      const [h, m] = String(hhmm).split(':').map(Number);
      return (h || 0) * 60 + (m || 0);
    };
    const sA = toMins(startA);
    let eA = toMins(endA);
    if (eA <= sA) eA += 1440;
    const sB = toMins(startB);
    let eB = toMins(endB);
    if (eB <= sB) eB += 1440;
    return sA < eB && eA > sB;
  };

  // Helper to check if two template shift cards on the same day of week overlap in both time and at least one calendar occurrence date within [baseStartStr, baseEndStr]
  const getOverlappingDatesBetweenTemplateShifts = (
    shiftA: {
      day_of_week: number;
      start_time: string;
      end_time: string;
      schedule_type?: string;
      frequency?: string;
      start_date?: string | null;
      end_date?: string | null;
      one_off_date?: string | null;
      template_name?: string;
      is_manual_invoice?: boolean;
    },
    shiftB: {
      day_of_week: number;
      start_time: string;
      end_time: string;
      schedule_type?: string;
      frequency?: string;
      start_date?: string | null;
      end_date?: string | null;
      one_off_date?: string | null;
      template_name?: string;
      is_manual_invoice?: boolean;
    },
    baseStartStr: string,
    baseEndStr: string
  ): string[] => {
    if (isNonClashingBillingCard(shiftA) || isNonClashingBillingCard(shiftB)) return [];
    if (Number(shiftA.day_of_week) !== Number(shiftB.day_of_week)) return [];
    if (!doShiftTimesOverlap(shiftA.start_time, shiftA.end_time, shiftB.start_time, shiftB.end_time)) return [];
    if (!baseStartStr || !baseEndStr || baseStartStr > baseEndStr) return [];

    // Scope clash evaluation strictly to the active quarter / build window [baseStartStr, baseEndStr]
    const evalStart = baseStartStr;
    const evalEnd = baseEndStr;

    const freqA = shiftA.frequency || getShiftFrequency(shiftA);
    const freqB = shiftB.frequency || getShiftFrequency(shiftB);

    const rawStartA = shiftA.start_date ? String(shiftA.start_date).split('T')[0] : '';
    const rawStartB = shiftB.start_date ? String(shiftB.start_date).split('T')[0] : '';

    const normalizedA = {
      ...shiftA,
      start_date: rawStartA && rawStartA > baseStartStr ? rawStartA : baseStartStr
    };
    const normalizedB = {
      ...shiftB,
      start_date: rawStartB && rawStartB > baseStartStr ? rawStartB : baseStartStr
    };

    const datesA = getShiftOccurrenceDatesInRange(normalizedA, evalStart, evalEnd, freqA);
    const datesBSet = new Set(getShiftOccurrenceDatesInRange(normalizedB, evalStart, evalEnd, freqB));
    return datesA.filter(d => datesBSet.has(d));
  };

  // Compute base and drawdown cost of a single occurrence of template shift `t`
  const getTemplateShiftOccurrenceBreakdown = (t: any) => {
    const tStart = new Date(`1970-01-01T${t.start_time}:00`);
    let tEnd = new Date(`1970-01-01T${t.end_time}:00`);
    if (tEnd < tStart) tEnd = new Date(`1970-01-02T${t.end_time}:00`);
    const tShiftHours = Math.max(0, (tEnd.getTime() - tStart.getTime()) / (1000 * 60 * 60));

    let baseTotal = 0;
    let drawdownTotal = 0;
    const byStream: Record<string, { base: number; drawdown: number }> = {};

    if (t.servicesData && t.servicesData.length > 0) {
      t.servicesData.forEach((sd: any) => {
        const sDetails = getServiceDetails(String(sd.serviceId), t.day_of_week, t.start_time);
        const resolvedUnit = sd.customUnit || sDetails.unit || 'Hour';
        const effectiveQty =
          sd.qtyOverride !== undefined && sd.qtyOverride !== null && sd.qtyOverride !== ''
            ? Number(sd.qtyOverride)
            : resolvedUnit === 'Hour'
            ? tShiftHours
            : 1;
        const effectiveRate =
          sd.rateOverride !== undefined && sd.rateOverride !== null && sd.rateOverride !== ''
            ? Number(sd.rateOverride)
            : sDetails.rate;
        const effectiveStreamStr = resolveShiftServiceFundingStream(sd.fundingStream, sDetails.fundingStream);
        const streamCode = getPrimaryFundingStreamCode(effectiveStreamStr);
        const srvBase = effectiveRate * effectiveQty;
        const srvDrawdown = applyShiftDrawdownFees(srvBase, effectiveStreamStr);
        baseTotal += srvBase;
        drawdownTotal += srvDrawdown;
        if (!byStream[streamCode]) byStream[streamCode] = { base: 0, drawdown: 0 };
        byStream[streamCode].base += srvBase;
        byStream[streamCode].drawdown += srvDrawdown;
      });
    } else if (t.service_id) {
      const sDetails = getServiceDetails(String(t.service_id), t.day_of_week, t.start_time);
      const streamCode = getPrimaryFundingStreamCode(sDetails.fundingStream);
      const srvBase = sDetails.rate * tShiftHours;
      const srvDrawdown = applyShiftDrawdownFees(srvBase, sDetails.fundingStream);
      baseTotal += srvBase;
      drawdownTotal += srvDrawdown;
      byStream[streamCode] = { base: srvBase, drawdown: srvDrawdown };
    }

    return { baseTotal, drawdownTotal, byStream };
  };

  const weeklyTotalAmount = useMemo(() => {
    let total = 0;
    currentTemplateList.forEach(t => {
      const sType: ScheduleType = (t.schedule_type as ScheduleType) || 'ONGOING';
      if (sType === 'ONE_OFF') return; // One-off single date shifts don't recur weekly
      const shiftFreq = getShiftFrequency(t);
      const { baseTotal } = getTemplateShiftOccurrenceBreakdown(t);
      total += baseTotal * getWeeklyFrequencyMultiplier(shiftFreq);
    });
    return round2(total);
  }, [currentTemplateList, servicesList, templateSettings]);

  // Home Care Quarterly Budget & ON -> HC Cascade Summary Calculations (Home Care Clients Only)
  const homeCareQuarterlySummary = useMemo(() => {
    if (!isClientHomeCare) return null;

    // 1. Active Quarter Effective Days (pro-rated if client joined mid-quarter)
    let totalDays = activeQuarter.totalDays;
    let actualStartDateStr = activeQuarter.startDateStr;
    if (activeClient?.joined_date) {
      const joinedClean = String(activeClient.joined_date).split('T')[0];
      const joinedDate = new Date(`${joinedClean}T00:00:00`);
      if (!isNaN(joinedDate.getTime()) && joinedDate > activeQuarter.start && joinedDate <= activeQuarter.end) {
        actualStartDateStr = joinedClean;
        const msPerDay = 1000 * 60 * 60 * 24;
        totalDays = Math.max(1, Math.floor((activeQuarter.end.getTime() - joinedDate.getTime()) / msPerDay) + 1);
      }
    }

    // 2. Daily Subsidy Rate (full precision Annual / 365)
    const subType = activeClient?.home_care_sub_type || 'HCP';
    const levelOrClass = activeClient?.home_care_level_or_class || 'Level 1';
    const parseDailyRate = (item: any, fallback: number) => {
      if (!item) return fallback;
      if (item.amountAnnual !== undefined && item.amountAnnual !== null && Number(item.amountAnnual) > 0) {
        return Number(item.amountAnnual) / 365;
      }
      if (item.amount !== undefined && item.amount !== null && Number(item.amount) > 0) {
        return Number(item.amount) / 365;
      }
      if (item.amountDaily !== undefined && item.amountDaily !== null) return Number(item.amountDaily);
      if (item.amountQuarterly !== undefined && item.amountQuarterly !== null) return Number(item.amountQuarterly) / 91.25;
      return fallback;
    };

    let dailyRate = 0;
    if (subType === 'SAH') {
      const levels = fundingRates?.sahFundingLevels || [
        { level: 'Class 1', amountAnnual: 10731.00, amountDaily: 29.40 },
        { level: 'Class 2', amountAnnual: 16034.45, amountDaily: 43.93 },
        { level: 'Class 3', amountAnnual: 21965.70, amountDaily: 60.18 },
        { level: 'Class 4', amountAnnual: 29696.40, amountDaily: 81.36 },
        { level: 'Class 5', amountAnnual: 39697.40, amountDaily: 108.76 },
        { level: 'Class 6', amountAnnual: 48114.30, amountDaily: 131.82 },
        { level: 'Class 7', amountAnnual: 58148.15, amountDaily: 159.31 },
        { level: 'Class 8', amountAnnual: 78106.35, amountDaily: 213.99 }
      ];
      const match = levels.find((l: any) => l.level === levelOrClass);
      dailyRate = parseDailyRate(match, 10731.00 / 365);
    } else {
      const levels = fundingRates?.hcpFundingLevels || [
        { level: 'Level 1', amountAnnual: 11294.22, amountDaily: 30.94 },
        { level: 'Level 2', amountAnnual: 19860.56, amountDaily: 54.41 },
        { level: 'Level 3', amountAnnual: 43233.21, amountDaily: 118.45 },
        { level: 'Level 4', amountAnnual: 65543.98, amountDaily: 179.57 }
      ];
      const match = levels.find((l: any) => l.level === levelOrClass);
      dailyRate = parseDailyRate(match, 65543.98 / 365);
    }

    const grossAllocation = totalDays * dailyRate;
    const careMgmtPct =
      fundingRates?.defaultCareManagementFee !== undefined && fundingRates?.defaultCareManagementFee !== null
        ? Number(fundingRates.defaultCareManagementFee)
        : 10;
    const netOngoingSubsidy = grossAllocation - grossAllocation * (careMgmtPct / 100);

    // 3. Parse client's Additional Funding Streams for the active quarter
    let rawStreams: any[] = [];
    try {
      if (activeClient?.additional_funding_streams) {
        rawStreams = typeof activeClient.additional_funding_streams === 'string'
          ? JSON.parse(activeClient.additional_funding_streams)
          : activeClient.additional_funding_streams;
      }
    } catch {
      rawStreams = [];
    }
    if (!Array.isArray(rawStreams)) rawStreams = [];

    const activeQuarterStreams = rawStreams.filter((s: any) => {
      if (s?.fyYear !== undefined && s?.quarterId !== undefined) {
        return Number(s.fyYear) === selectedFyYear && Number(s.quarterId) === selectedQuarterId;
      }
      return true;
    });

    const getEffectiveStreamAmount = (s: any) => {
      const pct = Number(s?.percentageOfOngoing ?? s?.percentage_of_ongoing);
      if (!isNaN(pct) && pct > 0) {
        return round2(grossAllocation * (pct / 100));
      }
      if (
        (String(s?.name || '').toLowerCase().includes('dementia') || String(s?.code || '').toUpperCase() === 'DC') &&
        (Number(s?.amount) === 1896.17 || Number(s?.amount) === 1899.88)
      ) {
        return round2(grossAllocation * 0.115);
      }
      return round2(Number(s?.amount) || 0);
    };

    const addToOngoingTotal = round2(
      activeQuarterStreams
        .filter((s: any) => Boolean(s.addToOngoing))
        .reduce((sum: number, s: any) => sum + getEffectiveStreamAmount(s), 0)
    );

    // Total spendable ON quarterly allocation (strictly after Care Mgmt deduction + addToOngoing supplements)
    const totalOnAllocation = round2(round2(netOngoingSubsidy) + addToOngoingTotal);

    const separateStreams = activeQuarterStreams.filter((s: any) => !s.addToOngoing && s.code && String(s.code).toUpperCase() !== 'ON');
    const separateStreamCodes = new Set(separateStreams.map((s: any) => String(s.code).toUpperCase()));

    // Helper to normalize any ledger date (DD-MM-YYYY, DD/MM/YYYY, or YYYY-MM-DD) to YYYY-MM-DD
    const normalizeLedgerDateYmd = (rawDate?: string | null): string => {
      if (!rawDate) return '';
      const clean = String(rawDate).trim().split('T')[0];
      if (clean.includes('/')) {
        const p = clean.split('/');
        if (p.length === 3) {
          return p[0].length === 4
            ? `${p[0]}-${p[1].padStart(2, '0')}-${p[2].padStart(2, '0')}`
            : `${p[2]}-${p[1].padStart(2, '0')}-${p[0].padStart(2, '0')}`;
        }
      }
      const p = clean.split('-');
      if (p.length === 3) {
        return p[0].length === 4
          ? `${p[0]}-${p[1].padStart(2, '0')}-${p[2].padStart(2, '0')}`
          : `${p[2]}-${p[1].padStart(2, '0')}-${p[0].padStart(2, '0')}`;
      }
      return clean;
    };

    // 4. Process live ledger items for the current quarter
    const processedLedger = quarterLedgerItems.map((item: any) => {
      const rawItemStream = String(item.funding_stream || 'ON').toUpperCase();
      const itemStream = getPrimaryFundingStreamCode(rawItemStream);
      const atHmType = detectAtOrHmStreamType(rawItemStream);
      const dateYmd = normalizeLedgerDateYmd(item.date);
      const baseAmt = Number(item.base_amount ?? item.amount) || 0;

      if (atHmType) {
        const capped = calculateAtHmDrawdownWithCaps(baseAmt, atHmType, activeQuarterStreams);
        return { ...item, dateYmd, baseAmt, funding_stream: itemStream, amount: capped.total };
      }

      if (item.source_type === 'external' || item.grand_total !== undefined) {
        const ccFee = item.care_coord_fee !== undefined ? Number(item.care_coord_fee) : baseAmt * (careCoordPercent / 100);
        const sub = baseAmt + ccFee;
        const mgmt = item.management_fee !== undefined ? Number(item.management_fee) : sub * (serviceLoadingPercent / 100);
        const gTotal = item.grand_total !== undefined ? Number(item.grand_total) : sub + mgmt;
        return { ...item, dateYmd, baseAmt, funding_stream: itemStream, amount: gTotal };
      }
      return { ...item, dateYmd, baseAmt, funding_stream: itemStream, amount: applyShiftDrawdownFees(baseAmt, rawItemStream) };
    });

    const isExcludedFromOn = (code: string) =>
      code === 'AT' || code === 'HM' || separateStreamCodes.has(code);

    const actualOnSpentToDate = round2(
      processedLedger
        .filter((item: any) => !isExcludedFromOn(getPrimaryFundingStreamCode(item.funding_stream)))
        .reduce((sum: number, item: any) => sum + (Number(item.amount) || 0), 0)
    );

    // Latest performed (COMPLETED / IN_PROGRESS / CANCELLED) rostered shift date in the active quarter (excluding standalone one-off manual invoices so they don't skip unperformed recurring shifts)
    const ledgerLatestShiftDateStr = processedLedger
      .filter((item: any) => item.source_type === 'shift' && !item.is_manual_invoice && item.dateYmd)
      .reduce((maxD: string, item: any) => (item.dateYmd > maxD ? item.dateYmd : maxD), '');
    const summaryLatestLockedDateStr = shiftStatusSummary.lastLockedShiftDateInQuarter || '';
    const latestPerformedShiftDateStr =
      summaryLatestLockedDateStr > ledgerLatestShiftDateStr
        ? summaryLatestLockedDateStr
        : ledgerLatestShiftDateStr;

    // Calculated Effective Start Date based on remaining COMPLETED / IN_PROGRESS / CANCELLED shifts in the quarter:
    // - If any exist in the quarter: day after the latest remaining shift (even if prior to Today)
    // - If none exist in the quarter: actualStartDateStr (Quarter Start Date, e.g. 01/10/2026)
    let calculatedEffectiveStartStr = actualStartDateStr;
    if (latestPerformedShiftDateStr) {
      const [ly, lm, ld] = latestPerformedShiftDateStr.split('-').map(Number);
      const nextD = new Date(ly, lm - 1, ld + 1, 12, 0, 0);
      const nextDayStr = `${nextD.getFullYear()}-${String(nextD.getMonth() + 1).padStart(2, '0')}-${String(nextD.getDate()).padStart(2, '0')}`;
      if (nextDayStr > actualStartDateStr && nextDayStr <= activeQuarter.endDateStr) {
        calculatedEffectiveStartStr = nextDayStr;
      }
    }

    // 5. Single Master Template Window inside the Active Quarter (always full quarter from actualStartDateStr to activeQuarter.endDateStr)
    const targetBudgetTemplateObj = viewedTemplateObj || liveActiveTemplateObj;
    const targetBudgetShifts = currentTemplateList;
    const rawTemplateStartStr = '';
    const templateEffectiveStartStr = actualStartDateStr;
    const templateEffectiveEndStr = activeQuarter.endDateStr;
    const hasMidQuarterCutover = false;

    // 5a. Locked-in historical spend before templateEffectiveStartStr (plus any one-off external consumable purchases in the quarter when cutover is active)
    let lockedPriorOnDrawdown = 0;
    let lockedPriorOnBase = 0;
    const plannedDrawdownByStream: Record<string, { fullQuarter: number; remainingQuarter: number }> = {};

    if (hasMidQuarterCutover) {
      processedLedger.forEach((item: any) => {
        const isBeforeTemplateStart = Boolean(item.dateYmd && item.dateYmd < templateEffectiveStartStr);
        const isExternalOneOffOnOrAfter =
          Boolean(item.source_type === 'external' && item.dateYmd && item.dateYmd >= templateEffectiveStartStr);
        if (!isBeforeTemplateStart && !isExternalOneOffOnOrAfter) return;

        const streamCode = getPrimaryFundingStreamCode(item.funding_stream);
        const itemDrawdown = Number(item.amount) || 0;
        const itemBase = Number(item.baseAmt) || 0;

        if (!plannedDrawdownByStream[streamCode]) {
          plannedDrawdownByStream[streamCode] = { fullQuarter: 0, remainingQuarter: 0 };
        }
        plannedDrawdownByStream[streamCode].fullQuarter += itemDrawdown;

        if (!isExcludedFromOn(streamCode)) {
          lockedPriorOnDrawdown += itemDrawdown;
          lockedPriorOnBase += itemBase;
        }
      });
    }

    // 5b. Calculate Planned Roster Spend across Template Shifts (from templateEffectiveStartStr to templateEffectiveEndStr, and Remaining Unperformed Days from calculatedEffectiveStartStr)
    const remainingStartStr =
      calculatedEffectiveStartStr > templateEffectiveStartStr
        ? calculatedEffectiveStartStr
        : templateEffectiveStartStr;

    let templatePlannedOnDrawdown = 0;
    let templatePlannedBase = 0;
    let remainingQuarterPlannedOnDrawdown = 0;

    // Group ONGOING weekly/recurring services by service+stream when mid-quarter cutover is active so daily pro-rata (Weekly / 7 * Days) matches Trilogy Care to the cent
    const ongoingWeeklyBaseByGroup: Record<string, { weeklyBase: number; streamCode: string; startStr: string; endStr: string }> = {};

    targetBudgetShifts.forEach(t => {
      const sType: ScheduleType = (t.schedule_type as ScheduleType) || 'ONGOING';
      const shiftFreq = getShiftFrequency(t);
      const rawShiftStartYmd = t.start_date ? String(t.start_date).split('T')[0] : '';
      // If the template has no explicit mid-quarter effective_start_date (e.g. Default Template anchored to Quarter Start),
      // ignore any legacy auto-stamped rolling start_date that matches calculatedEffectiveStartStr
      const normalizedShiftStartYmd =
        !rawTemplateStartStr && sType === 'ONGOING' && rawShiftStartYmd === calculatedEffectiveStartStr
          ? templateEffectiveStartStr
          : rawShiftStartYmd;
      const effectiveShiftStart =
        sType === 'ONGOING'
          ? normalizedShiftStartYmd &&
            normalizedShiftStartYmd > templateEffectiveStartStr &&
            normalizedShiftStartYmd <= templateEffectiveEndStr
            ? normalizedShiftStartYmd
            : templateEffectiveStartStr
          : normalizedShiftStartYmd && normalizedShiftStartYmd > templateEffectiveStartStr
          ? normalizedShiftStartYmd
          : templateEffectiveStartStr;
      const effectiveShiftEnd =
        sType === 'FIXED' && t.end_date && String(t.end_date).split('T')[0] < templateEffectiveEndStr
          ? String(t.end_date).split('T')[0]
          : templateEffectiveEndStr;

      const linkedStatusUpper =
        sType === 'ONE_OFF' && t.linked_shift_status ? String(t.linked_shift_status).toUpperCase() : '';
      const isAlreadyCompletedOneOff =
        sType === 'ONE_OFF' &&
        (linkedStatusUpper === 'COMPLETED' ||
          linkedStatusUpper === 'IN_PROGRESS' ||
          linkedStatusUpper === 'CANCELLED' ||
          Boolean(t.is_manual_invoice));

      const remOccurrences =
        isAlreadyCompletedOneOff || (isPastQuarter && actualOnSpentToDate > 0)
          ? 0
          : countShiftOccurrencesInRange(
              { ...t, start_date: effectiveShiftStart },
              remainingStartStr,
              effectiveShiftEnd,
              shiftFreq
            );
      const { baseTotal, byStream } = getTemplateShiftOccurrenceBreakdown(t);

      // Remaining quarter projection (from day after last performed shift forward)
      Object.entries(byStream).forEach(([streamCode, amounts]) => {
        const remStreamDrawdown = amounts.drawdown * remOccurrences;
        if (!plannedDrawdownByStream[streamCode]) {
          plannedDrawdownByStream[streamCode] = { fullQuarter: 0, remainingQuarter: 0 };
        }
        plannedDrawdownByStream[streamCode].remainingQuarter += remStreamDrawdown;
        if (!isExcludedFromOn(streamCode)) {
          remainingQuarterPlannedOnDrawdown += remStreamDrawdown;
        }
      });

      // Full-quarter / active-window planned calculation
      if (hasMidQuarterCutover && sType === 'ONGOING' && getTemplateExcludedDatesSet(t).size === 0) {
        const freqMult = getWeeklyFrequencyMultiplier(shiftFreq);
        const tStart = new Date(`1970-01-01T${t.start_time}:00`);
        let tEnd = new Date(`1970-01-01T${t.end_time}:00`);
        if (tEnd < tStart) tEnd = new Date(`1970-01-02T${t.end_time}:00`);
        const tShiftHours = Math.max(0, (tEnd.getTime() - tStart.getTime()) / (1000 * 60 * 60));

        if (t.servicesData && t.servicesData.length > 0) {
          t.servicesData.forEach((sd: any) => {
            const sDetails = getServiceDetails(String(sd.serviceId), t.day_of_week, t.start_time);
            const effectiveQty =
              sd.qtyOverride !== undefined && sd.qtyOverride !== null && sd.qtyOverride !== ''
                ? Number(sd.qtyOverride)
                : sDetails.unit === 'Hour'
                ? tShiftHours
                : 1;
            const effectiveRate =
              sd.rateOverride !== undefined && sd.rateOverride !== null && sd.rateOverride !== ''
                ? Number(sd.rateOverride)
                : sDetails.rate;
            const effectiveStreamStr = resolveShiftServiceFundingStream(sd.fundingStream, sDetails.fundingStream);
            const streamCode = getPrimaryFundingStreamCode(effectiveStreamStr);
            if (streamCode === 'AT' || streamCode === 'HM') {
              const fullOccurrences = countShiftOccurrencesInRange(
                { ...t, start_date: effectiveShiftStart },
                effectiveShiftStart,
                effectiveShiftEnd,
                shiftFreq
              );
              const srvBase = effectiveRate * effectiveQty;
              const srvDrawdown = applyShiftDrawdownFees(srvBase, effectiveStreamStr);
              if (!plannedDrawdownByStream[streamCode]) {
                plannedDrawdownByStream[streamCode] = { fullQuarter: 0, remainingQuarter: 0 };
              }
              plannedDrawdownByStream[streamCode].fullQuarter += srvDrawdown * fullOccurrences;
              return;
            }
            const srvWeeklyBase = effectiveRate * effectiveQty * freqMult;
            const groupKey = `${sd.serviceId}|${streamCode}|${effectiveShiftStart}|${effectiveShiftEnd}`;
            if (!ongoingWeeklyBaseByGroup[groupKey]) {
              ongoingWeeklyBaseByGroup[groupKey] = {
                weeklyBase: 0,
                streamCode,
                startStr: effectiveShiftStart,
                endStr: effectiveShiftEnd
              };
            }
            ongoingWeeklyBaseByGroup[groupKey].weeklyBase += srvWeeklyBase;
          });
        } else if (t.service_id) {
          const sDetails = getServiceDetails(String(t.service_id), t.day_of_week, t.start_time);
          const streamCode = getPrimaryFundingStreamCode(sDetails.fundingStream);
          if (streamCode === 'AT' || streamCode === 'HM') {
            const fullOccurrences = countShiftOccurrencesInRange(
              { ...t, start_date: effectiveShiftStart },
              effectiveShiftStart,
              effectiveShiftEnd,
              shiftFreq
            );
            const srvBase = sDetails.rate * tShiftHours;
            const srvDrawdown = applyShiftDrawdownFees(srvBase, sDetails.fundingStream);
            if (!plannedDrawdownByStream[streamCode]) {
              plannedDrawdownByStream[streamCode] = { fullQuarter: 0, remainingQuarter: 0 };
            }
            plannedDrawdownByStream[streamCode].fullQuarter += srvDrawdown * fullOccurrences;
          } else {
            const srvWeeklyBase = sDetails.rate * tShiftHours * freqMult;
            const groupKey = `${t.service_id}|${streamCode}|${effectiveShiftStart}|${effectiveShiftEnd}`;
            if (!ongoingWeeklyBaseByGroup[groupKey]) {
              ongoingWeeklyBaseByGroup[groupKey] = {
                weeklyBase: 0,
                streamCode,
                startStr: effectiveShiftStart,
                endStr: effectiveShiftEnd
              };
            }
            ongoingWeeklyBaseByGroup[groupKey].weeklyBase += srvWeeklyBase;
          }
        }
      } else {
        const fullOccurrences = countShiftOccurrencesInRange(
          { ...t, start_date: effectiveShiftStart },
          effectiveShiftStart,
          effectiveShiftEnd,
          shiftFreq
        );
        Object.entries(byStream).forEach(([streamCode, amounts]) => {
          const fullStreamDrawdown = amounts.drawdown * fullOccurrences;
          if (!plannedDrawdownByStream[streamCode]) {
            plannedDrawdownByStream[streamCode] = { fullQuarter: 0, remainingQuarter: 0 };
          }
          plannedDrawdownByStream[streamCode].fullQuarter += fullStreamDrawdown;
          if (!isExcludedFromOn(streamCode)) {
            templatePlannedBase += amounts.base * fullOccurrences;
            templatePlannedOnDrawdown += fullStreamDrawdown;
          }
        });
      }
    });

    // Finalize pro-rated ONGOING groups when mid-quarter cutover is active (Weekly / 7 -> rounded daily rate * days + fees)
    Object.values(ongoingWeeklyBaseByGroup).forEach(grp => {
      if (grp.startStr > grp.endStr) return;
      const sD = new Date(`${grp.startStr}T00:00:00`);
      const eD = new Date(`${grp.endStr}T00:00:00`);
      const periodDays = Math.max(1, Math.round((eD.getTime() - sD.getTime()) / (1000 * 60 * 60 * 24)) + 1);
      const dailyRate = round2(grp.weeklyBase / 7);
      const periodBase = round2(dailyRate * periodDays);
      const ccFee = round2(periodBase * (careCoordPercent / 100));
      const loadingFee = round2((periodBase + ccFee) * (serviceLoadingPercent / 100));
      const periodDrawdown = round2(periodBase + ccFee + loadingFee);

      if (!plannedDrawdownByStream[grp.streamCode]) {
        plannedDrawdownByStream[grp.streamCode] = { fullQuarter: 0, remainingQuarter: 0 };
      }
      plannedDrawdownByStream[grp.streamCode].fullQuarter += periodDrawdown;
      if (!isExcludedFromOn(grp.streamCode)) {
        templatePlannedBase += periodBase;
        templatePlannedOnDrawdown += periodDrawdown;
      }
    });

    lockedPriorOnDrawdown = round2(lockedPriorOnDrawdown);
    lockedPriorOnBase = round2(lockedPriorOnBase);
    templatePlannedOnDrawdown = round2(templatePlannedOnDrawdown);
    templatePlannedBase = round2(templatePlannedBase);

    const fullQuarterPlannedOnDrawdown = round2(lockedPriorOnDrawdown + templatePlannedOnDrawdown);
    const fullQuarterPlannedBase = round2(lockedPriorOnBase + templatePlannedBase);
    remainingQuarterPlannedOnDrawdown = round2(remainingQuarterPlannedOnDrawdown);

    const weeklyPlannedOnDrawdown = round2(applyShiftDrawdownFees(weeklyTotalAmount));

    // 6. Days Elapsed & Projected End-of-Quarter Spend
    const startObj = new Date(`${actualStartDateStr}T00:00:00`);
    const todayObj = new Date(`${todayStr}T00:00:00`);
    const msPerDay = 1000 * 60 * 60 * 24;
    const daysElapsed = isPastQuarter
      ? totalDays
      : isFutureQuarter
      ? 0
      : Math.min(totalDays, Math.max(1, Math.floor((todayObj.getTime() - startObj.getTime()) / msPerDay) + 1));
    const daysRemaining = Math.max(0, totalDays - daysElapsed);

    // Schedule Forecast: Actual Spent to Date + Remaining Planned Roster Shifts from calculatedEffectiveStartStr to Quarter End
    const scheduleProjectedOnSpend = round2(
      actualOnSpentToDate > 0
        ? actualOnSpentToDate + remainingQuarterPlannedOnDrawdown
        : fullQuarterPlannedOnDrawdown
    );

    // Burn-Rate Forecast based on actual spending pace
    const burnRateProjectedOnSpend = daysElapsed > 0 ? round2((actualOnSpentToDate / daysElapsed) * totalDays) : 0;

    // 7. Linked HC (Home Care Account) Reserve:
    //    RULE: HC ALWAYS gets drawn down FIRST for AT and HM products/services BEFORE actual AT and HM funding streams (and AT/HM never draw from ON).
    const hcStreams = separateStreams.filter((s: any) => String(s.code || '').toUpperCase() === 'HC');
    const hcAllocated = round2(hcStreams.reduce((sum: number, s: any) => sum + getEffectiveStreamAmount(s), 0));
    const hcManualSpent = round2(hcStreams.reduce((sum: number, s: any) => sum + (Number(s.spentAmount) || 0), 0));
    const hcPureLedgerSpent = round2(
      processedLedger
        .filter((item: any) => String(item.funding_stream || '').toUpperCase() === 'HC')
        .reduce((sum: number, item: any) => sum + (Number(item.amount) || 0), 0)
    );
    const hcPurePlannedRemaining = round2(plannedDrawdownByStream['HC']?.remainingQuarter || 0);
    const hcPurePlannedFullQuarter = round2(plannedDrawdownByStream['HC']?.fullQuarter || 0);

    // Raw AT and HM ledger & planned amounts before HC-first drawdown
    const rawAtLedgerSpent = round2(
      processedLedger
        .filter((item: any) => String(item.funding_stream || '').toUpperCase() === 'AT')
        .reduce((sum: number, item: any) => sum + (Number(item.amount) || 0), 0)
    );
    const rawAtPlannedRemaining = round2(plannedDrawdownByStream['AT']?.remainingQuarter || 0);
    const rawAtPlannedFullQuarter = round2(plannedDrawdownByStream['AT']?.fullQuarter || 0);

    const rawHmLedgerSpent = round2(
      processedLedger
        .filter((item: any) => String(item.funding_stream || '').toUpperCase() === 'HM')
        .reduce((sum: number, item: any) => sum + (Number(item.amount) || 0), 0)
    );
    const rawHmPlannedRemaining = round2(plannedDrawdownByStream['HM']?.remainingQuarter || 0);
    const rawHmPlannedFullQuarter = round2(plannedDrawdownByStream['HM']?.fullQuarter || 0);

    // Step 7a: Draw down HC first for AT & HM Actual Spent
    let hcPoolAfterPureActual = Math.max(0, round2(hcAllocated - hcManualSpent - hcPureLedgerSpent));
    const hcUsedForAtActual = hcAllocated > 0 ? Math.min(hcPoolAfterPureActual, rawAtLedgerSpent) : 0;
    hcPoolAfterPureActual = Math.max(0, round2(hcPoolAfterPureActual - hcUsedForAtActual));
    const hcUsedForHmActual = hcAllocated > 0 ? Math.min(hcPoolAfterPureActual, rawHmLedgerSpent) : 0;
    hcPoolAfterPureActual = Math.max(0, round2(hcPoolAfterPureActual - hcUsedForHmActual));

    const atLedgerAfterHc = round2(rawAtLedgerSpent - hcUsedForAtActual);
    const hmLedgerAfterHc = round2(rawHmLedgerSpent - hcUsedForHmActual);

    // Step 7b: Draw down remaining HC for pure HC planned shifts, then AT & HM Planned Remaining shifts
    let hcPoolAfterPurePlannedRem = Math.max(0, round2(hcPoolAfterPureActual - hcPurePlannedRemaining));
    const hcUsedForAtPlannedRem = hcAllocated > 0 ? Math.min(hcPoolAfterPurePlannedRem, rawAtPlannedRemaining) : 0;
    hcPoolAfterPurePlannedRem = Math.max(0, round2(hcPoolAfterPurePlannedRem - hcUsedForAtPlannedRem));
    const hcUsedForHmPlannedRem = hcAllocated > 0 ? Math.min(hcPoolAfterPurePlannedRem, rawHmPlannedRemaining) : 0;
    hcPoolAfterPurePlannedRem = Math.max(0, round2(hcPoolAfterPurePlannedRem - hcUsedForHmPlannedRem));

    const atPlannedRemainingAfterHc = round2(rawAtPlannedRemaining - hcUsedForAtPlannedRem);
    const hmPlannedRemainingAfterHc = round2(rawHmPlannedRemaining - hcUsedForHmPlannedRem);

    // Step 7c: Full-Quarter Planned view for AT & HM after HC-first drawdown
    let hcPoolForFullPlanned = Math.max(0, round2(hcAllocated - hcManualSpent - hcPureLedgerSpent - hcPurePlannedFullQuarter));
    const hcUsedForAtFullPlanned = hcAllocated > 0 ? Math.min(hcPoolForFullPlanned, rawAtPlannedFullQuarter) : 0;
    hcPoolForFullPlanned = Math.max(0, round2(hcPoolForFullPlanned - hcUsedForAtFullPlanned));
    const hcUsedForHmFullPlanned = hcAllocated > 0 ? Math.min(hcPoolForFullPlanned, rawHmPlannedFullQuarter) : 0;
    hcPoolForFullPlanned = Math.max(0, round2(hcPoolForFullPlanned - hcUsedForHmFullPlanned));

    const atPlannedFullAfterHc = round2(rawAtPlannedFullQuarter - hcUsedForAtFullPlanned);
    const hmPlannedFullAfterHc = round2(rawHmPlannedFullQuarter - hcUsedForHmFullPlanned);

    const hcAtHmActualDraw = round2(hcUsedForAtActual + hcUsedForHmActual);
    const hcAtHmPlannedRemDraw = round2(hcUsedForAtPlannedRem + hcUsedForHmPlannedRem);
    const hcAtHmPlannedFullDraw = round2(hcUsedForAtFullPlanned + hcUsedForHmFullPlanned);

    const hcDirectSpent = round2(hcManualSpent + hcPureLedgerSpent + hcAtHmActualDraw);
    const hcPlannedRemaining = round2(hcPurePlannedRemaining + hcAtHmPlannedRemDraw);
    const hcPlannedFullQuarter = round2(hcPurePlannedFullQuarter + hcAtHmPlannedFullDraw);
    const hcDirectProjected = round2(hcDirectSpent + hcPlannedRemaining);
    const hcAvailableBeforeOverflow = Math.max(0, round2(hcAllocated - hcDirectProjected));
    const hcAvailableBeforeActualOverflow = Math.max(0, round2(hcAllocated - hcDirectSpent));

    // Calculate Actual ON Spent Overrun -> HC Cascade (only triggers when actual ON Spent exceeds ON Allocation)
    const actualOnOverrun = Math.max(0, round2(actualOnSpentToDate - totalOnAllocation));
    const actualHcOverflowUsed = hcAllocated > 0 ? Math.min(hcAvailableBeforeActualOverflow, actualOnOverrun) : 0;
    const actualUnfundedOnDeficit = Math.max(0, round2(actualOnOverrun - actualHcOverflowUsed));
    const actualOnRemaining = actualOnOverrun > 0
      ? (actualUnfundedOnDeficit > 0 ? -actualUnfundedOnDeficit : 0)
      : round2(totalOnAllocation - actualOnSpentToDate);
    const actualHcRemainingAfterOverflow = Math.max(0, round2(hcAvailableBeforeActualOverflow - actualHcOverflowUsed));

    // Calculate ON Overrun -> HC Cascade for Projected Spend (Schedule Forecast)
    const projectedOnOverrun = Math.max(0, round2(scheduleProjectedOnSpend - totalOnAllocation));
    const projectedHcOverflowUsed = hcAllocated > 0 ? Math.min(hcAvailableBeforeOverflow, projectedOnOverrun) : 0;
    const projectedUnfundedDeficit = Math.max(0, round2(projectedOnOverrun - projectedHcOverflowUsed));
    const projectedOnRemaining = projectedOnOverrun > 0
      ? (projectedUnfundedDeficit > 0 ? -projectedUnfundedDeficit : 0)
      : round2(totalOnAllocation - scheduleProjectedOnSpend);
    const projectedHcRemainingAfterOverflow = Math.max(0, round2(hcAvailableBeforeOverflow - projectedHcOverflowUsed));

    // Calculate Full-Quarter Planned Roster vs ON + HC Allocation (for planning overflow warnings)
    const plannedOnOverrun = Math.max(0, round2(fullQuarterPlannedOnDrawdown - totalOnAllocation));
    const hcAvailableForPlanned = Math.max(0, round2(hcAllocated - hcDirectSpent - hcPlannedFullQuarter));
    const plannedHcOverflowUsed = hcAllocated > 0 ? Math.min(hcAvailableForPlanned, plannedOnOverrun) : 0;
    const plannedUnfundedDeficit = Math.max(0, round2(plannedOnOverrun - plannedHcOverflowUsed));

    // 8. Build Additional Funding Streams Summary List (HC first, followed by any configured/used separate streams; only show AT/HM card if configured on client or if overflow remains after HC)
    const allAdditionalCodes = Array.from(
      new Set([
        ...separateStreams.map((s: any) => String(s.code).toUpperCase()),
        ...Object.keys(plannedDrawdownByStream).filter(code => {
          if (code === 'ON') return false;
          if (code === 'AT') {
            return separateStreamCodes.has('AT') || atLedgerAfterHc > 0 || atPlannedRemainingAfterHc > 0 || atPlannedFullAfterHc > 0;
          }
          if (code === 'HM') {
            return separateStreamCodes.has('HM') || hmLedgerAfterHc > 0 || hmPlannedRemainingAfterHc > 0 || hmPlannedFullAfterHc > 0;
          }
          return true;
        })
      ])
    ).sort((a, b) => {
      if (a === 'HC') return -1;
      if (b === 'HC') return 1;
      return a.localeCompare(b);
    });

    const additionalStreamsSummary = allAdditionalCodes.map(code => {
      const matchingStreams = separateStreams.filter((s: any) => String(s.code).toUpperCase() === code);
      const allocated = round2(matchingStreams.reduce((sum: number, s: any) => sum + getEffectiveStreamAmount(s), 0));
      const manualSpent = round2(matchingStreams.reduce((sum: number, s: any) => sum + (Number(s.spentAmount) || 0), 0));

      let ledgerSpent = 0;
      let plannedFullQuarter = 0;
      let plannedRemaining = 0;

      if (code === 'HC') {
        ledgerSpent = round2(hcPureLedgerSpent + hcAtHmActualDraw);
        plannedFullQuarter = hcPlannedFullQuarter;
        plannedRemaining = hcPlannedRemaining;
      } else if (code === 'AT') {
        ledgerSpent = atLedgerAfterHc;
        plannedFullQuarter = atPlannedFullAfterHc;
        plannedRemaining = atPlannedRemainingAfterHc;
      } else if (code === 'HM') {
        ledgerSpent = hmLedgerAfterHc;
        plannedFullQuarter = hmPlannedFullAfterHc;
        plannedRemaining = hmPlannedRemainingAfterHc;
      } else {
        ledgerSpent = round2(
          processedLedger
            .filter((item: any) => String(item.funding_stream || '').toUpperCase() === code)
            .reduce((sum: number, item: any) => sum + (Number(item.amount) || 0), 0)
        );
        plannedFullQuarter = round2(plannedDrawdownByStream[code]?.fullQuarter || 0);
        plannedRemaining = round2(plannedDrawdownByStream[code]?.remainingQuarter || 0);
      }

      // Actual spent on HC only includes direct HC spend + actual AT/HM drawn from HC + actual ON Spent overflow (never planned/projected overflow)
      const actualOnOverflowDraw = code === 'HC' ? actualHcOverflowUsed : 0;
      const actualSpent = round2(manualSpent + ledgerSpent + actualOnOverflowDraw);
      const actualRemaining = round2(allocated - actualSpent);

      // Planned overflow from ON into HC (for planning purposes & warnings on the Planned line)
      const plannedOnOverflowDraw = code === 'HC' ? plannedHcOverflowUsed : 0;
      const onOverflowDraw = plannedOnOverflowDraw;
      const projectedRemaining = round2(allocated - (manualSpent + ledgerSpent) - plannedRemaining - (code === 'HC' ? projectedHcOverflowUsed : 0));
      const streamName = matchingStreams[0]?.name || STANDARD_FUNDING_STREAM_LABELS[code] || `${code} Funding Stream`;
      const atHmFeeConfig = code === 'AT' || code === 'HM' ? getAtHmFeeConfigForClient(activeQuarterStreams, code) : null;
      const hcCoveredAmount =
        code === 'AT'
          ? round2(hcUsedForAtActual + hcUsedForAtPlannedRem)
          : code === 'HM'
          ? round2(hcUsedForHmActual + hcUsedForHmPlannedRem)
          : code === 'HC'
          ? round2(hcAtHmActualDraw)
          : 0;

      return {
        code,
        name: streamName,
        isConfigured: matchingStreams.length > 0,
        allocated,
        actualSpent,
        actualRemaining,
        actualOnOverflowDraw,
        plannedOnOverflowDraw,
        plannedFullQuarter,
        plannedRemaining,
        onOverflowDraw,
        projectedRemaining,
        atHmFeeConfig,
        hcCoveredAmount
      };
    });

    return {
      actualStartDateStr,
      calculatedEffectiveStartStr,
      templateEffectiveStartStr,
      templateEffectiveEndStr,
      hasMidQuarterCutover,
      lockedPriorOnDrawdown,
      templatePlannedOnDrawdown,
      latestPerformedShiftDateStr,
      totalDays,
      daysElapsed,
      daysRemaining,
      totalOnAllocation,
      hcAllocated,
      hcDirectSpent,
      hcAvailableBeforeOverflow,
      combinedSpendablePool: round2(totalOnAllocation + hcAvailableBeforeOverflow),
      weeklyPlannedBase: round2(weeklyTotalAmount),
      weeklyPlannedOnDrawdown,
      fullQuarterPlannedBase,
      fullQuarterPlannedOnDrawdown,
      remainingQuarterPlannedOnDrawdown,
      actualOnSpentToDate,
      actualOnOverrun,
      actualHcOverflowUsed,
      actualUnfundedOnDeficit,
      actualOnRemaining,
      actualHcRemainingAfterOverflow,
      scheduleProjectedOnSpend,
      burnRateProjectedOnSpend,
      projectedOnOverrun,
      projectedHcOverflowUsed,
      projectedUnfundedDeficit,
      projectedOnRemaining,
      projectedHcRemainingAfterOverflow,
      plannedOnOverrun,
      plannedHcOverflowUsed,
      plannedUnfundedDeficit,
      additionalStreamsSummary
    };
  }, [
    isClientHomeCare,
    activeQuarter,
    activeClient,
    fundingRates,
    selectedFyYear,
    selectedQuarterId,
    isPastQuarter,
    isFutureQuarter,
    quarterLedgerItems,
    shiftStatusSummary,
    careCoordPercent,
    serviceLoadingPercent,
    templateSettings,
    activeTemplateName,
    viewedTemplateObj,
    liveActiveTemplateObj,
    todayStr,
    currentTemplateList,
    weeklyTotalAmount,
    servicesList
  ]);

  // Authoritative effective start date for the currently viewed/active template (defaults to Quarter Start Date unless explicitly set on the template)
  const resolvedEffectiveStartDateStr = useMemo(() => {
    if (homeCareQuarterlySummary?.templateEffectiveStartStr) {
      return homeCareQuarterlySummary.templateEffectiveStartStr;
    }
    if (viewedTemplateObj?.effective_start_date) {
      const cleanStart = String(viewedTemplateObj.effective_start_date).split('T')[0];
      if (cleanStart >= activeQuarter.startDateStr && cleanStart <= activeQuarter.endDateStr) {
        return cleanStart;
      }
    }
    return homeCareQuarterlySummary?.actualStartDateStr || activeQuarter.startDateStr;
  }, [homeCareQuarterlySummary, viewedTemplateObj, activeQuarter]);

  // Calculated fresh-slate start date (day after last COMPLETED / IN_PROGRESS / CANCELLED shift in quarter, or Quarter Start Date)
  const calculatedFreshSlateStartDateStr = useMemo(() => {
    if (homeCareQuarterlySummary?.calculatedEffectiveStartStr) {
      return homeCareQuarterlySummary.calculatedEffectiveStartStr;
    }
    if (shiftStatusSummary.lastLockedShiftDateInQuarter) {
      const [ly, lm, ld] = shiftStatusSummary.lastLockedShiftDateInQuarter.split('-').map(Number);
      const nextD = new Date(ly, lm - 1, ld + 1, 12, 0, 0);
      return `${nextD.getFullYear()}-${String(nextD.getMonth() + 1).padStart(2, '0')}-${String(nextD.getDate()).padStart(2, '0')}`;
    }
    return activeQuarter.startDateStr;
  }, [homeCareQuarterlySummary, shiftStatusSummary, activeQuarter]);

  // Available funding stream choices for the Add/Edit Shift Modal dropdown
  const availableFundingStreamOptions = useMemo(() => {
    const optionsMap = new Map<string, string>();
    optionsMap.set('ON,HC', 'ON + HC — Ongoing Funds + Home Care Account (Linked)');
    Object.entries(STANDARD_FUNDING_STREAM_LABELS).forEach(([code, label]) => {
      optionsMap.set(code, label);
    });
    if (homeCareQuarterlySummary?.additionalStreamsSummary) {
      homeCareQuarterlySummary.additionalStreamsSummary.forEach(s => {
        if (!optionsMap.has(s.code)) {
          optionsMap.set(s.code, `${s.code} — ${s.name}`);
        }
      });
    }
    return Array.from(optionsMap.entries()).map(([code, label]) => ({ code, label }));
  }, [homeCareQuarterlySummary]);

  // Modal live cost projection over selected dates / active quarter
  const modalShiftProjection = useMemo(() => {
    const activeFrequency = scheduleType === 'ONE_OFF' ? 'One-Off' : shiftFrequency;
    const targetDays = scheduleType === 'ONE_OFF'
      ? (shiftOneOffDate ? [new Date(`${shiftOneOffDate}T12:00:00`).getDay()] : [daysOfWeek[0] ?? 1])
      : (daysOfWeek.length > 0 ? daysOfWeek : [1]);

    // Determine projection date window using the active template's effective start date (including prior cleared dates)
    const projStartStr = scheduleType === 'ONE_OFF'
      ? (shiftOneOffDate || resolvedEffectiveStartDateStr || todayStr)
      : (shiftStartDate || resolvedEffectiveStartDateStr);
    const projEndStr = scheduleType === 'ONE_OFF'
      ? (shiftOneOffDate || resolvedEffectiveStartDateStr || todayStr)
      : scheduleType === 'FIXED' && shiftEndDate
      ? shiftEndDate
      : (homeCareQuarterlySummary?.templateEffectiveEndStr || activeQuarter.endDateStr);

    let perShiftBase = 0;
    let perShiftDrawdown = 0;
    let totalOccurrences = 0;
    let totalProjectedBase = 0;
    let totalProjectedDrawdown = 0;
    const byStreamProjected: Record<string, number> = {};

    targetDays.forEach((dayIdx, dIdx) => {
      let dayBase = 0;
      let dayDrawdown = 0;

      servicesData.forEach(s => {
        if (!s.serviceId) return;
        const sDetails = getServiceDetails(s.serviceId, dayIdx, startTime);
        const effectiveQty =
          s.qtyOverride !== undefined && s.qtyOverride !== null && s.qtyOverride !== ''
            ? Number(s.qtyOverride)
            : sDetails.unit === 'Hour'
            ? shiftHours
            : 1;
        const isManuallyOverridden =
          s.rateOverride !== undefined &&
          s.rateOverride !== null &&
          s.rateOverride !== '' &&
          Number(s.rateOverride) !== getServiceDetails(s.serviceId, daysOfWeek[0] ?? 1, startTime).rate;
        const effectiveRate = isManuallyOverridden
          ? Number(s.rateOverride)
          : s.rateOverride !== undefined && s.rateOverride !== null && s.rateOverride !== '' && dIdx === 0
          ? Number(s.rateOverride)
          : sDetails.rate;

        const effectiveStreamStr = resolveShiftServiceFundingStream(s.fundingStream, sDetails.fundingStream);
        const streamCode = getPrimaryFundingStreamCode(effectiveStreamStr);
        const srvBase = effectiveRate * effectiveQty;
        const srvDrawdown = applyShiftDrawdownFees(srvBase, effectiveStreamStr);
        dayBase += srvBase;
        dayDrawdown += srvDrawdown;

        const occ = countShiftOccurrencesInRange(
          {
            day_of_week: dayIdx,
            schedule_type: scheduleType,
            start_date: shiftStartDate || projStartStr,
            end_date: shiftEndDate || null,
            one_off_date: shiftOneOffDate || null
          },
          projStartStr,
          projEndStr,
          activeFrequency
        );
        byStreamProjected[streamCode] = (byStreamProjected[streamCode] || 0) + (isClientHomeCare ? srvDrawdown : srvBase) * occ;
      });

      if (dIdx === 0) {
        perShiftBase = dayBase;
        perShiftDrawdown = dayDrawdown;
      }

      const dayOccurrences = countShiftOccurrencesInRange(
        {
          day_of_week: dayIdx,
          schedule_type: scheduleType,
          start_date: shiftStartDate || projStartStr,
          end_date: shiftEndDate || null,
          one_off_date: shiftOneOffDate || null
        },
        projStartStr,
        projEndStr,
        activeFrequency
      );
      totalOccurrences += dayOccurrences;
      totalProjectedBase += dayBase * dayOccurrences;
      totalProjectedDrawdown += dayDrawdown * dayOccurrences;
    });

    return {
      projStartStr,
      projEndStr,
      perShiftBase: round2(perShiftBase),
      perShiftDrawdown: round2(perShiftDrawdown),
      totalOccurrences,
      totalProjectedBase: round2(totalProjectedBase),
      totalProjectedDrawdown: round2(totalProjectedDrawdown),
      byStreamProjected
    };
  }, [
    shiftFrequency,
    scheduleType,
    shiftStartDate,
    shiftEndDate,
    shiftOneOffDate,
    daysOfWeek,
    todayStr,
    resolvedEffectiveStartDateStr,
    homeCareQuarterlySummary,
    activeQuarter,
    servicesData,
    startTime,
    shiftHours,
    isClientHomeCare,
    careCoordPercent,
    serviceLoadingPercent,
    servicesList
  ]);

  // Helper to compute all intra-template shift clashes for a list of template shift cards strictly within [baseStartStr, baseEndStr]
  const computeTemplateClashesForList = (
    shiftList: any[],
    baseStartStr: string,
    baseEndStr: string
  ) => {
    const byShiftId: Record<
      number,
      Array<{
        otherShift: any;
        overlappingDates: string[];
      }>
    > = {};
    const pairs: Array<{
      shiftA: any;
      shiftB: any;
      dayOfWeek: number;
      overlappingDates: string[];
    }> = [];

    // Never flag past dates (< todayStr) as template shift clashes
    const effectiveBaseStart =
      todayStr && baseStartStr < todayStr ? todayStr : baseStartStr;

    if (!effectiveBaseStart || !baseEndStr || effectiveBaseStart > baseEndStr) {
      return { byShiftId, pairs };
    }

    const activeWindowShifts = shiftList.filter(t => {
      if (isNonClashingBillingCard(t)) return false;
      const sType: ScheduleType = (t.schedule_type as ScheduleType) || 'ONGOING';
      if (sType === 'ONE_OFF' && t.one_off_date) {
        const oneOffYmd = String(t.one_off_date).split('T')[0];
        if (oneOffYmd < effectiveBaseStart || oneOffYmd > baseEndStr) return false;
      } else if (sType === 'FIXED') {
        const rawStart = t.start_date ? String(t.start_date).split('T')[0] : '';
        const rawEnd = t.end_date ? String(t.end_date).split('T')[0] : '';
        if (rawEnd && rawEnd < effectiveBaseStart) return false;
        if (rawStart && rawStart > baseEndStr) return false;
      } else if (sType === 'ONGOING') {
        const rawStart = t.start_date ? String(t.start_date).split('T')[0] : '';
        if (rawStart && rawStart > baseEndStr) return false;
      }
      return true;
    });

    for (let i = 0; i < activeWindowShifts.length; i++) {
      for (let j = i + 1; j < activeWindowShifts.length; j++) {
        const sA = activeWindowShifts[i];
        const sB = activeWindowShifts[j];
        const overlappingDates = getOverlappingDatesBetweenTemplateShifts(
          sA,
          sB,
          effectiveBaseStart,
          baseEndStr
        );
        if (overlappingDates.length > 0) {
          if (!byShiftId[sA.id]) byShiftId[sA.id] = [];
          if (!byShiftId[sB.id]) byShiftId[sB.id] = [];
          byShiftId[sA.id].push({ otherShift: sB, overlappingDates });
          byShiftId[sB.id].push({ otherShift: sA, overlappingDates });
          pairs.push({
            shiftA: sA,
            shiftB: sB,
            dayOfWeek: Number(sA.day_of_week),
            overlappingDates
          });
        }
      }
    }

    return { byShiftId, pairs };
  };

  // Live clash check for the currently viewed / active template board
  const currentTemplateClashes = useMemo(() => {
    const qStart = resolvedEffectiveStartDateStr;
    const qEnd =
      homeCareQuarterlySummary?.templateEffectiveEndStr ||
      activeQuarter.endDateStr;
    return computeTemplateClashesForList(currentTemplateList, qStart, qEnd);
  }, [
    currentTemplateList,
    resolvedEffectiveStartDateStr,
    homeCareQuarterlySummary,
    activeQuarter.endDateStr,
    todayStr
  ]);

  // Live clash check scoped specifically to the Run Builder modal's selected build window [generateStartDate, generateEndDate]
  const runBuilderTemplateClashes = useMemo(() => {
    const bStart = generateStartDate || resolvedEffectiveStartDateStr;
    const bEnd =
      generateEndDate ||
      homeCareQuarterlySummary?.templateEffectiveEndStr ||
      activeQuarter.endDateStr;
    if (!bStart || !bEnd || bStart > bEnd) {
      return { byShiftId: {}, pairs: [] };
    }
    return computeTemplateClashesForList(currentTemplateList, bStart, bEnd);
  }, [
    currentTemplateList,
    generateStartDate,
    generateEndDate,
    resolvedEffectiveStartDateStr,
    homeCareQuarterlySummary,
    activeQuarter.endDateStr,
    todayStr
  ]);

  // Live clash check inside the + Add Shift / Edit Shift modal
  const modalTemplateClashes = useMemo(() => {
    if (!showAddTemplateModal || !startTime || !endTime) return [];
    const targetDays =
      scheduleType === 'ONE_OFF' && shiftOneOffDate
        ? [new Date(`${shiftOneOffDate}T12:00:00`).getDay()]
        : daysOfWeek;
    if (!targetDays || targetDays.length === 0) return [];

    const qStart = resolvedEffectiveStartDateStr;
    const qEnd =
      homeCareQuarterlySummary?.templateEffectiveEndStr ||
      activeQuarter.endDateStr;

    const rawModalStart =
      scheduleType === 'ONE_OFF' && shiftOneOffDate
        ? shiftOneOffDate
        : scheduleType !== 'ONE_OFF' && shiftStartDate
        ? shiftStartDate
        : qStart;

    // Never evaluate clashes on past dates (< todayStr)
    const modalEvalStart =
      todayStr && rawModalStart < todayStr ? todayStr : rawModalStart;

    let modalEvalEnd =
      scheduleType === 'ONE_OFF' && shiftOneOffDate
        ? shiftOneOffDate
        : scheduleType === 'FIXED' && shiftEndDate
        ? shiftEndDate
        : qEnd;

    // If an ONGOING shift starts after the currently viewed quarter's end date, still evaluate a 90-day window from its start date
    if (scheduleType === 'ONGOING' && modalEvalStart && modalEvalEnd && modalEvalStart > modalEvalEnd) {
      const [sy, sm, sd] = modalEvalStart.split('-').map(Number);
      const futureEndD = new Date(sy, sm - 1, sd + 90, 12, 0, 0);
      modalEvalEnd = `${futureEndD.getFullYear()}-${String(futureEndD.getMonth() + 1).padStart(2, '0')}-${String(futureEndD.getDate()).padStart(2, '0')}`;
    }

    if (!modalEvalStart || !modalEvalEnd || modalEvalStart > modalEvalEnd) {
      return [];
    }

    const clashes: Array<{
      dayOfWeek: number;
      existingShift: any;
      overlappingDates: string[];
    }> = [];

    for (const dayIdx of targetDays) {
      if (isNaN(dayIdx)) continue;
      const candidateShift = {
        day_of_week: dayIdx,
        start_time: startTime,
        end_time: endTime,
        schedule_type: scheduleType,
        frequency: scheduleType === 'ONE_OFF' ? 'One-Off' : shiftFrequency,
        start_date: scheduleType !== 'ONE_OFF' ? (shiftStartDate || qStart) : null,
        end_date: scheduleType === 'FIXED' ? (shiftEndDate || qEnd) : null,
        one_off_date: scheduleType === 'ONE_OFF' ? (shiftOneOffDate || null) : null
      };

      const existingSameDayShifts = currentTemplateList.filter(
        t =>
          !isNonClashingBillingCard(t) &&
          Number(t.day_of_week) === Number(dayIdx) &&
          (!editingTemplateId || Number(t.id) !== Number(editingTemplateId))
      );

      for (const existing of existingSameDayShifts) {
        const overlappingDates = getOverlappingDatesBetweenTemplateShifts(
          candidateShift,
          existing,
          modalEvalStart,
          modalEvalEnd
        );
        if (overlappingDates.length > 0) {
          clashes.push({
            dayOfWeek: dayIdx,
            existingShift: existing,
            overlappingDates
          });
        }
      }
    }

    return clashes;
  }, [
    showAddTemplateModal,
    startTime,
    endTime,
    scheduleType,
    shiftFrequency,
    shiftStartDate,
    shiftEndDate,
    shiftOneOffDate,
    daysOfWeek,
    currentTemplateList,
    editingTemplateId,
    resolvedEffectiveStartDateStr,
    homeCareQuarterlySummary,
    viewedTemplateObj,
    activeQuarter.endDateStr,
    todayStr
  ]);

  const handleAddServiceEntry = () => {
    setServicesData(prev => [...prev, { serviceId: '', fundingStream: 'ON' }]);
  };

  const handleRemoveServiceEntry = (index: number) => {
    setServicesData(prev => prev.filter((_, i) => i !== index));
  };

  const calcTemplateDurationHours = (sTime: string, eTime: string): number | null => {
    if (!sTime || !eTime) return null;
    const start = new Date(`1970-01-01T${sTime}:00`);
    const end = new Date(`1970-01-01T${eTime}:00`);
    if (isNaN(start.getTime()) || isNaN(end.getTime()) || end <= start) return null;
    const diffHrs = (end.getTime() - start.getTime()) / (1000 * 60 * 60);
    return diffHrs % 1 === 0 ? diffHrs : Number(diffHrs.toFixed(2));
  };

  const isMainTemplateHourlyService = (serviceId: string, dayNum: number, timeStr: string): boolean => {
    if (!serviceId) return false;
    const details = getServiceDetails(serviceId, dayNum, timeStr);
    if (details.unit !== 'Hour') return false;
    const lowerName = (details.name || '').toLowerCase();
    const isProviderTravel = lowerName.includes('provider travel');
    const isABT =
      lowerName.includes('activity based transport') ||
      lowerName.includes('activity-based transport');
    return !isProviderTravel && !isABT;
  };

  const handleServiceChange = (index: number, newServiceId: string) => {
    setServicesData(prev => {
      const copy = [...prev];
      if (!newServiceId) {
        copy[index] = { ...copy[index], serviceId: '', rateOverride: '', qtyOverride: '', fundingStream: 'ON' };
        return copy;
      }
      const day = daysOfWeek[0] ?? 1;
      const sDetails = getServiceDetails(newServiceId, day, startTime);
      const effectiveRate = sDetails.rate > 0 ? sDetails.rate.toFixed(2) : '';
      const isMainHourly = isMainTemplateHourlyService(newServiceId, day, startTime);
      const roundedShiftHrs = shiftHours % 1 === 0 ? shiftHours : Number(shiftHours.toFixed(2));
      const defaultQty = isMainHourly ? roundedShiftHrs : 1;
      copy[index] = {
        ...copy[index],
        serviceId: newServiceId,
        rateOverride: effectiveRate,
        qtyOverride: defaultQty,
        fundingStream: sDetails.fundingStream || 'ON'
      };
      return copy;
    });
  };

  const handleStartTimeChange = (newStartTime: string) => {
    setStartTime(newStartTime);
    const day = daysOfWeek[0] ?? 1;
    const nextDuration = calcTemplateDurationHours(newStartTime, endTime);
    setServicesData(prev => prev.map(s => {
      if (!s.serviceId) return s;
      const oldDetails = getServiceDetails(s.serviceId, day, startTime);
      const newDetails = getServiceDetails(s.serviceId, day, newStartTime);
      const updated = { ...s };
      if (!s.rateOverride || Number(s.rateOverride) === oldDetails.rate) {
        updated.rateOverride = newDetails.rate > 0 ? newDetails.rate.toFixed(2) : '';
      }
      if (nextDuration !== null && isMainTemplateHourlyService(s.serviceId, day, newStartTime)) {
        updated.qtyOverride = nextDuration;
      }
      return updated;
    }));
  };

  const handleEndTimeChange = (newEndTime: string) => {
    setEndTime(newEndTime);
    const day = daysOfWeek[0] ?? 1;
    const nextDuration = calcTemplateDurationHours(startTime, newEndTime);
    if (nextDuration !== null) {
      setServicesData(prev => prev.map(s => {
        if (!s.serviceId) return s;
        if (isMainTemplateHourlyService(s.serviceId, day, startTime)) {
          return { ...s, qtyOverride: nextDuration };
        }
        return s;
      }));
    }
  };

  const handleDayToggle = (idx: number) => {
    if (scheduleType === 'ONE_OFF') return; // Day of week is auto-determined by one_off_date
    let newDays: number[];
    if (daysOfWeek.includes(idx)) {
      newDays = daysOfWeek.filter(d => d !== idx);
    } else {
      newDays = [...daysOfWeek, idx];
    }
    const oldDay = daysOfWeek[0] ?? 1;
    const targetDay = newDays.length > 0 ? newDays[0] : 1;
    setDaysOfWeek(newDays);

    if (oldDay !== targetDay) {
      setServicesData(prev => prev.map(s => {
        if (!s.serviceId) return s;
        const oldDetails = getServiceDetails(s.serviceId, oldDay, startTime);
        const newDetails = getServiceDetails(s.serviceId, targetDay, startTime);
        if (!s.rateOverride || Number(s.rateOverride) === oldDetails.rate) {
          return { ...s, rateOverride: newDetails.rate > 0 ? newDetails.rate.toFixed(2) : '' };
        }
        return s;
      }));
    }
  };

  const handleSelectDayPreset = (presetDays: number[]) => {
    if (scheduleType === 'ONE_OFF') return;
    const oldDay = daysOfWeek[0] ?? 1;
    const targetDay = presetDays.length > 0 ? presetDays[0] : 1;
    setDaysOfWeek(presetDays);

    if (oldDay !== targetDay) {
      setServicesData(prev => prev.map(s => {
        if (!s.serviceId) return s;
        const oldDetails = getServiceDetails(s.serviceId, oldDay, startTime);
        const newDetails = getServiceDetails(s.serviceId, targetDay, startTime);
        if (!s.rateOverride || Number(s.rateOverride) === oldDetails.rate) {
          return { ...s, rateOverride: newDetails.rate > 0 ? newDetails.rate.toFixed(2) : '' };
        }
        return s;
      }));
    }
  };

  const handleOneOffDateChange = (dateVal: string) => {
    setShiftOneOffDate(dateVal);
    if (dateVal) {
      const [y, m, d] = dateVal.split('-').map(Number);
      const parsed = new Date(y, m - 1, d, 12, 0, 0);
      if (!isNaN(parsed.getTime())) {
        const newDay = parsed.getDay();
        const oldDay = daysOfWeek[0] ?? 1;
        setDaysOfWeek([newDay]);
        if (oldDay !== newDay) {
          setServicesData(prev => prev.map(s => {
            if (!s.serviceId) return s;
            const oldDetails = getServiceDetails(s.serviceId, oldDay, startTime);
            const newDetails = getServiceDetails(s.serviceId, newDay, startTime);
            if (!s.rateOverride || Number(s.rateOverride) === oldDetails.rate) {
              return { ...s, rateOverride: newDetails.rate > 0 ? newDetails.rate.toFixed(2) : '' };
            }
            return s;
          }));
        }
      }
    }
  };

  const updateServiceEntry = (index: number, field: keyof ServiceFormEntry, value: string) => {
    setServicesData(prev => {
      const copy = [...prev];
      copy[index] = { ...copy[index], [field]: value };
      return copy;
    });
  };

  const handleAddTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;

    if (!staffId) {
      alert('Please select a Pref. Staff member.');
      return;
    }

    if (scheduleType === 'ONE_OFF' && !shiftOneOffDate) {
      alert('Please select the date for this One-Off shift.');
      return;
    }

    if (scheduleType === 'FIXED' && (!shiftStartDate || !shiftEndDate)) {
      alert('Please select both a Start Date and End Date for a Fixed range shift.');
      return;
    }

    if (scheduleType === 'FIXED' && shiftStartDate > shiftEndDate) {
      alert('Shift Start Date cannot be after End Date.');
      return;
    }

    if (daysOfWeek.length === 0) {
      alert('Please select at least one day of the week.');
      return;
    }

    if (servicesData.length === 0) {
      alert('Please add at least one service.');
      return;
    }

    const start = new Date(`2000-01-01T${startTime}`);
    const end = new Date(`2000-01-01T${endTime}`);
    if (start >= end) {
      alert('Start time must be before end time.');
      return;
    }

    for (const s of servicesData) {
      if (!s.serviceId) {
        alert('Please select a service for all entries.');
        return;
      }
    }

    if (modalTemplateClashes.length > 0) {
      const firstClash = modalTemplateClashes[0];
      const dayLabel = DAYS_OF_WEEK[firstClash.dayOfWeek] || 'Selected day';
      const sampleDates = firstClash.overlappingDates.slice(0, 3).map(formatDisplayDate).join(', ');
      alert(
        `Template Shift Conflict: This ${startTime}–${endTime} shift clashes with an existing ${dayLabel} ${firstClash.existingShift.start_time}–${firstClash.existingShift.end_time} shift on ${sampleDates}${firstClash.overlappingDates.length > 3 ? ` (+${firstClash.overlappingDates.length - 3} more dates)` : ''}. Please adjust the time or dates before saving.`
      );
      return;
    }

    if (editingTemplateId) {
      const editedShiftObj = currentTemplateList.find(t => Number(t.id) === Number(editingTemplateId));
      const targetDay = scheduleType === 'ONE_OFF' && shiftOneOffDate
        ? new Date(`${shiftOneOffDate}T12:00:00`).getDay()
        : (editedShiftObj && daysOfWeek.includes(Number(editedShiftObj.day_of_week))
            ? Number(editedShiftObj.day_of_week)
            : (daysOfWeek[0] ?? 1));

      const buildServicesForDay = (dayNum: number) =>
        servicesData.map(s => {
          const sDetails = getServiceDetails(s.serviceId, dayNum, startTime);
          const primaryDayDetails = getServiceDetails(s.serviceId, targetDay, startTime);
          const isManuallyOverridden =
            s.rateOverride !== undefined &&
            s.rateOverride !== null &&
            s.rateOverride !== '' &&
            (dayNum === targetDay || Number(s.rateOverride) !== primaryDayDetails.rate);
          const effectiveRate = isManuallyOverridden ? Number(s.rateOverride) : sDetails.rate;
          const effectiveQty =
            s.qtyOverride !== undefined && s.qtyOverride !== null && s.qtyOverride !== ''
              ? Number(s.qtyOverride)
              : sDetails.unit === 'Hour'
              ? shiftHours
              : 1;
          return {
            serviceId: s.serviceId,
            rateOverride: effectiveRate > 0 ? Number(effectiveRate.toFixed(2)) : (sDetails.rate > 0 ? Number(sDetails.rate.toFixed(2)) : 0),
            qtyOverride: effectiveQty,
            fundingStream: String(s.fundingStream || sDetails.fundingStream || 'ON').toUpperCase()
          };
        });

      const finalServicesData = buildServicesForDay(targetDay);
      const extraDaysPayload =
        scheduleType === 'ONE_OFF'
          ? []
          : daysOfWeek
              .filter(d => Number(d) !== Number(targetDay))
              .map(d => ({
                dayOfWeek: d,
                servicesData: buildServicesForDay(d)
              }));

      try {
        const res = await fetch(`/api/client-roster-templates/${editingTemplateId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({
            dayOfWeek: targetDay,
            startTime,
            endTime,
            staffId: parseInt(staffId),
            servicesData: finalServicesData,
            scheduleType,
            frequency: scheduleType === 'ONE_OFF' ? 'One-Off' : shiftFrequency,
            startDate: scheduleType !== 'ONE_OFF' ? (shiftStartDate || resolvedEffectiveStartDateStr || null) : null,
            endDate: scheduleType === 'FIXED' ? (shiftEndDate || null) : null,
            oneOffDate: scheduleType === 'ONE_OFF' ? (shiftOneOffDate || null) : null,
            additionalDays: extraDaysPayload
          })
        });
        if (res.ok) {
          fetchData();
          if (scheduleType === 'ONE_OFF') {
            window.dispatchEvent(new CustomEvent('offline-sync-completed'));
          }
          setShowAddTemplateModal(false);
          setEditingTemplateId(null);
        } else {
          const errData = await res.json().catch(() => ({}));
          alert(errData.error || 'Failed to update template shift.');
        }
      } catch (e) {
        console.error(e);
        alert('Error occurred.');
      }
    } else {
      try {
        const targetDays = scheduleType === 'ONE_OFF' && shiftOneOffDate
          ? [new Date(`${shiftOneOffDate}T12:00:00`).getDay()]
          : daysOfWeek;

        for (const day of targetDays) {
          const dayServicesData = servicesData.map(s => {
            const sDetails = getServiceDetails(s.serviceId, day, startTime);
            const isManuallyOverridden =
              s.rateOverride !== undefined &&
              s.rateOverride !== null &&
              s.rateOverride !== '' &&
              Number(s.rateOverride) !== getServiceDetails(s.serviceId, targetDays[0] ?? 1, startTime).rate;
            const effectiveRate = isManuallyOverridden ? Number(s.rateOverride) : sDetails.rate;
            const effectiveQty =
              s.qtyOverride !== undefined && s.qtyOverride !== null && s.qtyOverride !== ''
                ? Number(s.qtyOverride)
                : sDetails.unit === 'Hour'
                ? shiftHours
                : 1;
            return {
              serviceId: s.serviceId,
              rateOverride: effectiveRate > 0 ? Number(effectiveRate.toFixed(2)) : (sDetails.rate > 0 ? Number(sDetails.rate.toFixed(2)) : 0),
              qtyOverride: effectiveQty,
              fundingStream: String(s.fundingStream || sDetails.fundingStream || 'ON').toUpperCase()
            };
          });

          await fetch(`/api/clients/${clientId}/roster-templates`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
            body: JSON.stringify({
              dayOfWeek: day,
              startTime,
              endTime,
              staffId: parseInt(staffId),
              servicesData: dayServicesData,
              templateName: activeTemplateName,
              scheduleType,
              frequency: scheduleType === 'ONE_OFF' ? 'One-Off' : shiftFrequency,
              startDate: scheduleType !== 'ONE_OFF' ? (shiftStartDate || resolvedEffectiveStartDateStr || null) : null,
              endDate: scheduleType === 'FIXED' ? (shiftEndDate || null) : null,
              oneOffDate: scheduleType === 'ONE_OFF' ? (shiftOneOffDate || null) : null
            })
          });
        }
        fetchData();
        if (scheduleType === 'ONE_OFF') {
          window.dispatchEvent(new CustomEvent('offline-sync-completed'));
        }
        setShowAddTemplateModal(false);
      } catch (e) {
        console.error(e);
        alert('Error occurred.');
      }
    }
  };

  const handleDeleteTemplate = async (id: number) => {
    try {
      const res = await fetch(`/api/client-roster-templates/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        fetchData();
        window.dispatchEvent(new CustomEvent('offline-sync-completed'));
      } else {
        const errData = await res.json().catch(() => ({}));
        if (errData.error) alert(errData.error);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handleClearTemplate = () => {
    setShowClearTemplateModal(true);
  };

  const handleConfirmClearTemplate = async () => {
    const targetName = viewedTemplateObj?.template_name || activeTemplateName || 'Default Template';
    setClearingTemplate(true);
    try {
      const res = await fetch(
        `/api/clients/${clientId}/roster-templates/clear?templateName=${encodeURIComponent(targetName)}`,
        {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` }
        }
      );
      if (res.ok) {
        setShowClearTemplateModal(false);
        await fetchData();
        setDaysOfWeek([]);
        setStartTime('09:00');
        setEndTime('17:00');
        setStaffId('');
        setServicesData([{ serviceId: '', fundingStream: 'ON' }]);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setClearingTemplate(false);
    }
  };

  // Open the "+ New Template" modal with auto-detected fresh-slate start date
  // (Day after latest COMPLETED / IN_PROGRESS / CANCELLED shift in the quarter, or Quarter Start Date if none exist)
  const handleOpenNewTemplateModal = () => {
    const nextIdx = visualTemplatesList.length + 1;
    setNewTemplateNameInput(`Template ${nextIdx}`);
    setNewTemplateEffectiveDate(calculatedFreshSlateStartDateStr);
    setNewTemplateCopyCards(true);
    setShowNewTemplateModal(true);
  };

  // Execute "+ New Template": revert uncompleted calendar shifts, archive previous template, create & switch to new active template
  const handleCreateNewTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !clientId) return;
    setCreatingNewTemplate(true);
    try {
      const res = await fetch(`/api/clients/${clientId}/roster-templates/new-template`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          newTemplateName: newTemplateNameInput.trim() || `Template ${visualTemplatesList.length + 1}`,
          sourceTemplateName: viewedTemplateObj?.template_name || activeTemplateName,
          effectiveStartDate: newTemplateEffectiveDate || calculatedFreshSlateStartDateStr,
          previousStartDate:
            viewedTemplateObj?.effective_start_date ||
            homeCareQuarterlySummary?.actualStartDateStr ||
            activeQuarter.startDateStr,
          quarterStartDate: homeCareQuarterlySummary?.actualStartDateStr || activeQuarter.startDateStr,
          quarterEndDate: activeQuarter.endDateStr,
          copyCurrentShifts: newTemplateCopyCards,
          revertUncompletedShifts: true
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setShowNewTemplateModal(false);
        setActiveTemplateName(data.newTemplateName);
        await fetchData();
        window.dispatchEvent(new CustomEvent('offline-sync-completed'));
      } else {
        alert(data.error || 'Failed to create new template.');
      }
    } catch (err) {
      console.error(err);
      alert('Error creating new template.');
    } finally {
      setCreatingNewTemplate(false);
    }
  };

  // Execute "Revert Build" (Safety measure: Clear all shifts for the client that are NOT COMPLETED, IN_PROGRESS, or CANCELLED)
  const handleConfirmRevertBuild = async () => {
    if (!token || !clientId) return;
    setRevertingBuild(true);
    try {
      const res = await fetch(`/api/clients/${clientId}/roster-templates/revert-build`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          quarterStartDate: homeCareQuarterlySummary?.actualStartDateStr || activeQuarter.startDateStr,
          quarterEndDate: activeQuarter.endDateStr
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setShowRevertBuildModal(false);
        await fetchData();
        window.dispatchEvent(new CustomEvent('offline-sync-completed'));
      } else {
        alert(data.error || 'Failed to clear uncompleted roster shifts.');
      }
    } catch (err) {
      console.error('Error clearing uncompleted roster shifts:', err);
      alert('Error clearing uncompleted roster shifts.');
    } finally {
      setRevertingBuild(false);
    }
  };

  // Update the viewed template's effective start date directly from the header date picker
  const handleUpdateTemplateEffectiveDate = async (newDateStr: string) => {
    if (!token || !clientId || !viewedTemplateObj) return;
    setUpdatingEffectiveDate(true);
    try {
      const res = await fetch(`/api/clients/${clientId}/template-settings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          templateName: viewedTemplateObj.template_name,
          frequency: viewedTemplateObj.frequency || 'Weekly',
          effectiveStartDate: newDateStr || null,
          effectiveEndDate: viewedTemplateObj.effective_end_date || null
        })
      });
      if (res.ok) {
        await fetchData();
      }
    } catch (err) {
      console.error('Failed to update template effective date:', err);
    } finally {
      setUpdatingEffectiveDate(false);
    }
  };

  // Activate a historical template as the live active template
  const handleActivateVisualTemplate = async (templateName: string) => {
    if (!token || !clientId) return;
    try {
      const res = await fetch(`/api/clients/${clientId}/roster-templates/activate`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ templateName })
      });
      if (res.ok) {
        setShowTemplateHistoryMenu(false);
        await fetchData();
        setActiveTemplateName(templateName);
        window.dispatchEvent(new CustomEvent('offline-sync-completed'));
      }
    } catch (err) {
      console.error('Failed to activate template:', err);
    }
  };

  // Delete a specific visual template from template history
  const handleDeleteVisualTemplate = async (templateName: string) => {
    if (!token || !clientId) return;
    if (visualTemplatesList.length <= 1) {
      handleClearTemplate();
      return;
    }
    if (!confirm(`Delete template "${templateName}" and return to the previous template?`)) return;
    try {
      const res = await fetch(
        `/api/clients/${clientId}/roster-templates/template?templateName=${encodeURIComponent(templateName)}`,
        {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` }
        }
      );
      if (res.ok) {
        const data = await res.json().catch(() => ({}));
        const remaining = visualTemplatesList.filter(t => t.template_name !== templateName);
        const fallbackActive =
          data?.activeTemplateName ||
          (remaining.length > 0 ? remaining[remaining.length - 1].template_name : 'Default Template');
        setShowTemplateHistoryMenu(false);
        await fetchData();
        setActiveTemplateName(fallbackActive);
        window.dispatchEvent(new CustomEvent('offline-sync-completed'));
      }
    } catch (err) {
      console.error('Failed to delete visual template:', err);
    }
  };

  const handleStepTemplate = (direction: 'prev' | 'next') => {
    if (visualTemplatesList.length <= 1) return;
    const nextIndex =
      direction === 'prev'
        ? Math.max(0, viewedTemplateIndex - 1)
        : Math.min(visualTemplatesList.length - 1, viewedTemplateIndex + 1);
    const target = visualTemplatesList[nextIndex];
    if (target) {
      setActiveTemplateName(target.template_name);
    }
  };

  const handleEditTemplate = (t: any) => {
    setEditingTemplateId(t.id);
    setDaysOfWeek([t.day_of_week]);
    setStartTime(t.start_time);
    setEndTime(t.end_time);
    setStaffId(t.staff_id != null ? String(t.staff_id) : '');
    const sType: ScheduleType = (t.schedule_type as ScheduleType) || 'ONGOING';
    setScheduleType(sType);
    const resolvedFreq = getShiftFrequency(t);
    setShiftFrequency(resolvedFreq === 'One-Off' ? 'Weekly' : resolvedFreq);
    const rawShiftStart = t.start_date ? String(t.start_date).split('T')[0] : '';
    const effectiveEditStart =
      sType === 'ONGOING'
        ? (rawShiftStart && rawShiftStart > resolvedEffectiveStartDateStr ? rawShiftStart : resolvedEffectiveStartDateStr)
        : (rawShiftStart || resolvedEffectiveStartDateStr);
    setShiftStartDate(effectiveEditStart);
    setShiftEndDate(t.end_date || activeQuarter.endDateStr);
    setShiftOneOffDate(t.one_off_date || todayStr);

    if (t.servicesData && t.servicesData.length > 0) {
      setServicesData(
        t.servicesData.map((sd: any) => {
          const sDetails = getServiceDetails(String(sd.serviceId), t.day_of_week, t.start_time);
          return {
            ...sd,
            fundingStream: resolveShiftServiceFundingStream(sd.fundingStream, sDetails.fundingStream)
          };
        })
      );
    } else if (t.service_id) {
      const sDetails = getServiceDetails(String(t.service_id), t.day_of_week, t.start_time);
      setServicesData([{ serviceId: String(t.service_id), fundingStream: sDetails.fundingStream || 'ON,HC' }]);
    } else {
      setServicesData([{ serviceId: '', fundingStream: 'ON,HC' }]);
    }
    setShowAddTemplateModal(true);
  };

  const handleDuplicateTemplate = (t: any) => {
    setEditingTemplateId(null);
    setDaysOfWeek([t.day_of_week]);
    setStartTime(t.start_time);
    setEndTime(t.end_time);
    setStaffId(t.staff_id != null ? String(t.staff_id) : '');
    const sType: ScheduleType = (t.schedule_type as ScheduleType) || 'ONGOING';
    setScheduleType(sType);
    const resolvedFreq = getShiftFrequency(t);
    setShiftFrequency(resolvedFreq === 'One-Off' ? 'Weekly' : resolvedFreq);
    const rawShiftStart = t.start_date ? String(t.start_date).split('T')[0] : '';
    const effectiveEditStart =
      sType === 'ONGOING'
        ? (rawShiftStart && rawShiftStart > resolvedEffectiveStartDateStr ? rawShiftStart : resolvedEffectiveStartDateStr)
        : (rawShiftStart || resolvedEffectiveStartDateStr);
    setShiftStartDate(effectiveEditStart);
    setShiftEndDate(t.end_date || activeQuarter.endDateStr);
    setShiftOneOffDate(t.one_off_date || todayStr);

    if (t.servicesData && t.servicesData.length > 0) {
      setServicesData(
        t.servicesData.map((sd: any) => {
          const sDetails = getServiceDetails(String(sd.serviceId), t.day_of_week, t.start_time);
          return {
            ...sd,
            fundingStream: resolveShiftServiceFundingStream(sd.fundingStream, sDetails.fundingStream)
          };
        })
      );
    } else if (t.service_id) {
      const sDetails = getServiceDetails(String(t.service_id), t.day_of_week, t.start_time);
      setServicesData([{ serviceId: String(t.service_id), fundingStream: sDetails.fundingStream || 'ON,HC' }]);
    } else {
      setServicesData([{ serviceId: '', fundingStream: 'ON,HC' }]);
    }
    setShowAddTemplateModal(true);
  };

  const openQuickAddWithRange = (dayIdx: number, startTotalMins: number, endTotalMins: number) => {
    const clampedStart = Math.max(0, Math.min(23 * 60 + 45, startTotalMins));
    const clampedEnd = Math.max(clampedStart + 15, Math.min(23 * 60 + 59, endTotalMins));
    const sH = String(Math.floor(clampedStart / 60)).padStart(2, '0');
    const sM = String(clampedStart % 60).padStart(2, '0');
    const eH = String(Math.floor(clampedEnd / 60)).padStart(2, '0');
    const eM = String(clampedEnd % 60).padStart(2, '0');

    setEditingTemplateId(null);
    setDaysOfWeek([dayIdx]);
    setStartTime(`${sH}:${sM}`);
    setEndTime(`${eH}:${eM}`);
    setStaffId('');
    setScheduleType('ONGOING');
    setShiftFrequency('Weekly');
    setShiftStartDate(resolvedEffectiveStartDateStr);
    setShiftEndDate(activeQuarter.endDateStr);
    setShiftOneOffDate(todayStr);
    setServicesData([{ serviceId: '', fundingStream: 'ON,HC' }]);
    setShowAddTemplateModal(true);
  };

  const openQuickAddWithRangeRef = useRef(openQuickAddWithRange);
  openQuickAddWithRangeRef.current = openQuickAddWithRange;

  const handleQuickAddForDay = (dayIdx: number, slotHour?: number, slotMinute: number = 0) => {
    if (slotHour !== undefined && !isNaN(slotHour)) {
      const startTotalMins = Math.max(0, Math.min(23 * 60 + 30, slotHour * 60 + slotMinute));
      openQuickAddWithRange(dayIdx, startTotalMins, startTotalMins + 60);
    } else {
      openQuickAddWithRange(dayIdx, 9 * 60, 10 * 60);
    }
  };

  const CALENDAR_HOUR_HEIGHT = 76;

  // Full 24-hour day bounds (00:00 - 24:00) for the Weekly Calendar Grid
  const calendarHourBounds = useMemo(() => {
    const minHour = 0;
    const maxHour = 24;
    let earliestShiftMins: number | null = null;

    templates.forEach(t => {
      const sTypeCheck: ScheduleType = (t.schedule_type as ScheduleType) || 'ONGOING';
      if (sTypeCheck === 'ONE_OFF') return;
      if (sTypeCheck === 'FIXED' && t.end_date) {
        const fixedEndYmd = String(t.end_date).split('T')[0];
        if (fixedEndYmd && fixedEndYmd < todayStr) return;
      }
      if (!t.start_time || !t.end_time) return;
      const [sH, sM] = String(t.start_time).split(':').map(Number);
      if (isNaN(sH)) return;
      const sMins = sH * 60 + (sM || 0);
      if (earliestShiftMins === null || sMins < earliestShiftMins) {
        earliestShiftMins = sMins;
      }
    });

    const hours: number[] = [];
    for (let h = minHour; h < maxHour; h++) {
      hours.push(h);
    }
    return { minHour, maxHour, hours, earliestShiftMins };
  }, [templates, todayStr]);

  // Global mousemove / mouseup / Escape listeners for click-and-drag shift creation on the 24-hour calendar grid
  useEffect(() => {
    if (!dragSlotSelection) return;

    const handleWindowMouseMove = (e: MouseEvent) => {
      const activeDrag = dragSlotRef.current;
      if (!activeDrag) return;

      // Auto-scroll calendar container when dragging near top or bottom edge
      const scrollEl = calendarGridScrollRef.current;
      if (scrollEl) {
        const sRect = scrollEl.getBoundingClientRect();
        const topHeaderEdge = sRect.top + 42;
        if (e.clientY > sRect.bottom - 36) {
          scrollEl.scrollTop += 18;
        } else if (e.clientY < topHeaderEdge + 36) {
          scrollEl.scrollTop -= 18;
        }
      }

      const colRect = activeDrag.colElement.getBoundingClientRect();
      const relY = Math.max(0, Math.min(colRect.height, e.clientY - colRect.top));
      const totalGridMins = (calendarHourBounds.maxHour - calendarHourBounds.minHour) * 60;
      const rawMins = calendarHourBounds.minHour * 60 + (relY / Math.max(1, colRect.height)) * totalGridMins;
      const snappedMins = Math.max(0, Math.min(1440, Math.round(rawMins / 15) * 15));
      const movedNow = activeDrag.hasMoved || Math.abs(snappedMins - activeDrag.anchorMins) >= 15;

      if (snappedMins !== activeDrag.currentMins || movedNow !== activeDrag.hasMoved) {
        activeDrag.currentMins = snappedMins;
        activeDrag.hasMoved = movedNow;
        setDragSlotSelection({
          dayIdx: activeDrag.dayIdx,
          anchorMins: activeDrag.anchorMins,
          currentMins: snappedMins,
          hasMoved: movedNow
        });
      }
    };

    const handleWindowMouseUp = () => {
      const activeDrag = dragSlotRef.current;
      dragSlotRef.current = null;
      setDragSlotSelection(null);
      if (!activeDrag) return;

      if (!activeDrag.hasMoved) {
        // Simple click without dragging -> default 1-hour shift from clicked 15-min/30-min slot
        const startM = Math.max(0, Math.min(23 * 60 + 30, activeDrag.anchorMins));
        openQuickAddWithRangeRef.current(activeDrag.dayIdx, startM, Math.min(1439, startM + 60));
      } else {
        const rawStart = Math.min(activeDrag.anchorMins, activeDrag.currentMins);
        const rawEnd = Math.max(activeDrag.anchorMins, activeDrag.currentMins);
        const finalStart = Math.max(0, Math.min(23 * 60 + 45, rawStart));
        const finalEnd = Math.max(finalStart + 15, rawEnd >= 1440 ? 1439 : rawEnd);
        openQuickAddWithRangeRef.current(activeDrag.dayIdx, finalStart, finalEnd);
      }
    };

    const handleWindowKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        dragSlotRef.current = null;
        setDragSlotSelection(null);
      }
    };

    window.addEventListener('mousemove', handleWindowMouseMove);
    window.addEventListener('mouseup', handleWindowMouseUp);
    window.addEventListener('keydown', handleWindowKeyDown);
    return () => {
      window.removeEventListener('mousemove', handleWindowMouseMove);
      window.removeEventListener('mouseup', handleWindowMouseUp);
      window.removeEventListener('keydown', handleWindowKeyDown);
    };
  }, [Boolean(dragSlotSelection), calendarHourBounds.minHour, calendarHourBounds.maxHour]);

  const handleDayColumnMouseDown = (
    e: React.MouseEvent<HTMLDivElement>,
    dayIdx: number,
    canQuickAddSlot: boolean
  ) => {
    if (!canQuickAddSlot || e.button !== 0) return;
    e.preventDefault();
    const colEl = e.currentTarget;
    const colRect = colEl.getBoundingClientRect();
    const relY = Math.max(0, Math.min(colRect.height, e.clientY - colRect.top));
    const totalGridMins = (calendarHourBounds.maxHour - calendarHourBounds.minHour) * 60;
    const rawMins = calendarHourBounds.minHour * 60 + (relY / Math.max(1, colRect.height)) * totalGridMins;
    const snappedAnchor = Math.max(0, Math.min(1425, Math.floor(rawMins / 15) * 15));

    dragSlotRef.current = {
      dayIdx,
      anchorMins: snappedAnchor,
      currentMins: snappedAnchor + 15,
      hasMoved: false,
      colElement: colEl
    };
    setDragSlotSelection({
      dayIdx,
      anchorMins: snappedAnchor,
      currentMins: snappedAnchor + 15,
      hasMoved: false
    });
  };

  const hhmmToMins = (timeStr?: string): number => {
    if (!timeStr) return 0;
    const [h, m] = String(timeStr).split(':').map(Number);
    if (isNaN(h)) return 0;
    return Math.max(0, Math.min(1440, h * 60 + (isNaN(m) ? 0 : m)));
  };

  const minsToHHMM = (mins: number): string => {
    const clamped = Math.max(0, Math.min(1439, Math.round(mins)));
    const h = Math.floor(clamped / 60);
    const m = clamped % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  };

  const showDragFeedback = (type: 'success' | 'error', message: string) => {
    setDragFeedback({ type, message });
    if (dragFeedbackTimerRef.current) {
      window.clearTimeout(dragFeedbackTimerRef.current);
    }
    dragFeedbackTimerRef.current = window.setTimeout(() => {
      setDragFeedback(null);
      dragFeedbackTimerRef.current = null;
    }, type === 'error' ? 4500 : 2400);
  };

  const commitTemplateScheduleChange = async (
    templateShift: any,
    nextDayOfWeek: number,
    nextStartTime: string,
    nextEndTime: string,
    isResize: boolean
  ) => {
    const origDay = Number(templateShift.day_of_week);
    const origStart = String(templateShift.start_time || '');
    const origEnd = String(templateShift.end_time || '');
    if (origDay === nextDayOfWeek && origStart === nextStartTime && origEnd === nextEndTime) {
      return;
    }

    const oldStartMins = hhmmToMins(origStart);
    let oldEndMins = hhmmToMins(origEnd);
    if (oldEndMins <= oldStartMins) oldEndMins += 1440;
    const oldHours = Math.max(0.25, (oldEndMins - oldStartMins) / 60);

    const newStartMins = hhmmToMins(nextStartTime);
    let newEndMins = hhmmToMins(nextEndTime);
    if (newEndMins <= newStartMins) newEndMins += 1440;
    const newHours = Math.max(0.25, (newEndMins - newStartMins) / 60);

    const sourceServices: any[] =
      Array.isArray(templateShift.servicesData) && templateShift.servicesData.length > 0
        ? templateShift.servicesData
        : templateShift.service_id
        ? [{ serviceId: String(templateShift.service_id), fundingStream: 'ON' }]
        : [];

    const updatedServicesData = sourceServices.map(sd => {
      const sid = String(sd.serviceId || '');
      const oldDetails = getServiceDetails(sid, origDay, origStart);
      const newDetails = getServiceDetails(sid, nextDayOfWeek, nextStartTime);

      const hasExplicitRate =
        sd.rateOverride !== undefined && sd.rateOverride !== null && sd.rateOverride !== '';
      const isCustomRateOverride =
        hasExplicitRate && Math.abs(Number(sd.rateOverride) - Number(oldDetails.rate || 0)) > 0.01;
      const effectiveRate = isCustomRateOverride ? Number(sd.rateOverride) : newDetails.rate;

      const resolvedUnit = sd.customUnit || newDetails.unit || 'Hour';
      const hasExplicitQty =
        sd.qtyOverride !== undefined && sd.qtyOverride !== null && sd.qtyOverride !== '';

      let effectiveQty: number;
      if (isResize) {
        const wasMatchingDuration =
          resolvedUnit === 'Hour' &&
          (!hasExplicitQty || Math.abs(Number(sd.qtyOverride) - oldHours) < 0.02);
        effectiveQty = wasMatchingDuration
          ? Number(newHours.toFixed(2))
          : hasExplicitQty
          ? Number(sd.qtyOverride)
          : resolvedUnit === 'Hour'
          ? Number(newHours.toFixed(2))
          : 1;
      } else {
        effectiveQty = hasExplicitQty
          ? Number(sd.qtyOverride)
          : resolvedUnit === 'Hour'
          ? Number(newHours.toFixed(2))
          : 1;
      }

      return {
        ...sd,
        serviceId: sid,
        rateOverride:
          effectiveRate > 0
            ? Number(effectiveRate.toFixed(2))
            : newDetails.rate > 0
            ? Number(newDetails.rate.toFixed(2))
            : 0,
        qtyOverride: effectiveQty,
        fundingStream: String(sd.fundingStream || newDetails.fundingStream || 'ON').toUpperCase()
      };
    });

    const previousTemplates = templates;
    setSavingDragShiftId(Number(templateShift.id));
    setTemplates(prev =>
      prev.map(item =>
        Number(item.id) === Number(templateShift.id)
          ? {
              ...item,
              day_of_week: nextDayOfWeek,
              start_time: nextStartTime,
              end_time: nextEndTime,
              servicesData: updatedServicesData,
              services_json: JSON.stringify(updatedServicesData)
            }
          : item
      )
    );

    const sType: ScheduleType = (templateShift.schedule_type as ScheduleType) || 'ONGOING';
    const resolvedFreq = getShiftFrequency(templateShift);

    try {
      const res = await fetch(`/api/client-roster-templates/${templateShift.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          dayOfWeek: nextDayOfWeek,
          startTime: nextStartTime,
          endTime: nextEndTime,
          staffId: templateShift.staff_id ? Number(templateShift.staff_id) : null,
          servicesData: updatedServicesData,
          scheduleType: sType,
          frequency: sType === 'ONE_OFF' ? 'One-Off' : resolvedFreq,
          startDate:
            sType !== 'ONE_OFF' && templateShift.start_date
              ? String(templateShift.start_date).split('T')[0]
              : null,
          endDate:
            sType === 'FIXED' && templateShift.end_date
              ? String(templateShift.end_date).split('T')[0]
              : null,
          oneOffDate:
            sType === 'ONE_OFF' && templateShift.one_off_date
              ? String(templateShift.one_off_date).split('T')[0]
              : null,
          additionalDays: []
        })
      });

      if (res.ok) {
        const actionVerb = isResize ? 'Resized' : 'Moved';
        showDragFeedback(
          'success',
          `${actionVerb} shift to ${DAYS_OF_WEEK[nextDayOfWeek]} ${nextStartTime}–${nextEndTime}`
        );
        fetchData();
      } else {
        const errData = await res.json().catch(() => ({}));
        setTemplates(previousTemplates);
        showDragFeedback('error', errData.error || 'Failed to update shift schedule.');
      }
    } catch (err) {
      console.error('Failed to update template shift via drag:', err);
      setTemplates(previousTemplates);
      showDragFeedback('error', 'Network error saving shift move. Reverted.');
    } finally {
      setSavingDragShiftId(null);
    }
  };

  const commitTemplateScheduleChangeRef = useRef(commitTemplateScheduleChange);
  commitTemplateScheduleChangeRef.current = commitTemplateScheduleChange;

  useEffect(() => {
    if (!shiftCardDrag) return;

    const handleWindowMouseMove = (e: MouseEvent) => {
      const active = shiftCardDragRef.current;
      if (!active) return;

      const movedEnough =
        active.hasMoved ||
        Math.hypot(e.clientX - active.startClientX, e.clientY - active.startClientY) >= 5;
      if (!movedEnough) return;

      // Auto-scroll calendar grid near top/bottom edges
      const scrollEl = calendarGridScrollRef.current;
      if (scrollEl) {
        const sRect = scrollEl.getBoundingClientRect();
        const topHeaderEdge = sRect.top + 42;
        if (e.clientY > sRect.bottom - 36) {
          scrollEl.scrollTop += 18;
        } else if (e.clientY < topHeaderEdge + 36) {
          scrollEl.scrollTop -= 18;
        }
      }

      const totalGridMins = (calendarHourBounds.maxHour - calendarHourBounds.minHour) * 60;
      let nextDayIdx = active.targetDayIdx;

      if (active.mode === 'MOVE') {
        for (const dayKey of displayDaysOrder) {
          const el = calendarDayColRefs.current[dayKey];
          if (!el) continue;
          const rect = el.getBoundingClientRect();
          if (e.clientX >= rect.left && e.clientX <= rect.right) {
            nextDayIdx = dayKey;
            break;
          }
        }
      } else {
        nextDayIdx = active.origDayIdx;
      }

      const refCol =
        calendarDayColRefs.current[nextDayIdx] || calendarDayColRefs.current[active.origDayIdx];
      if (!refCol) return;
      const colRect = refCol.getBoundingClientRect();
      const relY = Math.max(0, Math.min(colRect.height, e.clientY - colRect.top));
      const rawPointerMins =
        calendarHourBounds.minHour * 60 + (relY / Math.max(1, colRect.height)) * totalGridMins;

      let nextStartMins = active.targetStartMins;
      let nextEndMins = active.targetEndMins;

      if (active.mode === 'MOVE') {
        const desiredStart = rawPointerMins - active.pointerOffsetMins;
        const maxStart = Math.max(0, 1440 - active.durationMins);
        const snappedStart = Math.max(0, Math.min(maxStart, Math.round(desiredStart / 15) * 15));
        nextStartMins = snappedStart;
        nextEndMins = Math.min(1440, snappedStart + active.durationMins);
      } else {
        const snappedEnd = Math.max(
          active.origStartMins + 15,
          Math.min(1440, Math.round(rawPointerMins / 15) * 15)
        );
        nextStartMins = active.origStartMins;
        nextEndMins = snappedEnd;
      }

      if (
        movedEnough !== active.hasMoved ||
        nextDayIdx !== active.targetDayIdx ||
        nextStartMins !== active.targetStartMins ||
        nextEndMins !== active.targetEndMins
      ) {
        active.hasMoved = movedEnough;
        active.targetDayIdx = nextDayIdx;
        active.targetStartMins = nextStartMins;
        active.targetEndMins = nextEndMins;
        setShiftCardDrag({
          mode: active.mode,
          shift: active.shift,
          origDayIdx: active.origDayIdx,
          origStartMins: active.origStartMins,
          origEndMins: active.origEndMins,
          targetDayIdx: nextDayIdx,
          targetStartMins: nextStartMins,
          targetEndMins: nextEndMins,
          hasMoved: movedEnough
        });
      }
    };

    const handleWindowMouseUp = () => {
      const active = shiftCardDragRef.current;
      shiftCardDragRef.current = null;
      setShiftCardDrag(null);
      if (!active || !active.hasMoved) return;

      suppressNextCardClickRef.current = true;
      window.setTimeout(() => {
        suppressNextCardClickRef.current = false;
      }, 60);

      const finalStartStr = minsToHHMM(active.targetStartMins);
      const finalEndStr = minsToHHMM(active.targetEndMins >= 1440 ? 1439 : active.targetEndMins);

      commitTemplateScheduleChangeRef.current(
        active.shift,
        active.targetDayIdx,
        finalStartStr,
        finalEndStr,
        active.mode === 'RESIZE'
      );
    };

    const handleWindowKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        shiftCardDragRef.current = null;
        setShiftCardDrag(null);
      }
    };

    window.addEventListener('mousemove', handleWindowMouseMove);
    window.addEventListener('mouseup', handleWindowMouseUp);
    window.addEventListener('keydown', handleWindowKeyDown);
    return () => {
      window.removeEventListener('mousemove', handleWindowMouseMove);
      window.removeEventListener('mouseup', handleWindowMouseUp);
      window.removeEventListener('keydown', handleWindowKeyDown);
    };
  }, [Boolean(shiftCardDrag), calendarHourBounds.minHour, calendarHourBounds.maxHour]);

  const handleShiftCardMouseDown = (
    e: React.MouseEvent<HTMLDivElement>,
    shift: any,
    dayIdx: number,
    canDrag: boolean
  ) => {
    e.stopPropagation();
    if (!canDrag || e.button !== 0) return;
    const origStartMins = hhmmToMins(shift.start_time);
    let origEndMins = hhmmToMins(shift.end_time);
    if (origEndMins <= origStartMins) origEndMins = Math.min(1440, origStartMins + 60);
    const durationMins = Math.max(15, origEndMins - origStartMins);

    const colEl = calendarDayColRefs.current[dayIdx];
    let pointerOffsetMins = durationMins / 2;
    if (colEl) {
      const colRect = colEl.getBoundingClientRect();
      const relY = Math.max(0, Math.min(colRect.height, e.clientY - colRect.top));
      const totalGridMins = (calendarHourBounds.maxHour - calendarHourBounds.minHour) * 60;
      const pointerMins =
        calendarHourBounds.minHour * 60 + (relY / Math.max(1, colRect.height)) * totalGridMins;
      pointerOffsetMins = Math.max(0, Math.min(durationMins, pointerMins - origStartMins));
    }

    shiftCardDragRef.current = {
      mode: 'MOVE',
      shift,
      origDayIdx: dayIdx,
      origStartMins,
      origEndMins,
      durationMins,
      pointerOffsetMins,
      startClientX: e.clientX,
      startClientY: e.clientY,
      targetDayIdx: dayIdx,
      targetStartMins: origStartMins,
      targetEndMins: origEndMins,
      hasMoved: false
    };
    setShiftCardDrag({
      mode: 'MOVE',
      shift,
      origDayIdx: dayIdx,
      origStartMins,
      origEndMins,
      targetDayIdx: dayIdx,
      targetStartMins: origStartMins,
      targetEndMins: origEndMins,
      hasMoved: false
    });
  };

  const handleShiftResizeMouseDown = (
    e: React.MouseEvent<HTMLDivElement>,
    shift: any,
    dayIdx: number,
    canDrag: boolean
  ) => {
    e.stopPropagation();
    e.preventDefault();
    if (!canDrag || e.button !== 0) return;
    const origStartMins = hhmmToMins(shift.start_time);
    let origEndMins = hhmmToMins(shift.end_time);
    if (origEndMins <= origStartMins) origEndMins = Math.min(1440, origStartMins + 60);
    const durationMins = Math.max(15, origEndMins - origStartMins);

    shiftCardDragRef.current = {
      mode: 'RESIZE',
      shift,
      origDayIdx: dayIdx,
      origStartMins,
      origEndMins,
      durationMins,
      pointerOffsetMins: 0,
      startClientX: e.clientX,
      startClientY: e.clientY,
      targetDayIdx: dayIdx,
      targetStartMins: origStartMins,
      targetEndMins: origEndMins,
      hasMoved: true
    };
    setShiftCardDrag({
      mode: 'RESIZE',
      shift,
      origDayIdx: dayIdx,
      origStartMins,
      origEndMins,
      targetDayIdx: dayIdx,
      targetStartMins: origStartMins,
      targetEndMins: origEndMins,
      hasMoved: true
    });
  };

  // Auto-scroll Weekly Calendar Grid to earliest shift (or 07:30) when opening a client's Roster Builder
  useEffect(() => {
    if (loading || boardViewMode !== 'CALENDAR' || !calendarGridScrollRef.current) return;
    const scrollKey = `${clientId}_${viewedTemplateIndex}_${boardViewMode}`;
    if (lastScrolledKeyRef.current === scrollKey) return;
    lastScrolledKeyRef.current = scrollKey;

    const targetStartMins =
      calendarHourBounds.earliestShiftMins !== null
        ? Math.max(calendarHourBounds.minHour * 60, calendarHourBounds.earliestShiftMins - 30)
        : Math.max(calendarHourBounds.minHour * 60, 7 * 60 + 30);
    const offsetPx =
      ((targetStartMins - calendarHourBounds.minHour * 60) / 60) * CALENDAR_HOUR_HEIGHT;
    calendarGridScrollRef.current.scrollTop = Math.max(0, offsetPx);
  }, [loading, boardViewMode, clientId, viewedTemplateIndex, calendarHourBounds]);

  // Helper to assign side-by-side horizontal lanes when shifts overlap on the same weekday
  const layoutDayShiftsInCalendarLanes = (
    dayShifts: any[],
    minHour: number,
    maxHour: number
  ) => {
    const minGridMins = minHour * 60;
    const maxGridMins = maxHour * 60;

    const items = dayShifts.map(t => {
      const [sH, sM] = String(t.start_time || '09:00').split(':').map(Number);
      const [eH, eM] = String(t.end_time || '10:00').split(':').map(Number);
      const startMins = Math.max(minGridMins, (sH || 0) * 60 + (sM || 0));
      let rawEndMins = (eH || 0) * 60 + (eM || 0);
      if (rawEndMins <= startMins) rawEndMins = Math.min(maxGridMins, startMins + 60);
      rawEndMins = Math.min(maxGridMins, rawEndMins);

      const durationMins = Math.max(30, rawEndMins - startMins);
      const topPx = ((startMins - minGridMins) / 60) * CALENDAR_HOUR_HEIGHT;
      const rawHeightPx = (durationMins / 60) * CALENDAR_HOUR_HEIGHT;
      const heightPx = Math.max(58, rawHeightPx - 2);
      // Visual span in minutes for overlap detection so minimum-height cards split cleanly
      const visualEndMins = startMins + (heightPx / CALENDAR_HOUR_HEIGHT) * 60;

      return {
        shift: t,
        startMins,
        rawEndMins,
        visualEndMins,
        topPx,
        heightPx,
        laneIndex: 0,
        totalLanes: 1
      };
    });

    items.sort((a, b) => a.startMins - b.startMins || b.visualEndMins - a.visualEndMins);

    let clusterStartIdx = 0;
    let clusterMaxEnd = -1;

    const assignClusterLanes = (startIdx: number, endIdxExclusive: number) => {
      const laneEndMins: number[] = [];
      for (let k = startIdx; k < endIdxExclusive; k++) {
        const it = items[k];
        let assignedLane = -1;
        for (let l = 0; l < laneEndMins.length; l++) {
          if (laneEndMins[l] <= it.startMins + 0.5) {
            assignedLane = l;
            laneEndMins[l] = it.visualEndMins;
            break;
          }
        }
        if (assignedLane === -1) {
          assignedLane = laneEndMins.length;
          laneEndMins.push(it.visualEndMins);
        }
        it.laneIndex = assignedLane;
      }
      const total = Math.max(1, laneEndMins.length);
      for (let k = startIdx; k < endIdxExclusive; k++) {
        items[k].totalLanes = total;
      }
    };

    for (let i = 0; i < items.length; i++) {
      if (i > clusterStartIdx && items[i].startMins >= clusterMaxEnd - 0.5) {
        assignClusterLanes(clusterStartIdx, i);
        clusterStartIdx = i;
        clusterMaxEnd = items[i].visualEndMins;
      } else {
        clusterMaxEnd = Math.max(clusterMaxEnd, items[i].visualEndMins);
      }
    }
    if (items.length > 0) {
      assignClusterLanes(clusterStartIdx, items.length);
    }

    return items;
  };

  const formatHourAxisLabel = (hour24: number) => {
    const primary = `${String(hour24).padStart(2, '0')}:00`;
    const period = hour24 >= 12 ? 'PM' : 'AM';
    const h12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
    return { primary, secondary: `${h12} ${period}` };
  };

  const [staffConflictsList, setStaffConflictsList] = useState<any[]>([]);

  const handleGenerateRoster = async () => {
    if (!generateStartDate || !generateEndDate) {
      setGenerateError('Please select start and end dates.');
      return;
    }
    setGenerating(true);
    setGenerateResult(null);
    setGenerateError(null);

    if (clearExisting) {
      executeGenerateRoster('all');
      return;
    }

    try {
      const targetGenTemplate = viewedTemplateObj?.template_name || activeTemplateName || 'Default Template';
      const res = await fetch(`/api/clients/${clientId}/generate-roster`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ startDate: generateStartDate, endDate: generateEndDate, dryRun: true, templateName: targetGenTemplate, clearExisting: false })
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        if (data.existingShiftsCount > 0 || (data.conflicts && data.conflicts.length > 0)) {
          setExistingShiftsCount(data.existingShiftsCount || 0);
          setClientConflictsList(data.existingClientShifts || []);
          setStaffConflictsList(data.conflicts || []);
          setShowConflictsModal(true);
          setGenerating(false);
        } else {
          executeGenerateRoster('all');
        }
      } else {
        setGenerateError(data.error || 'Failed to check roster.');
        setGenerating(false);
      }
    } catch (e) {
      console.error(e);
      setGenerateError('Error connecting to server.');
      setGenerating(false);
    }
  };

  const executeGenerateRoster = async (overwriteParam: any) => {
    setResolvingConflicts(true);
    setGenerating(true);
    setGenerateError(null);
    try {
      const targetGenTemplate = viewedTemplateObj?.template_name || activeTemplateName || 'Default Template';
      const res = await fetch(`/api/clients/${clientId}/generate-roster`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ startDate: generateStartDate, endDate: generateEndDate, dryRun: false, overwriteConflicts: overwriteParam, templateName: targetGenTemplate, clearExisting })
      });
      const data = await res.json().catch(() => ({}));

      if (res.ok && data.success) {
        setGenerateResult(data);
        setGenerateError(null);
        setShowConflictsModal(false);
        setShowRunBuilderModal(false);
        fetchData();
        window.dispatchEvent(new CustomEvent('offline-sync-completed'));
      } else {
        setShowConflictsModal(false);
        setGenerateError(data.error || 'Failed to generate roster.');
      }
    } catch (e) {
      console.error(e);
      setShowConflictsModal(false);
      setGenerateError('Error generating roster.');
    } finally {
      setResolvingConflicts(false);
      setGenerating(false);
    }
  };

  const handleResolveConflicts = async () => {
    executeGenerateRoster('all');
  };

  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const handleDownloadPdf = async () => {
    if (!token || !clientId) return;
    setDownloadingPdf(true);
    try {
      const res = await fetch(
        `/api/clients/${clientId}/roster-templates/pdf?templateName=${encodeURIComponent(activeTemplateName)}`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (!res.ok) {
        alert('Failed to generate PDF schedule.');
        return;
      }
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      const firstName = (activeClient?.first_name || 'Client').replace(/[^a-zA-Z0-9_-]/g, '_');
      const lastName = (activeClient?.last_name || '').replace(/[^a-zA-Z0-9_-]/g, '_');
      a.href = url;
      a.download = `Service_Schedule_${firstName}_${lastName}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (e) {
      console.error('Error downloading PDF:', e);
      alert('Error generating PDF schedule.');
    } finally {
      setDownloadingPdf(false);
    }
  };

  return (
    <div className="flex flex-col h-full overflow-hidden">
      <div className={`flex-1 flex flex-col ${isGlassActive ? 'bg-transparent' : 'bg-[#09090b]'} overflow-hidden`}>
        {/* Unified Top Header Bar: ROSTER BUILDER TEMPLATE - CLIENT NAME + Quarter Date Toggles + Modal Controls */}
        <div className={`px-4 py-2.5 border-b border-white/[0.08] ${isGlassActive ? 'bg-black/35' : 'bg-[#09090b]'} flex flex-wrap justify-between items-center gap-3 shrink-0`}>
          <div className="flex items-center flex-wrap gap-3">
            <h2 className="text-[20px] md:text-[22px] text-white magazine-day-header tracking-[0.06em]">
              ROSTER BUILDER TEMPLATE - {activeClient?.first_name || client?.first_name || ''} {activeClient?.last_name || client?.last_name || ''}
            </h2>
            {isClientHomeCare && (
              <div className="relative inline-flex items-center gap-1.5">
                <div className="inline-flex items-center rounded-lg bg-white text-black border border-white shadow-md h-8 p-0.5">
                  <button
                    type="button"
                    onClick={() => handleStepQuarter(-1)}
                    title="Previous Quarter"
                    className="h-7 w-7 rounded-md hover:bg-black/10 text-black flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4 stroke-[2.5]" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowQuarterDropdown(prev => !prev)}
                    title="Click to select Quarter & Financial Year"
                    className="h-7 px-2.5 rounded-md hover:bg-black/10 text-black inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <span className="magazine-day-header text-black text-[13.5px] tracking-[0.06em]">
                      {activeQuarter.shortLabel} ({activeQuarter.displayRange})
                    </span>
                    <span
                      className={`text-[10px] magazine-day-header tracking-[0.06em] px-1.5 py-0.5 rounded uppercase ${
                        isCurrentRealTimeQuarter
                          ? 'bg-emerald-500 text-black border border-black/20'
                          : isPastQuarter
                          ? 'bg-black text-white'
                          : 'bg-amber-400 text-black border border-black/20'
                      }`}
                    >
                      {isCurrentRealTimeQuarter ? 'CURRENT' : isPastQuarter ? 'PAST' : 'UPCOMING'}
                    </span>
                    <ChevronDown className="w-3.5 h-3.5 text-black stroke-[2.5]" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleStepQuarter(1)}
                    title="Next Quarter"
                    className="h-7 w-7 rounded-md hover:bg-black/10 text-black flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4 stroke-[2.5]" />
                  </button>
                </div>

                {!isCurrentRealTimeQuarter && (
                  <button
                    type="button"
                    onClick={handleResetToCurrentQuarter}
                    title="Return to Current Real-Time Quarter"
                    className="h-8 px-2 rounded-lg bg-zinc-800/90 hover:bg-zinc-700 text-zinc-200 border border-white/[0.12] text-[11px] font-medium inline-flex items-center gap-1 transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3 text-brand-teal" />
                    <span>Current</span>
                  </button>
                )}

                {showQuarterDropdown && (
                  <>
                    <div
                      className="fixed inset-0 z-40"
                      onClick={() => setShowQuarterDropdown(false)}
                    />
                    <div className="absolute left-0 top-full mt-1.5 w-[330px] bg-[#141418] border border-white/[0.14] rounded-xl shadow-2xl z-50 p-2.5 space-y-2.5">
                      {/* Financial Year Header & Selector */}
                      <div className="flex items-center justify-between gap-1.5 pb-2 border-b border-white/[0.08]">
                        <span className="text-[10.5px] uppercase tracking-wider font-semibold text-zinc-400">
                          Financial Year
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setSelectedFyYear(prev => prev - 1)}
                            title="Previous Financial Year"
                            className="h-6 w-6 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-300 border border-white/[0.08] flex items-center justify-center cursor-pointer"
                          >
                            <ChevronLeft className="w-3.5 h-3.5" />
                          </button>
                          <select
                            value={selectedFyYear}
                            onChange={e => setSelectedFyYear(Number(e.target.value))}
                            className="h-6 px-2 rounded bg-[#09090b] text-white border border-white/[0.14] text-xs font-mono font-semibold outline-none cursor-pointer"
                          >
                            {availableFyYears.some(y => y.year === selectedFyYear) ? null : (
                              <option value={selectedFyYear}>
                                FY {selectedFyYear}–{selectedFyYear + 1}
                              </option>
                            )}
                            {availableFyYears.map(fy => (
                              <option key={fy.year} value={fy.year}>
                                {fy.label}
                                {fy.year === currentFyStartYear ? ' (Current)' : ''}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={() => setSelectedFyYear(prev => prev + 1)}
                            title="Next Financial Year"
                            className="h-6 w-6 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-300 border border-white/[0.08] flex items-center justify-center cursor-pointer"
                          >
                            <ChevronRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Quarters List (Q1 - Q4) */}
                      <div className="space-y-1">
                        {selectedFyQuarters.map(q => {
                          const isSelected = q.id === selectedQuarterId;
                          const isRealTimeCurrent =
                            selectedFyYear === currentFyStartYear && q.id === currentQuarterId;
                          const isQPast =
                            selectedFyYear < currentFyStartYear ||
                            (selectedFyYear === currentFyStartYear && q.id < currentQuarterId);

                          return (
                            <button
                              key={q.id}
                              type="button"
                              onClick={() => {
                                setSelectedQuarterId(q.id);
                                setShowQuarterDropdown(false);
                              }}
                              className={`w-full px-2.5 py-2 rounded-lg border text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                                isSelected
                                  ? 'bg-brand-teal/15 border-brand-teal/40 text-white'
                                  : 'bg-[#09090b]/80 hover:bg-zinc-800/80 border-white/[0.06] text-zinc-300'
                              }`}
                            >
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <span className="text-xs font-mono font-bold text-brand-teal">
                                    {q.shortLabel}
                                  </span>
                                  <span className="text-xs font-mono font-medium truncate">
                                    {q.displayRange}
                                  </span>
                                </div>
                                <div className="text-[10px] font-mono text-zinc-500 mt-0.5">
                                  {q.totalDays} days •{' '}
                                  {isRealTimeCurrent
                                    ? 'Active quarter'
                                    : isQPast
                                    ? 'Historical quarter spend'
                                    : 'Starts with $0.00 spend'}
                                </div>
                              </div>
                              <span
                                className={`text-[9.5px] font-semibold px-1.5 py-0.5 rounded uppercase tracking-wider shrink-0 ${
                                  isRealTimeCurrent
                                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                                    : isQPast
                                    ? 'bg-zinc-700/50 text-zinc-400 border border-zinc-600/40'
                                    : 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                                }`}
                              >
                                {isRealTimeCurrent ? 'Current' : isQPast ? 'Past' : 'Upcoming'}
                              </span>
                            </button>
                          );
                        })}
                      </div>

                      {!isCurrentRealTimeQuarter && (
                        <div className="pt-1.5 border-t border-white/[0.08]">
                          <button
                            type="button"
                            onClick={handleResetToCurrentQuarter}
                            className="w-full py-1.5 px-2.5 rounded-lg bg-brand-teal/15 hover:bg-brand-teal/25 text-brand-teal border border-brand-teal/30 text-xs font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>
                              Jump Back to Current Quarter (Q{currentQuarterId} FY {currentFyStartYear}–
                              {String(currentFyStartYear + 1).slice(-2)})
                            </span>
                          </button>
                        </div>
                      )}
                    </div>
                  </>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center gap-3">
            {/* Weekly Calendar vs Stacked Columns View Toggle */}
            <div className="inline-flex items-center rounded-md bg-[#121214] border border-white/[0.1] p-0.5">
              <button
                type="button"
                onClick={() => setBoardViewMode('CALENDAR')}
                className={`px-2.5 py-1 rounded text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer ${
                  boardViewMode === 'CALENDAR'
                    ? 'bg-brand-teal/20 text-brand-teal border border-brand-teal/30'
                    : 'text-zinc-400 hover:text-white border border-transparent'
                }`}
                title="Weekly Calendar Time-Grid View"
              >
                <Calendar className="w-3.5 h-3.5" />
                Calendar
              </button>
              <button
                type="button"
                onClick={() => setBoardViewMode('CARDS')}
                className={`px-2.5 py-1 rounded text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer ${
                  boardViewMode === 'CARDS'
                    ? 'bg-brand-teal/20 text-brand-teal border border-brand-teal/30'
                    : 'text-zinc-400 hover:text-white border border-transparent'
                }`}
                title="Stacked Day Columns View"
              >
                <Layers className="w-3.5 h-3.5" />
                Columns
              </button>
            </div>

            {user?.role === 'ADMIN' && !isViewingHistorical && (
              <button
                type="button"
                onClick={handleClearTemplate}
                disabled={
                  !currentTemplateList.some(
                    t => String(t.schedule_type || 'ONGOING').toUpperCase() !== 'ONE_OFF'
                  )
                }
                className="px-3 py-1 bg-red-500/10 text-red-400 hover:bg-red-500/20 disabled:opacity-40 disabled:cursor-not-allowed rounded-md text-xs font-medium border border-red-500/20 transition-colors flex items-center gap-1.5 cursor-pointer"
                title="Clear all Monday - Sunday shift cards in this template"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Clear Template
              </button>
            )}
            {onToggleMaximize && (
              <button
                type="button"
                onClick={onToggleMaximize}
                className="text-zinc-500 hover:text-white transition-colors cursor-pointer"
                title={isMaximized ? 'Restore' : 'Maximize'}
              >
                {isMaximized ? <Minimize2 className="w-5 h-5" /> : <Maximize2 className="w-5 h-5" />}
              </button>
            )}

            {/* Backdrop Transparency & Blur Settings Cog (placed between Maximize & Close) */}
            <div className="relative flex items-center" ref={glassSettingsPopoverRef}>
              <button
                type="button"
                onClick={() => setShowGlassSettingsPopover(prev => !prev)}
                className={`relative transition-colors cursor-pointer ${
                  showGlassSettingsPopover || isGlassNonDefault
                    ? 'text-brand-teal hover:text-brand-teal/80'
                    : 'text-zinc-500 hover:text-white'
                }`}
                title="Backdrop Transparency & Blur Settings"
              >
                <Settings className="w-5 h-5" />
                {isGlassNonDefault && (
                  <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-brand-teal ring-2 ring-black" />
                )}
              </button>

              {showGlassSettingsPopover && (
                <div
                  className="absolute right-0 top-full mt-2.5 w-72 rounded-xl bg-[#111318]/95 backdrop-blur-xl border border-white/[0.14] shadow-2xl p-3.5 z-[150] space-y-3.5 text-left"
                  onClick={e => e.stopPropagation()}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-white tracking-wide">
                      Transparency &amp; Blur
                    </span>
                    {isGlassNonDefault && (
                      <button
                        type="button"
                        onClick={() => updateGlassSettings({ transparency: 10, blur: 0 })}
                        className="text-[11px] font-medium text-brand-teal hover:underline cursor-pointer"
                      >
                        Reset (10%)
                      </button>
                    )}
                  </div>

                  {/* Quick Presets */}
                  <div className="grid grid-cols-3 gap-1.5">
                    {[
                      { label: 'Solid', transparency: 0, blur: 0 },
                      { label: 'Frosted', transparency: 38, blur: 8 },
                      { label: 'Live Peek', transparency: 62, blur: 2 }
                    ].map(preset => {
                      const isPresetSelected =
                        activeGlassSettings.transparency === preset.transparency &&
                        activeGlassSettings.blur === preset.blur;
                      return (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() =>
                            updateGlassSettings({
                              transparency: preset.transparency,
                              blur: preset.blur
                            })
                          }
                          className={`px-2 py-1.5 rounded-md text-[11px] font-medium border transition-colors cursor-pointer ${
                            isPresetSelected
                              ? 'bg-brand-teal/20 text-brand-teal border-brand-teal/40'
                              : 'bg-white/[0.04] text-zinc-300 border-white/[0.08] hover:bg-white/[0.08] hover:text-white'
                          }`}
                        >
                          {preset.label}
                        </button>
                      );
                    })}
                  </div>

                  {/* Transparency Slider */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-zinc-300 font-medium">Transparency</span>
                      <span className="font-mono text-brand-teal font-semibold">
                        {activeGlassSettings.transparency}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={85}
                      step={1}
                      value={activeGlassSettings.transparency}
                      onChange={e =>
                        updateGlassSettings({
                          transparency: Number(e.target.value),
                          blur: activeGlassSettings.blur
                        })
                      }
                      className="w-full h-1.5 bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-teal-400"
                    />
                  </div>

                  {/* Blur Slider */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-zinc-300 font-medium">Background Blur</span>
                      <span className="font-mono text-brand-teal font-semibold">
                        {activeGlassSettings.blur}px
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={24}
                      step={1}
                      value={activeGlassSettings.blur}
                      onChange={e => {
                        const nextBlur = Number(e.target.value);
                        const nextTransparency =
                          nextBlur > 0 && activeGlassSettings.transparency === 0
                            ? 30
                            : activeGlassSettings.transparency;
                        updateGlassSettings({
                          transparency: nextTransparency,
                          blur: nextBlur
                        });
                      }}
                      className="w-full h-1.5 bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-teal-400"
                    />
                  </div>

                  <p className="text-[10.5px] text-zinc-400 leading-snug pt-0.5 border-t border-white/[0.08]">
                    Peek at the live Roster Calendar behind this window while running builds or clearing the roster.
                  </p>
                </div>
              )}
            </div>

            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="text-zinc-500 hover:text-white transition-colors cursor-pointer"
                title="Close"
              >
                <X className="w-5 h-5" />
              </button>
            )}
          </div>
        </div>

        {/* 7-Day Columns Grid (Full Width) */}
        {loading ? (
          <div className="flex-1 flex items-center justify-center p-4 text-zinc-400">
            Loading templates...
          </div>
        ) : (
        <div className="flex-1 flex items-stretch overflow-hidden bg-[#121214]/10 h-full relative">

          {/* Animated Horizontal Template Slider Viewport (Full Width) */}
          <div className="w-full flex-1 overflow-hidden h-full relative">
            <div
              className="flex h-full w-full transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform"
              style={{
                transform: `translateX(-${viewedTemplateIndex * 100}%)`
              }}
            >
              {visualTemplatesList.map((slideTmpl, slideIdx) => {
                const slideTemplateName = slideTmpl.template_name || 'Default Template';
                const slideIsHistorical = Boolean(
                  liveActiveTemplateObj &&
                    slideTemplateName !== liveActiveTemplateObj.template_name &&
                    visualTemplatesList.length > 1
                );
                const slideTemplateList = templates.filter(
                  t => (t.template_name || 'Default Template') === slideTemplateName
                );
                const rawSlideStart = slideTmpl.effective_start_date
                  ? String(slideTmpl.effective_start_date).split('T')[0]
                  : '';
                const slideBaseStart =
                  homeCareQuarterlySummary?.actualStartDateStr || activeQuarter.startDateStr;
                const slideQStart =
                  rawSlideStart &&
                  rawSlideStart >= slideBaseStart &&
                  rawSlideStart <= activeQuarter.endDateStr
                    ? rawSlideStart
                    : slideIsHistorical
                    ? slideBaseStart
                    : resolvedEffectiveStartDateStr;
                const slideQEnd = resolveTemplateEffectiveEndStr(slideTmpl, slideQStart);

                const slideClashes = computeTemplateClashesForList(
                  slideTemplateList,
                  slideQStart,
                  slideQEnd
                );

                const getFilteredDayTemplates = (dayIdx: number) =>
                  slideTemplateList
                    .filter(t => {
                      if (t.day_of_week !== dayIdx) return false;
                      const sTypeCheck: ScheduleType = (t.schedule_type as ScheduleType) || 'ONGOING';
                      if (sTypeCheck === 'ONE_OFF') {
                        return false;
                      }
                      if (sTypeCheck === 'FIXED' && t.end_date) {
                        const fixedEndYmd = String(t.end_date).split('T')[0];
                        if (fixedEndYmd && fixedEndYmd < todayStr) {
                          return false;
                        }
                      }
                      return true;
                    })
                    .sort((a, b) => a.start_time.localeCompare(b.start_time));

                if (boardViewMode === 'CALENDAR') {
                  const totalGridHeightPx = calendarHourBounds.hours.length * CALENDAR_HOUR_HEIGHT;

                  return (
                    <div
                      key={slideTemplateName}
                      className="w-full shrink-0 h-full flex flex-col overflow-hidden px-2.5 pt-2 pb-1.5"
                    >
                      <div
                        ref={slideIdx === viewedTemplateIndex ? calendarGridScrollRef : undefined}
                        className={`flex-1 overflow-auto custom-scrollbar rounded-lg border border-white/[0.08] ${
                          isGlassActive ? 'bg-transparent' : 'bg-[#09090b]'
                        } relative`}
                      >
                        <div className="min-w-[1120px] flex flex-col relative">
                          {/* Sticky Weekly Header Row: Left Time Corner + Monday - Sunday Columns */}
                          <div
                            className={`sticky top-0 z-30 flex ${
                              isGlassActive ? 'bg-[#101217]/75 backdrop-blur-md' : 'bg-[#101217]'
                            } border-b border-white/[0.1] shadow-md`}
                          >
                            <div
                              className={`sticky left-0 z-40 w-[64px] shrink-0 ${
                                isGlassActive ? 'bg-[#101217]/80' : 'bg-[#101217]'
                              } border-r border-white/[0.08] px-1.5 py-2 flex items-center justify-center`}
                            >
                              <span className="text-[10px] font-mono font-semibold uppercase tracking-wider text-zinc-500">
                                TIME
                              </span>
                            </div>

                            {displayDaysOrder.map(dayIdx => {
                              const dayTemplates = getFilteredDayTemplates(dayIdx);
                              return (
                                <div
                                  key={dayIdx}
                                  className={`flex-1 min-w-[150px] px-2.5 py-2 border-r last:border-r-0 border-white/[0.08] flex items-center justify-between gap-1 ${
                                    isGlassActive ? 'bg-transparent' : 'bg-[#101217]'
                                  }`}
                                >
                                  <span className="text-[12.5px] font-semibold text-zinc-100 truncate">
                                    {DAYS_OF_WEEK[dayIdx]}
                                  </span>
                                  <div className="flex items-center gap-1 shrink-0">
                                    <span
                                      className={`text-[9.5px] font-mono font-semibold px-1.5 py-0.5 rounded-full ${
                                        dayTemplates.length > 0
                                          ? 'bg-indigo-500/20 text-brand-teal'
                                          : 'bg-white/[0.04] text-zinc-500'
                                      }`}
                                    >
                                      {dayTemplates.length} SHIFT{dayTemplates.length === 1 ? '' : 'S'}
                                    </span>
                                    {!slideIsHistorical && user?.role === 'ADMIN' && (
                                      <button
                                        type="button"
                                        onClick={() => handleQuickAddForDay(dayIdx)}
                                        title={`Add shift on ${DAYS_OF_WEEK[dayIdx]}`}
                                        className="w-[18px] h-[18px] rounded bg-indigo-500/20 hover:bg-indigo-500/40 text-brand-teal border border-brand-teal/30 flex items-center justify-center transition-colors cursor-pointer"
                                      >
                                        <Plus className="w-[11px] h-[11px]" />
                                      </button>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>

                          {/* Weekly Time-Grid Body: Left Time Axis + 7 Day Slot Columns */}
                          <div className="flex relative" style={{ height: `${totalGridHeightPx}px` }}>
                            {/* Left Time Axis Gutter */}
                            <div
                              className={`sticky left-0 z-20 w-[64px] shrink-0 ${
                                isGlassActive ? 'bg-[#0c0e13]/60' : 'bg-[#0c0e13]'
                              } border-r border-white/[0.08] select-none`}
                            >
                              {calendarHourBounds.hours.map(hour24 => {
                                const { primary, secondary } = formatHourAxisLabel(hour24);
                                return (
                                  <div
                                    key={hour24}
                                    style={{ height: `${CALENDAR_HOUR_HEIGHT}px` }}
                                    className="border-b border-white/[0.06] px-2 pt-1 flex flex-col items-end"
                                  >
                                    <span className="text-[11px] font-mono font-semibold text-zinc-300 leading-none">
                                      {primary}
                                    </span>
                                    <span className="text-[9px] font-mono text-zinc-500 mt-0.5 leading-none">
                                      {secondary}
                                    </span>
                                  </div>
                                );
                              })}
                            </div>

                            {/* 7 Day Columns with Interactive Half-Hour Grid Slots & Positioned Shift Blocks */}
                            {displayDaysOrder.map(dayIdx => {
                              const dayTemplates = getFilteredDayTemplates(dayIdx);
                              const positionedShifts = layoutDayShiftsInCalendarLanes(
                                dayTemplates,
                                calendarHourBounds.minHour,
                                calendarHourBounds.maxHour
                              );
                              const canQuickAddSlot = !slideIsHistorical && user?.role === 'ADMIN';

                              return (
                                <div
                                  key={dayIdx}
                                  ref={el => {
                                    if (slideIdx === viewedTemplateIndex) {
                                      calendarDayColRefs.current[dayIdx] = el;
                                    }
                                  }}
                                  onMouseDown={e => handleDayColumnMouseDown(e, dayIdx, canQuickAddSlot)}
                                  className={`flex-1 min-w-[150px] border-r last:border-r-0 border-white/[0.07] relative ${
                                    shiftCardDrag?.hasMoved && shiftCardDrag.targetDayIdx === dayIdx
                                      ? 'bg-brand-teal/[0.04]'
                                      : isGlassActive
                                      ? 'bg-transparent'
                                      : 'bg-[#09090b]'
                                  } select-none transition-colors ${
                                    shiftCardDrag?.hasMoved
                                      ? shiftCardDrag.mode === 'RESIZE'
                                        ? 'cursor-ns-resize'
                                        : 'cursor-grabbing'
                                      : canQuickAddSlot
                                      ? 'cursor-crosshair'
                                      : ''
                                  }`}
                                >
                                  {/* Background Hour & Half-Hour Gridlines + Hover Time Hints */}
                                  {calendarHourBounds.hours.map((hour24, hIdx) => {
                                    const slotTopHour = hIdx * CALENDAR_HOUR_HEIGHT;
                                    const slotHalfHeight = CALENDAR_HOUR_HEIGHT / 2;
                                    const hourStr = String(hour24).padStart(2, '0');
                                    const isDraggingAny =
                                      Boolean(dragSlotSelection) ||
                                      Boolean(shiftCardDrag && shiftCardDrag.hasMoved);
                                    return (
                                      <React.Fragment key={hour24}>
                                        <div
                                          style={{ top: `${slotTopHour}px`, height: `${slotHalfHeight}px` }}
                                          title={
                                            canQuickAddSlot && !isDraggingAny
                                              ? `Click or drag to add shift on ${DAYS_OF_WEEK[dayIdx]} (${hourStr}:00)`
                                              : undefined
                                          }
                                          className={`absolute inset-x-0 ${
                                            hIdx > 0 ? 'border-t border-white/[0.06]' : ''
                                          } ${
                                            canQuickAddSlot && !isDraggingAny
                                              ? 'hover:bg-brand-teal/[0.05] group/slot transition-colors'
                                              : ''
                                          }`}
                                        >
                                          {canQuickAddSlot && !isDraggingAny && (
                                            <span className="opacity-0 group-hover/slot:opacity-100 transition-opacity text-[9.5px] font-mono text-brand-teal/80 px-1.5 py-0.5 select-none pointer-events-none inline-flex items-center gap-0.5">
                                              <Plus className="w-2.5 h-2.5" />
                                              {hourStr}:00
                                            </span>
                                          )}
                                        </div>
                                        <div
                                          style={{ top: `${slotTopHour + slotHalfHeight}px`, height: `${slotHalfHeight}px` }}
                                          title={
                                            canQuickAddSlot && !isDraggingAny
                                              ? `Click or drag to add shift on ${DAYS_OF_WEEK[dayIdx]} (${hourStr}:30)`
                                              : undefined
                                          }
                                          className={`absolute inset-x-0 border-t border-dashed border-white/[0.03] ${
                                            canQuickAddSlot && !isDraggingAny
                                              ? 'hover:bg-brand-teal/[0.05] group/slot transition-colors'
                                              : ''
                                          }`}
                                        >
                                          {canQuickAddSlot && !isDraggingAny && (
                                            <span className="opacity-0 group-hover/slot:opacity-100 transition-opacity text-[9.5px] font-mono text-brand-teal/80 px-1.5 py-0.5 select-none pointer-events-none inline-flex items-center gap-0.5">
                                              <Plus className="w-2.5 h-2.5" />
                                              {hourStr}:30
                                            </span>
                                          )}
                                        </div>
                                      </React.Fragment>
                                    );
                                  })}

                                  {/* Live Click-and-Drag Selection Ghost Preview */}
                                  {dragSlotSelection && dragSlotSelection.dayIdx === dayIdx && (() => {
                                    const selStart = dragSlotSelection.hasMoved
                                      ? Math.min(dragSlotSelection.anchorMins, dragSlotSelection.currentMins)
                                      : dragSlotSelection.anchorMins;
                                    const rawSelEnd = dragSlotSelection.hasMoved
                                      ? Math.max(dragSlotSelection.anchorMins, dragSlotSelection.currentMins)
                                      : Math.min(1440, dragSlotSelection.anchorMins + 60);
                                    const selEnd = Math.max(selStart + 15, Math.min(1440, rawSelEnd));
                                    const displayEndMins = selEnd >= 1440 ? 1439 : selEnd;
                                    const sStr = `${String(Math.floor(selStart / 60)).padStart(2, '0')}:${String(selStart % 60).padStart(2, '0')}`;
                                    const eStr = `${String(Math.floor(displayEndMins / 60)).padStart(2, '0')}:${String(displayEndMins % 60).padStart(2, '0')}`;
                                    const durHrs = (selEnd - selStart) / 60;
                                    const durLabel =
                                      Number.isInteger(durHrs)
                                        ? `${durHrs} ${durHrs === 1 ? 'hr' : 'hrs'}`
                                        : `${durHrs.toFixed(2).replace(/\.?0+$/, '')} hrs`;
                                    const ghostTopPx =
                                      ((selStart - calendarHourBounds.minHour * 60) / 60) * CALENDAR_HOUR_HEIGHT;
                                    const ghostHeightPx = Math.max(
                                      22,
                                      ((selEnd - selStart) / 60) * CALENDAR_HOUR_HEIGHT
                                    );

                                    return (
                                      <div
                                        style={{
                                          top: `${ghostTopPx}px`,
                                          height: `${ghostHeightPx}px`,
                                          left: '3px',
                                          width: 'calc(100% - 6px)'
                                        }}
                                        className="absolute z-30 rounded-lg border-2 border-brand-teal bg-brand-teal/20 backdrop-blur-[2px] px-2.5 py-1 pointer-events-none shadow-[0_0_16px_rgba(45,212,191,0.25)] flex flex-col justify-between overflow-hidden"
                                      >
                                        <div className="flex items-center justify-between gap-1">
                                          <span className="text-xs font-bold font-mono text-white">
                                            {sStr}–{eStr}
                                          </span>
                                          <span className="text-[9.5px] font-mono font-bold px-1.5 py-0.5 rounded bg-brand-teal text-black shrink-0">
                                            {durLabel}
                                          </span>
                                        </div>
                                        {ghostHeightPx >= 46 && (
                                          <span className="text-[10px] font-medium text-brand-teal truncate">
                                            Release to add {DAYS_OF_WEEK[dayIdx]} shift
                                          </span>
                                        )}
                                      </div>
                                    );
                                  })()}

                                  {/* Live Shift Move / Resize Ghost Preview */}
                                  {slideIdx === viewedTemplateIndex &&
                                    shiftCardDrag &&
                                    shiftCardDrag.hasMoved &&
                                    shiftCardDrag.targetDayIdx === dayIdx &&
                                    (() => {
                                      const gStart = shiftCardDrag.targetStartMins;
                                      const gEnd = Math.max(gStart + 15, shiftCardDrag.targetEndMins);
                                      const sStr = minsToHHMM(gStart);
                                      const eStr = minsToHHMM(gEnd >= 1440 ? 1439 : gEnd);
                                      const durHrs = (gEnd - gStart) / 60;
                                      const durLabel = Number.isInteger(durHrs)
                                        ? `${durHrs} ${durHrs === 1 ? 'hr' : 'hrs'}`
                                        : `${durHrs.toFixed(2).replace(/\.?0+$/, '')} hrs`;
                                      const ghostTopPx =
                                        ((gStart - calendarHourBounds.minHour * 60) / 60) *
                                        CALENDAR_HOUR_HEIGHT;
                                      const ghostHeightPx = Math.max(
                                        26,
                                        ((gEnd - gStart) / 60) * CALENDAR_HOUR_HEIGHT
                                      );
                                      const draggedStaffName =
                                        `${shiftCardDrag.shift.staff_first_name || ''} ${
                                          shiftCardDrag.shift.staff_last_name || ''
                                        }`.trim() ||
                                        shiftCardDrag.shift.custom_staff_name ||
                                        'Unassigned';
                                      const isResizeMode = shiftCardDrag.mode === 'RESIZE';
                                      const dayChanged =
                                        shiftCardDrag.targetDayIdx !== shiftCardDrag.origDayIdx;

                                      return (
                                        <div
                                          style={{
                                            top: `${ghostTopPx + 1}px`,
                                            height: `${ghostHeightPx}px`,
                                            left: '3px',
                                            width: 'calc(100% - 6px)'
                                          }}
                                          className={`absolute z-30 rounded-lg border-2 backdrop-blur-[2px] px-2.5 py-1.5 pointer-events-none flex flex-col justify-between overflow-hidden ${
                                            isResizeMode
                                              ? 'border-amber-400 bg-amber-500/20 shadow-[0_0_18px_rgba(251,191,36,0.28)]'
                                              : 'border-brand-teal bg-brand-teal/20 shadow-[0_0_18px_rgba(45,212,191,0.3)]'
                                          }`}
                                        >
                                          <div className="flex items-center justify-between gap-1">
                                            <span className="text-xs font-bold font-mono text-white truncate">
                                              {sStr}–{eStr}
                                              {dayChanged ? ` • ${DAYS_OF_WEEK[dayIdx].slice(0, 3)}` : ''}
                                            </span>
                                            <span
                                              className={`text-[9.5px] font-mono font-bold px-1.5 py-0.5 rounded shrink-0 ${
                                                isResizeMode
                                                  ? 'bg-amber-400 text-black'
                                                  : 'bg-brand-teal text-black'
                                              }`}
                                            >
                                              {durLabel}
                                            </span>
                                          </div>
                                          {ghostHeightPx >= 46 && (
                                            <div className="text-[10.5px] font-medium text-white/90 truncate">
                                              {draggedStaffName}
                                            </div>
                                          )}
                                          {ghostHeightPx >= 68 && (
                                            <span
                                              className={`text-[10px] font-medium truncate ${
                                                isResizeMode ? 'text-amber-200' : 'text-brand-teal'
                                              }`}
                                            >
                                              {isResizeMode
                                                ? 'Release to resize • Esc to cancel'
                                                : `Release to move to ${DAYS_OF_WEEK[dayIdx]} • Esc to cancel`}
                                            </span>
                                          )}
                                        </div>
                                      );
                                    })()}

                                  {/* Positioned Shift Cards in Day/Time Slots */}
                                  {positionedShifts.map(item => {
                                    const t = item.shift;
                                    const sType: ScheduleType = (t.schedule_type as ScheduleType) || 'ONGOING';
                                    const shiftFreq = getShiftFrequency(t);
                                    const rawShiftStart = t.start_date ? String(t.start_date).split('T')[0] : '';
                                    const normalizedCardStart =
                                      !rawSlideStart &&
                                      sType === 'ONGOING' &&
                                      rawShiftStart === homeCareQuarterlySummary?.calculatedEffectiveStartStr
                                        ? slideQStart
                                        : rawShiftStart;
                                    const effectiveCardStart =
                                      sType === 'ONGOING'
                                        ? normalizedCardStart &&
                                          normalizedCardStart > slideQStart &&
                                          normalizedCardStart <= slideQEnd
                                          ? normalizedCardStart
                                          : slideQStart
                                        : normalizedCardStart || slideQStart;
                                    const shiftForCount =
                                      sType === 'ONGOING' ? { ...t, start_date: effectiveCardStart } : t;
                                    const qOccurrences = countShiftOccurrencesInRange(
                                      shiftForCount,
                                      slideQStart,
                                      slideQEnd,
                                      shiftFreq
                                    );
                                    const { baseTotal, drawdownTotal } = getTemplateShiftOccurrenceBreakdown(t);
                                    const cardClashes = slideClashes.byShiftId[t.id] || [];
                                    const hasCardClash = cardClashes.length > 0;
                                    const linkedStatus =
                                      sType === 'ONE_OFF' && t.linked_shift_status
                                        ? String(t.linked_shift_status).toUpperCase()
                                        : '';
                                    const isOneOffLocked =
                                      sType === 'ONE_OFF' &&
                                      (linkedStatus === 'COMPLETED' || linkedStatus === 'IN_PROGRESS');
                                    const staffDisplayName =
                                      `${t.staff_first_name || ''} ${t.staff_last_name || ''}`.trim() ||
                                      t.custom_staff_name ||
                                      (t.is_manual_invoice ? 'Manual Invoice' : 'Unassigned');

                                    const isCompactSlot = item.heightPx < 92;
                                    const isMediumSlot = item.heightPx >= 92 && item.heightPx < 134;
                                    const canClickEdit = !slideIsHistorical && user?.role === 'ADMIN' && !isOneOffLocked;

                                    const firstServiceSummary = (() => {
                                      if (t.servicesData && t.servicesData.length > 0) {
                                        const sd = t.servicesData[0];
                                        const { rate, unit, name, fundingStream } = getServiceDetails(
                                          String(sd.serviceId),
                                          t.day_of_week,
                                          t.start_time
                                        );
                                        const resolvedName = sd.customName || name || 'Service';
                                        const resolvedUnit = sd.customUnit || unit || 'Hour';
                                        const resolvedStreamStr = resolveShiftServiceFundingStream(
                                          sd.fundingStream,
                                          fundingStream
                                        );
                                        const streamCodes = parseFundingStreamCodes(resolvedStreamStr);
                                        const tStart = new Date(`1970-01-01T${t.start_time}:00`);
                                        let tEnd = new Date(`1970-01-01T${t.end_time}:00`);
                                        if (tEnd < tStart) tEnd = new Date(`1970-01-02T${t.end_time}:00`);
                                        const tShiftHours = Math.max(
                                          0,
                                          (tEnd.getTime() - tStart.getTime()) / (1000 * 60 * 60)
                                        );
                                        const effectiveQty =
                                          sd.qtyOverride !== undefined && sd.qtyOverride !== null && sd.qtyOverride !== ''
                                            ? Number(sd.qtyOverride)
                                            : resolvedUnit === 'Hour'
                                            ? tShiftHours
                                            : 1;
                                        const effectiveRate =
                                          sd.rateOverride !== undefined && sd.rateOverride !== null && sd.rateOverride !== ''
                                            ? Number(sd.rateOverride)
                                            : rate;
                                        return {
                                          name:
                                            t.servicesData.length > 1
                                              ? `${resolvedName} (+${t.servicesData.length - 1})`
                                              : resolvedName,
                                          streamCodes: streamCodes.length > 0 ? streamCodes : ['ON'],
                                          effectiveQty,
                                          effectiveRate,
                                          unitLabel:
                                            resolvedUnit === 'Hour'
                                              ? effectiveQty === 1
                                                ? 'hr'
                                                : 'hrs'
                                              : resolvedUnit.toLowerCase(),
                                          totalAmount: baseTotal
                                        };
                                      }
                                      return {
                                        name: t.service_name || 'Service',
                                        streamCodes: ['ON'],
                                        effectiveQty: 1,
                                        effectiveRate: baseTotal,
                                        unitLabel: 'shift',
                                        totalAmount: baseTotal
                                      };
                                    })();

                                    const cardTooltip = `${DAYS_OF_WEEK[dayIdx]} ${t.start_time}–${t.end_time} • ${staffDisplayName}\n${shiftFreq}${sType === 'FIXED' && t.start_date && t.end_date ? ` (${formatShortDate(t.start_date)}–${formatShortDate(t.end_date)})` : ''}\n${firstServiceSummary.name} — $${firstServiceSummary.totalAmount.toFixed(2)}${isClientHomeCare ? `\n${qOccurrences} shifts in ${activeQuarter.shortLabel} • Qtr Est: ${formatCurrency(drawdownTotal * qOccurrences)}` : ''}`;

                                    const isBeingDragged =
                                      Boolean(shiftCardDrag?.hasMoved) &&
                                      Number(shiftCardDrag?.shift?.id) === Number(t.id);
                                    const isSavingDragged = savingDragShiftId === Number(t.id);

                                    return (
                                      <div
                                        key={t.id}
                                        style={{
                                          top: `${item.topPx + 1}px`,
                                          height: `${item.heightPx}px`,
                                          left: `calc(${(item.laneIndex / item.totalLanes) * 100}% + 3px)`,
                                          width: `calc(${100 / item.totalLanes}% - 6px)`
                                        }}
                                        onMouseDown={e => handleShiftCardMouseDown(e, t, dayIdx, canClickEdit)}
                                        onClick={e => {
                                          e.stopPropagation();
                                          if (suppressNextCardClickRef.current) return;
                                          if (canClickEdit) handleEditTemplate(t);
                                        }}
                                        title={cardTooltip}
                                        className={`absolute z-10 flex flex-col justify-between px-2 py-1.5 rounded-lg border border-l-[3px] shadow-lg overflow-hidden transition-all group ${
                                          isBeingDragged
                                            ? 'opacity-30 pointer-events-none scale-[0.98]'
                                            : canClickEdit
                                            ? 'cursor-grab active:cursor-grabbing'
                                            : ''
                                        } ${
                                          isSavingDragged ? 'ring-1 ring-brand-teal/60' : ''
                                        } ${
                                          hasCardClash
                                            ? 'border-red-500/70 border-l-red-500 bg-red-950/35 hover:border-red-400 shadow-[0_0_12px_rgba(239,68,68,0.18)]'
                                            : sType === 'FIXED'
                                            ? 'border-purple-500/35 border-l-purple-400 bg-[#11131a]/95 hover:bg-[#161923] hover:border-purple-400/60'
                                            : 'border-white/[0.12] border-l-brand-teal bg-[#11131a]/95 hover:bg-[#161923] hover:border-brand-teal/50'
                                        }`}
                                      >
                                        {/* Row 1: Time + Staff + Action Buttons */}
                                        <div className="flex items-center justify-between gap-1 shrink-0">
                                          <div className="flex items-center gap-1 min-w-0 flex-1">
                                            <span className="text-[11.5px] font-bold font-mono text-zinc-100 shrink-0">
                                              {t.start_time}–{t.end_time}
                                            </span>
                                            <span className="inline-flex items-center px-1.5 py-[1.5px] rounded bg-zinc-800/80 border border-white/[0.1] text-[10px] text-zinc-300 truncate">
                                              {staffDisplayName}
                                            </span>
                                            {isCompactSlot && (
                                              <span
                                                className={`text-[8.5px] font-semibold uppercase px-1 py-[2px] rounded border leading-none shrink-0 ${
                                                  sType === 'FIXED'
                                                    ? 'bg-purple-500/15 text-purple-300 border-purple-500/30'
                                                    : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                                                }`}
                                              >
                                                {shiftFreq}
                                              </span>
                                            )}
                                          </div>

                                          {!slideIsHistorical && user?.role === 'ADMIN' && (
                                            <div
                                              className="flex items-center gap-0.5 shrink-0"
                                              onMouseDown={e => e.stopPropagation()}
                                              onClick={e => e.stopPropagation()}
                                            >
                                              <button
                                                type="button"
                                                onClick={() => handleDuplicateTemplate(t)}
                                                title="Duplicate shift to other day(s) or time"
                                                className="p-0.5 text-zinc-400 hover:text-indigo-300 transition-colors rounded hover:bg-white/[0.08] cursor-pointer"
                                              >
                                                <Copy className="w-3 h-3" />
                                              </button>
                                              {!isOneOffLocked && (
                                                <>
                                                  <button
                                                    type="button"
                                                    onClick={() => handleEditTemplate(t)}
                                                    title="Edit shift"
                                                    className="p-0.5 text-zinc-400 hover:text-brand-teal transition-colors rounded hover:bg-white/[0.08] cursor-pointer"
                                                  >
                                                    <Edit2 className="w-3 h-3" />
                                                  </button>
                                                  <button
                                                    type="button"
                                                    onClick={() => handleDeleteTemplate(t.id)}
                                                    title="Delete shift"
                                                    className="p-0.5 text-zinc-400 hover:text-red-400 transition-colors rounded hover:bg-white/[0.08] cursor-pointer"
                                                  >
                                                    <Trash2 className="w-3 h-3" />
                                                  </button>
                                                </>
                                              )}
                                            </div>
                                          )}
                                        </div>

                                        {/* Compact Slot (< 92px, e.g. 30m - 1h shift): Single condensed service + price row */}
                                        {isCompactSlot ? (
                                          <div className="flex items-center justify-between gap-1 text-[10px] min-w-0 mt-0.5">
                                            <div className="flex items-center gap-1 min-w-0 flex-1">
                                              <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 shrink-0" />
                                              <span className="text-zinc-300 truncate font-medium">
                                                {firstServiceSummary.name}
                                              </span>
                                            </div>
                                            <div className="flex items-center gap-1 shrink-0">
                                              {isClientHomeCare &&
                                                firstServiceSummary.streamCodes.map(code => (
                                                  <span
                                                    key={code}
                                                    className={`text-[8px] font-mono font-semibold px-1 rounded border ${
                                                      code === 'ON'
                                                        ? 'bg-brand-teal/15 text-brand-teal border-brand-teal/30'
                                                        : code === 'HC'
                                                        ? 'bg-sky-500/15 text-sky-300 border-sky-500/30'
                                                        : 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30'
                                                    }`}
                                                  >
                                                    {code}
                                                  </span>
                                                ))}
                                              <span className="font-mono font-semibold text-brand-teal">
                                                ${firstServiceSummary.totalAmount.toFixed(2)}
                                              </span>
                                            </div>
                                          </div>
                                        ) : isMediumSlot ? (
                                          /* Medium Slot (1.25h - 1.75h): Frequency badge + compact service box + Qtr Est */
                                          <>
                                            <div className="flex items-center flex-wrap gap-1 my-0.5">
                                              {sType === 'FIXED' ? (
                                                <>
                                                  <span
                                                    className={`text-[9px] font-semibold uppercase px-1.5 py-[2px] rounded border leading-none ${getFrequencyBadgeStyle(
                                                      shiftFreq
                                                    )}`}
                                                  >
                                                    {shiftFreq}
                                                  </span>
                                                  <span className="text-[9px] font-semibold uppercase px-1.5 py-[2px] rounded bg-purple-500/15 text-purple-300 border border-purple-500/30 leading-none">
                                                    FIXED{' '}
                                                    {t.start_date && t.end_date
                                                      ? `• ${formatShortDate(t.start_date)}–${formatShortDate(t.end_date)}`
                                                      : ''}
                                                  </span>
                                                </>
                                              ) : (
                                                <span className="text-[9px] font-semibold uppercase px-1.5 py-[2px] rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 leading-none">
                                                  {shiftFreq}
                                                </span>
                                              )}
                                              {hasCardClash && (
                                                <span className="text-[9px] font-mono font-semibold px-1.5 py-[2px] rounded bg-red-500/20 text-red-300 border border-red-500/40 leading-none">
                                                  CLASH
                                                </span>
                                              )}
                                            </div>

                                            <div className="bg-black/40 border border-white/[0.07] rounded px-1.5 py-1 flex items-center justify-between gap-1 text-[10px]">
                                              <span className="text-zinc-200 font-medium truncate">
                                                {firstServiceSummary.name}
                                              </span>
                                              <span className="font-mono font-semibold text-brand-teal shrink-0">
                                                ${firstServiceSummary.totalAmount.toFixed(2)}
                                              </span>
                                            </div>

                                            {isClientHomeCare && item.heightPx >= 112 && (
                                              <div className="flex items-center justify-between text-[9px] font-mono text-zinc-400 leading-none pt-0.5">
                                                <span>
                                                  {qOccurrences} shift{qOccurrences === 1 ? '' : 's'} in {activeQuarter.shortLabel}
                                                </span>
                                                <span className="text-zinc-200 font-semibold">
                                                  Qtr Est: {formatCurrency(drawdownTotal * qOccurrences)}
                                                </span>
                                              </div>
                                            )}
                                          </>
                                        ) : (
                                          /* Full Slot (2h+ shifts): Complete badges, service breakdown(s), and Qtr Est footer */
                                          <>
                                            <div className="flex items-center flex-wrap gap-1 my-0.5 shrink-0">
                                              {sType === 'FIXED' ? (
                                                <>
                                                  <span
                                                    className={`text-[9.5px] font-semibold uppercase px-1.5 py-[2.5px] rounded border leading-none ${getFrequencyBadgeStyle(
                                                      shiftFreq
                                                    )}`}
                                                  >
                                                    {shiftFreq}
                                                  </span>
                                                  <span className="text-[9.5px] font-semibold uppercase px-1.5 py-[2.5px] rounded bg-purple-500/15 text-purple-300 border border-purple-500/30 leading-none">
                                                    FIXED{' '}
                                                    {t.start_date && t.end_date
                                                      ? `• ${formatShortDate(t.start_date)}–${formatShortDate(t.end_date)}`
                                                      : ''}
                                                  </span>
                                                </>
                                              ) : (
                                                <span className="text-[9.5px] font-semibold uppercase px-1.5 py-[2.5px] rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 leading-none">
                                                  {shiftFreq}
                                                </span>
                                              )}
                                              {hasCardClash && (
                                                <span className="inline-flex items-center gap-1 text-[9px] font-mono font-semibold px-1.5 py-[2px] rounded bg-red-500/20 text-red-300 border border-red-500/40 leading-none">
                                                  <AlertCircle className="w-2.5 h-2.5 text-red-400 shrink-0" />
                                                  CLASH
                                                </span>
                                              )}
                                            </div>

                                            <div className="space-y-1 mt-auto overflow-y-auto custom-scrollbar min-h-0">
                                              {t.servicesData && t.servicesData.length > 0 ? (
                                                t.servicesData.map((sd: any, idx: number) => {
                                                  const { rate, unit, name, fundingStream } = getServiceDetails(
                                                    String(sd.serviceId),
                                                    t.day_of_week,
                                                    t.start_time
                                                  );
                                                  const resolvedName = sd.customName || name || 'Service';
                                                  const resolvedUnit = sd.customUnit || unit || 'Hour';
                                                  const resolvedStreamStr = resolveShiftServiceFundingStream(
                                                    sd.fundingStream,
                                                    fundingStream
                                                  );
                                                  const streamCodesList = parseFundingStreamCodes(resolvedStreamStr);

                                                  const tStart = new Date(`1970-01-01T${t.start_time}:00`);
                                                  let tEnd = new Date(`1970-01-01T${t.end_time}:00`);
                                                  if (tEnd < tStart) tEnd = new Date(`1970-01-02T${t.end_time}:00`);
                                                  const tShiftHours = Math.max(
                                                    0,
                                                    (tEnd.getTime() - tStart.getTime()) / (1000 * 60 * 60)
                                                  );

                                                  const effectiveQty =
                                                    sd.qtyOverride !== undefined &&
                                                    sd.qtyOverride !== null &&
                                                    sd.qtyOverride !== ''
                                                      ? Number(sd.qtyOverride)
                                                      : resolvedUnit === 'Hour'
                                                      ? tShiftHours
                                                      : 1;
                                                  const effectiveRate =
                                                    sd.rateOverride !== undefined &&
                                                    sd.rateOverride !== null &&
                                                    sd.rateOverride !== ''
                                                      ? Number(sd.rateOverride)
                                                      : rate;
                                                  const unitLabel =
                                                    resolvedUnit === 'Hour'
                                                      ? effectiveQty === 1
                                                        ? 'hr'
                                                        : 'hrs'
                                                      : resolvedUnit.toLowerCase();
                                                  const totalAmount = effectiveRate * effectiveQty;

                                                  return (
                                                    <div
                                                      key={idx}
                                                      className="bg-[#09090b]/80 border border-white/[0.08] rounded px-1.5 py-1"
                                                    >
                                                      <div className="flex items-center justify-between gap-1 mb-0.5">
                                                        <div className="flex items-center min-w-0 flex-1">
                                                          <div className="w-1.5 h-1.5 rounded-full bg-indigo-500 shrink-0 mr-1" />
                                                          <div className="text-zinc-200 text-[11px] font-medium truncate">
                                                            {resolvedName}
                                                          </div>
                                                        </div>
                                                        {isClientHomeCare && (
                                                          <div className="flex items-center gap-0.5 shrink-0">
                                                            {(streamCodesList.length > 0 ? streamCodesList : ['ON']).map(
                                                              code => (
                                                                <span
                                                                  key={code}
                                                                  className={`text-[8px] font-mono font-semibold px-1 py-0.2 rounded shrink-0 border ${
                                                                    code === 'ON'
                                                                      ? 'bg-brand-teal/15 text-brand-teal border-brand-teal/30'
                                                                      : code === 'HC'
                                                                      ? 'bg-sky-500/15 text-sky-300 border-sky-500/30'
                                                                      : code === 'AT' || code === 'AS'
                                                                      ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                                                                      : code === 'HM'
                                                                      ? 'bg-purple-500/15 text-purple-300 border-purple-500/30'
                                                                      : 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30'
                                                                  }`}
                                                                >
                                                                  {code}
                                                                </span>
                                                              )
                                                            )}
                                                          </div>
                                                        )}
                                                      </div>
                                                      <div className="flex items-center justify-between text-[10px] font-mono bg-black/40 rounded px-1.5 py-[2px]">
                                                        <span className="text-zinc-400">
                                                          {effectiveQty} {unitLabel} × ${effectiveRate.toFixed(2)}
                                                        </span>
                                                        <span className="font-semibold text-brand-teal">
                                                          ${totalAmount.toFixed(2)}
                                                        </span>
                                                      </div>
                                                    </div>
                                                  );
                                                })
                                              ) : (
                                                <div className="bg-[#09090b]/80 border border-white/[0.08] rounded px-1.5 py-1 flex items-center">
                                                  <div className="w-1.5 h-1.5 rounded-full bg-indigo-500 shrink-0 mr-1" />
                                                  <span className="text-zinc-300 text-[11px] font-medium truncate">
                                                    {t.service_name || 'Legacy Service'}
                                                  </span>
                                                </div>
                                              )}
                                            </div>

                                            {isClientHomeCare && (
                                              <div className="pt-1 border-t border-white/[0.06] flex items-center justify-between text-[9.5px] font-mono text-zinc-400 leading-none shrink-0 mt-1">
                                                <span>
                                                  {qOccurrences} shift{qOccurrences === 1 ? '' : 's'} in{' '}
                                                  {activeQuarter.shortLabel}
                                                </span>
                                                <span className="text-zinc-200 font-semibold">
                                                  Qtr Est: {formatCurrency(drawdownTotal * qOccurrences)}
                                                </span>
                                              </div>
                                            )}
                                          </>
                                        )}

                                        {/* Bottom-Edge Drag Resize Handle */}
                                        {canClickEdit && (
                                          <div
                                            onMouseDown={e => handleShiftResizeMouseDown(e, t, dayIdx, canClickEdit)}
                                            onClick={e => e.stopPropagation()}
                                            title="Drag bottom edge to resize shift duration"
                                            className="absolute bottom-0 inset-x-0 h-2.5 cursor-ns-resize flex items-end justify-center pb-[2px] z-20 group/resize"
                                          >
                                            <span className="w-8 h-[3px] rounded-full bg-white/0 group-hover:bg-white/25 group-hover/resize:bg-brand-teal transition-colors" />
                                          </div>
                                        )}
                                      </div>
                                    );
                                  })}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                }

                return (
                  <div
                    key={slideTemplateName}
                    className="w-full shrink-0 overflow-x-auto p-2.5 flex gap-2.5 custom-scrollbar items-stretch h-full"
                  >
                    {displayDaysOrder.map(dayIdx => {
                      const dayTemplates = getFilteredDayTemplates(dayIdx);

                      const isColumnsDropTarget =
                        columnsDraggedShiftId !== null && columnsDragOverDayIdx === dayIdx;

                      return (
                        <div
                          key={dayIdx}
                          onDragOver={e => {
                            if (columnsDraggedShiftId === null || slideIsHistorical || user?.role !== 'ADMIN') return;
                            e.preventDefault();
                            e.dataTransfer.dropEffect = 'move';
                            if (columnsDragOverDayIdx !== dayIdx) setColumnsDragOverDayIdx(dayIdx);
                          }}
                          onDragLeave={e => {
                            if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                              setColumnsDragOverDayIdx(prev => (prev === dayIdx ? null : prev));
                            }
                          }}
                          onDrop={e => {
                            e.preventDefault();
                            const droppedId = Number(
                              e.dataTransfer.getData('text/plain') || columnsDraggedShiftId || 0
                            );
                            setColumnsDraggedShiftId(null);
                            setColumnsDragOverDayIdx(null);
                            if (!droppedId || slideIsHistorical || user?.role !== 'ADMIN') return;
                            const draggedShift = currentTemplateList.find(
                              item => Number(item.id) === droppedId
                            );
                            if (!draggedShift || Number(draggedShift.day_of_week) === dayIdx) return;
                            commitTemplateScheduleChange(
                              draggedShift,
                              dayIdx,
                              draggedShift.start_time,
                              draggedShift.end_time,
                              false
                            );
                          }}
                          className={`flex-1 min-w-[166px] flex flex-col gap-[9px] h-full overflow-hidden rounded-lg transition-all ${
                            isColumnsDropTarget
                              ? 'ring-1 ring-brand-teal/70 bg-brand-teal/[0.05] p-1 -m-1'
                              : ''
                          }`}
                        >
                          <div className="w-full bg-black/40 border border-white/[0.08] rounded-md px-2.5 py-[7px] text-[12.5px] text-white flex items-center justify-between gap-1 shrink-0">
                            <span className="text-[12.5px] font-semibold text-zinc-200 truncate">{DAYS_OF_WEEK[dayIdx]}</span>
                            <div className="flex items-center gap-1 shrink-0">
                              <span className="text-[9.5px] font-mono font-semibold px-1.5 py-0.5 rounded-full bg-indigo-500/20 text-brand-teal">
                                {dayTemplates.length} SHIFT{dayTemplates.length === 1 ? '' : 'S'}
                              </span>
                              {!slideIsHistorical && user?.role === 'ADMIN' && (
                                <button
                                  type="button"
                                  onClick={() => handleQuickAddForDay(dayIdx)}
                                  title={`Add shift on ${DAYS_OF_WEEK[dayIdx]}`}
                                  className="w-[18px] h-[18px] rounded bg-indigo-500/20 hover:bg-indigo-500/40 text-brand-teal border border-brand-teal/30 flex items-center justify-center transition-colors cursor-pointer"
                                >
                                  <Plus className="w-[11px] h-[11px]" />
                                </button>
                              )}
                            </div>
                          </div>

                          <div className="flex flex-col gap-[9px] flex-1 overflow-y-auto custom-scrollbar pr-0.5 pb-2">
                            {dayTemplates.length === 0 ? null : dayTemplates.map(t => {
                              const sType: ScheduleType = (t.schedule_type as ScheduleType) || 'ONGOING';
                              const shiftFreq = getShiftFrequency(t);
                              const rawShiftStart = t.start_date ? String(t.start_date).split('T')[0] : '';
                              const normalizedCardStart =
                                !rawSlideStart &&
                                sType === 'ONGOING' &&
                                rawShiftStart === homeCareQuarterlySummary?.calculatedEffectiveStartStr
                                  ? slideQStart
                                  : rawShiftStart;
                              const effectiveCardStart =
                                sType === 'ONGOING'
                                  ? normalizedCardStart &&
                                    normalizedCardStart > slideQStart &&
                                    normalizedCardStart <= slideQEnd
                                    ? normalizedCardStart
                                    : slideQStart
                                  : normalizedCardStart || slideQStart;
                              const shiftForCount =
                                sType === 'ONGOING' ? { ...t, start_date: effectiveCardStart } : t;
                              const qOccurrences = countShiftOccurrencesInRange(shiftForCount, slideQStart, slideQEnd, shiftFreq);
                              const { drawdownTotal } = getTemplateShiftOccurrenceBreakdown(t);
                              const cardClashes = slideClashes.byShiftId[t.id] || [];
                              const hasCardClash = cardClashes.length > 0;
                              const linkedStatus = sType === 'ONE_OFF' && t.linked_shift_status
                                ? String(t.linked_shift_status).toUpperCase()
                                : '';
                              const isOneOffLocked =
                                sType === 'ONE_OFF' &&
                                (linkedStatus === 'COMPLETED' || linkedStatus === 'IN_PROGRESS');
                              const isTimelessManualInvoice =
                                Boolean(t.is_manual_invoice) && t.start_time === '00:00' && t.end_time === '00:00';
                              const staffDisplayName =
                                `${t.staff_first_name || ''} ${t.staff_last_name || ''}`.trim() ||
                                t.custom_staff_name ||
                                (t.is_manual_invoice ? 'Manual Invoice' : 'Unassigned');

                              const canDragColumnCard =
                                !slideIsHistorical &&
                                user?.role === 'ADMIN' &&
                                !isOneOffLocked &&
                                sType !== 'ONE_OFF';

                              return (
                                <div
                                  key={t.id}
                                  draggable={canDragColumnCard}
                                  onDragStart={e => {
                                    if (!canDragColumnCard) return;
                                    e.dataTransfer.setData('text/plain', String(t.id));
                                    e.dataTransfer.effectAllowed = 'move';
                                    setColumnsDraggedShiftId(Number(t.id));
                                  }}
                                  onDragEnd={() => {
                                    setColumnsDraggedShiftId(null);
                                    setColumnsDragOverDayIdx(null);
                                  }}
                                  className={`flex flex-col justify-between px-[9px] py-[7px] bg-[#09090b] border rounded-lg transition-all group ${
                                    canDragColumnCard ? 'cursor-grab active:cursor-grabbing' : ''
                                  } ${
                                    columnsDraggedShiftId === Number(t.id) ? 'opacity-40 scale-[0.98]' : ''
                                  } ${
                                    savingDragShiftId === Number(t.id) ? 'ring-1 ring-brand-teal/60' : ''
                                  } ${
                                    hasCardClash
                                      ? 'border-red-500/70 bg-red-950/10 hover:border-red-400 shadow-[0_0_10px_rgba(239,68,68,0.12)]'
                                      : sType === 'ONE_OFF'
                                      ? 'border-amber-500/30 hover:border-amber-400/50'
                                      : 'border-white/[0.08] hover:border-white/[0.14]'
                                  }`}
                                >
                                  {/* Row 1: Time + Staff Pill + Action Icons */}
                                  <div className="flex items-center justify-between gap-1 mb-1">
                                    <div className="flex items-center gap-1.5 min-w-0 flex-1">
                                      <span className="text-[12.5px] font-bold font-mono text-zinc-100 shrink-0">
                                        {isTimelessManualInvoice ? 'ONCE-OFF' : `${t.start_time}–${t.end_time}`}
                                      </span>
                                      <span
                                        className="inline-flex items-center px-1.5 py-[2.5px] rounded bg-zinc-800/70 border border-white/[0.1] text-[10.5px] text-zinc-300 truncate"
                                        title={`Staff / Provider: ${staffDisplayName}`}
                                      >
                                        {staffDisplayName}
                                      </span>
                                    </div>
                                    {!slideIsHistorical && user?.role === 'ADMIN' && (
                                      <div className="flex items-center gap-0.5 shrink-0">
                                        <button
                                          type="button"
                                          onClick={() => handleDuplicateTemplate(t)}
                                          title="Duplicate shift to other day(s) or time"
                                          className="p-1 text-zinc-400 hover:text-indigo-300 transition-colors rounded hover:bg-white/[0.06] cursor-pointer"
                                        >
                                          <Copy className="w-[13px] h-[13px]" />
                                        </button>
                                        {!isOneOffLocked && (
                                          <>
                                            <button
                                              type="button"
                                              onClick={() => handleEditTemplate(t)}
                                              title="Edit shift"
                                              className="p-1 text-zinc-400 hover:text-brand-teal transition-colors rounded hover:bg-white/[0.06] cursor-pointer"
                                            >
                                              <Edit2 className="w-[13px] h-[13px]" />
                                            </button>
                                            <button
                                              type="button"
                                              onClick={() => handleDeleteTemplate(t.id)}
                                              title="Delete shift"
                                              className="p-1 text-zinc-400 hover:text-red-400 transition-colors rounded hover:bg-white/[0.06] cursor-pointer"
                                            >
                                              <Trash2 className="w-[13px] h-[13px]" />
                                            </button>
                                          </>
                                        )}
                                      </div>
                                    )}
                                  </div>

                                  {/* Row 2: Compact Schedule Type / Frequency / Status Badges */}
                                  <div className="flex items-center flex-wrap gap-1 mb-1.5">
                                    {sType === 'ONE_OFF' ? (
                                      <>
                                        <span className="text-[9.5px] font-semibold uppercase px-1.5 py-[3px] rounded bg-amber-500/15 text-amber-300 border border-amber-500/30 leading-none">
                                          ONCE OFF {t.one_off_date ? `• ${formatShortDate(t.one_off_date)}` : ''}
                                        </span>
                                        {t.is_manual_invoice && (
                                          <span
                                            className="text-[9.5px] font-mono font-semibold uppercase px-1.5 py-[3px] rounded bg-sky-500/15 text-sky-300 border border-sky-500/30 leading-none"
                                            title={t.invoice_number ? `Manual Invoice ${t.invoice_number}` : 'Manual Invoice'}
                                          >
                                            {t.invoice_number ? `INV ${t.invoice_number}` : 'INVOICE'}
                                          </span>
                                        )}
                                        {linkedStatus && (
                                          <span
                                            className={`text-[9.5px] font-mono font-semibold uppercase px-1.5 py-[3px] rounded border leading-none ${
                                              linkedStatus === 'COMPLETED' || linkedStatus === 'IN_PROGRESS'
                                                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                                                : linkedStatus === 'PUBLISHED'
                                                ? 'bg-sky-500/15 text-sky-300 border-sky-500/30'
                                                : linkedStatus === 'CANCELLED'
                                                ? 'bg-red-500/15 text-red-300 border-red-500/30'
                                                : 'bg-zinc-700/40 text-zinc-300 border-white/[0.12]'
                                            }`}
                                            title={`Calendar Shift Status: ${linkedStatus}`}
                                          >
                                            {linkedStatus === 'IN_PROGRESS' ? 'IN PROG' : linkedStatus}
                                            {isOneOffLocked ? ' 🔒' : ''}
                                          </span>
                                        )}
                                      </>
                                    ) : sType === 'FIXED' ? (
                                      <>
                                        <span className={`text-[9.5px] font-semibold uppercase px-1.5 py-[3px] rounded border leading-none ${getFrequencyBadgeStyle(shiftFreq)}`}>
                                          {shiftFreq}
                                        </span>
                                        <span className="text-[9.5px] font-semibold uppercase px-1.5 py-[3px] rounded bg-purple-500/15 text-purple-300 border border-purple-500/30 leading-none">
                                          FIXED {t.start_date && t.end_date ? `• ${formatShortDate(t.start_date)}–${formatShortDate(t.end_date)}` : ''}
                                        </span>
                                      </>
                                    ) : (
                                      <span className="text-[9.5px] font-semibold uppercase px-1.5 py-[3px] rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 leading-none">
                                        {shiftFreq}
                                      </span>
                                    )}
                                  </div>

                                  {hasCardClash && (
                                    <div className="mb-1 flex flex-col gap-1">
                                      {cardClashes.map((clashItem, cIdx) => {
                                        const other = clashItem.otherShift;
                                        const sampleDates = clashItem.overlappingDates
                                          .slice(0, 2)
                                          .map(d => formatShortDate(d))
                                          .join(', ');
                                        const extraCount = clashItem.overlappingDates.length - 2;
                                        return (
                                          <div
                                            key={cIdx}
                                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-red-500/15 border border-red-500/40 text-[9.5px] font-mono font-semibold text-red-300 leading-tight"
                                            title={`Overlaps with ${other.start_time} - ${other.end_time} on ${clashItem.overlappingDates.map(d => formatDisplayDate(d)).join(', ')}`}
                                          >
                                            <AlertCircle className="w-2.5 h-2.5 text-red-400 shrink-0" />
                                            <span className="truncate">
                                              CLASH • {other.start_time}–{other.end_time} ({sampleDates}
                                              {extraCount > 0 ? ` +${extraCount}` : ''})
                                            </span>
                                          </div>
                                        );
                                      })}
                                    </div>
                                  )}

                                  {/* Row 3: Condensed Service Line(s) & Inline Rate Bar */}
                                  <div className="space-y-1 mt-auto">
                                    {t.servicesData && t.servicesData.length > 0 ? (
                                      t.servicesData.map((sd: any, idx: number) => {
                                        const { rate, unit, name, fundingStream } = getServiceDetails(String(sd.serviceId), t.day_of_week, t.start_time);
                                        const resolvedName = sd.customName || name || 'Service';
                                        const resolvedUnit = sd.customUnit || unit || 'Hour';
                                        const resolvedStreamStr = resolveShiftServiceFundingStream(sd.fundingStream, fundingStream);
                                        const streamCodesList = parseFundingStreamCodes(resolvedStreamStr);

                                        const tStart = new Date(`1970-01-01T${t.start_time}:00`);
                                        let tEnd = new Date(`1970-01-01T${t.end_time}:00`);
                                        if (tEnd < tStart) tEnd = new Date(`1970-01-02T${t.end_time}:00`);
                                        const tShiftHours = Math.max(0, (tEnd.getTime() - tStart.getTime()) / (1000 * 60 * 60));

                                        const effectiveQty =
                                          sd.qtyOverride !== undefined && sd.qtyOverride !== null && sd.qtyOverride !== ''
                                            ? Number(sd.qtyOverride)
                                            : resolvedUnit === 'Hour'
                                            ? tShiftHours
                                            : 1;
                                        const effectiveRate =
                                          sd.rateOverride !== undefined && sd.rateOverride !== null && sd.rateOverride !== ''
                                            ? Number(sd.rateOverride)
                                            : rate;
                                        const unitLabel = resolvedUnit === 'Hour' ? (effectiveQty === 1 ? 'hr' : 'hrs') : resolvedUnit.toLowerCase();
                                        const totalAmount = effectiveRate * effectiveQty;

                                        return (
                                          <div key={idx} className="bg-[#121214] border border-white/[0.08] rounded px-2 py-[7px]">
                                            <div className="flex items-center justify-between gap-1 mb-1">
                                              <div className="flex items-center min-w-0 flex-1" title={resolvedName}>
                                                <div className="w-1.5 h-1.5 rounded-full bg-indigo-500 shrink-0 mr-1.5"></div>
                                                <div className="text-zinc-200 text-[11.5px] font-medium truncate">{resolvedName}</div>
                                              </div>
                                              {isClientHomeCare && (
                                                <div className="flex items-center gap-0.5 shrink-0">
                                                  {(streamCodesList.length > 0 ? streamCodesList : ['ON']).map(code => (
                                                    <span
                                                      key={code}
                                                      className={`text-[8.5px] font-mono font-semibold px-1 py-0.2 rounded shrink-0 border ${
                                                        code === 'ON'
                                                          ? 'bg-brand-teal/15 text-brand-teal border-brand-teal/30'
                                                          : code === 'HC'
                                                          ? 'bg-sky-500/15 text-sky-300 border-sky-500/30'
                                                          : code === 'AT' || code === 'AS'
                                                          ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                                                          : code === 'HM'
                                                          ? 'bg-purple-500/15 text-purple-300 border-purple-500/30'
                                                          : 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30'
                                                      }`}
                                                      title={`Funding Stream: ${STANDARD_FUNDING_STREAM_LABELS[code] || code}`}
                                                    >
                                                      {code}
                                                    </span>
                                                  ))}
                                                </div>
                                              )}
                                            </div>
                                            <div className="flex items-center justify-between text-[10.5px] font-mono bg-black/35 rounded px-1.5 py-[3px]">
                                              <span className="text-zinc-400">
                                                {effectiveQty} {unitLabel} × ${effectiveRate.toFixed(2)}
                                              </span>
                                              <span className="font-semibold text-brand-teal">
                                                ${totalAmount.toFixed(2)}
                                              </span>
                                            </div>
                                          </div>
                                        );
                                      })
                                    ) : (
                                      <div className="bg-[#121214] border border-white/[0.08] rounded px-2 py-1 flex items-center">
                                        <div className="w-1.5 h-1.5 rounded-full bg-indigo-500 shrink-0 mr-1.5"></div>
                                        <span className="text-zinc-300 text-xs font-medium truncate">{t.service_name || 'Legacy Service'}</span>
                                      </div>
                                    )}

                                    {isClientHomeCare && (
                                      <div className="pt-1 border-t border-white/[0.06] flex items-center justify-between text-[9.5px] font-mono text-zinc-400 leading-none">
                                        <span>{qOccurrences} shift{qOccurrences === 1 ? '' : 's'} in {activeQuarter.shortLabel}</span>
                                        <span className="text-zinc-200 font-semibold">
                                          Qtr Est: {formatCurrency(drawdownTotal * qOccurrences)}
                                        </span>
                                      </div>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
        )}

        {/* Home Care Low-Profile Horizontal Bar-Graph Funding Stream Cards + Condensed One-Off & Expired Fixed Shifts Panel */}
        {(() => {
          const quarterWindowStart =
            homeCareQuarterlySummary?.actualStartDateStr || activeQuarter.startDateStr;
          const quarterWindowEnd = activeQuarter.endDateStr;
          const viewedTemplateName =
            viewedTemplateObj?.template_name || activeTemplateName || 'Default Template';

          const matchingQuarterShifts = templates.filter(t => {
            const sTypeCheck: ScheduleType = (t.schedule_type as ScheduleType) || 'ONGOING';
            if (sTypeCheck === 'ONE_OFF') {
              if (t.one_off_date) {
                const oneOffYmd = String(t.one_off_date).split('T')[0];
                if (quarterWindowStart && oneOffYmd < quarterWindowStart) return false;
                if (quarterWindowEnd && oneOffYmd > quarterWindowEnd) return false;
                return true;
              }
              return (t.template_name || 'Default Template') === viewedTemplateName;
            }
            if (sTypeCheck === 'FIXED' && t.end_date) {
              const fixedEndYmd = String(t.end_date).split('T')[0];
              const fixedStartYmd = t.start_date ? String(t.start_date).split('T')[0] : '';
              if (fixedEndYmd && fixedEndYmd < todayStr) {
                if (quarterWindowStart && fixedEndYmd < quarterWindowStart) return false;
                if (quarterWindowEnd && fixedStartYmd && fixedStartYmd > quarterWindowEnd) return false;
                return true;
              }
            }
            return false;
          });

          // Deduplicate across templates in the same quarter (preferring the currently viewed or active template row)
          const dedupedByKey = new Map<string, any>();
          matchingQuarterShifts.forEach(t => {
            const sTypeCheck: ScheduleType = (t.schedule_type as ScheduleType) || 'ONGOING';
            const dedupeKey =
              sTypeCheck === 'ONE_OFF'
                ? t.source_shift_id
                  ? `ONE_OFF_SRC_${t.source_shift_id}`
                  : `ONE_OFF_${String(t.one_off_date || '').split('T')[0]}_${t.start_time}_${t.end_time}_${t.staff_id || ''}`
                : `FIXED_${t.day_of_week}_${String(t.start_date || '').split('T')[0]}_${String(t.end_date || '').split('T')[0]}_${t.start_time}_${t.end_time}_${t.staff_id || ''}`;
            const existing = dedupedByKey.get(dedupeKey);
            if (!existing) {
              dedupedByKey.set(dedupeKey, t);
            } else {
              const tName = t.template_name || 'Default Template';
              if (tName === viewedTemplateName || tName === activeTemplateName) {
                dedupedByKey.set(dedupeKey, t);
              }
            }
          });

          const condensedOneOffAndExpiredShifts = Array.from(dedupedByKey.values()).sort((a, b) => {
            const dateA = String(a.one_off_date || a.end_date || a.start_date || '').split('T')[0];
            const dateB = String(b.one_off_date || b.end_date || b.start_date || '').split('T')[0];
            if (dateA !== dateB) return dateB.localeCompare(dateA);
            return String(b.start_time || '').localeCompare(String(a.start_time || ''));
          });

          return (
            <div
              className={`relative px-3 ${
                isGlassActive ? 'bg-[#0d1117]/60' : 'bg-[#0d1117]'
              } border-t border-white/[0.08] shrink-0 transition-all duration-200 ${
                isBottomSummaryExpanded ? 'pt-3 pb-2.5' : 'py-[7px]'
              }`}
            >
              {/* Top-Center Expand / Collapse Arrow Toggle Button */}
              <button
                type="button"
                onClick={() => setIsBottomSummaryExpanded(prev => !prev)}
                title={isBottomSummaryExpanded ? 'Collapse bottom summary section' : 'Expand bottom summary section'}
                className="absolute -top-3 left-1/2 -translate-x-1/2 z-30 flex items-center justify-center px-3.5 h-5 rounded-full bg-[#161b22] hover:bg-[#1f2630] border border-white/[0.15] hover:border-brand-teal/60 text-zinc-300 hover:text-brand-teal shadow-lg transition-all cursor-pointer group"
              >
                {isBottomSummaryExpanded ? (
                  <ChevronDown className="w-3.5 h-3.5 transition-transform group-hover:translate-y-0.2" />
                ) : (
                  <ChevronUp className="w-3.5 h-3.5 transition-transform group-hover:-translate-y-0.2" />
                )}
              </button>

              {miniCalMonthOffset !== 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setMiniCalMonthOffset(0);
                    setHoveredMiniCalDay(null);
                  }}
                  title={`Return mini-calendars to ${activeQuarter.label}`}
                  className="absolute -top-3.5 right-9 z-30 flex items-center gap-1 px-2.5 h-5 rounded-md bg-[#161b22] hover:bg-[#1f2630] border border-brand-teal/45 hover:border-brand-teal text-[10px] font-medium text-brand-teal shadow-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="w-2.5 h-2.5 shrink-0" />
                  <span>Back to {activeQuarter.shortLabel}</span>
                </button>
              )}

              <div className="flex items-start justify-between gap-2.5">
                {/* Left Area: Funding Stream Summary Cards + One-Off / Cancelled / Expired Fixed Summary Card */}
                <div
                  className={`flex flex-wrap items-start content-start gap-2.5 min-w-0 flex-1 overflow-y-auto custom-scrollbar transition-all duration-200 ${
                    isBottomSummaryExpanded ? 'max-h-[275px]' : 'max-h-[116px]'
                  }`}
                >
                  {isClientHomeCare && homeCareQuarterlySummary && (
                    <>
                    {/* Card 1: ON — Ongoing Funds Summary Card */}
                    {(() => {
                      const alloc = Math.max(0.01, homeCareQuarterlySummary.totalOnAllocation);
                      const plannedVal = homeCareQuarterlySummary.fullQuarterPlannedOnDrawdown;
                      const spentVal = homeCareQuarterlySummary.actualOnSpentToDate;
                      // Remaining is strictly Allocated - Actual Spent (plus actual HC overflow only if actual Spent exceeds ON Alloc)
                      const remVal = homeCareQuarterlySummary.actualOnRemaining;
                      const projVal = homeCareQuarterlySummary.scheduleProjectedOnSpend;

                      const plannedPct = Math.min(100, Math.max(0, Math.round((plannedVal / alloc) * 100)));
                      const spentPct = Math.min(100, Math.max(0, Math.round((spentVal / alloc) * 100)));
                      const remPct = Math.min(100, Math.max(0, Math.round((Math.max(0, remVal) / alloc) * 100)));
                      const projPct = Math.min(100, Math.max(0, Math.round((projVal / alloc) * 100)));

                      const hasPlannedOverflowToHc = homeCareQuarterlySummary.plannedHcOverflowUsed > 0;
                      const hasPlannedUnfundedOverrun = homeCareQuarterlySummary.plannedUnfundedDeficit > 0;

                      const plannedBarColor = hasPlannedUnfundedOverrun
                        ? 'bg-red-400'
                        : hasPlannedOverflowToHc
                        ? 'bg-amber-400'
                        : 'bg-indigo-400';

                      const projBarColor =
                        homeCareQuarterlySummary.projectedUnfundedDeficit > 0
                          ? 'bg-red-400'
                          : homeCareQuarterlySummary.projectedHcOverflowUsed > 0
                          ? 'bg-amber-400'
                          : 'bg-brand-green';

                      return (
                        <div
                          className={`w-[360px] h-[116px] shrink-0 bg-[#121214] border rounded-lg px-2.5 py-[7px] flex flex-col justify-between ${
                            homeCareQuarterlySummary.actualUnfundedOnDeficit > 0 || hasPlannedUnfundedOverrun
                              ? 'border-red-500/40'
                              : hasPlannedOverflowToHc || homeCareQuarterlySummary.actualHcOverflowUsed > 0
                              ? 'border-amber-500/40'
                              : 'border-brand-teal/30'
                          }`}
                        >
                          {/* Top Row: Stream Title on Left, Total Allocated on Top-Right */}
                          <div className="flex items-center justify-between gap-2 pb-0.5 border-b border-white/[0.06] shrink-0">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="text-[9.5px] font-mono font-bold px-1.5 py-0.2 rounded bg-brand-teal/15 text-brand-teal border border-brand-teal/30 shrink-0">
                                ON
                              </span>
                              <span className="text-[10.5px] font-semibold uppercase tracking-wider text-zinc-200 truncate">
                                Ongoing Funds ({activeQuarter.shortLabel})
                              </span>
                              {homeCareQuarterlySummary.actualUnfundedOnDeficit > 0 ? (
                                <span className="text-[9.5px] font-semibold px-1 py-0.2 rounded bg-red-500/15 text-red-400 border border-red-500/30 shrink-0">
                                  Over
                                </span>
                              ) : hasPlannedUnfundedOverrun ? (
                                <span
                                  className="text-[9.5px] font-semibold px-1 py-0.2 rounded bg-red-500/15 text-red-400 border border-red-500/30 shrink-0"
                                  title={
                                    hasPlannedOverflowToHc
                                      ? `Planned roster exceeds ON by ${formatCurrency(homeCareQuarterlySummary.plannedOnOverrun)} (${formatCurrency(homeCareQuarterlySummary.plannedHcOverflowUsed)} overflows to HC; ${formatCurrency(homeCareQuarterlySummary.plannedUnfundedDeficit)} unfunded)`
                                      : `Planned roster exceeds ON allocation by ${formatCurrency(homeCareQuarterlySummary.plannedOnOverrun)}`
                                  }
                                >
                                  ⚠️ Planned Over
                                </span>
                              ) : hasPlannedOverflowToHc ? (
                                <span
                                  className="text-[9.5px] font-semibold px-1 py-0.2 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30 shrink-0"
                                  title={`Planned roster exceeds ON allocation by ${formatCurrency(homeCareQuarterlySummary.plannedHcOverflowUsed)} — will overflow into HC Home Care Account`}
                                >
                                  ⚠️ Planned → HC
                                </span>
                              ) : null}
                            </div>
                            <div className="text-right shrink-0">
                              <span className="text-[9.5px] uppercase tracking-wider text-zinc-500 mr-1">Alloc:</span>
                              <span className="text-[11.5px] font-bold font-mono text-white">
                                {formatCurrency(homeCareQuarterlySummary.totalOnAllocation)}
                              </span>
                            </div>
                          </div>

                          {/* 4 Horizontal Bar Graph Lines: Planned, Spent, Remaining, Projected */}
                          <div className="space-y-0.5">
                            {/* Line 1: Planned */}
                            <div
                              className="flex items-center gap-2 text-[10.5px] leading-tight"
                              title={
                                homeCareQuarterlySummary.plannedOnOverrun > 0
                                  ? `Planned exceeds ON allocation by ${formatCurrency(homeCareQuarterlySummary.plannedOnOverrun)} (${formatCurrency(homeCareQuarterlySummary.plannedHcOverflowUsed)} overflows to HC)`
                                  : undefined
                              }
                            >
                              <span className="w-14 text-zinc-400 font-medium shrink-0">Planned</span>
                              <div className="flex-1 h-[7px] bg-black/50 rounded-full overflow-hidden border border-white/[0.05]">
                                <div
                                  className={`h-full rounded-full transition-all ${plannedBarColor}`}
                                  style={{ width: `${plannedPct}%` }}
                                />
                              </div>
                              <span
                                className={`w-20 text-right font-mono font-semibold shrink-0 ${
                                  hasPlannedUnfundedOverrun
                                    ? 'text-red-400'
                                    : hasPlannedOverflowToHc
                                    ? 'text-amber-300'
                                    : 'text-zinc-200'
                                }`}
                              >
                                {formatCurrency(plannedVal)}
                              </span>
                            </div>

                            {/* Line 2: Spent */}
                            <div className="flex items-center gap-2 text-[10.5px] leading-tight">
                              <span className="w-14 text-zinc-400 font-medium shrink-0">Spent</span>
                              <div className="flex-1 h-[7px] bg-black/50 rounded-full overflow-hidden border border-white/[0.05]">
                                <div
                                  className="h-full bg-sky-400 rounded-full transition-all"
                                  style={{ width: `${spentPct}%` }}
                                />
                              </div>
                              <span className="w-20 text-right font-mono font-semibold text-zinc-200 shrink-0">
                                {formatCurrency(spentVal)}
                              </span>
                            </div>

                            {/* Line 3: Remaining */}
                            <div
                              className="flex items-center gap-2 text-[10.5px] leading-tight"
                              title={`Allocated (${formatCurrency(homeCareQuarterlySummary.totalOnAllocation)}) − Spent (${formatCurrency(spentVal)}) = ${formatCurrency(remVal)}`}
                            >
                              <span className="w-14 text-zinc-400 font-medium shrink-0">Remaining</span>
                              <div className="flex-1 h-[7px] bg-black/50 rounded-full overflow-hidden border border-white/[0.05]">
                                <div
                                  className={`h-full rounded-full transition-all ${remVal < 0 ? 'bg-red-400' : 'bg-brand-teal'}`}
                                  style={{ width: `${remPct}%` }}
                                />
                              </div>
                              <span
                                className={`w-20 text-right font-mono font-semibold shrink-0 ${
                                  remVal < 0 ? 'text-red-400' : 'text-brand-teal'
                                }`}
                              >
                                {formatCurrency(remVal)}
                              </span>
                            </div>

                            {/* Line 4: Projected */}
                            <div className="flex items-center gap-2 text-[10.5px] leading-tight">
                              <span className="w-14 text-zinc-400 font-medium shrink-0">Projected</span>
                              <div className="flex-1 h-[7px] bg-black/50 rounded-full overflow-hidden border border-white/[0.05]">
                                <div
                                  className={`h-full rounded-full transition-all ${projBarColor}`}
                                  style={{ width: `${projPct}%` }}
                                />
                              </div>
                              <span
                                className={`w-20 text-right font-mono font-semibold shrink-0 ${
                                  homeCareQuarterlySummary.projectedUnfundedDeficit > 0
                                    ? 'text-red-400'
                                    : homeCareQuarterlySummary.projectedHcOverflowUsed > 0
                                    ? 'text-amber-300'
                                    : 'text-brand-green'
                                }`}
                              >
                                {formatCurrency(projVal)}
                              </span>
                            </div>

                            {/* Line 5: Spare Hourly Capacity Helper */}
                            {(() => {
                              let refWeekdayBaseRate = 80;
                              const weekdayShift = currentTemplateList.find(
                                t => t.day_of_week >= 1 && t.day_of_week <= 5 && Array.isArray(t.servicesData) && t.servicesData.length > 0
                              );
                              if (weekdayShift?.servicesData?.[0]) {
                                const sd = weekdayShift.servicesData[0];
                                const sDet = getServiceDetails(String(sd.serviceId), weekdayShift.day_of_week, weekdayShift.start_time);
                                const candidateRate =
                                  sd.rateOverride !== undefined && sd.rateOverride !== null && sd.rateOverride !== ''
                                    ? Number(sd.rateOverride)
                                    : sDet.rate;
                                if (candidateRate > 0) refWeekdayBaseRate = candidateRate;
                              }
                              const hourlyDrawdown = Math.max(1, applyShiftDrawdownFees(refWeekdayBaseRate));
                              const unplannedCapacityLeft = Math.max(0, homeCareQuarterlySummary.totalOnAllocation - plannedVal);
                              const spareTotalHours = unplannedCapacityLeft / hourlyDrawdown;
                              const remWeeks = Math.max(1, homeCareQuarterlySummary.daysRemaining / 7);
                              const spareWeeklyHours = spareTotalHours / remWeeks;

                              return (
                                <div
                                  className="pt-0.5 mt-0.5 border-t border-white/[0.06] flex items-center justify-between text-[9.5px] font-mono leading-tight"
                                  title={`Estimated additional unplanned weekday hours available in ${activeQuarter.shortLabel} before exceeding ON allocation at $${refWeekdayBaseRate.toFixed(2)}/hr base (${formatCurrency(hourlyDrawdown)}/hr incl. fees)`}
                                >
                                  <span className="text-zinc-400">Spare Capacity (@ ${refWeekdayBaseRate.toFixed(0)}/hr):</span>
                                  <span className={unplannedCapacityLeft > 0 ? 'text-brand-teal font-semibold' : 'text-zinc-500'}>
                                    {unplannedCapacityLeft > 0
                                      ? `≈ ${spareTotalHours.toFixed(1)} hrs (~${spareWeeklyHours.toFixed(1)} hrs/wk)`
                                      : '0.0 hrs'}
                                  </span>
                                </div>
                              );
                            })()}
                          </div>
                        </div>
                      );
                    })()}

                    {/* Card 2 (HC — Home Care Account) & Cards 3+ (Any Other Additional Funding Streams) */}
                    {homeCareQuarterlySummary.additionalStreamsSummary.map(s => {
                      const isHc = s.code === 'HC';
                      const cleanTitle = s.name.replace(new RegExp(`^${s.code}\\s*[-—]?\\s*`, 'i'), '');
                      const alloc = Math.max(0.01, s.allocated);
                      const plannedOverflowVal = (s as any).plannedOnOverflowDraw || 0;
                      const actualOverflowVal = (s as any).actualOnOverflowDraw || 0;
                      const plannedVal = round2(s.plannedFullQuarter + plannedOverflowVal);
                      const spentVal = s.actualSpent;
                      const remVal =
                        (s as any).actualRemaining !== undefined
                          ? (s as any).actualRemaining
                          : round2(s.allocated - s.actualSpent);

                      const plannedPct = s.allocated > 0 ? Math.min(100, Math.max(0, Math.round((plannedVal / alloc) * 100))) : 0;
                      const spentPct = s.allocated > 0 ? Math.min(100, Math.max(0, Math.round((spentVal / alloc) * 100))) : 0;
                      const remPct = s.allocated > 0 ? Math.min(100, Math.max(0, Math.round((Math.max(0, remVal) / alloc) * 100))) : 0;

                      return (
                        <div
                          key={s.code}
                          className={`w-[360px] h-[116px] shrink-0 bg-[#121214] border rounded-lg px-2.5 py-[7px] flex flex-col justify-between ${
                            remVal < 0
                              ? 'border-red-500/40'
                              : plannedOverflowVal > 0 || actualOverflowVal > 0
                              ? 'border-amber-500/40'
                              : isHc
                              ? 'border-sky-500/30'
                              : 'border-indigo-500/30'
                          }`}
                        >
                          {/* Top Row: Stream Title on Left, Total Allocated on Top-Right */}
                          <div className="flex items-center justify-between gap-2 pb-0.5 border-b border-white/[0.06] shrink-0">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span
                                className={`text-[9.5px] font-mono font-bold px-1.5 py-0.2 rounded shrink-0 border ${
                                  isHc
                                    ? 'bg-sky-500/15 text-sky-300 border-sky-500/30'
                                    : 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30'
                                }`}
                              >
                                {s.code}
                              </span>
                              <span
                                className="text-[10.5px] font-semibold uppercase tracking-wider text-zinc-200 truncate"
                                title={cleanTitle}
                              >
                                {cleanTitle}
                              </span>
                              {isHc && (
                                <span
                                  className={`text-[9.5px] font-medium px-1 py-0.2 rounded border shrink-0 ${
                                    plannedOverflowVal > 0 || actualOverflowVal > 0 || (s as any).hcCoveredAmount > 0
                                      ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                                      : 'bg-sky-500/15 text-sky-300 border-sky-500/30'
                                  }`}
                                  title={
                                    actualOverflowVal > 0
                                      ? `Actual ON Spent has overflowed into HC by ${formatCurrency(actualOverflowVal)}`
                                      : plannedOverflowVal > 0
                                      ? `Warning: Planned ON schedule overflows into HC by ${formatCurrency(plannedOverflowVal)} (Remaining HC balance is not reduced until actual ON Spent overflows)`
                                      : (s as any).hcCoveredAmount > 0
                                      ? `Drawn ${formatCurrency((s as any).hcCoveredAmount)} first for AT/HM items before AT/HM streams`
                                      : 'Linked to ON Ongoing Funds & AT/HM for priority drawdown'
                                  }
                                >
                                  {actualOverflowVal > 0
                                    ? '⚡ ON Overflow'
                                    : plannedOverflowVal > 0
                                    ? '⚠️ Planned Overflow'
                                    : (s as any).hcCoveredAmount > 0
                                    ? '⚡ AT/HM Draw'
                                    : '🔗 Linked ON'}
                                </span>
                              )}
                              {(s.code === 'AT' || s.code === 'HM') && (s as any).atHmFeeConfig && (
                                <span
                                  className="text-[8.5px] font-mono font-medium px-1 py-0.2 rounded border bg-indigo-500/15 text-indigo-300 border-indigo-500/30 shrink-0"
                                  title={`Trilogy Care ${s.code} Caps: Care Coord lower of ${(s as any).atHmFeeConfig.careCoordPercent}% or $${(s as any).atHmFeeConfig.careCoordCap} • Service Loading lower of ${(s as any).atHmFeeConfig.serviceLoadingPercent}% or $${(s as any).atHmFeeConfig.serviceLoadingCap} (HC drawn down first)`}
                                >
                                  CC ≤${(s as any).atHmFeeConfig.careCoordCap} • Load ≤${(s as any).atHmFeeConfig.serviceLoadingCap}
                                </span>
                              )}
                            </div>
                            <div className="text-right shrink-0">
                              <span className="text-[9.5px] uppercase tracking-wider text-zinc-500 mr-1">Alloc:</span>
                              <span className="text-[11.5px] font-bold font-mono text-white">
                                {formatCurrency(s.allocated)}
                              </span>
                            </div>
                          </div>

                          {/* 3 Horizontal Bar Graph Lines: Planned, Spent, Remaining */}
                          <div className="space-y-1.5 my-auto">
                            {/* Line 1: Planned */}
                            <div
                              className="flex items-center gap-2 text-[10.5px] leading-tight"
                              title={
                                isHc && plannedOverflowVal > 0
                                  ? `Includes ${formatCurrency(plannedOverflowVal)} planned overflow from ON Ongoing Funds`
                                  : undefined
                              }
                            >
                              <span className="w-14 text-zinc-400 font-medium shrink-0">Planned</span>
                              <div className="flex-1 h-[7px] bg-black/50 rounded-full overflow-hidden border border-white/[0.05]">
                                <div
                                  className={`h-full rounded-full transition-all ${
                                    plannedOverflowVal > 0 ? 'bg-amber-400' : 'bg-indigo-400'
                                  }`}
                                  style={{ width: `${plannedPct}%` }}
                                />
                              </div>
                              <span
                                className={`w-20 text-right font-mono font-semibold shrink-0 ${
                                  plannedOverflowVal > 0 ? 'text-amber-300' : 'text-zinc-200'
                                }`}
                              >
                                {formatCurrency(plannedVal)}
                              </span>
                            </div>

                            {/* Line 2: Spent */}
                            <div className="flex items-center gap-2 text-[10.5px] leading-tight">
                              <span className="w-14 text-zinc-400 font-medium shrink-0">Spent</span>
                              <div className="flex-1 h-[7px] bg-black/50 rounded-full overflow-hidden border border-white/[0.05]">
                                <div
                                  className="h-full bg-sky-400 rounded-full transition-all"
                                  style={{ width: `${spentPct}%` }}
                                />
                              </div>
                              <span className="w-20 text-right font-mono font-semibold text-zinc-200 shrink-0">
                                {formatCurrency(spentVal)}
                              </span>
                            </div>

                            {/* Line 3: Remaining */}
                            <div
                              className="flex items-center gap-2 text-[10.5px] leading-tight"
                              title={`Allocated (${formatCurrency(s.allocated)}) − Spent (${formatCurrency(spentVal)}) = ${formatCurrency(remVal)}`}
                            >
                              <span className="w-14 text-zinc-400 font-medium shrink-0">Remaining</span>
                              <div className="flex-1 h-[7px] bg-black/50 rounded-full overflow-hidden border border-white/[0.05]">
                                <div
                                  className={`h-full rounded-full transition-all ${
                                    remVal < 0 ? 'bg-red-400' : isHc ? 'bg-sky-300' : 'bg-brand-teal'
                                  }`}
                                  style={{ width: `${remPct}%` }}
                                />
                              </div>
                              <span
                                className={`w-20 text-right font-mono font-semibold shrink-0 ${
                                  remVal < 0 ? 'text-red-400' : isHc ? 'text-sky-300' : 'text-brand-teal'
                                }`}
                              >
                                {formatCurrency(remVal)}
                              </span>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                    </>
                  )}

                  {/* Moved Left Next to Funding Stream Cards: ONE-OFF | CANCELLED | EXPIRED FIXED */}
                  {(() => {
                  const SHORT_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

                  let totalOneOffQtrDrawdown = 0;
                  let totalExpiredFixedQtrDrawdown = 0;
                  let totalCancelledQtrDrawdown = 0;

                  const oneOffItems: any[] = [];
                  const expiredFixedItems: any[] = [];

                  condensedOneOffAndExpiredShifts.forEach(t => {
                    const sType: ScheduleType = (t.schedule_type as ScheduleType) || 'ONGOING';
                    const linkedStatus =
                      sType === 'ONE_OFF' && t.linked_shift_status
                        ? String(t.linked_shift_status).toUpperCase()
                        : '';
                    // Cancelled shifts are displayed in the dedicated CANCELLED tab
                    if (sType === 'ONE_OFF' && linkedStatus === 'CANCELLED') {
                      return;
                    }
                    const shiftFreq = getShiftFrequency(t);
                    const qOccurrences = countShiftOccurrencesInRange(
                      t,
                      quarterWindowStart,
                      quarterWindowEnd,
                      shiftFreq
                    );
                    const { baseTotal, drawdownTotal } = getTemplateShiftOccurrenceBreakdown(t);
                    const qtrEst = drawdownTotal * qOccurrences;
                    const itemObj = {
                      t,
                      sType,
                      shiftFreq,
                      qOccurrences,
                      baseTotal,
                      drawdownTotal,
                      qtrEst,
                      isCancelledTabItem: false
                    };
                    if (sType === 'ONE_OFF') {
                      totalOneOffQtrDrawdown += qtrEst;
                      oneOffItems.push(itemObj);
                    } else {
                      totalExpiredFixedQtrDrawdown += qtrEst;
                      expiredFixedItems.push(itemObj);
                    }
                  });

                  const cancelledItems = [...cancelledShiftsInQuarter]
                    .sort((a, b) => {
                      const dateA = String(a.one_off_date || a.start_date || '').split('T')[0];
                      const dateB = String(b.one_off_date || b.start_date || '').split('T')[0];
                      if (dateA !== dateB) return dateB.localeCompare(dateA);
                      return String(b.start_time || '').localeCompare(String(a.start_time || ''));
                    })
                    .map(t => {
                      const { baseTotal, drawdownTotal } = getTemplateShiftOccurrenceBreakdown(t);
                      const isBilled = Boolean(t.is_billed_cancellation);
                      const qtrEst = isBilled ? drawdownTotal : 0;
                      const effectiveBase = isBilled ? baseTotal : 0;
                      totalCancelledQtrDrawdown += qtrEst;
                      return {
                        t,
                        sType: 'ONE_OFF' as ScheduleType,
                        shiftFreq: 'One-Off',
                        qOccurrences: 1,
                        baseTotal: effectiveBase,
                        unbilledOriginalBase: baseTotal,
                        unbilledOriginalDrawdown: drawdownTotal,
                        drawdownTotal: qtrEst,
                        qtrEst,
                        isCancelledTabItem: true,
                        isBilledCancellation: isBilled
                      };
                    });

                  const activeTabItems =
                    rightSummaryTab === 'ONE_OFF'
                      ? oneOffItems
                      : rightSummaryTab === 'CANCELLED'
                      ? cancelledItems
                      : expiredFixedItems;

                  const activeTabTotalQtrDrawdown =
                    rightSummaryTab === 'ONE_OFF'
                      ? totalOneOffQtrDrawdown
                      : rightSummaryTab === 'CANCELLED'
                      ? totalCancelledQtrDrawdown
                      : totalExpiredFixedQtrDrawdown;

                  const cardBorderClass =
                    rightSummaryTab === 'ONE_OFF'
                      ? 'border-amber-500/30'
                      : rightSummaryTab === 'CANCELLED'
                      ? 'border-red-500/30'
                      : 'border-purple-500/30';

                  return (
                    <div
                      className={`shrink-0 bg-[#121214] border ${cardBorderClass} rounded-lg px-2.5 py-[7px] flex flex-col transition-all duration-200 ${
                        isBottomSummaryExpanded
                          ? 'w-[650px] max-w-full h-[275px]'
                          : 'w-[590px] max-w-full h-[116px]'
                      }`}
                    >
                      {/* Top Header Row with 3 Category Tabs */}
                      <div className="flex items-center justify-between gap-2.5 mb-1 pb-1 border-b border-white/[0.06] shrink-0">
                        <div className="flex items-center gap-1 min-w-0">
                          {/* Tab 1: ONE-OFF */}
                          <button
                            type="button"
                            onClick={() => setRightSummaryTab('ONE_OFF')}
                            className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wider inline-flex items-center gap-1.5 border transition-colors cursor-pointer ${
                              rightSummaryTab === 'ONE_OFF'
                                ? 'bg-amber-500/20 text-amber-300 border-amber-500/40 shadow-sm'
                                : 'bg-[#09090b]/70 text-zinc-400 border-white/[0.08] hover:text-zinc-200 hover:bg-white/[0.04]'
                            }`}
                          >
                            <span>ONE-OFF</span>
                            <span
                              className={`text-[9px] font-mono px-1 py-0.1 rounded-full ${
                                rightSummaryTab === 'ONE_OFF'
                                  ? 'bg-amber-500/25 text-amber-200'
                                  : 'bg-zinc-800 text-zinc-400'
                              }`}
                            >
                              {oneOffItems.length}
                            </span>
                          </button>

                          {/* Tab 2: CANCELLED */}
                          <button
                            type="button"
                            onClick={() => setRightSummaryTab('CANCELLED')}
                            className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wider inline-flex items-center gap-1.5 border transition-colors cursor-pointer ${
                              rightSummaryTab === 'CANCELLED'
                                ? 'bg-red-500/20 text-red-300 border-red-500/40 shadow-sm'
                                : 'bg-[#09090b]/70 text-zinc-400 border-white/[0.08] hover:text-zinc-200 hover:bg-white/[0.04]'
                            }`}
                          >
                            <span>CANCELLED</span>
                            <span
                              className={`text-[9px] font-mono px-1 py-0.1 rounded-full ${
                                rightSummaryTab === 'CANCELLED'
                                  ? 'bg-red-500/25 text-red-200'
                                  : 'bg-zinc-800 text-zinc-400'
                              }`}
                            >
                              {cancelledItems.length}
                            </span>
                          </button>

                          {/* Tab 3: EXPIRED FIXED DATES */}
                          <button
                            type="button"
                            onClick={() => setRightSummaryTab('EXPIRED_FIXED')}
                            className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wider inline-flex items-center gap-1.5 border transition-colors cursor-pointer ${
                              rightSummaryTab === 'EXPIRED_FIXED'
                                ? 'bg-purple-500/20 text-purple-300 border-purple-500/40 shadow-sm'
                                : 'bg-[#09090b]/70 text-zinc-400 border-white/[0.08] hover:text-zinc-200 hover:bg-white/[0.04]'
                            }`}
                          >
                            <span>EXPIRED FIXED DATES</span>
                            <span
                              className={`text-[9px] font-mono px-1 py-0.1 rounded-full ${
                                rightSummaryTab === 'EXPIRED_FIXED'
                                  ? 'bg-purple-500/25 text-purple-200'
                                  : 'bg-zinc-800 text-zinc-400'
                              }`}
                            >
                              {expiredFixedItems.length}
                            </span>
                          </button>
                        </div>

                        {isClientHomeCare && (
                          <div className="text-right shrink-0">
                            <span className="text-[9.5px] uppercase tracking-wider text-zinc-500 mr-1">
                              {rightSummaryTab === 'CANCELLED' ? 'Billed Qtr Est:' : 'Qtr Est:'}
                            </span>
                            <span
                              className={`text-[11.5px] font-bold font-mono ${
                                rightSummaryTab === 'ONE_OFF'
                                  ? 'text-amber-300'
                                  : rightSummaryTab === 'CANCELLED'
                                  ? 'text-red-300'
                                  : 'text-purple-300'
                              }`}
                            >
                              {formatCurrency(activeTabTotalQtrDrawdown)}
                            </span>
                          </div>
                        )}
                      </div>

                      {/* Condensed / Expanded Scrollable List */}
                      {activeTabItems.length === 0 ? (
                        <div className="flex-1 flex items-center justify-center text-[10.5px] text-zinc-500 italic py-2">
                          {rightSummaryTab === 'ONE_OFF'
                            ? `No one-off shifts in ${activeQuarter.shortLabel}.`
                            : rightSummaryTab === 'CANCELLED'
                            ? `No cancelled shifts in ${activeQuarter.shortLabel}.`
                            : `No expired fixed-date shifts in ${activeQuarter.shortLabel}.`}
                        </div>
                      ) : (
                        <div
                          className={`overflow-y-auto custom-scrollbar pr-0.5 space-y-1 transition-all duration-200 ${
                            isBottomSummaryExpanded ? 'max-h-[245px]' : 'max-h-[82px]'
                          }`}
                        >
                          {activeTabItems.map((item: any) => {
                            const {
                              t,
                              sType,
                              shiftFreq,
                              qOccurrences,
                              baseTotal,
                              qtrEst,
                              isCancelledTabItem,
                              isBilledCancellation,
                              unbilledOriginalDrawdown
                            } = item;
                            const linkedStatus =
                              sType === 'ONE_OFF' && t.linked_shift_status
                                ? String(t.linked_shift_status).toUpperCase()
                                : '';
                            const isOneOffLocked =
                              isCancelledTabItem ||
                              (sType === 'ONE_OFF' &&
                                (linkedStatus === 'COMPLETED' ||
                                  linkedStatus === 'IN_PROGRESS' ||
                                  linkedStatus === 'CANCELLED'));
                            const isTimelessManualInvoice =
                              Boolean(t.is_manual_invoice) && t.start_time === '00:00' && t.end_time === '00:00';
                            const staffDisplayName =
                              `${t.staff_first_name || ''} ${t.staff_last_name || ''}`.trim() ||
                              t.custom_staff_name ||
                              (t.is_manual_invoice ? 'Manual Invoice' : 'Unassigned');
                            const dayLabel = SHORT_DAYS[Number(t.day_of_week)] || '';

                            // Service summary & funding stream badges
                            const serviceNames: string[] = [];
                            const streamCodesSet = new Set<string>();
                            if (Array.isArray(t.servicesData) && t.servicesData.length > 0) {
                              t.servicesData.forEach((sd: any) => {
                                const { name, fundingStream } = getServiceDetails(
                                  String(sd.serviceId),
                                  t.day_of_week,
                                  t.start_time
                                );
                                serviceNames.push(sd.customName || name || 'Service');
                                const resolvedStreamStr = resolveShiftServiceFundingStream(
                                  sd.fundingStream,
                                  fundingStream
                                );
                                parseFundingStreamCodes(resolvedStreamStr).forEach(c => streamCodesSet.add(c));
                              });
                            } else if (t.service_name) {
                              serviceNames.push(t.service_name);
                            }
                            const serviceSummaryText = serviceNames.join(', ') || 'Service';
                            const streamCodes = Array.from(streamCodesSet);

                            return (
                              <div
                                key={t.id}
                                className="flex items-center justify-between gap-3 px-2 py-1 rounded bg-[#09090b] border border-white/[0.08] hover:border-white/[0.2] transition-colors text-[10.5px]"
                              >
                                {/* Left: Schedule Badge + Time + Staff + Service */}
                                <div className="flex items-center gap-1.5 min-w-0">
                                  {isCancelledTabItem ? (
                                    <span
                                      className={`text-[9px] font-semibold uppercase px-1.5 py-[2px] rounded border leading-none shrink-0 ${
                                        t.was_recurring_shift
                                          ? 'bg-red-500/15 text-red-300 border-red-500/30'
                                          : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                                      }`}
                                      title={
                                        t.was_recurring_shift
                                          ? 'Cancelled Recurring Shift'
                                          : 'Cancelled One-Off Shift'
                                      }
                                    >
                                      {t.was_recurring_shift ? 'RECURRING' : 'ONCE OFF'}{' '}
                                      {t.one_off_date ? `• ${dayLabel} ${formatShortDate(t.one_off_date)}` : `• ${dayLabel}`}
                                    </span>
                                  ) : sType === 'ONE_OFF' ? (
                                    <span className="text-[9px] font-semibold uppercase px-1.5 py-[2px] rounded bg-amber-500/15 text-amber-300 border border-amber-500/30 leading-none shrink-0">
                                      ONCE OFF {t.one_off_date ? `• ${dayLabel} ${formatShortDate(t.one_off_date)}` : `• ${dayLabel}`}
                                    </span>
                                  ) : (
                                    <span
                                      className="text-[9px] font-semibold uppercase px-1.5 py-[2px] rounded bg-purple-500/15 text-purple-300 border border-purple-500/30 leading-none shrink-0"
                                      title={`Expired Fixed Shift (${shiftFreq} • ${qOccurrences} shifts in ${activeQuarter.shortLabel})`}
                                    >
                                      FIXED ENDED • {dayLabel}{' '}
                                      {t.start_date && t.end_date
                                        ? `${formatShortDate(t.start_date)}–${formatShortDate(t.end_date)}`
                                        : ''}
                                    </span>
                                  )}

                                  <span className="font-mono font-bold text-zinc-100 shrink-0">
                                    {isTimelessManualInvoice ? 'INV' : `${t.start_time}–${t.end_time}`}
                                  </span>

                                  <span
                                    className={`text-[9.5px] px-1.5 py-[1px] rounded bg-zinc-800/80 border border-white/[0.08] text-zinc-300 truncate shrink-0 ${
                                      isBottomSummaryExpanded ? 'max-w-[160px]' : 'max-w-[100px]'
                                    }`}
                                    title={`Staff / Provider: ${staffDisplayName}`}
                                  >
                                    {staffDisplayName}
                                  </span>

                                  <span
                                    className={`text-zinc-200 font-medium truncate ${
                                      isBottomSummaryExpanded ? 'max-w-[300px]' : 'max-w-[175px]'
                                    }`}
                                    title={serviceSummaryText}
                                  >
                                    {serviceSummaryText}
                                  </span>
                                </div>

                                {/* Right: Stream Codes + Status + Cost + Actions */}
                                <div className="flex items-center gap-1.5 shrink-0">
                                  {isClientHomeCare && streamCodes.length > 0 && (
                                    <div className="flex items-center gap-0.5">
                                      {streamCodes.map(code => (
                                        <span
                                          key={code}
                                          className={`text-[8px] font-mono font-semibold px-1 py-0.2 rounded border ${
                                            code === 'ON'
                                              ? 'bg-brand-teal/15 text-brand-teal border-brand-teal/30'
                                              : code === 'HC'
                                              ? 'bg-sky-500/15 text-sky-300 border-sky-500/30'
                                              : code === 'AT' || code === 'AS'
                                              ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                                              : code === 'HM'
                                              ? 'bg-purple-500/15 text-purple-300 border-purple-500/30'
                                              : 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30'
                                          }`}
                                        >
                                          {code}
                                        </span>
                                      ))}
                                    </div>
                                  )}

                                  {t.is_manual_invoice && (
                                    <span
                                      className="text-[8.5px] font-mono font-semibold uppercase px-1 py-[2px] rounded bg-sky-500/15 text-sky-300 border border-sky-500/30 leading-none"
                                      title={t.invoice_number ? `Manual Invoice ${t.invoice_number}` : 'Manual Invoice'}
                                    >
                                      {t.invoice_number ? `INV ${t.invoice_number}` : 'INVOICE'}
                                    </span>
                                  )}

                                  {isCancelledTabItem ? (
                                    <span
                                      className={`text-[8.5px] font-mono font-semibold uppercase px-1 py-[2px] rounded border leading-none ${
                                        isBilledCancellation
                                          ? 'bg-red-500/15 text-red-300 border-red-500/30'
                                          : 'bg-zinc-800/80 text-zinc-400 border-white/[0.12]'
                                      }`}
                                      title={
                                        isBilledCancellation
                                          ? 'Cancelled with < 24 hours notice (Invoiced & charged to funding)'
                                          : 'Cancelled with > 24 hours notice (No charge to funding)'
                                      }
                                    >
                                      {isBilledCancellation ? 'CANCELLED (<24H) 🔒' : 'CANCELLED (>24H)'}
                                    </span>
                                  ) : (
                                    linkedStatus && (
                                      <span
                                        className={`text-[8.5px] font-mono font-semibold uppercase px-1 py-[2px] rounded border leading-none ${
                                          linkedStatus === 'COMPLETED' || linkedStatus === 'IN_PROGRESS'
                                            ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                                            : linkedStatus === 'PUBLISHED'
                                            ? 'bg-sky-500/15 text-sky-300 border-sky-500/30'
                                            : linkedStatus === 'CANCELLED'
                                            ? 'bg-red-500/15 text-red-300 border-red-500/30'
                                            : 'bg-zinc-700/40 text-zinc-300 border-white/[0.12]'
                                        }`}
                                        title={`Calendar Shift Status: ${linkedStatus}`}
                                      >
                                        {linkedStatus === 'IN_PROGRESS' ? 'IN PROG' : linkedStatus}
                                        {isOneOffLocked ? ' 🔒' : ''}
                                      </span>
                                    )
                                  )}

                                  <span
                                    className={`text-[10px] font-mono font-semibold shrink-0 ${
                                      isCancelledTabItem && !isBilledCancellation
                                        ? 'text-zinc-500'
                                        : 'text-brand-teal'
                                    }`}
                                    title={
                                      isCancelledTabItem && !isBilledCancellation
                                        ? `> 24h Notice Given — No Charge ($0.00 billed • Normal shift value: ${formatCurrency(unbilledOriginalDrawdown || 0)})`
                                        : isClientHomeCare
                                        ? `Base: ${formatCurrency(baseTotal)} • ${qOccurrences} shift${qOccurrences === 1 ? '' : 's'} in ${activeQuarter.shortLabel} • Qtr Est (incl. fees): ${formatCurrency(qtrEst)}`
                                        : `Shift Value: ${formatCurrency(baseTotal)}`
                                    }
                                  >
                                    {formatCurrency(isClientHomeCare ? qtrEst : baseTotal)}
                                  </span>

                                  {!isCancelledTabItem && !isViewingHistorical && user?.role === 'ADMIN' && (
                                    <div className="flex items-center gap-0.5 pl-0.5 border-l border-white/[0.08]">
                                      <button
                                        type="button"
                                        onClick={() => handleDuplicateTemplate(t)}
                                        title="Duplicate shift"
                                        className="p-0.5 text-zinc-400 hover:text-indigo-300 transition-colors rounded hover:bg-white/[0.06] cursor-pointer"
                                      >
                                        <Copy className="w-[11.5px] h-[11.5px]" />
                                      </button>
                                      {!isOneOffLocked && (
                                        <>
                                          <button
                                            type="button"
                                            onClick={() => handleEditTemplate(t)}
                                            title="Edit shift"
                                            className="p-0.5 text-zinc-400 hover:text-brand-teal transition-colors rounded hover:bg-white/[0.06] cursor-pointer"
                                          >
                                            <Edit2 className="w-[11.5px] h-[11.5px]" />
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => handleDeleteTemplate(t.id)}
                                            title="Delete shift"
                                            className="p-0.5 text-zinc-400 hover:text-red-400 transition-colors rounded hover:bg-white/[0.06] cursor-pointer"
                                          >
                                            <Trash2 className="w-[11.5px] h-[11.5px]" />
                                          </button>
                                        </>
                                      )}
                                    </div>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                  })()}
                </div>

                {/* Bottom-Right Quarter Strip: 3 Separate Live Month Calendar Cards (with +/- 3 Month Stepping) */}
                {(() => {
                  const MONTH_NAMES_SHORT = [
                    'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
                    'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'
                  ];
                  const WEEKDAY_HEADERS_MON_FIRST = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

                  const [qStartYear, qStartMonth] = String(activeQuarter.startDateStr || '2026-10-01')
                    .split('-')
                    .map(Number);

                  const shiftsByDateMap = new Map<string, typeof quarterCalendarShifts>();
                  for (const s of quarterCalendarShifts) {
                    if (!s.date) continue;
                    const existing = shiftsByDateMap.get(s.date);
                    if (existing) {
                      existing.push(s);
                    } else {
                      shiftsByDateMap.set(s.date, [s]);
                    }
                  }

                  const quarterMonths = [0, 1, 2].map(offset => {
                    const firstOfMonth = new Date(
                      qStartYear,
                      (qStartMonth - 1) + miniCalMonthOffset + offset,
                      1,
                      12,
                      0,
                      0
                    );
                    const year = firstOfMonth.getFullYear();
                    const monthIndex = firstOfMonth.getMonth(); // 0..11
                    const daysInMonth = new Date(year, monthIndex + 1, 0, 12, 0, 0).getDate();
                    // Monday = 0 .. Sunday = 6
                    const leadingBlanks = (firstOfMonth.getDay() + 6) % 7;
                    const totalCells = Math.ceil((leadingBlanks + daysInMonth) / 7) * 7;
                    const numWeeks = Math.max(4, totalCells / 7);

                    let schedTotal = 0;
                    let compTotal = 0;
                    let inProgTotal = 0;
                    let cancTotal = 0;

                    const cells: Array<{
                      key: string;
                      dayNum: number | null;
                      dateStr: string;
                      shifts: typeof quarterCalendarShifts;
                      schedCount: number;
                      compCount: number;
                      inProgCount: number;
                      cancCount: number;
                    }> = [];

                    for (let idx = 0; idx < totalCells; idx++) {
                      const dayNum = idx - leadingBlanks + 1;
                      if (dayNum < 1 || dayNum > daysInMonth) {
                        cells.push({
                          key: `blank_${year}_${monthIndex}_${idx}`,
                          dayNum: null,
                          dateStr: '',
                          shifts: [],
                          schedCount: 0,
                          compCount: 0,
                          inProgCount: 0,
                          cancCount: 0
                        });
                      } else {
                        const dateStr = `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
                        const dayShifts = shiftsByDateMap.get(dateStr) || [];
                        let schedCount = 0;
                        let compCount = 0;
                        let inProgCount = 0;
                        let cancCount = 0;
                        for (const ds of dayShifts) {
                          const st = String(ds.status || '').toUpperCase();
                          if (st === 'COMPLETED') {
                            compCount++;
                            compTotal++;
                          } else if (st === 'IN_PROGRESS') {
                            inProgCount++;
                            inProgTotal++;
                          } else if (st === 'CANCELLED') {
                            cancCount++;
                            cancTotal++;
                          } else {
                            schedCount++;
                            schedTotal++;
                          }
                        }
                        cells.push({
                          key: dateStr,
                          dayNum,
                          dateStr,
                          shifts: dayShifts,
                          schedCount,
                          compCount,
                          inProgCount,
                          cancCount
                        });
                      }
                    }

                    const currentYearMonth = todayStr.slice(0, 7);
                    const thisYearMonth = `${year}-${String(monthIndex + 1).padStart(2, '0')}`;

                    return {
                      key: thisYearMonth,
                      label: `${MONTH_NAMES_SHORT[monthIndex]} ${year}`,
                      isCurrentMonth: thisYearMonth === currentYearMonth,
                      numWeeks,
                      cells,
                      schedTotal,
                      compTotal,
                      inProgTotal,
                      cancTotal,
                      totalShifts: schedTotal + compTotal + inProgTotal + cancTotal
                    };
                  });

                  return (
                    <div
                      className="ml-auto shrink-0 flex items-stretch gap-1.5"
                      onMouseLeave={() => setHoveredMiniCalDay(null)}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setMiniCalMonthOffset(prev => prev - 3);
                          setHoveredMiniCalDay(null);
                        }}
                        title="Previous 3 months"
                        aria-label="Previous 3 months"
                        className="w-5 shrink-0 rounded-lg bg-[#121214] hover:bg-white/[0.07] active:bg-white/[0.12] border border-white/[0.1] hover:border-brand-teal/45 text-zinc-400 hover:text-white flex items-center justify-center transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-brand-teal"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                      </button>

                      {quarterMonths.map(m => (
                        <div
                          key={m.key}
                          className={`bg-[#121214] border ${
                            m.isCurrentMonth ? 'border-brand-teal/35' : 'border-white/[0.1]'
                          } rounded-lg px-2 py-[5px] flex flex-col justify-between transition-all duration-200 ${
                            isBottomSummaryExpanded
                              ? 'w-[242px] h-[275px]'
                              : 'w-[222px] h-[116px]'
                          }`}
                        >
                          {/* Month Header + Live Status Tallies */}
                          <div className="flex items-center justify-between gap-1 pb-[3px] mb-[2px] border-b border-white/[0.06] shrink-0">
                            <span
                              className={`text-[10px] font-semibold tracking-wide whitespace-nowrap ${
                                m.isCurrentMonth ? 'text-brand-teal' : 'text-zinc-200'
                              }`}
                            >
                              {m.label}
                            </span>
                            <div className="flex items-center gap-1 text-[8.5px] font-mono tabular-nums whitespace-nowrap">
                              {m.totalShifts === 0 ? (
                                <span className="text-zinc-500">0 shifts</span>
                              ) : (
                                <>
                                  <span
                                    className={m.schedTotal > 0 ? 'text-sky-300 font-semibold' : 'text-zinc-600'}
                                    title="Scheduled / Uncompleted shifts (cleared by Clear Roster)"
                                  >
                                    {m.schedTotal}S
                                  </span>
                                  <span className="text-zinc-600" aria-hidden="true">·</span>
                                  <span
                                    className={m.compTotal > 0 ? 'text-emerald-400 font-semibold' : 'text-zinc-600'}
                                    title="Completed shifts (protected)"
                                  >
                                    {m.compTotal}C
                                  </span>
                                  {m.inProgTotal > 0 && (
                                    <>
                                      <span className="text-zinc-600" aria-hidden="true">·</span>
                                      <span
                                        className="text-brand-teal font-semibold"
                                        title="In-Progress shifts (protected)"
                                      >
                                        {m.inProgTotal}L
                                      </span>
                                    </>
                                  )}
                                  {m.cancTotal > 0 && (
                                    <>
                                      <span className="text-zinc-600" aria-hidden="true">·</span>
                                      <span
                                        className="text-red-400 font-semibold"
                                        title="Cancelled shifts (protected)"
                                      >
                                        {m.cancTotal}X
                                      </span>
                                    </>
                                  )}
                                </>
                              )}
                            </div>
                          </div>

                          {/* Mon-Sun Column Header */}
                          <div className="grid grid-cols-7 gap-[2px] mb-[2px] shrink-0">
                            {WEEKDAY_HEADERS_MON_FIRST.map((wd, wIdx) => (
                              <div
                                key={wIdx}
                                className="text-center text-[7.5px] font-mono font-semibold text-zinc-500 leading-none"
                              >
                                {wd}
                              </div>
                            ))}
                          </div>

                          {/* Live Month Calendar Cells Grid */}
                          <div
                            className="grid grid-cols-7 gap-[1.5px] flex-1 min-h-0"
                            style={{
                              gridTemplateRows: `repeat(${m.numWeeks}, minmax(0, 1fr))`
                            }}
                          >
                            {m.cells.map(cell => {
                              if (cell.dayNum === null) {
                                return <div key={cell.key} className="rounded-[2px]" />;
                              }

                              const hasShifts = cell.shifts.length > 0;
                              const isToday = cell.dateStr === todayStr;

                              // Dominant surface color by live status priority
                              let cellClass = 'bg-white/[0.02] text-zinc-500 border border-transparent';
                              if (cell.inProgCount > 0) {
                                cellClass = 'bg-brand-teal/25 text-white border border-brand-teal/60 font-semibold';
                              } else if (cell.schedCount > 0 && cell.compCount > 0) {
                                cellClass = 'bg-sky-500/20 text-white border border-emerald-400/55 font-semibold';
                              } else if (cell.schedCount > 0) {
                                cellClass = 'bg-sky-500/25 text-sky-100 border border-sky-400/50 font-semibold';
                              } else if (cell.compCount > 0) {
                                cellClass = 'bg-emerald-500/25 text-emerald-100 border border-emerald-400/50 font-semibold';
                              } else if (cell.cancCount > 0) {
                                cellClass = 'bg-red-500/20 text-red-200 border border-red-400/45 font-medium';
                              }

                              const distinctStatusesCount =
                                (cell.schedCount > 0 ? 1 : 0) +
                                (cell.compCount > 0 ? 1 : 0) +
                                (cell.inProgCount > 0 ? 1 : 0) +
                                (cell.cancCount > 0 ? 1 : 0);

                              return (
                                <div
                                  key={cell.key}
                                  onMouseEnter={e => {
                                    if (!hasShifts) {
                                      setHoveredMiniCalDay(null);
                                      return;
                                    }
                                    const rect = e.currentTarget.getBoundingClientRect();
                                    setHoveredMiniCalDay({
                                      dateStr: cell.dateStr,
                                      x: rect.left + rect.width / 2,
                                      y: rect.top,
                                      shifts: cell.shifts
                                    });
                                  }}
                                  className={`relative rounded-[3px] flex flex-col overflow-hidden transition-colors duration-150 select-none ${cellClass} ${
                                    isToday ? 'ring-1 ring-white/60' : ''
                                  } ${
                                    isBottomSummaryExpanded
                                      ? 'px-1 py-0.5 justify-start'
                                      : 'items-center justify-center'
                                  }`}
                                >
                                  <div
                                    className={`font-mono tabular-nums leading-none ${
                                      isBottomSummaryExpanded
                                        ? 'text-[8.5px] flex items-center justify-between w-full'
                                        : 'text-[8px]'
                                    }`}
                                  >
                                    <span
                                      className={
                                        cell.cancCount > 0 &&
                                        cell.schedCount === 0 &&
                                        cell.compCount === 0 &&
                                        cell.inProgCount === 0
                                          ? 'line-through decoration-red-400/80'
                                          : ''
                                      }
                                    >
                                      {cell.dayNum}
                                    </span>
                                    {isBottomSummaryExpanded && cell.shifts.length > 1 && (
                                      <span className="text-[7px] text-zinc-300/90">
                                        ×{cell.shifts.length}
                                      </span>
                                    )}
                                  </div>

                                  {/* Expanded Mode: Show compact shift start times color-coded by live status */}
                                  {isBottomSummaryExpanded && hasShifts && (
                                    <div className="mt-0.5 space-y-[1px] w-full overflow-hidden">
                                      {cell.shifts.slice(0, 2).map(sh => {
                                        const st = String(sh.status || '').toUpperCase();
                                        const barColor =
                                          st === 'COMPLETED'
                                            ? 'bg-emerald-500/35 text-emerald-100'
                                            : st === 'IN_PROGRESS'
                                            ? 'bg-brand-teal/40 text-white'
                                            : st === 'CANCELLED'
                                            ? 'bg-red-500/35 text-red-200 line-through'
                                            : 'bg-sky-500/35 text-sky-100';
                                        return (
                                          <div
                                            key={sh.id}
                                            className={`text-[7px] font-mono tabular-nums leading-tight px-0.5 rounded-[2px] truncate ${barColor}`}
                                          >
                                            {sh.startTime}
                                          </div>
                                        );
                                      })}
                                      {cell.shifts.length > 2 && (
                                        <div className="text-[6.5px] font-mono tabular-nums text-zinc-300 leading-none text-center">
                                          +{cell.shifts.length - 2}
                                        </div>
                                      )}
                                    </div>
                                  )}

                                  {/* Collapsed Mode Multi-Status Split Bar (e.g. Completed + Scheduled on same day) */}
                                  {!isBottomSummaryExpanded && distinctStatusesCount > 1 && (
                                    <div className="absolute bottom-0 inset-x-0 h-[2px] flex">
                                      {cell.compCount > 0 && <span className="flex-1 bg-emerald-400" />}
                                      {cell.inProgCount > 0 && <span className="flex-1 bg-brand-teal" />}
                                      {cell.schedCount > 0 && <span className="flex-1 bg-sky-400" />}
                                      {cell.cancCount > 0 && <span className="flex-1 bg-red-400" />}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      ))}

                      <button
                        type="button"
                        onClick={() => {
                          setMiniCalMonthOffset(prev => prev + 3);
                          setHoveredMiniCalDay(null);
                        }}
                        title="Next 3 months"
                        aria-label="Next 3 months"
                        className="w-5 shrink-0 rounded-lg bg-[#121214] hover:bg-white/[0.07] active:bg-white/[0.12] border border-white/[0.1] hover:border-brand-teal/45 text-zinc-400 hover:text-white flex items-center justify-center transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-brand-teal"
                      >
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })()}
              </div>
            </div>
          );
        })()}

        {/* Weekly & Quarterly Total Footer */}
        <div className={`px-3 py-2 border-t border-white/[0.08] ${isGlassActive ? 'bg-black/35' : 'bg-[#09090b]'} flex flex-wrap justify-between items-center gap-2 shrink-0`}>
          <div className="flex items-center flex-wrap gap-4">
            <div>
              <span className="text-xs font-medium text-zinc-400 mr-1.5">Total Weekly Value</span>
              <span className="text-sm font-semibold text-brand-green">{formatCurrency(weeklyTotalAmount)}</span>
            </div>
            {isClientHomeCare && homeCareQuarterlySummary && (
              <>
                <div className="h-3.5 w-[1px] bg-white/[0.1] hidden sm:block" />
                <div>
                  <span className="text-xs font-medium text-zinc-400 mr-1.5">
                    Planned {activeQuarter.shortLabel} Total (incl. fees)
                  </span>
                  <span className="text-sm font-semibold text-brand-teal">
                    {formatCurrency(homeCareQuarterlySummary.fullQuarterPlannedOnDrawdown)}
                  </span>
                </div>
              </>
            )}
            {dragFeedback && (
              <div
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-[11px] font-medium border ${
                  dragFeedback.type === 'error'
                    ? 'bg-red-500/15 text-red-300 border-red-500/30'
                    : 'bg-brand-teal/15 text-brand-teal border-brand-teal/30'
                }`}
              >
                <span>{dragFeedback.message}</span>
              </div>
            )}
          </div>
          <div className="flex items-center gap-2">
            {user?.role === 'ADMIN' && (
              <>
                {!isViewingHistorical && (
                  <>
                    {/* 1. Add Shift to Template */}
                    <button
                      onClick={() => {
                        setEditingTemplateId(null);
                        setDaysOfWeek(displayDaysOrder.length > 0 ? [displayDaysOrder[0]] : []);
                        setStartTime('09:00');
                        setEndTime('17:00');
                        setStaffId('');
                        setScheduleType('ONGOING');
                        setShiftFrequency('Weekly');
                        setShiftStartDate(resolvedEffectiveStartDateStr);
                        setShiftEndDate(activeQuarter.endDateStr);
                        setShiftOneOffDate(todayStr);
                        setServicesData([{ serviceId: '', fundingStream: 'ON' }]);
                        setShowAddTemplateModal(true);
                      }}
                      className="px-3 py-1 bg-indigo-500 hover:bg-brand-blue text-white rounded-md text-xs font-medium transition-colors flex items-center cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5 mr-1" />
                      Add Shift
                    </button>

                    {/* 2. Run Builder (Generate Roster Shifts) */}
                    <button
                      onClick={() => {
                        const targetGenTemplate = viewedTemplateObj?.template_name || activeTemplateName || 'Default Template';
                        setRunBuilderTemplate(targetGenTemplate);
                        setGenerateResult(null);
                        setGenerateError(null);
                        const startForBuild = resolvedEffectiveStartDateStr;
                        const endForBuild =
                          homeCareQuarterlySummary?.templateEffectiveEndStr ||
                          activeQuarter.endDateStr;
                        if (isClientHomeCare) {
                          setGenerateDuration('Current Quarter');
                          setGenerateStartDate(startForBuild);
                          setGenerateEndDate(endForBuild);
                        } else {
                          const defaultNdisStart =
                            todayStr && todayStr >= activeQuarter.startDateStr && todayStr <= activeQuarter.endDateStr
                              ? todayStr
                              : startForBuild;
                          const initialPreset =
                            generateDuration && generateDuration !== 'Current Quarter'
                              ? generateDuration
                              : 'Month';
                          handleDurationChange(initialPreset, defaultNdisStart);
                        }
                        setShowRunBuilderModal(true);
                      }}
                      className="px-3 py-1 bg-brand-green/80 hover:bg-brand-green text-white rounded-md text-xs font-medium transition-colors flex items-center cursor-pointer"
                    >
                      <Calendar className="w-3.5 h-3.5 mr-1" />
                      Run Builder
                    </button>
                  </>
                )}

                {/* 4. Clear Roster (Safety Measure: Clears all client calendar shifts except COMPLETED, IN_PROGRESS, and CANCELLED) */}
                <button
                  type="button"
                  onClick={() => setShowRevertBuildModal(true)}
                  className="px-3 py-1 bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 rounded-md text-xs font-medium transition-colors flex items-center cursor-pointer"
                  title="Clear all uncompleted calendar shifts for this client (Completed, In-Progress, and Cancelled shifts remain untouched)"
                >
                  <RotateCcw className="w-3.5 h-3.5 mr-1 text-amber-400" />
                  Clear Roster
                </button>

                <div className="h-4 w-[1px] bg-white/[0.1] mx-0.5 hidden sm:block" />

                {/* 4. Export Client-Facing PDF Schedule */}
                <button
                  type="button"
                  onClick={handleDownloadPdf}
                  disabled={downloadingPdf}
                  className="px-3 py-1 bg-[#121214] hover:bg-zinc-800 disabled:opacity-50 text-white border border-white/[0.12] rounded-md text-xs font-medium transition-colors flex items-center cursor-pointer"
                  title="Download Client-Readable Service Schedule & Quarterly Budget PDF"
                >
                  <Download className="w-3.5 h-3.5 mr-1 text-brand-teal" />
                  {downloadingPdf ? 'Generating...' : 'Export PDF'}
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Add / Edit Template Shift Modal */}
      {showAddTemplateModal && createPortal(
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[9999] flex items-center justify-center p-4" onClick={(e) => e.stopPropagation()}>
          <div className="bg-[#09090b] border border-white/[0.08] rounded-xl shadow-2xl max-w-[82vw] w-[82vw] h-[84vh] flex flex-col overflow-hidden" onClick={(e) => e.stopPropagation()}>
            <div className="p-5 border-b border-white/[0.08] flex justify-between items-center bg-[#121214]">
              <div>
                <h3 className="text-xl font-semibold text-white">{editingTemplateId ? 'Edit Template Shift' : 'Add Template Shift'}</h3>
                <p className="text-zinc-400 text-xs mt-1">
                  Multiple services on the same day/time will belong to ONE shift.
                </p>
              </div>
              <div className="flex items-center gap-4">
                <button
                  type="button"
                  onClick={() => {
                    setDaysOfWeek(displayDaysOrder.length > 0 ? [displayDaysOrder[0]] : []);
                    setStartTime('09:00');
                    setEndTime('17:00');
                    setStaffId('');
                    setScheduleType('ONGOING');
                    setShiftFrequency('Weekly');
                    setShiftStartDate(resolvedEffectiveStartDateStr);
                    setShiftEndDate(activeQuarter.endDateStr);
                    setShiftOneOffDate(todayStr);
                    setServicesData([{ serviceId: '', fundingStream: 'ON' }]);
                  }}
                  className="bg-red-500/10 text-red-400 hover:bg-red-500/20 px-3 py-1.5 rounded-lg text-sm font-medium border border-red-500/20 transition-colors"
                >
                  Clear All
                </button>
                <button onClick={() => setShowAddTemplateModal(false)} className="text-zinc-500 hover:text-white transition-colors">
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="p-5 flex-1 overflow-y-auto custom-scrollbar">
              <form id="add-template-form" onSubmit={handleAddTemplate} className="space-y-6 h-full flex flex-col">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 flex-1">
                  {/* Left Column: Schedule Type, Dates, Days, Time, Staff */}
                  <div className="space-y-4 border-r border-white/[0.08] pr-5">
                    {/* Schedule Type Selector: ONGOING / FIXED / ONE OFF */}
                    <div>
                      <label className="block text-xs font-medium text-zinc-400 mb-2">Schedule Type</label>
                      <div className="grid grid-cols-3 gap-2">
                        <button
                          type="button"
                          onClick={() => setScheduleType('ONGOING')}
                          className={`px-3 py-2 rounded-md text-xs font-semibold border transition-colors text-left ${
                            scheduleType === 'ONGOING'
                              ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                              : 'bg-[#121214] text-zinc-400 border-white/[0.08] hover:bg-zinc-800'
                          }`}
                        >
                          <div className="font-bold">ONGOING</div>
                          <div className="text-[10px] opacity-80 font-normal mt-0.5">Start date, no end date</div>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setScheduleType('FIXED');
                            if (!shiftStartDate) setShiftStartDate(homeCareQuarterlySummary?.actualStartDateStr || activeQuarter.startDateStr);
                            if (!shiftEndDate) setShiftEndDate(activeQuarter.endDateStr);
                          }}
                          className={`px-3 py-2 rounded-md text-xs font-semibold border transition-colors text-left ${
                            scheduleType === 'FIXED'
                              ? 'bg-purple-500/15 text-purple-300 border-purple-500/40'
                              : 'bg-[#121214] text-zinc-400 border-white/[0.08] hover:bg-zinc-800'
                          }`}
                        >
                          <div className="font-bold">FIXED</div>
                          <div className="text-[10px] opacity-80 font-normal mt-0.5">Start & end dates</div>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setScheduleType('ONE_OFF');
                            const targetDate = shiftOneOffDate || todayStr;
                            handleOneOffDateChange(targetDate);
                          }}
                          className={`px-3 py-2 rounded-md text-xs font-semibold border transition-colors text-left ${
                            scheduleType === 'ONE_OFF'
                              ? 'bg-amber-500/15 text-amber-300 border-amber-500/40'
                              : 'bg-[#121214] text-zinc-400 border-white/[0.08] hover:bg-zinc-800'
                          }`}
                        >
                          <div className="font-bold">ONE OFF</div>
                          <div className="text-[10px] opacity-80 font-normal mt-0.5">Single date only</div>
                        </button>
                      </div>
                    </div>

                    {/* Date Pickers based on Schedule Type */}
                    {scheduleType === 'ONGOING' && (
                      <div>
                        <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                          Start Date <span className="text-zinc-500">(Ongoing — no end date)</span>
                        </label>
                        <CustomDatePicker
                          position="bottom"
                          value={shiftStartDate}
                          onChange={e => setShiftStartDate(e.target.value)}
                          className="w-full bg-[#121214] border border-white/[0.08] rounded-md px-3 py-2 text-sm text-white focus:border-brand-teal outline-none transition-colors"
                        />
                      </div>
                    )}

                    {scheduleType === 'FIXED' && (
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-medium text-zinc-400 mb-1.5">Start Date *</label>
                          <CustomDatePicker
                            position="bottom"
                            value={shiftStartDate}
                            onChange={e => setShiftStartDate(e.target.value)}
                            className="w-full bg-[#121214] border border-white/[0.08] rounded-md px-3 py-2 text-sm text-white focus:border-brand-teal outline-none transition-colors"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-zinc-400 mb-1.5">End Date *</label>
                          <CustomDatePicker
                            position="bottom"
                            value={shiftEndDate}
                            onChange={e => setShiftEndDate(e.target.value)}
                            className="w-full bg-[#121214] border border-white/[0.08] rounded-md px-3 py-2 text-sm text-white focus:border-brand-teal outline-none transition-colors"
                          />
                        </div>
                      </div>
                    )}

                    {scheduleType === 'ONE_OFF' && (
                      <div>
                        <label className="block text-xs font-medium text-zinc-400 mb-1.5">One-Off Shift Date *</label>
                        <CustomDatePicker
                          position="bottom"
                          value={shiftOneOffDate}
                          onChange={e => handleOneOffDateChange(e.target.value)}
                          className="w-full bg-[#121214] border border-white/[0.08] rounded-md px-3 py-2 text-sm text-white focus:border-brand-teal outline-none transition-colors"
                        />
                      </div>
                    )}

                    {/* Recurrence Frequency Selector (Shown for ONGOING and FIXED shifts) */}
                    {scheduleType !== 'ONE_OFF' && (
                      <div>
                        <label className="block text-xs font-medium text-zinc-400 mb-1.5">Shift Frequency</label>
                        <select
                          value={shiftFrequency}
                          onChange={e => setShiftFrequency(e.target.value)}
                          className="w-full bg-[#121214] border border-white/[0.08] rounded-md px-3 py-2 text-sm text-white focus:border-brand-teal outline-none transition-colors"
                        >
                          {SHIFT_FREQUENCY_OPTIONS.map(freqOpt => (
                            <option key={freqOpt} value={freqOpt}>
                              {freqOpt}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    {/* Days of Week */}
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <label className="block text-xs font-medium text-zinc-400">
                          {scheduleType === 'ONE_OFF'
                            ? 'Day of Week (Auto-matched to One-Off Date)'
                            : editingTemplateId
                            ? 'Days of Week (Select extra days to copy/apply)'
                            : 'Days of Week'}
                        </label>
                        {scheduleType !== 'ONE_OFF' && (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleSelectDayPreset([1, 2, 3, 4, 5])}
                              className="px-2 py-0.5 rounded text-[10px] font-mono font-semibold bg-white/[0.04] hover:bg-brand-teal/20 text-zinc-300 hover:text-brand-teal border border-white/[0.08] transition-colors cursor-pointer"
                            >
                              Mon–Fri
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSelectDayPreset([1, 2, 3, 4, 5, 6, 0])}
                              className="px-2 py-0.5 rounded text-[10px] font-mono font-semibold bg-white/[0.04] hover:bg-brand-teal/20 text-zinc-300 hover:text-brand-teal border border-white/[0.08] transition-colors cursor-pointer"
                            >
                              All 7
                            </button>
                          </div>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {displayDaysOrder.map((idx) => (
                          <button
                            key={idx}
                            type="button"
                            disabled={scheduleType === 'ONE_OFF'}
                            onClick={() => handleDayToggle(idx)}
                            className={`px-2.5 py-1 rounded text-xs font-medium transition-colors border ${
                              daysOfWeek.includes(idx)
                                ? 'bg-indigo-500/20 text-brand-teal border-brand-teal/30'
                                : 'bg-[#121214] text-zinc-400 border-white/[0.08] hover:bg-zinc-800'
                            } ${scheduleType === 'ONE_OFF' ? 'opacity-75 cursor-not-allowed' : ''}`}
                          >
                            {DAYS_OF_WEEK[idx].substring(0, 3)}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-zinc-400 mb-1.5">Start Time</label>
                        <CustomTimePicker
                          required
                          value={startTime}
                          onChange={e => handleStartTimeChange(e.target.value)}
                          className="w-full bg-[#121214] border border-white/[0.08] rounded-md px-3 py-2 text-sm text-white focus:border-brand-teal outline-none transition-colors"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-zinc-400 mb-1.5">End Time</label>
                        <CustomTimePicker
                          required
                          value={endTime}
                          onChange={e => handleEndTimeChange(e.target.value)}
                          className="w-full bg-[#121214] border border-white/[0.08] rounded-md px-3 py-2 text-sm text-white focus:border-brand-teal outline-none transition-colors"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-zinc-400 mb-1.5">Pref. Staff Member *</label>
                      <select
                        required
                        value={staffId}
                        onChange={e => setStaffId(e.target.value)}
                        className="w-full bg-[#121214] border border-white/[0.08] rounded-md px-3 py-2 text-sm text-white focus:border-brand-teal outline-none transition-colors"
                      >
                        <option value="">Select Staff</option>
                        {staff.map((s: any) => (
                          <option key={s.id} value={s.id}>
                            {s.first_name} {s.last_name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Right Column: Services Provided, Funding Stream & Projected Cost Summary */}
                  <div className="space-y-3 flex flex-col justify-between">
                    <div className="space-y-3">
                      <div className="flex justify-between items-center mb-1">
                        <label className="block text-xs font-medium text-zinc-400">Services Provided</label>
                        {isClientHomeCare && (
                          <span className="text-[11px] text-zinc-400">
                            Funding Stream linked from Home Care Pricing
                          </span>
                        )}
                      </div>

                      {servicesData.map((s, index) => {
                        const { rate, unit, fundingStream } = getServiceDetails(s.serviceId, daysOfWeek[0] ?? 1, startTime);
                        const effectiveQty =
                          s.qtyOverride !== undefined && s.qtyOverride !== null && s.qtyOverride !== ''
                            ? Number(s.qtyOverride)
                            : unit === 'Hour'
                            ? shiftHours
                            : 1;
                        const effectiveRate =
                          s.rateOverride !== undefined && s.rateOverride !== null && s.rateOverride !== ''
                            ? Number(s.rateOverride)
                            : rate;
                        const totalAmount = effectiveRate * effectiveQty;
                        const activeStream = resolveShiftServiceFundingStream(s.fundingStream, fundingStream);
                        const activeStreamCodes = parseFundingStreamCodes(activeStream);

                        return (
                          <div key={index} className="bg-[#121214] border border-white/[0.08] rounded-md p-3">
                            <select
                              required
                              value={String(s.serviceId || '')}
                              onChange={e => handleServiceChange(index, e.target.value)}
                              className="w-full bg-[#09090b] border border-white/[0.08] rounded-md px-2 py-1.5 text-sm text-white focus:border-brand-teal outline-none mb-2"
                            >
                              <option value="">-- Choose Service --</option>
                              {clientPersonalisedServices.map(cs => {
                                const srvDetails = getServiceDetails(String(cs.id), daysOfWeek[0] ?? 1, startTime);
                                const rawCsStream = cs.funding_stream || (srvDetails.rate > 0 ? srvDetails.fundingStream : '');
                                const csCodes = parseFundingStreamCodes(rawCsStream);
                                return (
                                  <option key={cs.id} value={String(cs.id)} className="truncate">
                                    {cs.name}
                                    {isClientHomeCare && csCodes.length > 0 ? ` [${csCodes.join(', ')}]` : ''}
                                  </option>
                                );
                              })}
                            </select>

                            {s.serviceId && (
                              <div className="space-y-2.5 mt-2 pt-2 border-t border-white/[0.08]">
                                {isClientHomeCare && (
                                  <div className="flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-1.5">
                                      <span className="text-[10px] text-zinc-400 uppercase tracking-wider font-semibold">
                                        Funding Streams
                                      </span>
                                      <div className="flex items-center gap-1">
                                        {activeStreamCodes.map(code => (
                                          <span
                                            key={code}
                                            className={`text-[9px] font-mono font-bold px-1.5 py-0.5 rounded border ${
                                              code === 'ON'
                                                ? 'bg-brand-teal/15 text-brand-teal border-brand-teal/30'
                                                : code === 'HC'
                                                ? 'bg-sky-500/15 text-sky-300 border-sky-500/30'
                                                : 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30'
                                            }`}
                                          >
                                            {code}
                                          </span>
                                        ))}
                                      </div>
                                    </div>
                                    <select
                                      value={activeStream}
                                      onChange={e => updateServiceEntry(index, 'fundingStream', e.target.value)}
                                      className="bg-[#09090b] border border-white/[0.12] rounded px-2 py-1 text-xs font-mono text-brand-teal focus:border-brand-teal outline-none"
                                    >
                                      {availableFundingStreamOptions.map(opt => (
                                        <option key={opt.code} value={opt.code}>
                                          {opt.label}
                                        </option>
                                      ))}
                                      {!availableFundingStreamOptions.some(opt => opt.code === activeStream) && (
                                        <option value={activeStream}>{activeStream.split(',').join(' + ')}</option>
                                      )}
                                    </select>
                                  </div>
                                )}

                                <div className="flex items-center justify-between">
                                  <div className="flex items-center gap-4">
                                    <div className="flex items-center gap-1.5">
                                      <span className="text-[10px] text-zinc-500 uppercase tracking-wider">Rate</span>
                                      <input
                                        type="number"
                                        min="0.00"
                                        step="0.01"
                                        value={s.rateOverride !== undefined && s.rateOverride !== null ? s.rateOverride : (rate > 0 ? rate.toFixed(2) : '')}
                                        onChange={(e) => updateServiceEntry(index, 'rateOverride', e.target.value)}
                                        placeholder={`$${rate.toFixed(2)}`}
                                        className="w-24 bg-[#09090b] border border-white/[0.08] rounded px-1.5 py-1 text-sm text-zinc-200 focus:border-brand-teal outline-none"
                                      />
                                    </div>
                                    <div className="flex items-center gap-1.5">
                                      <span className="text-[10px] text-zinc-500 uppercase tracking-wider">{unit === 'Hour' ? 'Hrs' : 'Qty'}</span>
                                      <input
                                        type="number"
                                        min="0.01"
                                        step="0.01"
                                        value={s.qtyOverride !== undefined && s.qtyOverride !== null ? s.qtyOverride : (unit === 'Hour' ? shiftHours : 1)}
                                        onChange={(e) => updateServiceEntry(index, 'qtyOverride', e.target.value)}
                                        placeholder={String(effectiveQty)}
                                        className="w-16 bg-[#09090b] border border-white/[0.08] rounded px-1.5 py-1 text-sm text-zinc-200 focus:border-brand-teal outline-none"
                                      />
                                    </div>
                                  </div>

                                  <div className="flex items-center gap-3">
                                    <span className="text-sm font-medium text-brand-teal">${totalAmount.toFixed(2)}</span>
                                    {servicesData.length > 1 && (
                                      <button
                                        type="button"
                                        onClick={() => handleRemoveServiceEntry(index)}
                                        className="p-1.5 text-zinc-500 hover:text-red-400 hover:bg-red-400/10 transition-colors rounded-md"
                                      >
                                        <Trash2 className="w-4 h-4" />
                                      </button>
                                    )}
                                  </div>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}

                      <button
                        type="button"
                        onClick={handleAddServiceEntry}
                        className="w-full py-2 bg-[#121214] hover:bg-zinc-800 border border-white/[0.08] border-dashed text-zinc-300 rounded-md text-sm font-medium transition-colors flex items-center justify-center"
                      >
                        <Plus className="w-4 h-4 mr-2" />
                        Add Another Service
                      </button>
                    </div>

                    {/* Live Cost Projection Box over Selected Dates / Quarter */}
                    <div className="bg-[#121214] border border-brand-teal/25 rounded-lg p-3.5 mt-4 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold uppercase tracking-wider text-brand-teal">
                          Projected Shift Cost ({scheduleType === 'ONE_OFF' ? 'One-Off Date' : scheduleType === 'FIXED' ? 'Fixed Range' : `${activeQuarter.shortLabel} Projection`})
                        </span>
                        <span className="text-[11px] font-mono text-zinc-400">
                          {scheduleType === 'ONE_OFF'
                            ? formatDisplayDate(modalShiftProjection.projStartStr)
                            : `${formatDisplayDate(modalShiftProjection.projStartStr)} – ${formatDisplayDate(modalShiftProjection.projEndStr)}`}
                        </span>
                      </div>

                      <div className="grid grid-cols-3 gap-2 pt-1">
                        <div className="bg-black/40 border border-white/[0.06] rounded p-2">
                          <div className="text-[10px] text-zinc-400 uppercase">Cost Per Shift</div>
                          <div className="text-sm font-bold text-white mt-0.5">
                            {formatCurrency(isClientHomeCare ? modalShiftProjection.perShiftDrawdown : modalShiftProjection.perShiftBase)}
                          </div>
                          {isClientHomeCare && (
                            <div className="text-[10px] text-zinc-500 font-mono">
                              Base: {formatCurrency(modalShiftProjection.perShiftBase)}
                            </div>
                          )}
                        </div>

                        <div className="bg-black/40 border border-white/[0.06] rounded p-2">
                          <div className="text-[10px] text-zinc-400 uppercase">Projected Shifts</div>
                          <div className="text-sm font-bold text-white mt-0.5">
                            {modalShiftProjection.totalOccurrences} shift{modalShiftProjection.totalOccurrences === 1 ? '' : 's'}
                          </div>
                          <div className="text-[10px] text-zinc-500 font-mono">
                            {scheduleType === 'ONE_OFF' ? 'One-Off' : shiftFrequency}
                          </div>
                        </div>

                        <div className="bg-black/40 border border-brand-teal/20 rounded p-2">
                          <div className="text-[10px] text-brand-teal uppercase font-semibold">Projected Total</div>
                          <div className="text-sm font-bold text-brand-teal mt-0.5">
                            {formatCurrency(isClientHomeCare ? modalShiftProjection.totalProjectedDrawdown : modalShiftProjection.totalProjectedBase)}
                          </div>
                          {isClientHomeCare && Object.keys(modalShiftProjection.byStreamProjected).length > 0 && (
                            <div className="text-[10px] text-zinc-400 font-mono truncate">
                              {Object.entries(modalShiftProjection.byStreamProjected)
                                .map(([code, amt]) => `${code}: ${formatCurrency(amt)}`)
                                .join(' • ')}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Live Template Shift Conflict Detection Banner */}
                    {modalTemplateClashes.length > 0 && (
                      <div className="mt-4 bg-red-500/10 border border-red-500/40 rounded-lg p-3.5 space-y-2">
                        <div className="flex items-center gap-2 text-red-400 text-xs font-bold uppercase tracking-wider">
                          <AlertCircle className="w-4 h-4 shrink-0" />
                          <span>Template Shift Time Clash Detected ({modalTemplateClashes.length})</span>
                        </div>
                        <p className="text-xs text-red-200/90 leading-relaxed">
                          This shift overlaps in time and occurrence date(s) with another shift already scheduled in{' '}
                          <strong className="text-white">"{viewedTemplateObj?.template_name || activeTemplateName}"</strong>:
                        </p>
                        <ul className="space-y-1.5 max-h-36 overflow-y-auto custom-scrollbar pr-1">
                          {modalTemplateClashes.map((c, idx) => {
                            const ex = c.existingShift;
                            const exType: ScheduleType = (ex.schedule_type as ScheduleType) || 'ONGOING';
                            const exFreq = getShiftFrequency(ex);
                            const exTypeLabel =
                              exType === 'ONE_OFF'
                                ? `ONE OFF • ${formatDisplayDate(ex.one_off_date)}`
                                : exType === 'FIXED'
                                ? `FIXED (${exFreq}) • ${formatDisplayDate(ex.start_date)}–${formatDisplayDate(ex.end_date)}`
                                : `ONGOING (${exFreq})`;
                            const datePreview = c.overlappingDates
                              .slice(0, 3)
                              .map(d => formatDisplayDate(d))
                              .join(', ');
                            const moreCount = c.overlappingDates.length - 3;
                            return (
                              <li
                                key={idx}
                                className="bg-black/45 border border-red-500/30 rounded-md px-2.5 py-2 text-xs text-zinc-200 flex flex-col gap-0.5"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-semibold text-red-300">
                                    {DAYS_OF_WEEK[c.dayOfWeek]} • {ex.start_time} – {ex.end_time}
                                  </span>
                                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-red-500/20 text-red-200 border border-red-500/30">
                                    {exTypeLabel}
                                  </span>
                                </div>
                                <div className="text-[11px] font-mono text-zinc-400">
                                  Clashing date{c.overlappingDates.length === 1 ? '' : 's'}:{' '}
                                  <span className="text-red-300 font-semibold">
                                    {datePreview}
                                    {moreCount > 0 ? ` (+${moreCount} more)` : ''}
                                  </span>
                                </div>
                              </li>
                            );
                          })}
                        </ul>
                        <p className="text-[11px] text-zinc-400">
                          Adjust the shift time, day, or schedule dates to resolve the clash before saving.
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              </form>
            </div>

            <div className="p-4 border-t border-white/[0.08] bg-[#121214] flex justify-end gap-3 shrink-0">
              <button
                type="button"
                onClick={() => setShowAddTemplateModal(false)}
                className="px-4 py-2 border border-white/[0.08] hover:bg-white/[0.04] text-white rounded-md text-sm font-medium transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                form="add-template-form"
                disabled={modalTemplateClashes.length > 0}
                title={
                  modalTemplateClashes.length > 0
                    ? 'Resolve the template shift time clash before saving'
                    : undefined
                }
                className="px-5 py-2 bg-indigo-500 hover:bg-brand-blue disabled:bg-zinc-800 disabled:text-zinc-500 disabled:cursor-not-allowed text-white rounded-md text-sm font-medium transition-colors flex items-center shadow-sm"
              >
                {editingTemplateId ? <Edit2 className="w-4 h-4 mr-2" /> : <Plus className="w-4 h-4 mr-2" />}
                {editingTemplateId ? 'Update Shift' : 'Save Shift Template'}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Run Builder Modal */}
      {showRunBuilderModal && createPortal(
        <div className={`fixed inset-0 ${isGlassActive ? 'bg-black/20' : 'bg-black/60 backdrop-blur-sm'} z-[9999] flex items-center justify-center p-4`} onClick={(e) => e.stopPropagation()}>
          <div className="bg-[#09090b] border border-white/[0.08] rounded-xl shadow-2xl max-w-md w-full flex flex-col" onClick={(e) => e.stopPropagation()}>
            <div className="p-5 border-b border-white/[0.08] flex justify-between items-center bg-[#121214] rounded-t-xl">
              <div className="flex items-center">
                <Calendar className="w-5 h-5 text-brand-teal mr-2.5" />
                <h3 className="text-xl font-semibold text-white">Run Roster Builder</h3>
              </div>
              <button onClick={() => setShowRunBuilderModal(false)} className="text-zinc-500 hover:text-white transition-colors">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-5">

              <div>
                <label className="block text-xs font-medium text-zinc-400 mb-2">Duration Preset</label>
                <select
                  value={generateDuration}
                  onChange={(e) =>
                    handleDurationChange(
                      e.target.value,
                      e.target.value === 'Current Quarter' ? resolvedEffectiveStartDateStr : undefined
                    )
                  }
                  className="w-full bg-[#121214] border border-white/[0.08] rounded-md px-3 py-2 text-sm text-white focus:border-brand-teal outline-none transition-colors"
                >
                  {isClientHomeCare && (
                    <option value="Current Quarter">Current Quarter ({activeQuarter.shortLabel}: {activeQuarter.displayRange})</option>
                  )}
                  <option value="Week">1 Week</option>
                  <option value="Fortnight">1 Fortnight</option>
                  <option value="Month">1 Month</option>
                  <option value="2 Months">2 Months</option>
                  <option value="3 Months">3 Months</option>
                  <option value="6 Months">6 Months</option>
                  <option value="9 Months">9 Months</option>
                  <option value="12 Months">12 Months</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-zinc-400 mb-1.5">Start Date</label>
                  <CustomDatePicker
                    position="bottom"
                    value={generateStartDate}
                    onChange={e => {
                      const newStartStr = e.target.value;
                      setGenerateStartDate(newStartStr);
                      setGenerateError(null);
                      if (!newStartStr || generateDuration === 'Current Quarter') return;
                      const nextEnd = computePresetEndDateFromStart(newStartStr, generateDuration);
                      if (nextEnd) {
                        setGenerateEndDate(nextEnd);
                      }
                    }}
                    className="w-full bg-[#121214] border border-white/[0.08] rounded-md px-3 py-2 text-sm text-white focus:border-brand-teal outline-none transition-colors"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-400 mb-1.5">End Date</label>
                  <CustomDatePicker
                    position="bottom"
                    value={generateEndDate}
                    onChange={e => {
                      setGenerateEndDate(e.target.value);
                      setGenerateError(null);
                    }}
                    className="w-full bg-[#121214] border border-white/[0.08] rounded-md px-3 py-2 text-sm text-white focus:border-brand-teal outline-none transition-colors"
                  />
                </div>
              </div>

              <div className="mt-4 pb-2">
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    id="clearExisting"
                    checked={clearExisting}
                    onChange={(e) => setClearExisting(e.target.checked)}
                    className="w-4 h-4 bg-transparent border-white/[0.2] rounded text-brand-teal focus:ring-brand-teal focus:ring-offset-bg-black"
                  />
                  <label htmlFor="clearExisting" className="text-sm font-medium text-zinc-300 select-none cursor-pointer">
                    Clear all existing client shifts in this period
                  </label>
                </div>
                <p className="text-[11px] text-zinc-400 mt-1 ml-6">
                  Completed, In-Progress, and Cancelled shifts will remain intact.
                </p>
              </div>

              {runBuilderTemplateClashes.pairs.length > 0 && (
                <div className="bg-red-500/10 border border-red-500/40 rounded-lg p-3.5 space-y-2">
                  <div className="flex items-center gap-2 text-red-400 text-xs font-bold uppercase tracking-wider">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>Template Shift Clashes Must Be Resolved First</span>
                  </div>
                  <p className="text-xs text-red-200/90 leading-relaxed">
                    This template contains overlapping shift cards on the same day and date within the selected build period. Please edit or delete the clashing card on the template board before running the builder:
                  </p>
                  <ul className="space-y-1.5 max-h-28 overflow-y-auto custom-scrollbar pr-1">
                    {runBuilderTemplateClashes.pairs.map((pair, pIdx) => {
                      const sampleDates = pair.overlappingDates
                        .slice(0, 2)
                        .map(d => formatDisplayDate(d))
                        .join(', ');
                      const extra = pair.overlappingDates.length - 2;
                      return (
                        <li
                          key={pIdx}
                          className="bg-black/45 border border-red-500/30 rounded px-2.5 py-1.5 text-[11px] font-mono text-red-200"
                        >
                          <strong className="text-white">{DAYS_OF_WEEK[pair.dayOfWeek]}:</strong>{' '}
                          {pair.shiftA.start_time}–{pair.shiftA.end_time} clashes with{' '}
                          {pair.shiftB.start_time}–{pair.shiftB.end_time} ({sampleDates}
                          {extra > 0 ? ` +${extra} more` : ''})
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}

              {generateError && (
                <div className="bg-red-500/10 border border-red-500/40 rounded-lg p-3 text-xs text-red-200 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                  <span className="leading-relaxed">{generateError}</span>
                </div>
              )}

              <div className="bg-brand-blue/10 border border-brand-blue/20 rounded-lg p-3 text-sm text-brand-blue">
                This will automatically create draft shifts for this client based on their active templates (respecting ONGOING, FIXED, and ONE OFF dates) for the selected period.
              </div>

              {generateResult && (
                <div className="bg-green-500/10 border border-green-500/20 rounded-lg p-4 mt-4">
                  <div className="flex justify-between items-start">
                    <h4 className="text-green-400 text-sm font-medium">Created {generateResult.createdCount} draft shifts successfully.</h4>
                  </div>
                  {generateResult.conflicts && generateResult.conflicts.length > 0 && (
                    <div className="mt-3">
                      <div className="flex items-center text-amber-500 mb-2 text-xs font-medium tracking-wider">
                        <AlertCircle className="w-3.5 h-3.5 mr-1.5" />
                        Conflicts & Warnings
                      </div>
                      <ul className="space-y-2 max-h-32 overflow-y-auto custom-scrollbar pr-1">
                        {generateResult.conflicts.map((c: any, i: number) => (
                          <li key={i} className="text-[11px] text-zinc-300 bg-black/40 p-2 rounded-md border border-white/[0.05] leading-snug">
                            <strong className="text-white block mb-0.5">{c.date} ({c.startTime}-{c.endTime})</strong>
                            <span className="text-zinc-400">{c.message}</span>
                            <div className="text-zinc-500 mt-1">✓ Unassigned draft created.</div>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="p-4 border-t border-white/[0.08] bg-[#121214] rounded-b-xl flex justify-end gap-3 shrink-0">
              <button
                type="button"
                onClick={() => setShowRunBuilderModal(false)}
                className="px-4 py-2 border border-white/[0.08] hover:bg-white/[0.04] text-white rounded-md text-sm font-medium transition-colors"
              >
                Close
              </button>
              <button
                onClick={handleGenerateRoster}
                disabled={generating || templates.length === 0 || runBuilderTemplateClashes.pairs.length > 0}
                title={
                  runBuilderTemplateClashes.pairs.length > 0
                    ? 'Resolve the overlapping shift cards in the selected build period before building shifts'
                    : undefined
                }
                className="px-5 py-2 bg-brand-green/80 hover:bg-brand-green text-white disabled:bg-zinc-800 disabled:text-zinc-500 disabled:cursor-not-allowed rounded-md text-sm font-bold transition-all shadow-md flex items-center justify-center shrink-0 active:scale-[0.98]"
              >
                {generating ? 'Generating...' : 'Build Shifts'}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {showConflictsModal && createPortal(
        <div className={`fixed inset-0 ${isGlassActive ? 'bg-black/20' : 'bg-black/70 backdrop-blur-sm'} z-[9999] flex items-center justify-center p-4`}>
          <div className="bg-[#121214] border border-white/[0.08] rounded-xl shadow-2xl max-w-2xl w-full flex flex-col max-h-[90vh]">
            <div className="p-5 border-b border-white/[0.08] flex justify-between items-center bg-[#18181b] rounded-t-xl shrink-0">
              <div className="flex items-center">
                <AlertCircle className="w-5 h-5 text-amber-500 mr-2.5" />
                <h3 className="text-xl font-bold text-white tracking-tight">Roster Conflicts Warning</h3>
              </div>
              <button onClick={() => setShowConflictsModal(false)} className="text-zinc-500 hover:text-white transition-colors">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto custom-scrollbar flex-1 space-y-6 bg-[#09090b]">
              <div className="text-sm text-zinc-300">
                Please review the items below. Proceeding will overwrite existing scheduled shifts in the selected date range.
              </div>

              {staffConflictsList.length > 0 && (
                <div className="space-y-3">
                  <h4 className="text-sm font-semibold text-amber-400 uppercase tracking-wider flex items-center">
                    <AlertCircle className="w-4 h-4 mr-1.5" />
                    Staff Booking Conflicts ({staffConflictsList.length})
                  </h4>
                  <div className="bg-[#121214] border border-white/[0.05] rounded-lg p-3">
                    <p className="text-xs text-zinc-400 mb-3 leading-snug">
                      The following staff members are already booked or unavailable. Overwritten shifts will be created as <strong>Unassigned</strong>.
                    </p>
                    <ul className="space-y-2 max-h-40 overflow-y-auto custom-scrollbar pr-2">
                      {staffConflictsList.map((c: any, i: number) => (
                        <li key={i} className="flex flex-col bg-amber-500/10 border border-amber-500/20 p-2.5 rounded-md">
                          <span className="text-sm font-medium text-amber-100">{c.date} ({c.startTime} - {c.endTime})</span>
                          <span className="text-xs text-amber-300/80 mt-0.5">{c.message}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}

              {existingShiftsCount > 0 && (
                <div className="space-y-3">
                  <h4 className="text-sm font-semibold text-rose-400 uppercase tracking-wider flex items-center">
                    <Trash2 className="w-4 h-4 mr-1.5" />
                    Direct Client Shift Clashes ({existingShiftsCount})
                  </h4>
                  <div className="bg-[#121214] border border-white/[0.05] rounded-lg p-3">
                    <p className="text-xs text-zinc-400 mb-3 leading-snug">
                      The following scheduled shifts clash (overlap in time) with the shifts being built. Overwriting will replace <strong>only these conflicting shifts</strong>. Shifts from your other templates remain completely safe and untouched.
                    </p>
                    {clientConflictsList.length > 0 && (
                      <ul className="space-y-2 max-h-48 overflow-y-auto custom-scrollbar pr-2">
                        {clientConflictsList.map((s: any) => (
                          <li key={s.id} className="flex justify-between items-center bg-rose-500/10 border border-rose-500/20 p-2.5 rounded-md">
                            <span className="text-sm font-medium text-rose-100">{s.date} ({s.startTime} - {s.endTime})</span>
                            <span className="text-[10px] uppercase font-bold text-rose-300 tracking-wider">Overlaps Slot</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="p-5 border-t border-white/[0.08] bg-[#18181b] rounded-b-xl flex justify-end gap-3 shrink-0">
              <button
                onClick={() => setShowConflictsModal(false)}
                disabled={resolvingConflicts}
                className="px-5 py-2 hover:bg-white/[0.04] text-zinc-300 hover:text-white rounded-md text-sm font-medium transition-colors"
                type="button"
              >
                Cancel
              </button>
              <button
                onClick={handleResolveConflicts}
                disabled={resolvingConflicts}
                className="px-5 py-2 bg-rose-600 hover:bg-rose-500 text-white rounded-md text-sm font-medium transition-all flex items-center shadow-md active:scale-95"
                type="button"
              >
                {resolvingConflicts ? 'Overwriting...' : 'Overwrite Clashing Shifts & Build'}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Create New Visual Template Modal */}
      {showNewTemplateModal && createPortal(
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-[9999] flex items-center justify-center p-4" onClick={() => setShowNewTemplateModal(false)}>
          <div className="bg-[#09090b] border border-white/[0.1] rounded-xl shadow-2xl max-w-lg w-full overflow-hidden" onClick={e => e.stopPropagation()}>
            <div className="p-5 border-b border-white/[0.08] bg-[#121214] flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Sparkles className="w-5 h-5 text-brand-teal" />
                <div>
                  <h3 className="text-lg font-semibold text-white">Start New Roster Template</h3>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    Archive the previous template & revert uncompleted future roster shifts
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowNewTemplateModal(false)}
                className="text-zinc-500 hover:text-white transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateNewTemplate} className="p-5 space-y-4">
              <div className="bg-brand-teal/10 border border-brand-teal/25 rounded-lg p-3.5 text-xs text-zinc-200 space-y-1.5 leading-relaxed">
                <div className="font-semibold text-brand-teal flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  Automatic Clean Slate & Budget Lock-In
                </div>
                <p className="text-zinc-300">
                  1. All uncompleted calendar shifts (<span className="text-white font-medium">Draft / Published / Scheduled</span>) will be automatically removed from the roster.
                </p>
                <p className="text-zinc-300">
                  2. All <span className="text-emerald-300 font-medium">Completed, In-Progress, and Cancelled</span> shifts remain untouched and are locked into your <span className="text-sky-300 font-medium">Spent</span> &amp; <span className="text-indigo-300 font-medium">Planned</span> budget prior to the new template start date.
                </p>
                <p className="text-zinc-300">
                  3. Your previous visual template (<span className="text-white font-medium">{viewedTemplateObj?.template_name}</span>) is saved in Template History so you can scroll back to view it anytime using the <strong className="text-brand-teal">&lt; / &gt;</strong> arrows.
                </p>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">New Template Name</label>
                <input
                  type="text"
                  required
                  value={newTemplateNameInput}
                  onChange={e => setNewTemplateNameInput(e.target.value)}
                  placeholder="e.g. Template 2 (From 26 Oct)"
                  className="w-full bg-[#121214] border border-white/[0.1] rounded-md px-3 py-2 text-sm text-white focus:border-brand-teal outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                  New Template Effective Start Date
                </label>
                <CustomDatePicker
                  position="bottom"
                  value={newTemplateEffectiveDate}
                  onChange={e => setNewTemplateEffectiveDate(e.target.value)}
                  className="w-full bg-[#121214] border border-white/[0.1] rounded-md px-3 py-2 text-sm text-white focus:border-brand-teal outline-none"
                />
                {homeCareQuarterlySummary?.latestPerformedShiftDateStr ? (
                  <p className="text-[11px] text-zinc-400 mt-1 font-mono">
                    Last Completed / Active Shift in {activeQuarter.shortLabel}:{' '}
                    <span className="text-brand-teal font-semibold">
                      {formatDisplayDate(homeCareQuarterlySummary.latestPerformedShiftDateStr)}
                    </span>{' '}
                    → Next effective day:{' '}
                    <span className="text-emerald-300 font-semibold">
                      {formatDisplayDate(calculatedFreshSlateStartDateStr)}
                    </span>
                  </p>
                ) : (
                  <p className="text-[11px] text-zinc-400 mt-1 font-mono">
                    No Completed / In-Progress / Cancelled shifts in {activeQuarter.shortLabel} — defaults to Quarter Start:{' '}
                    <span className="text-brand-teal font-semibold">
                      {formatDisplayDate(calculatedFreshSlateStartDateStr)}
                    </span>
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-2">Starting Monday–Sunday Board</label>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setNewTemplateCopyCards(true)}
                    className={`p-3 rounded-lg border text-left transition-all ${
                      newTemplateCopyCards
                        ? 'bg-brand-teal/15 border-brand-teal/50 text-white'
                        : 'bg-[#121214] border-white/[0.08] text-zinc-400 hover:bg-zinc-800'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-semibold mb-1">
                      <Copy className="w-3.5 h-3.5 text-brand-teal" />
                      Copy Current Shifts to Edit
                    </div>
                    <div className="text-[11px] text-zinc-400 leading-snug">
                      Keep current Monday–Sunday cards so you can quickly tweak times or days.
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setNewTemplateCopyCards(false)}
                    className={`p-3 rounded-lg border text-left transition-all ${
                      !newTemplateCopyCards
                        ? 'bg-brand-teal/15 border-brand-teal/50 text-white'
                        : 'bg-[#121214] border-white/[0.08] text-zinc-400 hover:bg-zinc-800'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-semibold mb-1">
                      <Sparkles className="w-3.5 h-3.5 text-indigo-400" />
                      Start Blank Board
                    </div>
                    <div className="text-[11px] text-zinc-400 leading-snug">
                      Start with 0 shifts on the Monday–Sunday columns and add fresh shifts.
                    </div>
                  </button>
                </div>
              </div>

              <div className="pt-3 border-t border-white/[0.08] flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowNewTemplateModal(false)}
                  disabled={creatingNewTemplate}
                  className="px-4 py-2 border border-white/[0.1] hover:bg-white/[0.04] text-zinc-300 rounded-md text-xs font-medium transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creatingNewTemplate}
                  className="px-4 py-2 bg-brand-teal hover:bg-brand-teal/90 text-black font-semibold rounded-md text-xs transition-all flex items-center gap-1.5 shadow-md cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  {creatingNewTemplate ? 'Reverting & Creating...' : 'Revert Uncompleted Shifts and Create New Template'}
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* Clear Roster Confirmation Modal (Safety Measure) */}
      {showRevertBuildModal && createPortal(
        <div
          className={`fixed inset-0 ${isGlassActive ? 'bg-black/20' : 'bg-black/70 backdrop-blur-sm'} z-[9999] flex items-center justify-center p-4`}
          onClick={() => !revertingBuild && setShowRevertBuildModal(false)}
        >
          <div
            className="bg-[#09090b] border border-amber-500/30 rounded-xl shadow-2xl max-w-lg w-full overflow-hidden"
            onClick={e => e.stopPropagation()}
          >
            <div className="p-5 border-b border-white/[0.08] bg-[#121214] flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-amber-500/15 border border-amber-500/30 flex items-center justify-center shrink-0">
                  <RotateCcw className="w-5 h-5 text-amber-400" />
                </div>
                <div>
                  <h3 className="text-lg font-semibold text-white">Clear Roster (Clear Uncompleted Shifts)</h3>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    Safety measure for {activeClient?.first_name} {activeClient?.last_name}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={revertingBuild}
                onClick={() => setShowRevertBuildModal(false)}
                className="text-zinc-500 hover:text-white transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="bg-amber-500/10 border border-amber-500/30 rounded-lg p-3.5 text-xs text-zinc-200 space-y-2 leading-relaxed">
                <div className="font-semibold text-amber-300 flex items-center gap-1.5">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  Confirm Clear Roster
                </div>
                <p className="text-zinc-300">
                  This action will immediately clear <strong className="text-white">all uncompleted calendar shifts</strong> (<span className="text-amber-200 font-medium">Draft, Published, Scheduled</span>) for this client across the live Roster calendar, including any uncompleted shifts on prior dates.
                </p>
                <ul className="list-disc list-inside space-y-1 text-zinc-300 pt-1">
                  <li>
                    All <span className="text-emerald-300 font-semibold">Completed, In-Progress, and Cancelled</span> shifts remain <strong className="text-white">100% untouched</strong>.
                  </li>
                  <li>
                    Your Monday–Sunday visual template shift cards remain intact so you can adjust them or re-run <strong className="text-brand-green">Run Builder</strong> anytime.
                  </li>
                  <li>
                    The template's effective start date will automatically recalculate to{' '}
                    <span className="text-brand-teal font-mono font-semibold">
                      {formatDisplayDate(calculatedFreshSlateStartDateStr)}
                    </span>{' '}
                    so future builds lay out shifts across all cleared prior dates as well.
                  </li>
                </ul>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="bg-[#121214] border border-white/[0.08] rounded-lg p-3">
                  <span className="block text-[10px] uppercase tracking-wider text-zinc-500 mb-1">
                    Uncompleted Shifts to Clear
                  </span>
                  <span className="text-base font-bold font-mono text-amber-300">
                    {shiftStatusSummary.uncompletedShiftsCount} shift{shiftStatusSummary.uncompletedShiftsCount === 1 ? '' : 's'}
                  </span>
                </div>
                <div className="bg-[#121214] border border-white/[0.08] rounded-lg p-3">
                  <span className="block text-[10px] uppercase tracking-wider text-zinc-500 mb-1">
                    Protected Shifts Kept Intact
                  </span>
                  <span className="text-base font-bold font-mono text-emerald-400">
                    {shiftStatusSummary.lockedShiftsCount} shift{shiftStatusSummary.lockedShiftsCount === 1 ? '' : 's'}
                  </span>
                </div>
              </div>

              <div className="pt-3 border-t border-white/[0.08] flex justify-end gap-2.5">
                <button
                  type="button"
                  disabled={revertingBuild}
                  onClick={() => setShowRevertBuildModal(false)}
                  className="px-4 py-2 border border-white/[0.1] hover:bg-white/[0.04] text-zinc-300 rounded-md text-xs font-medium transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={revertingBuild}
                  onClick={handleConfirmRevertBuild}
                  className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-black font-semibold rounded-md text-xs transition-all flex items-center gap-1.5 shadow-md cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  {revertingBuild ? 'Clearing Roster...' : 'Confirm & Clear Roster'}
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Clear Template Confirmation Modal */}
      {showClearTemplateModal && createPortal(
        <div
          className="fixed inset-0 bg-black/70 backdrop-blur-sm z-[9999] flex items-center justify-center p-4"
          onClick={() => !clearingTemplate && setShowClearTemplateModal(false)}
        >
          <div
            className="bg-[#09090b] border border-red-500/30 rounded-xl shadow-2xl max-w-md w-full overflow-hidden"
            onClick={e => e.stopPropagation()}
          >
            <div className="p-4 border-b border-white/[0.08] bg-[#121214] flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-red-500/15 border border-red-500/30 flex items-center justify-center shrink-0">
                  <Trash2 className="w-4 h-4 text-red-400" />
                </div>
                <h3 className="text-base font-semibold text-white">Clear Template</h3>
              </div>
              <button
                type="button"
                disabled={clearingTemplate}
                onClick={() => setShowClearTemplateModal(false)}
                className="text-zinc-500 hover:text-white transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-5">
              <div className="bg-red-500/10 border border-red-500/30 rounded-lg p-3.5 text-xs text-zinc-200 leading-relaxed flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                <p>
                  ALL Monday - Sunday shift cards in this Roster Builder template will be deleted. Are you sure you want to do this?
                </p>
              </div>

              <div className="pt-2 border-t border-white/[0.08] flex justify-end gap-2.5">
                <button
                  type="button"
                  disabled={clearingTemplate}
                  onClick={() => setShowClearTemplateModal(false)}
                  className="px-4 py-2 border border-white/[0.1] hover:bg-white/[0.04] text-zinc-300 rounded-md text-xs font-medium transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={clearingTemplate}
                  onClick={handleConfirmClearTemplate}
                  className="px-4 py-2 bg-red-600 hover:bg-red-500 text-white font-semibold rounded-md text-xs transition-all flex items-center gap-1.5 shadow-md cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  {clearingTemplate ? 'Clearing...' : 'Yes, Clear Template'}
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Hover Tooltip for Live Quarter Month Calendar Day Cells */}
      {hoveredMiniCalDay &&
        hoveredMiniCalDay.shifts.length > 0 &&
        createPortal(
          <div
            style={{
              left: `${Math.min(
                typeof window !== 'undefined' ? window.innerWidth - 145 : hoveredMiniCalDay.x,
                Math.max(145, hoveredMiniCalDay.x)
              )}px`,
              top: `${Math.max(12, hoveredMiniCalDay.y - 8)}px`
            }}
            className="fixed z-[10000] -translate-x-1/2 -translate-y-full pointer-events-none w-[270px] bg-[#09090b] border border-white/[0.15] rounded-lg shadow-2xl px-2.5 py-2 text-[10.5px]"
          >
            <div className="flex items-center justify-between gap-2 pb-1 mb-1.5 border-b border-white/[0.08]">
              <span className="font-mono tabular-nums font-semibold text-white">
                {formatDisplayDate(hoveredMiniCalDay.dateStr)}
              </span>
              <span className="font-mono tabular-nums text-[9.5px] text-zinc-400">
                {hoveredMiniCalDay.shifts.length} shift{hoveredMiniCalDay.shifts.length === 1 ? '' : 's'}
              </span>
            </div>
            <div className="space-y-1 max-h-[160px] overflow-hidden">
              {hoveredMiniCalDay.shifts.slice(0, 6).map(sh => {
                const st = String(sh.status || '').toUpperCase();
                const statusLabel =
                  st === 'COMPLETED'
                    ? 'Completed'
                    : st === 'IN_PROGRESS'
                    ? 'In Progress'
                    : st === 'CANCELLED'
                    ? 'Cancelled'
                    : 'Scheduled';
                const statusTextClass =
                  st === 'COMPLETED'
                    ? 'text-emerald-400'
                    : st === 'IN_PROGRESS'
                    ? 'text-brand-teal'
                    : st === 'CANCELLED'
                    ? 'text-red-400'
                    : 'text-sky-300';
                return (
                  <div
                    key={sh.id}
                    className="flex items-center justify-between gap-2 text-[10px] leading-snug"
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="font-mono tabular-nums font-semibold text-zinc-100 shrink-0">
                        {sh.startTime}{sh.endTime ? `–${sh.endTime}` : ''}
                      </span>
                      <span className="text-zinc-400 truncate">{sh.staffName}</span>
                    </div>
                    <span className={`font-mono text-[9px] font-semibold shrink-0 ${statusTextClass}`}>
                      {statusLabel}
                    </span>
                  </div>
                );
              })}
              {hoveredMiniCalDay.shifts.length > 6 && (
                <div className="text-[9.5px] font-mono tabular-nums text-zinc-500 pt-0.5">
                  +{hoveredMiniCalDay.shifts.length - 6} more shifts
                </div>
              )}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
