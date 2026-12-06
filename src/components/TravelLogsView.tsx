import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import { FileText, Search, RefreshCw, Eye } from 'lucide-react';
import { format } from 'date-fns';
import CustomDatePicker from './ui/CustomDatePicker';
import carImage from '../assets/images/car_black_bg_1784365022147.jpg';

const extractAddress = (desc: string) => {
  if (!desc) return null;
  const matches = [...desc.matchAll(/\(([^)]+)\)/g)];
  for (let i = matches.length - 1; i >= 0; i--) {
    const m = matches[i][1];
    if (!m.includes('%') && !m.match(/^[-+]?\d*\.?\d+,\s*[-+]?\d*\.?\d+$/)) {
      return m;
    }
  }
  const cleaned = desc.replace(/\([^)]+\)/g, '').trim();
  return cleaned || desc.trim();
};

const formatRouteLog = (logStr: string | null, row?: any): string | null => {
  if (!logStr) return null;
  if (logStr === 'No route logged') return 'No route logged';
  if (!logStr.startsWith('{')) return logStr;

  const fallbackOrigin = row?.origin_address || 'Unknown';
  const fallbackDest = row?.destination_address || 'Unknown';

  const cleanLocationStr = (val: string, fallback: string) => {
    if (!val || val.trim().toLowerCase() === 'location' || val.trim().toLowerCase() === 'unknown' || val.trim() === '') {
      return fallback;
    }
    return val;
  };

  try {
    const parsed = JSON.parse(logStr);
    const out: string[] = [];

    if (parsed.homeCareTravel && parsed.homeCareTravel.legs) {
      const hcLegs = parsed.homeCareTravel.legs
        .map((l: any, idx: number) => {
          if (l.description && l.description.includes('Private Commute')) {
            return 'Private Commute';
          }
          let start = l.addressStart;
          let end = l.addressEnd;

          if (!start || !end) {
            const parts = l.description ? l.description.split(' to ') : [];
            if (parts.length === 2) {
              start = start || extractAddress(parts[0]);
              end = end || extractAddress(parts[1]);
            }
          }
          return `${cleanLocationStr(start, idx === 0 ? fallbackOrigin : 'Unknown')} ➡️ ${cleanLocationStr(end, fallbackDest)}`;
        })
        .join(' | ');
      if (hcLegs) out.push(hcLegs);
    }

    if (parsed.providerTravel && parsed.providerTravel.legs) {
      const pLegs = parsed.providerTravel.legs
        .map((l: any, idx: number) => {
          if (l.distance === 0 && l.description && l.description.includes('Capped')) return 'MMM6 Capped';
          let start = l.addressStart;
          let end = l.addressEnd;

          if (!start || !end) {
            const parts = l.description ? l.description.split(' to ') : [];
            if (parts.length === 2) {
              start = start || extractAddress(parts[0]);
              end = end || extractAddress(parts[1]);
            } else {
              const arrowParts = l.description ? l.description.split(' → ') : [];
              if (arrowParts.length === 2) {
                start = start || extractAddress(arrowParts[0]);
                end = end || extractAddress(arrowParts[1]);
              }
            }
          }
          return `${cleanLocationStr(start, idx === 0 ? fallbackOrigin : 'Unknown')} ➡️ ${cleanLocationStr(end, fallbackDest)}`;
        })
        .join(' | ');
      if (pLegs) out.push(`PT: ${pLegs}`);
    }

    if (parsed.abt && parsed.abt.legs) {
      const aLegs = parsed.abt.legs
        .map((l: any, idx: number) => {
          let start = l.addressStart;
          let end = l.addressEnd;

          if (!start || !end) {
            const arrowParts = l.description ? l.description.split(' → ') : [];
            if (arrowParts.length === 2) {
              start = start || extractAddress(arrowParts[0]);
              end = end || extractAddress(arrowParts[1]);
            } else {
              const parts = l.description ? l.description.split(' to ') : [];
              if (parts.length === 2) {
                start = start || extractAddress(parts[0]);
                end = end || extractAddress(parts[1]);
              }
            }
          }
          return `${cleanLocationStr(start, idx === 0 ? fallbackOrigin : 'Unknown')} ➡️ ${cleanLocationStr(end, fallbackDest)}`;
        })
        .join(' | ');
      if (aLegs) out.push(`ABT: ${aLegs}`);
    }

    return out.join(' ; ') || logStr;
  } catch {
    return logStr;
  }
};

const resolveSafePhotoSrc = (rawUrl: string | null | undefined): string | null => {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('data:image/') || trimmed.startsWith('blob:')) {
    return trimmed;
  }
  if (trimmed.startsWith('/uploads/') && !trimmed.includes('..')) {
    return trimmed;
  }
  if (!trimmed.includes('://') && !trimmed.startsWith('javascript:') && !trimmed.startsWith('data:') && !trimmed.includes('..')) {
    return `/uploads/${encodeURI(trimmed.replace(/^\/+/, ''))}`;
  }
  return null;
};

