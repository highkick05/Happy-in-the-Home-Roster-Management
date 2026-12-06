import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useAuth } from '../../context/AuthContext';
import { 
  Download, Users, Briefcase, FileCheck, Search, FileText, ClipboardList,
  AlertTriangle, CheckCircle2, XCircle, Clock, ChevronDown, ChevronUp, RefreshCw, Eye, Camera
} from 'lucide-react';
import { format } from 'date-fns';
import CustomDatePicker from '../ui/CustomDatePicker';
import { useLocalStorage } from '../../hooks/useLocalStorage';
import OnboardingView from '../Onboarding/OnboardingView';

const resolveSafePhotoSrc = (rawUrl: string | null | undefined): string | null => {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(trimmed)) return trimmed;
  if (trimmed.startsWith('blob:')) return trimmed;
  if (trimmed.startsWith('/uploads/')) return trimmed;
  if (trimmed.startsWith('https://') || trimmed.startsWith('http://')) return trimmed;
  if (trimmed.includes(':') || trimmed.startsWith('//') || trimmed.includes('..')) return null;
  return `/uploads/${trimmed.replace(/^\/+/, '')}`;
};


const extractAddress = (desc: string) => {
    if (!desc) return null;
    const matches = [...desc.matchAll(/\(([^)]+)\)/g)];
    for (let i = matches.length - 1; i >= 0; i--) {
        const m = matches[i][1];
        if (!m.includes('%') && !m.match(/^[-+]?\d*\.?\d+,\s*[-+]?\d*\.?\d+$/)) {
            return m;
        }
    }
    // if no address in parenthesis, just return the raw string but remove coordinates
    let cleaned = desc.replace(/\([^)]+\)/g, '').trim();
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
    let out = [];

    // HOME CARE
    if (parsed.homeCareTravel && parsed.homeCareTravel.legs) {
      const hcLegs = parsed.homeCareTravel.legs.map((l: any, idx: number) => {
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
      }).join(' | ');
      if (hcLegs) out.push(hcLegs);
    }

    // PROVIDER TRAVEL (NDIS)
    if (parsed.providerTravel && parsed.providerTravel.legs) {
      const pLegs = parsed.providerTravel.legs.map((l: any, idx: number) => {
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
      }).join(' | ');
      if (pLegs) out.push(`PT: ${pLegs}`);
    }

    // ABT
    if (parsed.abt && parsed.abt.legs) {
      const aLegs = parsed.abt.legs.map((l: any, idx: number) => {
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
      }).join(' | ');
      if (aLegs) out.push(`ABT: ${aLegs}`);
    }
    
    return out.join(' ; ') || logStr;
  } catch (e) {
    return logStr;
  }
};