const OdometerPhotoIcon = ({
  onClick,
  onMouseEnter,
  onMouseLeave,
}: {
  onClick: () => void;
  onMouseEnter: (e: React.MouseEvent) => void;
  onMouseLeave: () => void;
}) => {
  return (
    <div className="flex items-center justify-center">
      <button
        type="button"
        onClick={onClick}
        onMouseEnter={onMouseEnter}
        onMouseLeave={onMouseLeave}
        className="text-brand-teal hover:text-white transition-colors p-1 cursor-pointer"
        title="View odometer photo"
      >
        <Eye className="w-3.5 h-3.5" />
      </button>
    </div>
  );
};

export default function TravelLogsView() {
  const { user, token } = useAuth();
  const headers = { Authorization: `Bearer ${token}` };
  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [carImgHidden, setCarImgHidden] = useState(false);

  const [vehicles, setVehicles] = useState<any[]>([]);
  const [staff, setStaff] = useState<any[]>([]);
  const [clients, setClients] = useState<any[]>([]);

  const [selectedStaff, setSelectedStaff] = useState('all');
  const [selectedClient, setSelectedClient] = useState('all');
  const [selectedVehicle, setSelectedVehicle] = useState('all');
  const [selectedFundingType, setSelectedFundingType] = useState('all');
  const [startDate, setStartDate] = useState<Date | null>(null);
  const [endDate, setEndDate] = useState<Date | null>(null);
  const [searchTerm, setSearchTerm] = useState('');

  const photoCacheRef = useRef<Record<string, string>>({});
  const [previewPhoto, setPreviewPhoto] = useState<{
    key: string;
    src: string | null;
    loading: boolean;
    type: string;
  } | null>(null);
  const [hoveredPhoto, setHoveredPhoto] = useState<{
    key: string;
    src: string | null;
    loading: boolean;
    type: string;
    x: number;
    y: number;
  } | null>(null);

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);

  const fetchFilters = async () => {
    try {
      const [vRes, sRes, cRes] = await Promise.all([
        user?.role === 'ADMIN' ? fetch('/api/vehicles/all', { headers }) : fetch('/api/vehicles', { headers }),
        user?.role === 'ADMIN'
          ? fetch('/api/staff', { headers })
          : Promise.resolve({ ok: true, json: () => Promise.resolve([]) }),
        fetch('/api/clients', { headers }),
      ]);
      if (vRes.ok) setVehicles(await vRes.json());
      if (sRes.ok && user?.role === 'ADMIN') setStaff(await sRes.json());
      if (cRes.ok) setClients(await cRes.json());
    } catch (e) {
      console.error(e);
    }
  };

  const fetchLogs = async () => {
    setLoading(true);
    setPage(1);
    try {
      const url = new URL(window.location.origin + '/api/travel-logs');
      if (selectedStaff !== 'all') url.searchParams.set('staffId', selectedStaff);
      if (selectedClient !== 'all') url.searchParams.set('clientId', selectedClient);
      if (selectedVehicle !== 'all') url.searchParams.set('vehicleId', selectedVehicle);
      if (selectedFundingType !== 'all') url.searchParams.set('fundingType', selectedFundingType);
      if (startDate) url.searchParams.set('startDate', format(startDate, 'yyyy-MM-dd'));
      if (endDate) url.searchParams.set('endDate', format(endDate, 'yyyy-MM-dd'));

      const res = await fetch(url.toString(), { headers });
      if (res.ok) {
        setLogs(await res.json());
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchFilters();
  }, [user?.role, token]);

  useEffect(() => {
    fetchLogs();
  }, [selectedStaff, selectedClient, selectedVehicle, selectedFundingType, startDate, endDate]);

  const loadOdometerPhoto = useCallback(
    async (shiftId: number | string, kind: 'start' | 'end', inlinePhoto?: string | null): Promise<string | null> => {
      const cacheKey = `${shiftId}:${kind}`;
      if (photoCacheRef.current[cacheKey]) {
        return photoCacheRef.current[cacheKey];
      }
      const directSrc = resolveSafePhotoSrc(inlinePhoto);
      if (directSrc) {
        photoCacheRef.current[cacheKey] = directSrc;
        return directSrc;
      }
      try {
        const res = await fetch(`/api/travel-logs/${encodeURIComponent(String(shiftId))}/photo?type=${kind}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
          const data = await res.json();
          const safeSrc = resolveSafePhotoSrc(data?.url);
          if (safeSrc) {
            photoCacheRef.current[cacheKey] = safeSrc;
            return safeSrc;
          }
        }
      } catch (e) {
        console.error('Failed to load odometer photo:', e);
      }
      return null;
    },
    [token]
  );

  const handlePhotoHover = async (
    e: React.MouseEvent,
    log: any,
    kind: 'start' | 'end',
    label: 'Start' | 'End'
  ) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const cacheKey = `${log.id}:${kind}`;
    const inlinePhoto = kind === 'start' ? log.odometer_start_photo : log.odometer_end_photo;
    const cached = photoCacheRef.current[cacheKey] || resolveSafePhotoSrc(inlinePhoto);

    setHoveredPhoto({
      key: cacheKey,
      src: cached || null,
      loading: !cached,
      type: label,
      x: rect.left + rect.width / 2,
      y: rect.top,
    });

    if (!cached) {
      const loadedSrc = await loadOdometerPhoto(log.id, kind, inlinePhoto);
      setHoveredPhoto(prev => (prev && prev.key === cacheKey ? { ...prev, src: loadedSrc, loading: false } : prev));
    }
  };

  const handlePhotoClick = async (log: any, kind: 'start' | 'end', label: 'Start' | 'End') => {
    const cacheKey = `${log.id}:${kind}`;
    const inlinePhoto = kind === 'start' ? log.odometer_start_photo : log.odometer_end_photo;
    const cached = photoCacheRef.current[cacheKey] || resolveSafePhotoSrc(inlinePhoto);

    setPreviewPhoto({
      key: cacheKey,
      src: cached || null,
      loading: !cached,
      type: label,
    });

    if (!cached) {
      const loadedSrc = await loadOdometerPhoto(log.id, kind, inlinePhoto);
      setPreviewPhoto(prev => (prev && prev.key === cacheKey ? { ...prev, src: loadedSrc, loading: false } : prev));
    }
  };

  const handleInlineSave = async (log: any, updates: any) => {
    const nextStart =
      updates.odometer_start_reading !== undefined
        ? updates.odometer_start_reading !== '' && updates.odometer_start_reading !== null
          ? Number(updates.odometer_start_reading)
          : null
        : log.odometer_start_reading;
    const nextEnd =
      updates.odometer_end_reading !== undefined
        ? updates.odometer_end_reading !== '' && updates.odometer_end_reading !== null
          ? Number(updates.odometer_end_reading)
          : null
        : log.odometer_end_reading;
    const nextVehicleId =
      updates.vehicle_id !== undefined
        ? updates.vehicle_id !== '' && updates.vehicle_id !== null
          ? Number(updates.vehicle_id)
          : null
        : log.vehicle_id;

    const matchedVeh = nextVehicleId ? vehicles.find(v => Number(v.id) === Number(nextVehicleId)) : null;

    // Optimistic in-place update so changing a vehicle or odometer reading is instant
    setLogs(prev =>
      prev.map(item =>
        item.id === log.id
          ? {
              ...item,
              odometer_start_reading: nextStart,
              odometer_end_reading: nextEnd,
              vehicle_id: nextVehicleId,
              vehicle_name: matchedVeh ? matchedVeh.name : nextVehicleId ? item.vehicle_name : null,
              vehicle_rego: matchedVeh ? matchedVeh.rego : nextVehicleId ? item.vehicle_rego : null,
            }
          : item
      )
    );

    try {
      const payload = {
        odometer_start_reading: nextStart,
        odometer_end_reading: nextEnd,
        vehicle_id: nextVehicleId,
      };

      const res = await fetch(`/api/travel-logs/${log.id}/odometer`, {
        method: 'PUT',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        fetchLogs();
      }
    } catch (e) {
      console.error(e);
      fetchLogs();
    }
  };

  const getLocalizedTimeString = (dt: string) => {
    if (!dt) return '';
    return format(new Date(dt), 'h:mm a');
  };

  const getLocalizedDateString = (dt: string) => {
    if (!dt) return '';
    try {
      return new Date(dt).toLocaleDateString('en-AU', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      });
    } catch {
      return dt;
    }
  };

  const expandedLogs = useMemo(() => {
    return logs.map(log => {
      let parsed: any = {};
      if (log.transport_route_log && log.transport_route_log.startsWith('{')) {
        try {
          parsed = JSON.parse(log.transport_route_log);
        } catch {}
      }

      const isHC =
        log.funding_type === 'HOME_CARE' || log.funding_type === 'Home Care' || log.funding_type === 'HCP';

      let category = 'Other Travel';
      let hasPT = false;
      let hasABT = false;

      if (
        (parsed.providerTravel &&
          (parsed.providerTravel.distance > 0 ||
            (parsed.providerTravel.legs && parsed.providerTravel.legs.length > 0))) ||
        Number(log.provider_travel_km) > 0
      ) {
        hasPT = true;
      }
      if (
        (parsed.abt && (parsed.abt.distance > 0 || (parsed.abt.legs && parsed.abt.legs.length > 0))) ||
        Number(log.abt_km) > 0
      ) {
        hasABT = true;
      }

      let hc_drive_mins = 0;
      if (isHC) {
        category = hasABT ? 'Home Care Travel & Client Transport' : 'Home Care Travel';
        if (parsed && parsed.homeCareTravel && parsed.homeCareTravel.minutes !== undefined) {
          hc_drive_mins = parsed.homeCareTravel.minutes;
        } else if (parsed && parsed.homeCareTravel && parsed.homeCareTravel.legs) {
          hc_drive_mins = parsed.homeCareTravel.legs.reduce(
            (sum: number, l: any) => sum + (l.durationMins || 0),
            0
          );
        }
        if (hc_drive_mins <= 0 && log.provider_travel_minutes) {
          hc_drive_mins = log.provider_travel_minutes;
        }
        if (hc_drive_mins < 0) hc_drive_mins = 0;
      } else if (hasPT && hasABT) {
        category = 'Provider Travel & Activity Based Transport';
      } else if (hasPT) {
        category = 'Provider Travel';
      } else if (hasABT) {
        category = 'Activity Based Transport';
      }

      let computedRoute = formatRouteLog(log.transport_route_log, log);
      if (!computedRoute) {
        if (hasPT || hasABT) {
          const parts: string[] = [];
          const origin = log.origin_address || 'Unknown';
          const dest = log.destination_address || 'Unknown';
          if (hasPT) parts.push(`PT: ${origin} ➡️ ${dest} | ${dest} ➡️ ${origin}`);
          if (hasABT) parts.push(`ABT: No route logged`);
          computedRoute = parts.join(' ; ');
        }
      }

      return {
        ...log,
        _rowId: log.id.toString(),
        _category: category,
        _route: computedRoute || 'No route logged',
        _isHC: isHC,
        _hc_drive_mins: hc_drive_mins,
      };
    });
  }, [logs]);

  const filteredExpandedLogs = useMemo(() => {
    if (!searchTerm) return expandedLogs;
    const lowerTerm = searchTerm.toLowerCase();
    return expandedLogs.filter(log => {
      const idMatch = log.id.toString().toLowerCase().includes(lowerTerm);
      const routeMatch = (log._route || '').toLowerCase().includes(lowerTerm);
      return idMatch || routeMatch;
    });
  }, [expandedLogs, searchTerm]);

  const paginatedLogs = useMemo(() => {
    return filteredExpandedLogs.slice((page - 1) * pageSize, page * pageSize);
  }, [filteredExpandedLogs, page, pageSize]);

  return (
    <div className="flex flex-col h-full bg-brand-bg relative overflow-hidden">
      <div className="flex items-center justify-between px-4 py-1 border-b border-border-subtle bg-brand-navy overflow-hidden min-h-[46px]">
        <h1 className="text-base font-sans font-semibold text-[#E6EDF3] tracking-tight mb-0 flex items-center gap-2">
          <FileText className="w-4 h-4 text-brand-teal" />
          Travel Logs
        </h1>
        <div className="flex items-center gap-6 relative">
          {!carImgHidden && (
            <img
              src={carImage}
              alt="Fleet Vehicle"
              referrerPolicy="no-referrer"
              onError={() => setCarImgHidden(true)}
              className="h-[44px] w-auto object-contain pointer-events-none mix-blend-screen brightness-125 contrast-125"
            />
          )}
        </div>
      </div>

      <div className="p-2 pb-6 flex flex-col flex-1 space-y-2 w-full overflow-hidden">
        {/* Filters */}
        <div className="flex flex-wrap items-center justify-start gap-2 shrink-0">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex flex-col gap-1.5 w-48">
              <label className="text-[9px] font-semibold text-[#8B949E] uppercase tracking-wider">Search</label>
              <div className="relative">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[#8B949E]" />
                <input
                  type="text"
                  placeholder="Search Shift ID or Route..."
                  value={searchTerm}
                  onChange={e => {
                    setSearchTerm(e.target.value);
                    setPage(1);
                  }}
                  className="w-full bg-brand-navy border border-border-subtle rounded-md pl-8 pr-2 py-1 text-xs text-[#E6EDF3] focus:border-brand-teal focus:ring-1 focus:ring-brand-teal outline-none transition-all placeholder:text-[#8B949E]/50"
                />
              </div>
            </div>
            {user?.role === 'ADMIN' && (
              <div className="flex flex-col gap-1.5 w-36">
                <label className="text-[9px] font-semibold text-[#8B949E] uppercase tracking-wider">Staff</label>
                <select
                  value={selectedStaff}
                  onChange={e => setSelectedStaff(e.target.value)}
                  className="w-full bg-brand-navy border border-border-subtle rounded-md px-2 py-1 text-xs text-[#E6EDF3] focus:border-brand-teal focus:ring-1 focus:ring-brand-teal outline-none transition-all"
                >
                  <option value="all">All Staff</option>
                  {staff.map(s => (
                    <option key={s.id} value={s.id}>
                      {s.first_name} {s.last_name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="flex flex-col gap-1.5 w-36">
              <label className="text-[9px] font-semibold text-[#8B949E] uppercase tracking-wider">Client</label>
              <select
                value={selectedClient}
                onChange={e => setSelectedClient(e.target.value)}
                className="w-full bg-brand-navy border border-border-subtle rounded-md px-2 py-1 text-xs text-[#E6EDF3] focus:border-brand-teal focus:ring-1 focus:ring-brand-teal outline-none transition-all"
              >
                <option value="all">All Clients</option>
                {clients.map(c => (
                  <option key={c.id} value={c.id}>
                    {c.first_name} {c.last_name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-1.5 w-48">
              <label className="text-[9px] font-semibold text-[#8B949E] uppercase tracking-wider">Vehicle</label>
              <select
                value={selectedVehicle}
                onChange={e => setSelectedVehicle(e.target.value)}
                className="w-full bg-brand-navy border border-border-subtle rounded-md px-2 py-1 text-xs text-[#E6EDF3] focus:border-brand-teal focus:ring-1 focus:ring-brand-teal outline-none transition-all"
              >
                <option value="all">All Vehicles</option>
                {vehicles.map(v => (
                  <option key={v.id} value={v.id}>
                    {v.name} ({v.rego})
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-1.5 w-32">
              <label className="text-[9px] font-semibold text-[#8B949E] uppercase tracking-wider">Funding Type</label>
              <select
                value={selectedFundingType}
                onChange={e => setSelectedFundingType(e.target.value)}
                className="w-full bg-brand-navy border border-border-subtle rounded-md px-2 py-1 text-xs text-[#E6EDF3] focus:border-brand-teal focus:ring-1 focus:ring-brand-teal outline-none transition-all"
              >
                <option value="all">All Funding</option>
                <option value="NDIS">NDIS</option>
                <option value="HOME_CARE">Home Care</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex flex-col gap-1.5 w-32">
              <label className="text-[9px] font-semibold text-[#8B949E] uppercase tracking-wider">Start Date</label>
              <CustomDatePicker
                selected={startDate}
                onDateChange={(date: Date | null) => setStartDate(date)}
                placeholderText="Start Date"
                className="w-full bg-brand-navy border border-border-subtle rounded-md px-2 py-1 text-xs text-[#E6EDF3]"
                position="bottom"
              />
            </div>

            <div className="flex flex-col gap-1.5 w-32">
              <label className="text-[9px] font-semibold text-[#8B949E] uppercase tracking-wider">End Date</label>
              <CustomDatePicker
                selected={endDate}
                onDateChange={(date: Date | null) => setEndDate(date)}
                placeholderText="End Date"
                className="w-full bg-brand-navy border border-border-subtle rounded-md px-2 py-1 text-xs text-[#E6EDF3]"
                position="bottom"
              />
            </div>
          </div>
        </div>

        {/* Table */}
        <div className="bg-brand-navy/50 rounded-xl border border-border-subtle flex-1 flex flex-col min-h-0">
          <div className="overflow-auto flex-1">
            <table className="w-full text-left text-[11px] border-collapse min-w-max">
              <thead>
                <tr className="bg-brand-navy border-b border-border-subtle text-[10px] uppercase tracking-wider text-[#8B949E] font-semibold sticky top-0 z-10">
                  <th className="px-2 py-1.5 border-r border-border-subtle/30">Shift ID</th>
                  <th className="px-2 py-1.5 border-r border-border-subtle/30 text-center">Vehicle</th>
                  {user?.role === 'ADMIN' && (
                    <th className="px-2 py-1.5 border-r border-border-subtle/30">Staff Name</th>
                  )}
                  <th className="px-2 py-1.5 border-r border-border-subtle/30">Service Date</th>
                  <th className="px-2 py-1.5 border-r border-border-subtle/30">Shift Times</th>
                  <th className="px-2 py-1.5 border-r border-border-subtle/30">Care Type</th>
                  <th className="px-2 py-1.5 border-r border-border-subtle/30">Client</th>
                  <th className="px-2 py-1.5 border-r border-border-subtle/30">Category</th>
                  <th className="px-2 py-1.5 border-r border-border-subtle/30">Travel Route</th>
                  <th className="px-2 py-1.5 border-r border-border-subtle/30">Transport KM</th>
                  <th className="px-2 py-1.5 border-r border-border-subtle/30 text-center">Start Odo</th>
                  <th className="px-2 py-1.5 text-center">End Odo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle text-[11px] text-[#E6EDF3]">
                {loading ? (
                  <tr>
                    <td colSpan={15} className="px-2 py-6 text-center text-[#8B949E]">
                      <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2" />
                      Loading travel logs...
                    </td>
                  </tr>
                ) : filteredExpandedLogs.length === 0 ? (
                  <tr>
                    <td colSpan={15} className="px-2 py-6 text-center text-[#8B949E]">
                      No travel logs found for the selected filters.
                    </td>
                  </tr>
                ) : (
                  paginatedLogs.map(log => {
                    const selectedVehValue =
                      log.vehicle_id !== null && log.vehicle_id !== undefined && log.vehicle_id !== ''
                        ? String(log.vehicle_id)
                        : '';
                    const hasVehInOptions =
                      !selectedVehValue || vehicles.some(v => String(v.id) === selectedVehValue);
                    const hasStartPhoto = Boolean(log.has_start_photo) || Boolean(log.odometer_start_photo);
                    const hasEndPhoto = Boolean(log.has_end_photo) || Boolean(log.odometer_end_photo);

                    return (
                      <tr key={log._rowId} className="hover:bg-brand-bg/50 transition-colors group">
                        <td className="px-2 py-1.5 border-r border-border-subtle/30 whitespace-nowrap font-mono tabular-nums text-[11px] text-[#8B949E]">
                          #{log.id}
                        </td>
                        <td className="px-2 py-1.5 border-r border-border-subtle/30 whitespace-nowrap text-center">
                          <select
                            value={selectedVehValue}
                            onChange={e => {
                              handleInlineSave(log, { vehicle_id: e.target.value });
                            }}
                            className="bg-transparent hover:bg-black focus:bg-black border border-transparent hover:border-border-subtle focus:border-brand-teal rounded px-1 py-0.5 text-[11px] text-center transition-colors cursor-pointer"
                          >
                            <option className="bg-brand-navy text-white" value="">
                              No Vehicle
                            </option>
                            {!hasVehInOptions && selectedVehValue && (
                              <option className="bg-brand-navy text-white" value={selectedVehValue}>
                                {log.vehicle_name
                                  ? `${log.vehicle_name}${log.vehicle_rego ? ` (${log.vehicle_rego})` : ''}`
                                  : `Vehicle #${selectedVehValue}`}
                              </option>
                            )}
                            {vehicles.map(v => (
                              <option className="bg-brand-navy text-white" key={v.id} value={String(v.id)}>
                                {v.name} ({v.rego})
                              </option>
                            ))}
                          </select>
                        </td>
                        {user?.role === 'ADMIN' && (
                          <td className="px-2 py-1.5 border-r border-border-subtle/30 whitespace-nowrap">
                            {log.staff_first} {log.staff_last}
                          </td>
                        )}
                        <td className="px-2 py-1.5 border-r border-border-subtle/30 whitespace-nowrap tabular-nums">
                          {getLocalizedDateString(log.start_time)}
                        </td>
                        <td className="px-2 py-1.5 border-r border-border-subtle/30 whitespace-nowrap text-[11px] text-[#8B949E] tabular-nums">
                          {getLocalizedTimeString(log.start_time)} - {getLocalizedTimeString(log.end_time)}
                        </td>
                        <td className="px-2 py-1.5 border-r border-border-subtle/30 whitespace-nowrap">
                          <span
                            className={`inline-flex px-1.5 py-0.5 rounded text-[9px] font-semibold tracking-wide uppercase border ${
                              log.funding_type === 'HOME_CARE' ||
                              log.funding_type === 'Home Care' ||
                              log.funding_type === 'HCP'
                                ? 'bg-purple-900/10 border-purple-900/20 text-purple-400'
                                : 'bg-blue-900/10 border-blue-900/20 text-blue-400'
                            }`}
                          >
                            {log.funding_type === 'HOME_CARE' ||
                            log.funding_type === 'Home Care' ||
                            log.funding_type === 'HCP'
                              ? 'Home Care'
                              : 'NDIS'}
                          </span>
                        </td>
                        <td className="px-2 py-1.5 border-r border-border-subtle/30 whitespace-nowrap">
                          {log.client_first} {log.client_last}
                        </td>
                        <td className="px-2 py-1.5 border-r border-border-subtle/30 whitespace-nowrap">
                          {log._category === 'Provider Travel & Activity Based Transport' ? (
                            <div className="flex flex-col items-start gap-1 w-fit">
                              <span className="inline-flex px-1.5 py-0.5 rounded text-[9px] font-semibold tracking-wide uppercase border bg-blue-900/10 border-blue-900/20 text-blue-400">
                                Provider Travel
                              </span>
                              <span className="inline-flex px-1.5 py-0.5 rounded text-[9px] font-semibold tracking-wide uppercase border bg-brand-teal/10 border-brand-teal/20 text-brand-teal">
                                Activity Based Transport
                              </span>
                            </div>
                          ) : log._category === 'Home Care Travel & Client Transport' ? (
                            <div className="flex flex-col items-start gap-1 w-fit">
                              <span className="inline-flex px-1.5 py-0.5 rounded text-[9px] font-semibold tracking-wide uppercase border bg-purple-900/10 border-purple-900/20 text-purple-400">
                                Home Care Travel
                              </span>
                              <span className="inline-flex px-1.5 py-0.5 rounded text-[9px] font-semibold tracking-wide uppercase border bg-brand-teal/10 border-brand-teal/20 text-brand-teal">
                                Client Transport
                              </span>
                            </div>
                          ) : (
                            <span
                              className={`inline-flex px-1.5 py-0.5 rounded text-[9px] font-semibold tracking-wide uppercase border ${
                                log._category === 'Provider Travel'
                                  ? 'bg-blue-900/10 border-blue-900/20 text-blue-400'
                                  : log._category === 'Activity Based Transport'
                                    ? 'bg-brand-teal/10 border-brand-teal/20 text-brand-teal'
                                    : log._category === 'Home Care Travel'
                                      ? 'bg-purple-900/10 border-purple-900/20 text-purple-400'
                                      : 'bg-brand-bg border-border-subtle text-[#E6EDF3]'
                              }`}
                            >
                              {log._category}
                            </span>
                          )}
                        </td>
                        <td className="px-2 py-1.5 border-r border-border-subtle/30 max-w-sm truncate" title={log._route}>
                          {log._route}
                        </td>
                        <td className="px-2 py-1.5 border-r border-border-subtle/30 whitespace-nowrap tabular-nums">
                          <div className="flex flex-col text-[11px] leading-tight gap-0.5">
                            {log._isHC ? (
                              <>
                                {Number(log.provider_travel_km) > 0 || Number(log.abt_km) > 0 ? (
                                  <>
                                    {Number(log.provider_travel_km) > 0 && (
                                      <>
                                        <span className="text-[#8B949E]">
                                          Inter-Shift Travel: {Number(log.provider_travel_km).toFixed(3)} km
                                        </span>
                                        <span className="text-[#8B949E]">
                                          {Math.round(log._hc_drive_mins)} mins ({(log._hc_drive_mins / 60).toFixed(2)} hrs)
                                        </span>
                                      </>
                                    )}
                                    {Number(log.abt_km) > 0 && (
                                      <span className="text-[#8B949E]">
                                        Client Transport: {Number(log.abt_km).toFixed(3)} km
                                      </span>
                                    )}
                                    {(Number(log.provider_travel_km) > 0 || Number(log.abt_km) > 0) && (
                                      <span className="text-[#E6EDF3] font-semibold mt-1 border-t border-border-subtle/50 pt-1">
                                        Total:{' '}
                                        {((Number(log.provider_travel_km) || 0) + (Number(log.abt_km) || 0)).toFixed(3)} km
                                      </span>
                                    )}
                                  </>
                                ) : (
                                  <span className="text-[#8B949E] italic text-[11px]">0 km</span>
                                )}
                              </>
                            ) : (
                              <>
                                {(Number(log.provider_travel_km) > 0 || Number(log.abt_km) > 0) && (
                                  <div className="flex items-center gap-1.5 flex-wrap text-[#8B949E]">
                                    {Number(log.provider_travel_km) > 0 && (
                                      <span>PT: {Number(log.provider_travel_km).toFixed(3)} km</span>
                                    )}
                                    {Number(log.abt_km) > 0 && <span>ABT: {Number(log.abt_km).toFixed(3)} km</span>}
                                  </div>
                                )}
                                {Number(log.provider_travel_km) > 0 || Number(log.abt_km) > 0 ? (
                                  <span className="text-[#E6EDF3] font-semibold mt-1 border-t border-border-subtle/50 pt-1">
                                    Total:{' '}
                                    {((Number(log.provider_travel_km) || 0) + (Number(log.abt_km) || 0)).toFixed(3)} km
                                  </span>
                                ) : (
                                  <span className="text-[#8B949E] italic text-[11px]">0 km</span>
                                )}
                              </>
                            )}
                          </div>
                        </td>
                        <td className="px-2 py-1.5 border-r border-border-subtle/30 whitespace-nowrap text-center">
                          <div className="flex items-center justify-between gap-1.5 w-full min-w-[80px] max-w-[100px] mx-auto">
                            <input
                              key={`${log.id}-start-${log.odometer_start_reading ?? ''}`}
                              type="number"
                              defaultValue={log.odometer_start_reading !== null ? log.odometer_start_reading : ''}
                              onBlur={e => {
                                const prevStr =
                                  log.odometer_start_reading !== null && log.odometer_start_reading !== undefined
                                    ? log.odometer_start_reading.toString()
                                    : '';
                                if (e.target.value !== prevStr) {
                                  handleInlineSave(log, { odometer_start_reading: e.target.value });
                                }
                              }}
                              className="w-full flex-1 bg-transparent hover:bg-black focus:bg-black border border-transparent hover:border-border-subtle focus:border-brand-teal rounded px-1 py-0.5 text-[11px] text-center tabular-nums transition-colors"
                              placeholder="Start"
                            />
                            {hasStartPhoto && (
                              <div className="shrink-0">
                                <OdometerPhotoIcon
                                  onClick={() => handlePhotoClick(log, 'start', 'Start')}
                                  onMouseEnter={e => handlePhotoHover(e, log, 'start', 'Start')}
                                  onMouseLeave={() => setHoveredPhoto(null)}
                                />
                              </div>
                            )}
                          </div>
                        </td>
                        <td className="px-2 py-1.5 border-r border-border-subtle/30 whitespace-nowrap text-center">
                          <div className="flex items-center justify-between gap-1.5 w-full min-w-[80px] max-w-[100px] mx-auto">
                            <input
                              key={`${log.id}-end-${log.odometer_end_reading ?? ''}`}
                              type="number"
                              defaultValue={log.odometer_end_reading !== null ? log.odometer_end_reading : ''}
                              onBlur={e => {
                                const prevStr =
                                  log.odometer_end_reading !== null && log.odometer_end_reading !== undefined
                                    ? log.odometer_end_reading.toString()
                                    : '';
                                if (e.target.value !== prevStr) {
                                  handleInlineSave(log, { odometer_end_reading: e.target.value });
                                }
                              }}
                              className="w-full flex-1 bg-transparent hover:bg-black focus:bg-black border border-transparent hover:border-border-subtle focus:border-brand-teal rounded px-1 py-0.5 text-[11px] text-center tabular-nums transition-colors"
                              placeholder="End"
                            />
                            {hasEndPhoto && (
                              <div className="shrink-0">
                                <OdometerPhotoIcon
                                  onClick={() => handlePhotoClick(log, 'end', 'End')}
                                  onMouseEnter={e => handlePhotoHover(e, log, 'end', 'End')}
                                  onMouseLeave={() => setHoveredPhoto(null)}
                                />
                              </div>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {filteredExpandedLogs.length > 0 && (
            <div className="flex items-center justify-between p-2 border-t border-border-subtle bg-brand-navy">
              <div className="flex items-center gap-2">
                <span className="text-sm text-[#8B949E] tabular-nums">
                  Showing {Math.min((page - 1) * pageSize + 1, filteredExpandedLogs.length)} to{' '}
                  {Math.min(page * pageSize, filteredExpandedLogs.length)} of {filteredExpandedLogs.length} entries
                </span>
                <div className="flex items-center gap-2">
                  <span className="text-sm text-[#8B949E]">Show</span>
                  <select
                    value={pageSize}
                    onChange={e => {
                      setPageSize(Number(e.target.value));
                      setPage(1);
                    }}
                    className="bg-black border border-border-subtle rounded px-2 py-1 text-xs text-[#E6EDF3] outline-none focus:border-brand-teal"
                  >
                    <option value={10}>10</option>
                    <option value={20}>20</option>
                    <option value={50}>50</option>
                    <option value={100}>100</option>
                  </select>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPage(p => Math.max(1, p - 1))}
                  disabled={page === 1}
                  className="px-3 py-1 bg-brand-navy border border-border-subtle text-[#E6EDF3] rounded text-sm disabled:opacity-50 cursor-pointer"
                >
                  Previous
                </button>
                <button
                  type="button"
                  onClick={() => setPage(p => Math.min(Math.ceil(filteredExpandedLogs.length / pageSize), p + 1))}
                  disabled={page === Math.ceil(filteredExpandedLogs.length / pageSize)}
                  className="px-3 py-1 bg-brand-navy border border-border-subtle text-[#E6EDF3] rounded text-sm disabled:opacity-50 cursor-pointer"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Hover Photo Preview Tooltip */}
        {hoveredPhoto && (
          <div
            className="fixed z-[70] pointer-events-none transform -translate-x-1/2 -translate-y-full pb-2"
            style={{ left: hoveredPhoto.x, top: hoveredPhoto.y }}
          >
            <div className="bg-[#121214] border border-border-subtle rounded-md shadow-xl p-1 w-48 min-h-[96px] flex items-center justify-center relative">
              {hoveredPhoto.loading ? (
                <div className="flex items-center gap-1.5 text-[11px] text-[#8B949E] py-6">
                  <RefreshCw className="w-3.5 h-3.5 animate-spin text-brand-teal" />
                  <span>Loading photo...</span>
                </div>
              ) : hoveredPhoto.src ? (
                <img
                  src={hoveredPhoto.src}
                  alt={`${hoveredPhoto.type} odometer reading`}
                  referrerPolicy="no-referrer"
                  className="w-full h-auto rounded object-cover"
                />
              ) : (
                <span className="text-[11px] text-[#8B949E] py-6">Photo unavailable</span>
              )}
              <div className="w-2 h-2 bg-[#121214] border-r border-b border-border-subtle transform rotate-45 absolute -bottom-1 left-1/2 -translate-x-1/2" />
            </div>
          </div>
        )}

        {/* Full-Size Photo Modal */}
        {previewPhoto && (
          <div
            className="fixed inset-0 bg-black/80 z-50 flex items-center justify-center p-4 backdrop-blur-sm"
            onClick={() => setPreviewPhoto(null)}
          >
            <div
              className="bg-brand-navy rounded-xl border border-border-subtle overflow-hidden max-w-6xl w-full"
              onClick={e => e.stopPropagation()}
            >
              <div className="flex items-center justify-between px-4 py-3 border-b border-border-subtle bg-brand-navy">
                <h3 className="text-lg font-semibold text-white">{previewPhoto.type} Odometer Photo</h3>
                <button
                  type="button"
                  onClick={() => setPreviewPhoto(null)}
                  className="text-[#8B949E] hover:text-white text-xl leading-none cursor-pointer"
                >
                  &times;
                </button>
              </div>
              <div className="p-6 flex justify-center items-center min-h-[240px] bg-black/30">
                {previewPhoto.loading ? (
                  <div className="flex items-center gap-2 text-sm text-[#8B949E]">
                    <RefreshCw className="w-4 h-4 animate-spin text-brand-teal" />
                    <span>Loading odometer photo...</span>
                  </div>
                ) : previewPhoto.src ? (
                  <img
                    src={previewPhoto.src}
                    alt={`${previewPhoto.type} odometer reading`}
                    referrerPolicy="no-referrer"
                    className="max-w-full max-h-[85vh] rounded-lg shadow-xl object-contain"
                  />
                ) : (
                  <span className="text-sm text-[#8B949E]">Odometer photo could not be loaded.</span>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