export default function ComplianceDashboard() {
  const { token, settings } = useAuth();
  const [previewPhoto, setPreviewPhoto] = useState<{ url: string | null; loading?: boolean; type: string } | null>(null);
  const [hoveredPhoto, setHoveredPhoto] = useState<{ url: string | null; loading?: boolean; type: string; x: number; y: number } | null>(null);
  const [uiNotice, setUiNotice] = useState<string | null>(null);

  const showNotice = useCallback((msg: string) => {
    setUiNotice(msg);
    setTimeout(() => {
      setUiNotice((prev) => (prev === msg ? null : prev));
    }, 4500);
  }, []);

  const activeTimezone = settings?.timezone || 'Australia/Perth';

  const dateFormatter = useMemo(() => {
    try {
      return new Intl.DateTimeFormat('en-US', {
        timeZone: activeTimezone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      });
    } catch {
      return new Intl.DateTimeFormat('en-US', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      });
    }
  }, [activeTimezone]);

  const timeFormatter = useMemo(() => {
    try {
      return new Intl.DateTimeFormat('en-US', {
        timeZone: activeTimezone,
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
      });
    } catch {
      return new Intl.DateTimeFormat('en-US', {
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
      });
    }
  }, [activeTimezone]);

  const getLocalizedDateString = useCallback(
    (isoString?: string) => {
      if (!isoString) return 'N/A';
      try {
        const d = new Date(isoString);
        if (isNaN(d.getTime())) return 'N/A';
        const parts = dateFormatter.formatToParts(d);
        const year = parts.find((p) => p.type === 'year')?.value;
        const month = parts.find((p) => p.type === 'month')?.value;
        const day = parts.find((p) => p.type === 'day')?.value;
        return `${day}-${month}-${year}`;
      } catch {
        const fb = isoString.split('T')[0] || 'N/A';
        return fb.includes('-') ? fb.split('-').reverse().join('-') : fb;
      }
    },
    [dateFormatter]
  );

  const getLocalizedTimeString = useCallback(
    (isoString?: string) => {
      if (!isoString) return 'N/A';
      try {
        const d = new Date(isoString);
        if (isNaN(d.getTime())) return 'N/A';
        const parts = timeFormatter.formatToParts(d);
        const hour = parts.find((p) => p.type === 'hour')?.value || '00';
        const minute = parts.find((p) => p.type === 'minute')?.value || '00';
        return `${hour}:${minute}`;
      } catch {
        return isoString.split('T')[1]?.substring(0, 5) || 'N/A';
      }
    },
    [timeFormatter]
  );

  const [activeTab, setActiveTab] = useLocalStorage<'evidence' | 'staff' | 'mandatory_documents' | 'system_logs'>('compliance_active_tab', 'evidence');

  // States for Evidence Pack (Clients)
  const [clients, setClients] = useState<any[]>([]);
  const [selectedClient, setSelectedClient] = useLocalStorage('compliance_selected_client', '');
  const [clientStartDate, setClientStartDate] = useLocalStorage('compliance_client_start', '');
  const [clientEndDate, setClientEndDate] = useLocalStorage('compliance_client_end', '');

  const [evidenceMatrix, setEvidenceMatrix] = useState<any[]>([]);
  const [loadingMatrix, setLoadingMatrix] = useState(false);
  const [isGeneratingEvidence, setIsGeneratingEvidence] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  // States for Staff Logbook
  const [staffList, setStaffList] = useState<any[]>([]);
  const [selectedStaff, setSelectedStaff] = useLocalStorage('compliance_selected_staff', '');
  const [staffStartDate, setStaffStartDate] = useLocalStorage('compliance_staff_start', '');
  const [staffEndDate, setStaffEndDate] = useLocalStorage('compliance_staff_end', '');
  const [staffMatrix, setStaffMatrix] = useState<any[]>([]);
  const [loadingStaffMatrix, setLoadingStaffMatrix] = useState(false);
  const [staffExportError, setStaffExportError] = useState<string | null>(null);
  const [isGeneratingLogbook, setIsGeneratingLogbook] = useState(false);

  // States for Mandatory Documents
  const [complianceData, setComplianceData] = useState<any[]>([]);
  const [loadingCompliance, setLoadingCompliance] = useState(false);
  const [complianceSearch, setComplianceSearch] = useState('');
  const [expandedStaffId, setExpandedStaffId] = useState<number | null>(null);
  const [manageStaffId, setManageStaffId] = useState<number | null>(null);

  // States for Audit Logs
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(false);

  // Shared caches & lazy-tab tracking
  const globalMatrixCacheRef = useRef<any[] | null>(null);
  const globalMatrixPromiseRef = useRef<Promise<any[]> | null>(null);
  const hasLoadedEvidenceRef = useRef(false);
  const hasLoadedStaffRef = useRef(false);
  const hasLoadedLogsRef = useRef(false);
  const photoCacheRef = useRef<Record<string, string | null>>({});
  const activeHoverKeyRef = useRef<string | null>(null);

  // Pagination & Search states
  const [evidenceSearchTerm, setEvidenceSearchTerm] = useState('');
  const [staffSearchTerm, setStaffSearchTerm] = useState('');
  const [auditSearchTerm, setAuditSearchTerm] = useState('');
  const [evidencePage, setEvidencePage] = useState(1);
  const [evidencePageSize, setEvidencePageSize] = useState(50);
  const [staffPage, setStaffPage] = useState(1);
  const [staffPageSize, setStaffPageSize] = useState(50);
  const [logsPage, setLogsPage] = useState(1);
  const [logsPageSize, setLogsPageSize] = useState(50);

  const fetchClients = useCallback(async () => {
    if (!token) return;
    try {
      const res = await fetch('/api/clients', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setClients(data);
      }
    } catch (e) {
      console.error(e);
    }
  }, [token]);

  const fetchStaff = useCallback(async () => {
    if (!token) return;
    try {
      const res = await fetch('/api/staff', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setStaffList(data.filter((u: any) => u.role !== 'ADMIN'));
      }
    } catch (e) {
      console.error(e);
    }
  }, [token]);

  const fetchGlobalMatrixShared = useCallback(async (): Promise<any[]> => {
    if (globalMatrixCacheRef.current) {
      return globalMatrixCacheRef.current;
    }
    if (globalMatrixPromiseRef.current) {
      return globalMatrixPromiseRef.current;
    }
    const promise = (async () => {
      const res = await fetch('/api/compliance/ui/matrix', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error('Failed to fetch global matrix');
      const data = await res.json();
      globalMatrixCacheRef.current = data;
      return data;
    })();
    globalMatrixPromiseRef.current = promise;
    try {
      return await promise;
    } finally {
      globalMatrixPromiseRef.current = null;
    }
  }, [token]);

  const fetchMatrix = useCallback(async () => {
    if (!token) return;
    const isUnfiltered = !selectedClient && !clientStartDate && !clientEndDate;
    if (isUnfiltered && globalMatrixCacheRef.current) {
      setEvidenceMatrix(globalMatrixCacheRef.current);
      hasLoadedEvidenceRef.current = true;
      return;
    }

    setLoadingMatrix(true);
    try {
      if (isUnfiltered) {
        const data = await fetchGlobalMatrixShared();
        setEvidenceMatrix(data);
        hasLoadedEvidenceRef.current = true;
      } else {
        const q = new URLSearchParams();
        if (selectedClient) q.append('clientId', selectedClient);
        if (clientStartDate) q.append('startDate', clientStartDate);
        if (clientEndDate) q.append('endDate', clientEndDate);
        const res = await fetch(`/api/compliance/ui/matrix?${q.toString()}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
          setEvidenceMatrix(await res.json());
          hasLoadedEvidenceRef.current = true;
        }
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoadingMatrix(false);
    }
  }, [token, selectedClient, clientStartDate, clientEndDate, fetchGlobalMatrixShared]);

  const fetchStaffMatrix = useCallback(async () => {
    if (!token) return;
    const isUnfiltered = !selectedStaff && !staffStartDate && !staffEndDate;
    if (isUnfiltered && globalMatrixCacheRef.current) {
      setStaffMatrix(globalMatrixCacheRef.current);
      hasLoadedStaffRef.current = true;
      return;
    }

    setLoadingStaffMatrix(true);
    try {
      if (isUnfiltered) {
        const data = await fetchGlobalMatrixShared();
        setStaffMatrix(data);
        hasLoadedStaffRef.current = true;
      } else {
        const q = new URLSearchParams();
        if (selectedStaff) q.append('staffId', selectedStaff);
        if (staffStartDate) q.append('startDate', staffStartDate);
        if (staffEndDate) q.append('endDate', staffEndDate);
        const res = await fetch(`/api/compliance/ui/matrix?${q.toString()}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
          setStaffMatrix(await res.json());
          hasLoadedStaffRef.current = true;
        }
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoadingStaffMatrix(false);
    }
  }, [token, selectedStaff, staffStartDate, staffEndDate, fetchGlobalMatrixShared]);

  const fetchLogs = useCallback(async (silent = false) => {
    if (!token) return;
    if (!silent) setLoadingLogs(true);
    try {
      const res = await fetch('/api/compliance/ui/logs', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        setAuditLogs(await res.json());
        hasLoadedLogsRef.current = true;
      }
    } catch (e) {
      console.error(e);
    } finally {
      if (!silent) setLoadingLogs(false);
    }
  }, [token]);

  const fetchComplianceData = useCallback(async () => {
    if (!token) return;
    setLoadingCompliance(true);
    try {
      const res = await fetch('/api/admin/staff-compliance', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        setComplianceData(await res.json());
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoadingCompliance(false);
    }
  }, [token]);

  // Reset caches if auth token changes, and fetch lightweight filter dropdowns
  useEffect(() => {
    globalMatrixCacheRef.current = null;
    globalMatrixPromiseRef.current = null;
    hasLoadedEvidenceRef.current = false;
    hasLoadedStaffRef.current = false;
    hasLoadedLogsRef.current = false;
    photoCacheRef.current = {};
    fetchClients();
    fetchStaff();
  }, [token, fetchClients, fetchStaff]);

  useEffect(() => {
    if (clients.length > 0 && selectedClient) {
      if (!clients.some((c) => c.id.toString() === selectedClient)) {
        setSelectedClient('');
      }
    }
  }, [clients, selectedClient, setSelectedClient]);

  useEffect(() => {
    if (staffList.length > 0 && selectedStaff) {
      if (!staffList.some((s) => s.id.toString() === selectedStaff)) {
        setSelectedStaff('');
      }
    }
  }, [staffList, selectedStaff, setSelectedStaff]);

  // Invalidate evidence tab when its filters change; fetch immediately only if currently viewing it
  const prevEvidenceFiltersRef = useRef(`${selectedClient}|${clientStartDate}|${clientEndDate}`);
  useEffect(() => {
    const key = `${selectedClient}|${clientStartDate}|${clientEndDate}`;
    if (prevEvidenceFiltersRef.current !== key) {
      prevEvidenceFiltersRef.current = key;
      setEvidencePage(1);
      hasLoadedEvidenceRef.current = false;
      if (activeTab === 'evidence') {
        fetchMatrix();
      }
    }
  }, [selectedClient, clientStartDate, clientEndDate, activeTab, fetchMatrix]);

  // Invalidate staff tab when its filters change; fetch immediately only if currently viewing it
  const prevStaffFiltersRef = useRef(`${selectedStaff}|${staffStartDate}|${staffEndDate}`);
  useEffect(() => {
    const key = `${selectedStaff}|${staffStartDate}|${staffEndDate}`;
    if (prevStaffFiltersRef.current !== key) {
      prevStaffFiltersRef.current = key;
      setStaffPage(1);
      hasLoadedStaffRef.current = false;
      if (activeTab === 'staff') {
        fetchStaffMatrix();
      }
    }
  }, [selectedStaff, staffStartDate, staffEndDate, activeTab, fetchStaffMatrix]);

  // Prioritize ONLY the active tab first, then gently warm inactive tabs in idle time
  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    let warmupTimer: ReturnType<typeof setTimeout> | null = null;

    const loadActiveThenWarmup = async () => {
      if (activeTab === 'evidence' && !hasLoadedEvidenceRef.current) {
        await fetchMatrix();
      } else if (activeTab === 'staff' && !hasLoadedStaffRef.current) {
        await fetchStaffMatrix();
      } else if (activeTab === 'system_logs' && !hasLoadedLogsRef.current) {
        await fetchLogs();
      } else if (activeTab === 'mandatory_documents') {
        await fetchComplianceData();
      }

      if (cancelled) return;

      // Gentle background warm-up after active tab renders so subsequent tab switches are 0ms
      warmupTimer = setTimeout(async () => {
        if (cancelled) return;
        try {
          if (!globalMatrixCacheRef.current) {
            const globalData = await fetchGlobalMatrixShared();
            if (!cancelled) {
              if (!selectedClient && !clientStartDate && !clientEndDate && !hasLoadedEvidenceRef.current) {
                setEvidenceMatrix(globalData);
                hasLoadedEvidenceRef.current = true;
              }
              if (!selectedStaff && !staffStartDate && !staffEndDate && !hasLoadedStaffRef.current) {
                setStaffMatrix(globalData);
                hasLoadedStaffRef.current = true;
              }
            }
          } else {
            if (!selectedClient && !clientStartDate && !clientEndDate && !hasLoadedEvidenceRef.current) {
              setEvidenceMatrix(globalMatrixCacheRef.current);
              hasLoadedEvidenceRef.current = true;
            }
            if (!selectedStaff && !staffStartDate && !staffEndDate && !hasLoadedStaffRef.current) {
              setStaffMatrix(globalMatrixCacheRef.current);
              hasLoadedStaffRef.current = true;
            }
          }

          if (!cancelled && !hasLoadedLogsRef.current) {
            await fetchLogs(true);
          }
        } catch {
          // Ignore background warm-up errors silently
        }
      }, 300);
    };

    loadActiveThenWarmup();

    return () => {
      cancelled = true;
      if (warmupTimer) clearTimeout(warmupTimer);
    };
  }, [
    activeTab,
    token,
    fetchMatrix,
    fetchStaffMatrix,
    fetchLogs,
    fetchComplianceData,
    fetchGlobalMatrixShared,
    selectedClient,
    clientStartDate,
    clientEndDate,
    selectedStaff,
    staffStartDate,
    staffEndDate,
  ]);

  const loadOdometerPhoto = useCallback(
    async (shiftId: number, type: 'Start' | 'End', fallbackInline?: string): Promise<string | null> => {
      const inlineSafe = resolveSafePhotoSrc(fallbackInline);
      if (inlineSafe) return inlineSafe;

      const cacheKey = `${shiftId}_${type.toLowerCase()}`;
      if (cacheKey in photoCacheRef.current) {
        return photoCacheRef.current[cacheKey];
      }

      try {
        const res = await fetch(`/api/travel-logs/${shiftId}/photo?type=${type.toLowerCase()}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) return null;
        const data = await res.json();
        const safeSrc = resolveSafePhotoSrc(data?.url);
        photoCacheRef.current[cacheKey] = safeSrc;
        return safeSrc;
      } catch {
        return null;
      }
    },
    [token]
  );

  const handleHoverPhoto = useCallback(
    async (e: React.MouseEvent<HTMLButtonElement>, row: any, type: 'Start' | 'End') => {
      const rect = e.currentTarget.getBoundingClientRect();
      const x = rect.left + rect.width / 2;
      const y = rect.top;
      const hoverKey = `${row.id}_${type}`;
      activeHoverKeyRef.current = hoverKey;

      const fallbackInline = type === 'Start' ? row.odometer_start_photo : row.odometer_end_photo;
      const cacheKey = `${row.id}_${type.toLowerCase()}`;
      const cached = resolveSafePhotoSrc(fallbackInline) || photoCacheRef.current[cacheKey];

      if (cached) {
        setHoveredPhoto({ url: cached, loading: false, type, x, y });
        return;
      }

      setHoveredPhoto({ url: null, loading: true, type, x, y });
      const loaded = await loadOdometerPhoto(row.id, type, fallbackInline);
      if (activeHoverKeyRef.current === hoverKey) {
        setHoveredPhoto(loaded ? { url: loaded, loading: false, type, x, y } : null);
      }
    },
    [loadOdometerPhoto]
  );

  const handleLeavePhoto = useCallback(() => {
    activeHoverKeyRef.current = null;
    setHoveredPhoto(null);
  }, []);

  const handlePreviewPhoto = useCallback(
    async (row: any, type: 'Start' | 'End') => {
      const fallbackInline = type === 'Start' ? row.odometer_start_photo : row.odometer_end_photo;
      const cacheKey = `${row.id}_${type.toLowerCase()}`;
      const cached = resolveSafePhotoSrc(fallbackInline) || photoCacheRef.current[cacheKey];

      if (cached) {
        setPreviewPhoto({ url: cached, loading: false, type });
        return;
      }

      setPreviewPhoto({ url: null, loading: true, type });
      const loaded = await loadOdometerPhoto(row.id, type, fallbackInline);
      if (loaded) {
        setPreviewPhoto({ url: loaded, loading: false, type });
      } else {
        setPreviewPhoto(null);
        showNotice('Unable to load odometer photo.');
      }
    },
    [loadOdometerPhoto, showNotice]
  );

  const downloadFile = async (id: number, filename: string) => {
    try {
      const res = await fetch(`/api/files/download/${id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const blob = await res.blob();
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.URL.revokeObjectURL(url);
      } else {
        showNotice('Failed to download file.');
      }
    } catch (err) {
      console.error(err);
      showNotice('Error downloading file.');
    }
  };

  const downloadEvidencePack = async () => {
    setIsGeneratingEvidence(true);
    setExportError(null);
    try {
      const q = new URLSearchParams();
      if (selectedClient) q.append('clientId', selectedClient);
      if (clientStartDate) q.append('startDate', clientStartDate);
      if (clientEndDate) q.append('endDate', clientEndDate);
      const res = await fetch(`/api/compliance/export/evidence?${q.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error('Failed to generate evidence pack. Make sure there is data matching your criteria.');

      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;

      let filename = 'Compliance_Evidence_Ledger';
      if (selectedClient || clientStartDate || clientEndDate) {
        let namePart = 'Global';
        if (selectedClient) {
          const c = clients.find((client) => String(client.id) === String(selectedClient));
          if (c) namePart = `${c.first_name || c.firstName}_${c.last_name || c.lastName}`.replace(/\s+/g, '');
        }
        const datePart = [clientStartDate, clientEndDate].filter(Boolean).join('_to_');
        filename = `${filename}_${namePart}${datePart ? `_${datePart}` : ''}`;
      }

      a.download = `${filename}.xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (error: any) {
      setExportError(error?.message || 'An unknown error occurred while exporting.');
      setTimeout(() => setExportError(null), 5000);
    } finally {
      setIsGeneratingEvidence(false);
    }
  };

  const downloadStaffLedger = async () => {
    setIsGeneratingLogbook(true);
    setStaffExportError(null);
    try {
      const q = new URLSearchParams();
      if (selectedStaff) q.append('staffId', selectedStaff);
      if (staffStartDate) q.append('startDate', staffStartDate);
      if (staffEndDate) q.append('endDate', staffEndDate);
      const res = await fetch(`/api/compliance/export/evidence?${q.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error('Failed to generate staff evidence ledger. Make sure there is data matching your criteria.');

      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;

      let filename = 'Staff_Evidence_Ledger';
      if (selectedStaff || staffStartDate || staffEndDate) {
        let namePart = 'Global';
        if (selectedStaff) {
          const s = staffList.find((staff) => String(staff.id) === String(selectedStaff));
          if (s) namePart = `${s.first_name || s.firstName}_${s.last_name || s.lastName}`.replace(/\s+/g, '');
        }
        const datePart = [staffStartDate, staffEndDate].filter(Boolean).join('_to_');
        filename = `${filename}_${namePart}${datePart ? `_${datePart}` : ''}`;
      }

      a.download = `${filename}.xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (error: any) {
      setStaffExportError(error?.message || 'An unknown error occurred while exporting.');
      setTimeout(() => setStaffExportError(null), 5000);
    } finally {
      setIsGeneratingLogbook(false);
    }
  };

  const enrichComplianceRow = useCallback(
    (row: any, nowMs: number) => {
      const dateStr = row.start_time ? getLocalizedDateString(row.start_time) : 'N/A';
      const startStr = row.actual_start_time
        ? getLocalizedTimeString(row.actual_start_time)
        : row.start_time
        ? getLocalizedTimeString(row.start_time)
        : 'N/A';
      const endStr = row.actual_finish_time
        ? getLocalizedTimeString(row.actual_finish_time)
        : row.end_time
        ? getLocalizedTimeString(row.end_time)
        : 'N/A';

      let hrs = 0;
      let qtyOverride: number | null = null;
      if (row.services_json) {
        try {
          const srvList = JSON.parse(row.services_json);
          if (srvList.length > 0 && srvList[0].qtyOverride !== undefined && srvList[0].qtyOverride !== '') {
            qtyOverride = parseFloat(srvList[0].qtyOverride);
          }
        } catch {}
      }
      if (qtyOverride !== null && !isNaN(qtyOverride)) {
        hrs = qtyOverride;
      } else if (row.actual_start_time && row.actual_finish_time) {
        const aHrs = (new Date(row.actual_finish_time).getTime() - new Date(row.actual_start_time).getTime()) / 3600000;
        hrs = aHrs > 0 ? aHrs : (new Date(row.end_time).getTime() - new Date(row.start_time).getTime()) / 3600000;
      } else if (row.start_time && row.end_time) {
        hrs = (new Date(row.end_time).getTime() - new Date(row.start_time).getTime()) / 3600000;
      }
      const hrsStr = `${Math.max(0, hrs).toFixed(2)}h`;

      const isHC =
        row.funding_type === 'HOME_CARE' ||
        row.funding_type === 'Home Care' ||
        row.funding_type === 'HCP';
      const km =
        (isHC ? row.home_care_travel_km || row.provider_travel_km || 0 : row.provider_travel_km || 0) +
        (row.abt_km || 0);

      const ptKm = row.provider_travel_km || 0;
      const ptCost = (ptKm * 1.0).toFixed(2);
      const abtKm = row.abt_km || 0;
      const abtCost = (abtKm * 1.0).toFixed(2);
      const totalBothCost = (parseFloat(ptCost) + parseFloat(abtCost)).toFixed(2);
      const hasPT = ptKm > 0;
      const hasABT = abtKm > 0;
      const isBoth = hasPT && hasABT;

      const hasNotes = Boolean(row.has_notes) || Boolean(row.notes);
      let noteBadgeCls = 'bg-slate-500/10 border-slate-500/20 text-slate-400';
      let noteStatusStr = 'Missing';
      if (hasNotes) {
        noteBadgeCls = 'bg-brand-green/10 border-brand-green/20 text-brand-green';
        noteStatusStr = 'Completed';
      } else if (row.end_time && Math.abs(nowMs - new Date(row.end_time).getTime()) < 48 * 3600000) {
        noteBadgeCls = 'bg-amber-500/10 border-amber-500/20 text-amber-400';
        noteStatusStr = 'Pending Sync';
      }

      let actualDriveMins = 0;
      if (isHC) {
        if (row.transport_route_log) {
          try {
            const tLog = JSON.parse(row.transport_route_log);
            if (tLog?.homeCareTravel?.minutes !== undefined) {
              actualDriveMins = tLog.homeCareTravel.minutes;
            } else if (Array.isArray(tLog?.homeCareTravel?.legs)) {
              actualDriveMins = tLog.homeCareTravel.legs.reduce(
                (sum: number, l: any) => sum + (l.durationMins || 0),
                0
              );
            }
          } catch {}
        }
        if (actualDriveMins <= 0 && row.provider_travel_minutes) {
          actualDriveMins = row.provider_travel_minutes;
        }
        if (actualDriveMins < 0) actualDriveMins = 0;
      }
      const decHrsStr = (actualDriveMins / 60).toFixed(2);

      const parsedRoute = row.transport_route_log ? formatRouteLog(row.transport_route_log, row) : null;
      let routeDisplay = '-';
      let routeLines: string[] = [];
      if (isHC) {
        routeDisplay =
          parsedRoute || `${row.origin_address || 'Unknown'} ➡️ ${row.destination_address || 'Unknown'}`;
      } else if (isBoth) {
        const fallbackRoute = `PT: ${row.origin_address || 'Unknown'} ➡️ ${row.destination_address || 'Unknown'} | ${row.destination_address || 'Unknown'} ➡️ ${row.origin_address || 'Unknown'} ; ABT: No route logged`;
        const fullRoute = parsedRoute || fallbackRoute;
        routeDisplay = fullRoute || 'No route logged';
        routeLines = routeDisplay.split(' ; ');
      } else if (hasPT) {
        routeDisplay =
          parsedRoute ||
          `PT: ${row.origin_address || 'Unknown'} ➡️ ${row.destination_address || 'Unknown'} | ${row.destination_address || 'Unknown'} ➡️ ${row.origin_address || 'Unknown'}`;
      } else if (hasABT) {
        routeDisplay = parsedRoute || 'ABT: No route logged';
      }

      const hasStartPhoto = Boolean(row.has_start_photo) || Boolean(row.odometer_start_photo);
      const hasEndPhoto = Boolean(row.has_end_photo) || Boolean(row.odometer_end_photo);

      const searchIndex = `#${row.id || ''} ${row.id || ''} ${row.shift_id || ''} ${row.client_first_name || ''} ${row.client_last_name || ''} ${row.staff_first_name || ''} ${row.staff_last_name || ''} ${routeDisplay}`.toLowerCase();

      return {
        ...row,
        _dateStr: dateStr,
        _startStr: startStr,
        _endStr: endStr,
        _hrsStr: hrsStr,
        _isHC: isHC,
        _km: km,
        _ptKm: ptKm,
        _ptCost: ptCost,
        _abtKm: abtKm,
        _abtCost: abtCost,
        _totalBothCost: totalBothCost,
        _hasPT: hasPT,
        _hasABT: hasABT,
        _isBoth: isBoth,
        _noteBadgeCls: noteBadgeCls,
        _noteStatusStr: noteStatusStr,
        _actualDriveMinsRounded: Math.round(actualDriveMins),
        _decHrsStr: decHrsStr,
        _routeDisplay: routeDisplay,
        _routeLines: routeLines,
        _hasStartPhoto: hasStartPhoto,
        _hasEndPhoto: hasEndPhoto,
        _searchIndex: searchIndex,
      };
    },
    [getLocalizedDateString, getLocalizedTimeString]
  );

  const enrichedEvidenceMatrix = useMemo(() => {
    const nowMs = Date.now();
    return evidenceMatrix.map((row) => enrichComplianceRow(row, nowMs));
  }, [evidenceMatrix, enrichComplianceRow]);

  const enrichedStaffMatrix = useMemo(() => {
    if (staffMatrix === evidenceMatrix) return enrichedEvidenceMatrix;
    const nowMs = Date.now();
    return staffMatrix.map((row) => enrichComplianceRow(row, nowMs));
  }, [staffMatrix, evidenceMatrix, enrichedEvidenceMatrix, enrichComplianceRow]);

  const filteredEvidenceMatrix = useMemo(() => {
    const term = evidenceSearchTerm.trim().toLowerCase();
    if (!term) return enrichedEvidenceMatrix;
    return enrichedEvidenceMatrix.filter((row) => row._searchIndex.includes(term));
  }, [enrichedEvidenceMatrix, evidenceSearchTerm]);

  const filteredStaffMatrix = useMemo(() => {
    const term = staffSearchTerm.trim().toLowerCase();
    if (!term) return enrichedStaffMatrix;
    return enrichedStaffMatrix.filter((row) => row._searchIndex.includes(term));
  }, [enrichedStaffMatrix, staffSearchTerm]);

  const processedAuditLogs = useMemo(() => {
    return auditLogs.map((log) => {
      let delta = typeof log.delta === 'string' ? log.delta : '';
      if (!delta) {
        try {
          const oldV = JSON.parse(log.old_value || '{}');
          const newV = JSON.parse(log.new_value || '{}');
          const changedKeys = Object.keys(newV).filter(
            (k) => newV[k] !== oldV[k] && k !== 'actual_finish_time' && k !== 'notes'
          );
          delta =
            changedKeys.length > 0
              ? changedKeys.map((k) => `${k}: ${oldV[k]} -> ${newV[k]}`).join(', ')
              : 'No significant changes';
        } catch {
          delta = 'Record updated';
        }
      }
      const timestampStr = log.timestamp ? new Date(log.timestamp).toLocaleString() : 'N/A';
      const searchIndex = `#${log.entity_id || ''} ${log.entity_id || ''} ${log.entity_type || ''} ${log.first_name || ''} ${log.last_name || ''} ${delta}`.toLowerCase();
      return {
        ...log,
        _delta: delta,
        _timestampStr: timestampStr,
        _searchIndex: searchIndex,
      };
    });
  }, [auditLogs]);

  const filteredAuditLogs = useMemo(() => {
    const term = auditSearchTerm.trim().toLowerCase();
    if (!term) return processedAuditLogs;
    return processedAuditLogs.filter((log) => log._searchIndex.includes(term));
  }, [processedAuditLogs, auditSearchTerm]);

  return (
    <div className="space-y-3">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-2">
        <div>
           <h2 className="text-base font-sans font-semibold text-[#E6EDF3] tracking-tight mb-0">Compliance & Audit</h2>
           <p className="text-[#8B949E] text-xs mt-0">Immutable evidence generation and audit-ready data extraction.</p>
        </div>
        {uiNotice && (
          <div className="text-xs text-amber-300 bg-amber-500/10 border border-amber-500/25 px-3 py-1.5 rounded-md font-medium">
            {uiNotice}
          </div>
        )}
      </div>

      <div className="flex space-x-1 bg-brand-navy shadow-sm p-1 rounded-lg w-fit border border-border-subtle">
        <button
          onClick={() => setActiveTab('evidence')}
          className={`px-3 py-1.5 text-xs rounded-md transition-colors flex items-center ${activeTab === 'evidence' ? 'bg-brand-bg text-[#E6EDF3] shadow-sm' : 'text-[#8B949E] hover:text-[#E6EDF3]'}`}
        >
          <Briefcase className="w-3.5 h-3.5 mr-2" /> Client Evidence Pack
        </button>
        <button
          onClick={() => setActiveTab('staff')}
          className={`px-3 py-1.5 text-xs rounded-md transition-colors flex items-center ${activeTab === 'staff' ? 'bg-brand-bg text-[#E6EDF3] shadow-sm' : 'text-[#8B949E] hover:text-[#E6EDF3]'}`}
        >
          <Users className="w-3.5 h-3.5 mr-2" /> Workforce Compliance
        </button>
        <button
          onClick={() => setActiveTab('system_logs')}
          className={`px-3 py-1.5 text-xs rounded-md transition-colors flex items-center ml-auto ${activeTab === 'system_logs' ? 'bg-brand-bg text-[#E6EDF3] shadow-sm' : 'text-[#8B949E] hover:text-[#E6EDF3]'}`}
        >
          <Search className="w-3.5 h-3.5 mr-2" /> Immutable System Logs
        </button>
      </div>

      {activeTab === 'evidence' && (
        <div className="bg-brand-navy border border-border-subtle rounded-xl shadow-sm overflow-visible flex flex-col items-stretch">
           <div className="p-3 border-b border-border-subtle flex flex-col gap-2 relative">
             <div>
               <h3 className="text-sm font-medium text-[#E6EDF3] flex items-center mb-0.5"><FileCheck className="w-3.5 h-3.5 mr-2 text-brand-teal" /> Global Evidence Ledger</h3>
               <p className="text-xs text-[#8B949E]">
                 Comprehensive log of all completed shifts, compliance statuses, and un-redacted tracking data for NDIA or Home Care auditors.
               </p>
               {exportError && (
                 <div className="mt-2 text-xs text-red-400 bg-red-400/10 border border-red-400/20 px-2 py-1 rounded-md font-medium">
                   {exportError}
                 </div>
               )}
             </div>
             
             <div className="flex flex-wrap items-end gap-3 mt-1">
                <div className="flex flex-col gap-1 w-48 shrink-0">
                  <label className="text-[9px] font-semibold text-[#8B949E] uppercase tracking-wider">Search</label>
                  <div className="relative">
                    <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[#8B949E]" />
                    <input 
                      type="text"
                      placeholder="Shift ID or Route..."
                      value={evidenceSearchTerm}
                      onChange={e => {
                        setEvidenceSearchTerm(e.target.value);
                        setEvidencePage(1);
                      }}
                      className="w-full bg-brand-bg border border-border-subtle rounded px-2.5 py-1 pl-7 text-xs text-[#E6EDF3] focus:border-brand-teal focus:ring-1 focus:ring-brand-teal outline-none transition-all placeholder:text-[#8B949E]/50"
                    />
                  </div>
                </div>
                <div className="flex flex-col gap-1 w-56 shrink-0">
                   <label className="text-[9px] font-semibold text-[#8B949E] uppercase tracking-wider">Filter by Client</label>
                   <select 
                     value={selectedClient} 
                     onChange={e => setSelectedClient(e.target.value)}
                     className="w-full bg-brand-bg border border-border-subtle rounded px-2.5 py-1 text-xs text-[#E6EDF3] focus:border-brand-teal focus:ring-1 focus:ring-brand-teal transition-colors outline-none"
                   >
                     <option value="">All Clients (Global Ledger)</option>
                     {clients.map(c => (
                       <option key={c.id} value={c.id}>{c.first_name || c.firstName} {c.last_name || c.lastName}</option>
                     ))}
                   </select>
                </div>
                <div className="flex flex-col gap-1 w-32 shrink-0">
                   <label className="text-[9px] font-semibold text-[#8B949E] uppercase tracking-wider">Start Date</label>
                   <CustomDatePicker 
                      position="bottom"
                     value={clientStartDate} 
                     onChange={e => setClientStartDate(e.target.value)}
                     className="w-full bg-brand-bg border border-border-subtle rounded px-2.5 py-1 text-xs text-[#E6EDF3] focus:border-brand-teal focus:ring-1 focus:ring-brand-teal min-h-[26px] transition-colors outline-none" 
                   />
                </div>
                <div className="flex flex-col gap-1 w-32 shrink-0">
                   <label className="text-[9px] font-semibold text-[#8B949E] uppercase tracking-wider">End Date</label>
                   <CustomDatePicker 
                      position="bottom"
                     value={clientEndDate} 
                     onChange={e => setClientEndDate(e.target.value)}
                     className="w-full bg-brand-bg border border-border-subtle rounded px-2.5 py-1 text-xs text-[#E6EDF3] focus:border-brand-teal focus:ring-1 focus:ring-brand-teal min-h-[26px] transition-colors outline-none" 
                   />
                </div>
                <div className="ml-auto">
                   <button
                     onClick={downloadEvidencePack}
                     disabled={isGeneratingEvidence || loadingMatrix}
                     className="flex items-center px-2.5 py-1 bg-gradient-to-r from-brand-teal to-brand-green disabled:opacity-50 text-white rounded text-xs font-medium shadow-sm transition-all h-[26px]"
                   >
                     {isGeneratingEvidence ? (
                        <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin mr-1.5"/>
                      ) : (
                        <Download className="w-3.5 h-3.5 mr-1.5" />
                      )}
                     {isGeneratingEvidence ? 'Exporting...' : 'Export Evidence Ledger'}
                   </button>
                </div>
             </div>
           </div>
           <div className="overflow-x-auto">
             {loadingMatrix ? (
                 <div className="flex flex-col items-center justify-center p-12 text-center py-20">
                   <span className="w-8 h-8 border-4 border-brand-teal/30 border-t-brand-teal rounded-full animate-spin mb-4" />
                   <p className="text-[#8B949E] text-sm">Loading ledger...</p>
                 </div>
             ) : (
                 <table className="w-full text-left text-xs border-collapse">
                   <thead className="text-[10px] text-[#8B949E] uppercase tracking-wider bg-zinc-800 font-semibold border-b border-border-subtle font-bold">
                     <tr>
                       <th className="px-3 py-2 whitespace-nowrap border-r border-border-subtle/50">Shift ID</th>
                       <th className="px-3 py-2 whitespace-nowrap border-r border-border-subtle/50">Client Name</th>
                       <th className="px-3 py-2 whitespace-nowrap border-r border-border-subtle/50">Service Date</th>
                       <th className="px-3 py-2 whitespace-nowrap border-r border-border-subtle/50">Shift Timestamps</th>
                       <th className="px-3 py-2 whitespace-nowrap border-r border-border-subtle/50">Care Type</th>
                       <th className="px-3 py-2 whitespace-nowrap border-r border-border-subtle/50">Logged Care Hrs</th>
                       <th className="px-3 py-2 whitespace-nowrap border-r border-border-subtle/50">Progress Note Status</th>
                       <th className="px-3 py-2 whitespace-nowrap border-r border-border-subtle/50">Travel Category & Time</th>
                       <th className="px-3 py-2 whitespace-nowrap border-r border-border-subtle/50">Travel Route</th>
                       <th className="px-3 py-2 whitespace-nowrap">Claimable Travel</th>
                     </tr>
                   </thead>
                   <tbody className="divide-y divide-border-subtle text-[#E6EDF3]">
                     {filteredEvidenceMatrix.length === 0 ? (
                       <tr>
                         <td colSpan={10} className="px-3 py-6 text-center text-[#8B949E]">No evidence records available.</td>
                       </tr>
                     ) : (
                       filteredEvidenceMatrix.slice((evidencePage - 1) * evidencePageSize, evidencePage * evidencePageSize).map((row, idx) => {
                         let travelCategoryCell = <span className="text-[#8B949E]">-</span>;
                         if (row._isHC) {
                           travelCategoryCell = (
                             <div className="flex flex-col gap-1 w-max">
                               <span className="text-[#E6EDF3] text-xs font-medium tabular-nums">Inter-Shift Travel ({row._actualDriveMinsRounded} mins)</span>
                               {row._hasABT && <span className="text-[#E6EDF3] text-xs font-medium tabular-nums">Client Transport: ({row._abtKm} km)</span>}
                             </div>
                           );
                         } else if (row._isBoth) {
                           travelCategoryCell = (
                             <div className="flex flex-col gap-1 w-max">
                               <span className="inline-flex px-1.5 py-0.5 rounded text-[10px] font-semibold tracking-wide uppercase border bg-blue-900/10 border-blue-900/20 text-blue-400 w-fit">Provider Travel</span>
                               <span className="inline-flex px-1.5 py-0.5 rounded text-[10px] font-semibold tracking-wide uppercase border bg-brand-teal/10 border-brand-teal/20 text-brand-teal w-fit">Activity Based Transport</span>
                             </div>
                           );
                         } else if (row._hasPT) {
                           travelCategoryCell = <span className="inline-flex px-1.5 py-0.5 rounded text-[10px] font-semibold tracking-wide uppercase border bg-blue-900/10 border-blue-900/20 text-blue-400">Provider Travel</span>;
                         } else if (row._hasABT) {
                           travelCategoryCell = <span className="inline-flex px-1.5 py-0.5 rounded text-[10px] font-semibold tracking-wide uppercase border bg-brand-teal/10 border-brand-teal/20 text-brand-teal">Activity Based Transport</span>;
                         }

                         let travelRouteCell = <span className="text-[#8B949E]">-</span>;
                         if (row._isBoth && row._routeLines.length > 0) {
                           travelRouteCell = (
                             <div className="flex flex-col gap-1 text-xs text-[#E6EDF3] max-w-[200px]">
                               {row._routeLines.map((r: string, i: number) => <div key={i} className="truncate" title={r}>{r}</div>)}
                             </div>
                           );
                         } else if (row._isHC || row._hasPT || row._hasABT) {
                           travelRouteCell = <div className="text-xs text-[#E6EDF3] max-w-[200px] truncate" title={row._routeDisplay}>{row._routeDisplay}</div>;
                         }

                         let claimableTravelCell = <span className="text-[#8B949E]">-</span>;
                         if (row._isHC) {
                           claimableTravelCell = (
                             <div className="flex flex-col gap-0.5 font-mono text-xs tracking-tight tabular-nums">
                               <span className="text-emerald-400">{row._decHrsStr} hrs</span>
                               {row._hasABT && <span className="text-[#E6EDF3]">Transport: {row._abtKm} km</span>}
                             </div>
                           );
                         } else if (row._isBoth) {
                           claimableTravelCell = (
                             <div className="flex flex-col gap-1 font-mono text-xs tracking-tight tabular-nums">
                               <span className="text-[#E6EDF3]">PT: {row._ptKm} km (${row._ptCost})</span>
                               <span className="text-[#E6EDF3]">ABT: {row._abtKm} km (${row._abtCost})</span>
                               <span className="font-bold text-emerald-400 mt-1">Total: $(${row._totalBothCost})</span>
                             </div>
                           );
                         } else if (row._hasPT) {
                           claimableTravelCell = <span className="font-mono text-xs text-[#E6EDF3] tabular-nums">PT: {row._ptKm} km <span className="text-emerald-400">(${row._ptCost})</span></span>;
                         } else if (row._hasABT) {
                           claimableTravelCell = <span className="font-mono text-xs text-[#E6EDF3] tabular-nums">ABT: {row._abtKm} km <span className="text-emerald-400">(${row._abtCost})</span></span>;
                         }

                         return (
                           <tr key={row.id} className={idx % 2 === 0 ? 'bg-[#0E0E10]/40 hover:bg-brand-bg' : 'bg-brand-navy hover:bg-brand-bg transition-colors'}>
                             <td className="px-4 py-2 border-r border-border-subtle/30 font-mono text-xs text-[#8B949E] whitespace-nowrap tabular-nums">#{row.id}</td>
                             <td className="px-4 py-2 border-r border-border-subtle/30 font-medium whitespace-nowrap">{row.client_first_name} {row.client_last_name}</td>
                             <td className="px-4 py-2 border-r border-border-subtle/30 whitespace-nowrap text-[#8B949E] tabular-nums">{row._dateStr}</td>
                             <td className="px-4 py-2 border-r border-border-subtle/30 whitespace-nowrap font-mono text-xs tabular-nums">{row._startStr} - {row._endStr}</td>
                             <td className="px-4 py-2 border-r border-border-subtle/30 whitespace-nowrap">
                               <span className={`inline-flex px-1.5 py-0.5 rounded text-[10px] font-semibold tracking-wide uppercase border ${row._isHC ? 'bg-purple-900/10 border-purple-900/20 text-purple-400' : 'bg-blue-900/10 border-blue-900/20 text-blue-400'}`}>
                                 {row._isHC ? 'Home Care' : 'NDIS'}
                               </span>
                             </td>
                             <td className="px-4 py-2 border-r border-border-subtle/30 whitespace-nowrap font-mono text-xs tabular-nums">{row._hrsStr}</td>
                             <td className="px-4 py-2 border-r border-border-subtle/30 whitespace-nowrap">
                               <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] uppercase font-semibold border ${row._noteBadgeCls}`}>
                                  {row._noteStatusStr}
                               </span>
                             </td>
                             <td className="px-4 py-2 border-r border-border-subtle/30 whitespace-nowrap">{travelCategoryCell}</td>
                             <td className="px-4 py-2 border-r border-border-subtle/30 whitespace-nowrap">{travelRouteCell}</td>
                             <td className="px-4 py-2 whitespace-nowrap">{claimableTravelCell}</td>
                           </tr>
                         );
                       })
                     )}
                   </tbody>
                 </table>
             )}
             
             {!loadingMatrix && filteredEvidenceMatrix.length > 0 && (
                <div className="flex items-center justify-between p-4 border-t border-border-subtle bg-brand-bg/50 mt-4 rounded-b-xl">
                    <div className="text-xs text-[#8B949E]">
                        Showing {Math.min((evidencePage - 1) * evidencePageSize + 1, filteredEvidenceMatrix.length)} to {Math.min(evidencePage * evidencePageSize, filteredEvidenceMatrix.length)} of {filteredEvidenceMatrix.length} entries
                    </div>
                    <div className="flex items-center gap-2">
                        <div className="flex items-center gap-2">
                            <span className="text-xs text-[#8B949E]">Rows per page:</span>
                            <select
                                value={evidencePageSize}
                                onChange={(e) => {setEvidencePageSize(Number(e.target.value)); setEvidencePage(1);}}
                                className="bg-brand-navy border border-border-subtle rounded px-2 py-1 text-sm text-[#E6EDF3] outline-none"
                            >
                                <option value={50}>50</option>
                                <option value={100}>100</option>
                                <option value={250}>250</option>
                                <option value={500}>500</option>
                            </select>
                        </div>
                        <div className="flex items-center gap-1">
                            <button
                                onClick={() => setEvidencePage(Math.max(1, evidencePage - 1))}
                                disabled={evidencePage === 1}
                                className="p-1 rounded hover:bg-white/5 disabled:opacity-50 text-[#8B949E] hover:text-[#E6EDF3]"
                            >
                                &lt;
                            </button>
                            <span className="text-sm text-[#E6EDF3] px-2">{evidencePage} / {Math.ceil(filteredEvidenceMatrix.length / evidencePageSize) || 1}</span>
                            <button
                                onClick={() => setEvidencePage(Math.min(Math.ceil(filteredEvidenceMatrix.length / evidencePageSize), evidencePage + 1))}
                                disabled={evidencePage >= Math.ceil(filteredEvidenceMatrix.length / evidencePageSize)}
                                className="p-1 rounded hover:bg-white/5 disabled:opacity-50 text-[#8B949E] hover:text-[#E6EDF3]"
                            >
                                &gt;
                            </button>
                        </div>
                    </div>
                </div>
             )}
           </div>
        </div>
      )}

      {activeTab === 'staff' && (
         <div className="bg-brand-navy border border-border-subtle rounded-xl shadow-sm overflow-visible flex flex-col items-stretch">
           <div className="p-3 border-b border-border-subtle flex flex-col gap-2 relative">
             <div>
               <h3 className="text-sm font-medium text-[#E6EDF3] flex items-center mb-0.5"><FileText className="w-3.5 h-3.5 mr-2 text-brand-green" /> Staff Logbook (Workforce Compliance)</h3>
               <p className="text-xs text-[#8B949E]">
                 Produces an Hours Worked Report and a Vehicle Usage Statement showing precise times, shift statuses, and claimed distance.
               </p>
               {staffExportError && (
                 <div className="mt-2 text-xs text-red-400 bg-red-400/10 border border-red-400/20 px-2 py-1 rounded-md font-medium">
                   {staffExportError}
                 </div>
               )}
             </div>
             
             <div className="flex flex-wrap items-end gap-3 mt-1">
                <div className="flex flex-col gap-1 w-48 shrink-0">
                  <label className="text-[9px] font-semibold text-[#8B949E] uppercase tracking-wider">Search</label>
                  <div className="relative">
                    <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[#8B949E]" />
                    <input 
                      type="text"
                      placeholder="Shift ID or Route..."
                      value={staffSearchTerm}
                      onChange={e => {
                        setStaffSearchTerm(e.target.value);
                        setStaffPage(1);
                      }}
                      className="w-full bg-brand-bg border border-border-subtle rounded px-2.5 py-1 pl-7 text-xs text-[#E6EDF3] focus:border-brand-teal focus:ring-1 focus:ring-brand-teal outline-none transition-all placeholder:text-[#8B949E]/50"
                    />
                  </div>
                </div>
                <div className="flex flex-col gap-1 w-56 shrink-0">
                   <label className="text-[9px] font-semibold text-[#8B949E] uppercase tracking-wider">Select Staff</label>
                   <select 
                     value={selectedStaff} 
                     onChange={e => setSelectedStaff(e.target.value)}
                     className="w-full bg-brand-bg border border-border-subtle rounded px-2.5 py-1 text-xs text-[#E6EDF3] focus:border-brand-teal focus:ring-1 focus:ring-brand-teal transition-colors outline-none"
                   >
                     <option value="">All Staff (Global Ledger)</option>
                     {staffList.filter(s => s.role === 'STAFF').map(s => (
                       <option key={s.id} value={s.id}>{s.first_name || s.firstName} {s.last_name || s.lastName}</option>
                     ))}
                   </select>
                </div>
                <div className="flex flex-col gap-1 w-32 shrink-0">
                   <label className="text-[9px] font-semibold text-[#8B949E] uppercase tracking-wider">Start Date</label>
                   <CustomDatePicker 
                      position="bottom"
                     value={staffStartDate} 
                     onChange={e => setStaffStartDate(e.target.value)}
                     className="w-full bg-brand-bg border border-border-subtle rounded px-2.5 py-1 text-xs text-[#E6EDF3] focus:border-brand-teal focus:ring-1 focus:ring-brand-teal min-h-[26px] transition-colors outline-none" 
                   />
                </div>
                <div className="flex flex-col gap-1 w-32 shrink-0">
                   <label className="text-[9px] font-semibold text-[#8B949E] uppercase tracking-wider">End Date</label>
                   <CustomDatePicker 
                      position="bottom"
                     value={staffEndDate} 
                     onChange={e => setStaffEndDate(e.target.value)}
                     className="w-full bg-brand-bg border border-border-subtle rounded px-2.5 py-1 text-xs text-[#E6EDF3] focus:border-brand-teal focus:ring-1 focus:ring-brand-teal min-h-[26px] transition-colors outline-none" 
                   />
                </div>
                <div className="ml-auto">
                   <button
                     onClick={downloadStaffLedger}
                     disabled={isGeneratingLogbook || loadingStaffMatrix}
                     className="flex items-center px-2.5 py-1 bg-gradient-to-r from-brand-teal to-brand-green disabled:opacity-50 text-white rounded text-xs font-medium shadow-sm transition-all h-[26px]"
                   >
                     {isGeneratingLogbook ? (
                        <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin mr-1.5"/>
                      ) : (
                        <Download className="w-3.5 h-3.5 mr-1.5" />
                      )}
                     {isGeneratingLogbook ? 'Exporting...' : 'Export Staff Logbook'}
                   </button>
                </div>
             </div>
           </div>
           <div className="overflow-x-auto">
             {loadingStaffMatrix ? (
                 <div className="flex flex-col items-center justify-center p-12 text-center py-20">
                   <span className="w-8 h-8 border-4 border-brand-teal/30 border-t-brand-teal rounded-full animate-spin mb-4" />
                   <p className="text-[#8B949E] text-sm">Loading logbook...</p>
                 </div>
             ) : (
                 <table className="w-full text-left text-xs border-collapse">
                   <thead className="text-[10px] text-[#8B949E] uppercase tracking-wider bg-zinc-800 font-semibold border-b border-border-subtle font-bold">
                     <tr>
                       <th className="px-3 py-2 whitespace-nowrap border-r border-border-subtle/50">Shift ID</th>
                       <th className="px-3 py-2 whitespace-nowrap border-r border-border-subtle/50">Staff Name</th>
                       <th className="px-3 py-2 whitespace-nowrap border-r border-border-subtle/50">Service Date</th>
                       <th className="px-3 py-2 whitespace-nowrap border-r border-border-subtle/50">Shift Timestamps</th>
                       <th className="px-3 py-2 whitespace-nowrap border-r border-border-subtle/50">Care Type</th>
                       <th className="px-3 py-2 whitespace-nowrap border-r border-border-subtle/50">Client</th>
                       <th className="px-3 py-2 whitespace-nowrap border-r border-border-subtle/50">Logged Hrs</th>
                       <th className="px-3 py-2 whitespace-nowrap border-r border-border-subtle/50">Progress Note Status</th>
                       <th className="px-3 py-2 whitespace-nowrap border-r border-border-subtle/50">Travel Category & Time</th>
                       <th className="px-3 py-2 whitespace-nowrap border-r border-border-subtle/50">Travel Route</th>
                       <th className="px-3 py-2 whitespace-nowrap border-r border-border-subtle/50">Claimable Travel</th>
                       <th className="px-3 py-2 whitespace-nowrap border-r border-border-subtle/50">Transport KM</th>
                       <th className="px-3 py-2 whitespace-nowrap border-r border-border-subtle/50">Start Odometer</th>
                       <th className="px-3 py-2 whitespace-nowrap">End Odometer</th>
                     </tr>
                   </thead>
                   <tbody className="divide-y divide-border-subtle text-[#E6EDF3]">
                     {filteredStaffMatrix.length === 0 ? (
                       <tr>
                         <td colSpan={14} className="px-3 py-6 text-center text-[#8B949E]">No staff records available.</td>
                       </tr>
                     ) : (
                       filteredStaffMatrix.slice((staffPage - 1) * staffPageSize, staffPage * staffPageSize).map((row, idx) => {
                         let travelCategoryCell = <span className="text-[#8B949E]">-</span>;
                         if (row._isHC) {
                           travelCategoryCell = (
                             <div className="flex flex-col gap-1 w-max">
                               <span className="text-[#E6EDF3] text-xs font-medium tabular-nums">Inter-Shift Travel ({row._actualDriveMinsRounded} mins)</span>
                               {row._hasABT && <span className="text-[#E6EDF3] text-xs font-medium tabular-nums">Client Transport: ({row._abtKm} km)</span>}
                             </div>
                           );
                         } else if (row._isBoth) {
                           travelCategoryCell = (
                             <div className="flex flex-col gap-1 w-max">
                               <span className="inline-flex px-1.5 py-0.5 rounded text-[10px] font-semibold tracking-wide uppercase border bg-blue-900/10 border-blue-900/20 text-blue-400 w-fit">Provider Travel</span>
                               <span className="inline-flex px-1.5 py-0.5 rounded text-[10px] font-semibold tracking-wide uppercase border bg-brand-teal/10 border-brand-teal/20 text-brand-teal w-fit">Activity Based Transport</span>
                             </div>
                           );
                         } else if (row._hasPT) {
                           travelCategoryCell = <span className="inline-flex px-1.5 py-0.5 rounded text-[10px] font-semibold tracking-wide uppercase border bg-blue-900/10 border-blue-900/20 text-blue-400">Provider Travel</span>;
                         } else if (row._hasABT) {
                           travelCategoryCell = <span className="inline-flex px-1.5 py-0.5 rounded text-[10px] font-semibold tracking-wide uppercase border bg-brand-teal/10 border-brand-teal/20 text-brand-teal">Activity Based Transport</span>;
                         }

                         let travelRouteCell = <span className="text-[#8B949E]">-</span>;
                         if (row._isBoth && row._routeLines.length > 0) {
                           travelRouteCell = (
                             <div className="flex flex-col gap-1 text-xs text-[#E6EDF3] max-w-[200px]">
                               {row._routeLines.map((r: string, i: number) => <div key={i} className="truncate" title={r}>{r}</div>)}
                             </div>
                           );
                         } else if (row._isHC || row._hasPT || row._hasABT) {
                           travelRouteCell = <div className="text-xs text-[#E6EDF3] max-w-[200px] truncate" title={row._routeDisplay}>{row._routeDisplay}</div>;
                         }

                         let claimableTravelCell = <span className="text-[#8B949E]">-</span>;
                         if (row._isHC) {
                           claimableTravelCell = (
                             <div className="flex flex-col gap-0.5 font-mono text-xs tracking-tight tabular-nums">
                               <span className="text-emerald-400">{row._decHrsStr} hrs</span>
                               {row._hasABT && <span className="text-[#E6EDF3]">Transport: {row._abtKm} km</span>}
                             </div>
                           );
                         } else if (row._isBoth) {
                           claimableTravelCell = (
                             <div className="flex flex-col gap-1 font-mono text-xs tracking-tight tabular-nums">
                               <span className="text-[#E6EDF3]">PT: {row._ptKm} km (${row._ptCost})</span>
                               <span className="text-[#E6EDF3]">ABT: {row._abtKm} km (${row._abtCost})</span>
                               <span className="font-bold text-emerald-400 mt-1">Total: $(${row._totalBothCost})</span>
                             </div>
                           );
                         } else if (row._hasPT) {
                           claimableTravelCell = <span className="font-mono text-xs text-[#E6EDF3] tabular-nums">PT: {row._ptKm} km <span className="text-emerald-400">(${row._ptCost})</span></span>;
                         } else if (row._hasABT) {
                           claimableTravelCell = <span className="font-mono text-xs text-[#E6EDF3] tabular-nums">ABT: {row._abtKm} km <span className="text-emerald-400">(${row._abtCost})</span></span>;
                         }

                         return (
                           <tr key={row.id} className={idx % 2 === 0 ? 'bg-[#0E0E10]/40 hover:bg-brand-bg' : 'bg-brand-navy hover:bg-brand-bg transition-colors'}>
                             <td className="px-4 py-2 border-r border-border-subtle/30 font-mono text-xs text-[#8B949E] whitespace-nowrap tabular-nums">#{row.id}</td>
                             <td className="px-4 py-2 border-r border-border-subtle/30 font-medium whitespace-nowrap">{row.staff_first_name} {row.staff_last_name}</td>
                             <td className="px-4 py-2 border-r border-border-subtle/30 whitespace-nowrap text-[#8B949E] tabular-nums">{row._dateStr}</td>
                             <td className="px-4 py-2 border-r border-border-subtle/30 whitespace-nowrap font-mono text-xs tabular-nums">{row._startStr} - {row._endStr}</td>
                             <td className="px-4 py-2 border-r border-border-subtle/30 whitespace-nowrap">
                               <span className={`inline-flex px-1.5 py-0.5 rounded text-[10px] font-semibold tracking-wide uppercase border ${row._isHC ? 'bg-purple-900/10 border-purple-900/20 text-purple-400' : 'bg-blue-900/10 border-blue-900/20 text-blue-400'}`}>
                                 {row._isHC ? 'Home Care' : 'NDIS'}
                               </span>
                             </td>
                             <td className="px-4 py-2 border-r border-border-subtle/30 whitespace-nowrap">{row.client_first_name} {row.client_last_name}</td>
                             <td className="px-4 py-2 border-r border-border-subtle/30 whitespace-nowrap font-mono text-xs tabular-nums">{row._hrsStr}</td>
                             <td className="px-4 py-2 border-r border-border-subtle/30 whitespace-nowrap">
                               <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] uppercase font-semibold border ${row._noteBadgeCls}`}>
                                  {row._noteStatusStr}
                               </span>
                             </td>
                             <td className="px-4 py-2 border-r border-border-subtle/30 whitespace-nowrap">{travelCategoryCell}</td>
                             <td className="px-4 py-2 border-r border-border-subtle/30 whitespace-nowrap">{travelRouteCell}</td>
                             <td className="px-4 py-2 border-r border-border-subtle/30 whitespace-nowrap">{claimableTravelCell}</td>
                             <td className="px-4 py-2 border-r border-border-subtle/30 whitespace-nowrap font-mono text-xs tabular-nums">{row._km} km</td>
                             <td className="px-4 py-2 border-r border-border-subtle/30 whitespace-nowrap font-mono text-xs tabular-nums">
                               <div className="flex items-center gap-1">
                                 <span>{row.odometer_start_reading ? Math.round(Number(row.odometer_start_reading)) : ''}</span>
                                 {row._hasStartPhoto && (
                                   <div className="relative group flex items-center">
                                     <button 
                                       type="button"
                                       onClick={() => handlePreviewPhoto(row, 'Start')} 
                                       onMouseEnter={(e) => handleHoverPhoto(e, row, 'Start')}
                                       onMouseLeave={handleLeavePhoto}
                                       className="text-[#8B949E] hover:text-[#E6EDF3] transition-colors"
                                     >
                                       <Camera className="w-3.5 h-3.5" />
                                     </button>
                                   </div>
                                 )}
                               </div>
                             </td>
                             <td className="px-4 py-2 border-r border-border-subtle/30 whitespace-nowrap font-mono text-xs tabular-nums">
                               <div className="flex items-center gap-1">
                                 <span>{row.odometer_end_reading ? Math.round(Number(row.odometer_end_reading)) : ''}</span>
                                 {row._hasEndPhoto && (
                                   <div className="relative group flex items-center">
                                     <button 
                                       type="button"
                                       onClick={() => handlePreviewPhoto(row, 'End')} 
                                       onMouseEnter={(e) => handleHoverPhoto(e, row, 'End')}
                                       onMouseLeave={handleLeavePhoto}
                                       className="text-[#8B949E] hover:text-[#E6EDF3] transition-colors"
                                     >
                                       <Camera className="w-3.5 h-3.5" />
                                     </button>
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
             )}
             
             {!loadingStaffMatrix && filteredStaffMatrix.length > 0 && (
                <div className="flex items-center justify-between p-4 border-t border-border-subtle bg-brand-bg/50 mt-4 rounded-b-xl">
                    <div className="text-xs text-[#8B949E]">
                        Showing {Math.min((staffPage - 1) * staffPageSize + 1, filteredStaffMatrix.length)} to {Math.min(staffPage * staffPageSize, filteredStaffMatrix.length)} of {filteredStaffMatrix.length} entries
                    </div>
                    <div className="flex items-center gap-2">
                        <div className="flex items-center gap-2">
                            <span className="text-xs text-[#8B949E]">Rows per page:</span>
                            <select
                                value={staffPageSize}
                                onChange={(e) => {setStaffPageSize(Number(e.target.value)); setStaffPage(1);}}
                                className="bg-brand-navy border border-border-subtle rounded px-2 py-1 text-sm text-[#E6EDF3] outline-none"
                            >
                                <option value={50}>50</option>
                                <option value={100}>100</option>
                                <option value={250}>250</option>
                                <option value={500}>500</option>
                            </select>
                        </div>
                        <div className="flex items-center gap-1">
                            <button
                                onClick={() => setStaffPage(Math.max(1, staffPage - 1))}
                                disabled={staffPage === 1}
                                className="p-1 rounded hover:bg-white/5 disabled:opacity-50 text-[#8B949E] hover:text-[#E6EDF3]"
                            >
                                &lt;
                            </button>
                            <span className="text-sm text-[#E6EDF3] px-2">{staffPage} / {Math.ceil(filteredStaffMatrix.length / staffPageSize) || 1}</span>
                            <button
                                onClick={() => setStaffPage(Math.min(Math.ceil(filteredStaffMatrix.length / staffPageSize), staffPage + 1))}
                                disabled={staffPage >= Math.ceil(filteredStaffMatrix.length / staffPageSize)}
                                className="p-1 rounded hover:bg-white/5 disabled:opacity-50 text-[#8B949E] hover:text-[#E6EDF3]"
                            >
                                &gt;
                            </button>
                        </div>
                    </div>
                </div>
             )}
           </div>
         </div>
       )}

      {activeTab === 'mandatory_documents' && (
        <div className="bg-brand-navy border border-border-subtle rounded-xl shadow-sm overflow-hidden p-0">
          <div className="px-4 py-2.5 border-b border-border-subtle flex flex-col lg:flex-row lg:items-center justify-between gap-3 relative bg-brand-bg">
             <div className="flex-1">
               <h3 className="text-sm font-medium text-[#E6EDF3] flex items-center mb-0.5"><ClipboardList className="w-3.5 h-3.5 mr-2 text-brand-teal" /> Staff Compliance Matrix</h3>
               <p className="text-xs text-[#8B949E] m-0">
                 Summary list of all flat matrix mandatory compliance items for active personnel. Staff members receive automatic daily reminders for expiring credentials.
               </p>
             </div>
             
             <div className="flex items-center gap-3 shrink-0 flex-wrap">
                <div className="flex items-center gap-2 w-56 shrink-0">
                  <label className="text-[9px] font-semibold text-[#8B949E] uppercase tracking-wider shrink-0 whitespace-nowrap">Search Staff</label>
                  <div className="relative flex-1">
                    <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[#8B949E]" />
                    <input
                      type="text"
                      placeholder="Name or email..."
                      value={complianceSearch}
                      onChange={e => setComplianceSearch(e.target.value)}
                      className="w-full bg-brand-navy border border-border-subtle rounded px-2.5 py-1 pl-7 text-xs text-[#E6EDF3] placeholder:text-[#8B949E]/50 focus:ring-1 focus:ring-brand-teal focus:border-brand-teal transition-all outline-none"
                    />
                  </div>
                </div>
                
                <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={fetchComplianceData}
                      disabled={loadingCompliance}
                      className="flex items-center px-3 py-1.5 text-xs text-[#E6EDF3] bg-brand-navy hover:bg-white/5 border border-border-subtle rounded transition-colors h-[26px]"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${loadingCompliance ? 'animate-spin' : ''}`} />
                      Refresh Data
                    </button>
                    <button
                      onClick={() => {
                        showNotice('Use Export Evidence Ledger or Export Staff Logbook to download Excel reports.');
                      }}
                      disabled={loadingCompliance}
                      className="flex items-center px-2.5 py-1 bg-gradient-to-r from-brand-teal to-brand-green disabled:opacity-50 text-white rounded text-xs font-medium shadow-sm transition-all h-[26px]"
                    >
                       <Download className="w-3.5 h-3.5 mr-1.5" />
                      Export Matrix
                    </button>
                </div>
             </div>
          </div>
          <div className="bg-brand-navy">
            {(() => {
              const filteredCompliance = complianceData.filter(staff => {
                if (staff.status === 'SUSPENDED') return false;
                const sTerm = complianceSearch.toLowerCase();
                const fullName = `${staff.first_name || ''} ${staff.last_name || ''}`.toLowerCase();
                const email = (staff.email || '').toLowerCase();
                return fullName.includes(sTerm) || email.includes(sTerm);
              });

              const getStaffComplianceSummary = (complianceObj: Record<string, any>) => {
                let expired = 0;
                let expiring = 0;
                let missing = 0;
                let valid = 0;

                Object.values(complianceObj).forEach((item: any) => {
                  if (item.isMandatory === false && item.status === 'MISSING') return;
                  if (item.status === 'EXPIRED') expired++;
                  else if (item.status === 'EXPIRING_SOON') expiring++;
                  else if (item.status === 'MISSING') missing++;
                  else if (item.status === 'VALID') valid++;
                });

                const totalUploaded = expired + expiring + valid;
                const totalItems = Object.values(complianceObj).filter((item: any) => !(item.isMandatory === false && item.status === 'MISSING')).length;

                return {
                  expired,
                  expiring,
                  missing,
                  valid,
                  totalUploaded,
                  totalItems
                };
              };

              if (loadingCompliance) {
                return (
                  <div className="flex flex-col items-center justify-center p-12 text-center py-20">
                    <span className="w-8 h-8 border-4 border-brand-teal/30 border-t-brand-teal rounded-full animate-spin mb-4" />
                    <p className="text-[#8B949E] text-sm">Loading staff compliance matrix...</p>
                  </div>
                );
              }

              if (filteredCompliance.length === 0) {
                return (
                  <div className="p-8 text-center text-zinc-500 py-20">No active staff members found.</div>
                );
              }

              return (
                <div className="divide-y divide-border-subtle">
                  {filteredCompliance.map(staff => {
                    const stats = getStaffComplianceSummary(staff.compliance || {});
                    const isExpanded = expandedStaffId === staff.id;

                    return (
                      <div key={staff.id} className="transition-all hover:bg-brand-bg/10">
                        {/* Staff Header Row */}
                        <div 
                          onClick={() => setExpandedStaffId(isExpanded ? null : staff.id)}
                          className="flex items-center justify-between px-4 py-2 cursor-pointer select-none gap-4"
                        >
                          <div className="flex items-center gap-3 flex-1 min-w-0">
                            <div className="text-[#E6EDF3] font-medium text-[13px] whitespace-nowrap flex items-center gap-1.5 shrink-0">
                              <span>{staff.first_name} {staff.last_name}</span>
                              <span className="text-[11px] text-[#8B949E] font-normal">({staff.email})</span>
                            </div>
                            <div className="text-[11px] text-[#8B949E] flex items-center gap-2 border-l border-white/10 pl-3 m-0 whitespace-nowrap overflow-hidden text-ellipsis">
                              <span>Compliance Stats: <strong className="text-[#E6EDF3] font-medium">{stats.totalUploaded} of {stats.totalItems}</strong> items uploaded</span>
                              <span>•</span>
                              <span>Missing: <strong className="text-[#E6EDF3] font-medium">{stats.missing}</strong> items</span>
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            {stats.expired === 0 && stats.expiring === 0 && stats.missing === 0 && (
                              <span className="inline-flex items-center px-2.5 py-1 rounded text-xs font-semibold border bg-brand-green/10 border-brand-green/20 text-brand-green">
                                Fully Compliant
                              </span>
                            )}
                            {stats.expired > 0 && (
                              <span className="inline-flex items-center px-2.5 py-1 rounded text-xs font-semibold border bg-red-500/10 border-red-500/25 text-red-400">
                                {stats.expired} Expired
                              </span>
                            )}
                            {stats.expiring > 0 && (
                              <span className="inline-flex items-center px-2.5 py-1 rounded text-xs font-semibold border bg-amber-500/10 border-amber-500/20 text-amber-400">
                                {stats.expiring} Expiring Soon
                              </span>
                            )}
                            {stats.missing > 0 && (
                              <span className="inline-flex items-center px-2.5 py-1 rounded text-xs font-semibold border bg-zinc-500/10 border-border-subtle text-zinc-400">
                                {stats.missing} Missing
                              </span>
                            )}

                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setManageStaffId(staff.id);
                              }}
                              className="p-1 px-2.5 bg-brand-teal/10 hover:bg-brand-teal/20 border border-brand-teal/30 rounded text-xs text-brand-teal font-medium inline-flex items-center transition-colors"
                            >
                              <FileCheck className="w-3.5 h-3.5 mr-1" />
                              Manage Documents
                            </button>

                            <span className="p-1 px-2.5 bg-brand-bg hover:bg-brand-bg/80 border border-border-subtle rounded text-xs text-[#E6EDF3] font-medium inline-flex items-center transition-colors">
                              <Eye className="w-3.5 h-3.5 mr-1" />
                              {isExpanded ? 'Hide Details' : 'View Details'}
                              {isExpanded ? <ChevronUp className="w-4 h-4 ml-1.5" /> : <ChevronDown className="w-4 h-4 ml-1.5" />}
                            </span>
                          </div>
                        </div>

                        {/* Expandable Compliance Grid Details (Strictly Read-Only with Download Option) */}
                        {isExpanded && (
                          <div className="p-4 bg-[#0E0E10] border-t border-border-subtle shadow-inner">
                            <div className="mb-4">
                              <h5 className="text-[11px] font-semibold uppercase tracking-wider text-[#8B949E] mb-1">Mandatory Documents Compliance Map</h5>
                              <p className="text-xs text-[#8B949E]">
                                Overview of flat matrix compliance documents for {staff.first_name} {staff.last_name}. Reminders are systematically emailed to them when nearing expiry.
                              </p>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
                              {Object.entries(staff.compliance || {})
                                .filter(([_, item]: [string, any]) => !(item.isMandatory === false && item.status === 'MISSING'))
                                .map(([key, item]: [string, any]) => {
                                const label = item.label || 'Unknown Document';
                                
                                let boxStyle = 'bg-brand-navy border-border-subtle';
                                let textStyle = 'text-zinc-500';
                                let dotColor = 'bg-zinc-650';
                                let statusLabel = 'Not Provided';

                                if (item.status === 'VALID') {
                                  boxStyle = 'bg-brand-green/5 border-brand-green/20';
                                  textStyle = 'text-brand-green';
                                  dotColor = 'bg-brand-green';
                                  statusLabel = 'Up to Date';
                                } else if (item.status === 'EXPIRING_SOON') {
                                  boxStyle = 'bg-amber-500/5 border-amber-500/20';
                                  textStyle = 'text-[#D29922]';
                                  dotColor = 'bg-[#D29922]';
                                  statusLabel = 'Expiring Soon';
                                } else if (item.status === 'EXPIRED') {
                                  boxStyle = 'bg-red-500/5 border-red-500/20';
                                  textStyle = 'text-[#F85149]';
                                  dotColor = 'bg-[#F85149]';
                                  statusLabel = 'Expired';
                                }

                                return (
                                  <div key={key} className={`px-4 py-3 rounded-lg border flex flex-col justify-between h-full min-h-[120px] shadow-sm ${boxStyle}`}>
                                    <div>
                                      <div className="flex items-start justify-between gap-2 mb-2">
                                        <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                                          <span className="text-[11px] font-semibold text-[#E6EDF3] leading-tight">{label}</span>
                                          {item.isMandatory === false && (
                                            <span className="text-[9px] font-medium px-1.5 py-0.5 rounded bg-zinc-500/10 text-zinc-400 border border-zinc-500/20 uppercase tracking-wider shrink-0">
                                              Optional
                                            </span>
                                          )}
                                        </div>
                                        <span className={`flex items-center gap-1.5 text-[10px] font-semibold leading-none uppercase ${textStyle} shrink-0`}>
                                          <span className={`w-1.5 h-1.5 rounded-full ${dotColor}`} />
                                          {statusLabel}
                                        </span>
                                      </div>

                                      {item.fileName ? (
                                        <div className="flex items-center gap-1.5 bg-black/30 p-2 rounded border border-white/[0.03] mt-2 mb-2">
                                          <FileText className="w-3.5 h-3.5 text-brand-teal shrink-0" />
                                          <span className="text-xs text-[#8B949E] truncate flex-1" title={item.fileName}>
                                            {item.fileName}
                                          </span>
                                        </div>
                                      ) : (
                                        <p className="text-xs text-[#8B949E]/70 mb-2 mt-2 italic">
                                          No document uploaded
                                        </p>
                                      )}
                                    </div>

                                    <div className="mt-auto border-t border-white/[0.04] pt-2.5 flex items-center justify-between gap-2">
                                      <div className="text-[11px] text-[#8B949E]">
                                        {item.expiry ? (
                                          <span className="flex items-center gap-1.5">
                                            <Clock className="w-3 h-3 text-[#8B949E]" />
                                            Expires: {format(new Date(item.expiry), 'dd/MM/yyyy')}
                                          </span>
                                        ) : item.issued ? (
                                          <span className="text-[#8B949E]/70">No Expiry Date</span>
                                        ) : (
                                          <span className="text-[#8B949E]/40">—</span>
                                        )}
                                      </div>

                                      {item.fileId && (
                                        <button
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            downloadFile(item.fileId, item.fileName);
                                          }}
                                          title="Download uploaded file"
                                          className="text-xs text-[#E6EDF3] hover:text-brand-teal font-medium flex items-center gap-1 bg-brand-bg hover:bg-brand-bg/80 border border-border-subtle rounded px-2.5 py-1.5 transition-colors"
                                        >
                                          <Download className="w-3 h-3" />
                                          Download
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {/* System Audit Logs Visualizer */}
      {activeTab === 'system_logs' && (
      <div className="bg-brand-navy border border-border-subtle rounded-xl shadow-sm overflow-x-auto">
        <div className="px-4 py-2.5 border-b border-border-subtle bg-brand-bg flex flex-col lg:flex-row lg:items-center justify-between gap-3 relative">
             <div className="flex-1">
               <div className="flex items-center gap-2 mb-0.5">
                   <h3 className="text-sm font-medium text-[#E6EDF3] flex items-center mb-0"><Search className="w-3.5 h-3.5 mr-2 text-brand-teal" /> Immutable System Logs</h3>
                   <span className="text-[10px] text-brand-teal bg-brand-teal/10 px-1.5 py-0.5 rounded font-semibold tracking-wider uppercase border border-brand-teal/20">Tamper-Proof</span>
               </div>
               <p className="text-xs text-[#8B949E] m-0">
                 Securely records any manual administrative edits made to a shift after completion. Cannot be altered via the UI.
               </p>
             </div>
             
             <div className="flex items-center gap-3 shrink-0 flex-wrap">
                <div className="flex items-center gap-2 w-56 shrink-0">
                  <label className="text-[9px] font-semibold text-[#8B949E] uppercase tracking-wider shrink-0 whitespace-nowrap">Search Logs</label>
                  <div className="relative flex-1">
                    <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[#8B949E]" />
                    <input 
                      type="text"
                      placeholder="Shift ID or Delta..."
                      value={auditSearchTerm}
                      onChange={e => {
                        setAuditSearchTerm(e.target.value);
                        setLogsPage(1);
                      }}
                      className="w-full bg-brand-navy border border-border-subtle rounded px-2.5 py-1 pl-7 text-xs text-[#E6EDF3] focus:border-brand-teal focus:ring-1 focus:ring-brand-teal outline-none transition-all placeholder:text-[#8B949E]/50"
                    />
                  </div>
                </div>
             </div>
        </div>
        <div className="p-4">
           <div className="bg-brand-navy rounded-lg border border-border-subtle overflow-x-auto min-h-[150px]">
             {loadingLogs && processedAuditLogs.length === 0 ? (
               <div className="flex flex-col items-center justify-center p-12 text-center py-16">
                 <span className="w-8 h-8 border-4 border-brand-teal/30 border-t-brand-teal rounded-full animate-spin mb-4" />
                 <p className="text-[#8B949E] text-sm">Loading system logs...</p>
               </div>
             ) : filteredAuditLogs.length > 0 ? (
               <table className="w-full text-left text-xs text-zinc-300">
                 <thead className="text-[11px] text-[#8B949E] uppercase tracking-wider bg-brand-bg border-b border-border-subtle">
                   <tr>
                     <th className="px-3 py-2 font-semibold">Timestamp</th>
                     <th className="px-3 py-2 font-semibold">Entity</th>
                     <th className="px-3 py-2 font-semibold">Changed By</th>
                     <th className="px-3 py-2 font-semibold">Delta</th>
                   </tr>
                 </thead>
                 <tbody className="divide-y divide-border-subtle">
                   {filteredAuditLogs.slice((logsPage - 1) * logsPageSize, logsPage * logsPageSize).map((log) => (
                     <tr key={log.id} className="hover:bg-brand-bg/50 transition-colors">
                       <td className="px-3 py-2 whitespace-nowrap text-[#E6EDF3] tabular-nums">{log._timestampStr}</td>
                       <td className="px-3 py-2 capitalize text-[#E6EDF3] tabular-nums">{log.entity_type} #{log.entity_id}</td>
                       <td className="px-3 py-2 text-[#E6EDF3]">{log.first_name} {log.last_name}</td>
                       <td className="px-3 py-2 text-[11px] max-w-4xl text-[#E6EDF3] truncate" title={log._delta}>
                         {log._delta}
                       </td>
                     </tr>
                   ))}
                 </tbody>
               </table>
             ) : (
               <div className="flex items-center justify-center p-8">
                 <p className="text-[#8B949E] text-sm">No manual modifications found for completed records.</p>
               </div>
             )}
           </div>
        <div className="flex items-center justify-between p-4 border-t border-border-subtle bg-brand-bg/50">
            <div className="text-xs text-[#8B949E]">
                Showing {Math.min((logsPage - 1) * logsPageSize + (filteredAuditLogs.length > 0 ? 1 : 0), filteredAuditLogs.length)} to {Math.min(logsPage * logsPageSize, filteredAuditLogs.length)} of {filteredAuditLogs.length} entries
            </div>
            <div className="flex items-center gap-2">
                <div className="flex items-center gap-2">
                    <span className="text-xs text-[#8B949E]">Rows per page:</span>
                    <select
                        value={logsPageSize}
                        onChange={(e) => {setLogsPageSize(Number(e.target.value)); setLogsPage(1);}}
                        className="bg-brand-navy border border-border-subtle rounded px-2 py-1 text-sm text-[#E6EDF3] outline-none"
                    >
                        <option value={50}>50</option>
                        <option value={100}>100</option>
                        <option value={250}>250</option>
                        <option value={500}>500</option>
                    </select>
                </div>
                <div className="flex items-center gap-1">
                    <button
                        onClick={() => setLogsPage(Math.max(1, logsPage - 1))}
                        disabled={logsPage === 1}
                        className="p-1 rounded hover:bg-white/5 disabled:opacity-50 text-[#8B949E] hover:text-[#E6EDF3]"
                    >
                        &lt;
                    </button>
                    <span className="text-sm text-[#E6EDF3] px-2">{logsPage} / {Math.ceil(filteredAuditLogs.length / logsPageSize) || 1}</span>
                    <button
                        onClick={() => setLogsPage(Math.min(Math.ceil(filteredAuditLogs.length / logsPageSize), logsPage + 1))}
                        disabled={logsPage >= Math.ceil(filteredAuditLogs.length / logsPageSize)}
                        className="p-1 rounded hover:bg-white/5 disabled:opacity-50 text-[#8B949E] hover:text-[#E6EDF3]"
                    >
                        &gt;
                    </button>
                </div>
            </div>
        </div>
        </div>      </div>      )}      {/* Manage Staff Documents Modal */}
      {manageStaffId && (
        <div className="fixed inset-0 bg-black/80 flex justify-center items-center z-[100] p-4 backdrop-blur-sm">
          <div className="bg-[#09090b] w-full max-w-6xl max-h-[90vh] flex flex-col rounded-xl border border-white/[0.08] shadow-2xl overflow-hidden relative">
            <div className="flex items-center justify-between p-5 border-b border-white/[0.08] bg-[#0E0E10] shrink-0">
              <h2 className="text-xl font-semibold text-white">Manage Mandatory Documents</h2>
              <button
                onClick={() => {
                  setManageStaffId(null);
                  fetchComplianceData(); // Refresh data when closing
                }}
                className="text-zinc-400 hover:text-white transition-colors"
              >
                <XCircle className="w-6 h-6" />
              </button>
            </div>
            
            <div className="flex-1 overflow-y-auto custom-scrollbar p-6 bg-[#09090b]">
              <div className="bg-brand-teal/10 border border-brand-teal/20 text-brand-teal px-3 py-2 rounded-lg mb-6 text-sm flex items-start gap-2">
                <AlertTriangle className="w-5 h-5 shrink-0" />
                <p>
                  You are viewing this staff member's Onboarding & Compliance portal as an Administrator. You can upload documents and override dates on their behalf.
                </p>
              </div>
              <OnboardingView targetUserId={manageStaffId} />
            </div>
          </div>
        </div>
      )}
    
      {hoveredPhoto && (
        <div 
           className="fixed z-[70] pointer-events-none transform -translate-x-1/2 -translate-y-full pb-2"
           style={{ left: hoveredPhoto.x, top: hoveredPhoto.y }}
        >
          <div className="bg-[#121214] border border-border-subtle rounded-md shadow-xl p-1 w-48 relative min-h-[72px] flex items-center justify-center">
             {hoveredPhoto.loading || !hoveredPhoto.url ? (
               <span className="w-5 h-5 border-2 border-brand-teal/30 border-t-brand-teal rounded-full animate-spin my-4" />
             ) : (
               <img src={hoveredPhoto.url} alt={`${hoveredPhoto.type} odometer`} referrerPolicy="no-referrer" className="w-full h-auto rounded object-cover" />
             )}
             <div className="w-2 h-2 bg-[#121214] border-r border-b border-border-subtle transform rotate-45 absolute -bottom-1 left-1/2 -translate-x-1/2"></div>
          </div>
        </div>
      )}

      {previewPhoto && (
        <div className="fixed inset-0 bg-black/80 z-[60] flex items-center justify-center p-4 backdrop-blur-sm" onClick={() => setPreviewPhoto(null)}>
          <div className="bg-brand-navy rounded-xl border border-border-subtle overflow-hidden max-w-6xl w-full" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between px-6 py-4 border-b border-border-subtle bg-brand-navy">
              <h3 className="text-lg font-semibold text-white">{previewPhoto.type} Odometer Photo</h3>
              <button onClick={() => setPreviewPhoto(null)} className="text-[#8B949E] hover:text-white text-xl leading-none">&times;</button>
            </div>
            <div className="p-6 flex justify-center items-center bg-black/30 min-h-[240px]">
               {previewPhoto.loading || !previewPhoto.url ? (
                 <span className="w-8 h-8 border-4 border-brand-teal/30 border-t-brand-teal rounded-full animate-spin" />
               ) : (
                 <img src={previewPhoto.url} alt={`${previewPhoto.type} odometer`} referrerPolicy="no-referrer" className="max-w-full max-h-[85vh] rounded-lg shadow-xl object-contain" />
               )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}