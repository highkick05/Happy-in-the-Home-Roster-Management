import React, { useState, useEffect, useMemo } from 'react';
import { X, Download, Search, Check, Users, UserCheck, Filter, RotateCcw } from 'lucide-react';
import { getAvatarUrl } from '../../utils/avatar';

interface ListmonkExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialSection: 'STAFF' | 'CLIENTS';
  staffList: any[];
  clientsList: any[];
  token: string;
  onExportSuccess?: (message: string) => void;
}

type ViewMode = 'DIRECTORY' | 'SELECTED';
type StaffCategoryFilter = 'ALL' | 'INTERNAL_STAFF' | 'ADMIN' | 'EXTERNAL';
type ClientStreamFilter = 'ALL' | 'NDIS' | 'HCP' | 'SAH';
type StatusFilter = 'ALL' | 'ACTIVE' | 'SUSPENDED';

interface ExportCandidate {
  key: string;
  entityType: 'STAFF' | 'CLIENT';
  isRepresentativeEntry?: boolean;
  entityId: number;
  firstName: string;
  lastName: string;
  fullName: string;
  subtitle: string;
  email: string | null;
  missingEmailLabel: string;
  phone: string;
  dob: string;
  joinedDate: string;
  avatarUrl?: string;
  status: 'ACTIVE' | 'SUSPENDED';
  // Staff specific
  staffCategory?: 'INTERNAL_STAFF' | 'ADMIN' | 'EXTERNAL';
  roleLabel?: string;
  externalProvider?: string;
  position?: string;
  // Client specific
  clientStream?: 'NDIS' | 'HCP' | 'SAH';
  fundingLabel?: string;
  packageLevel?: string;
  careCoordinatorId?: number | null;
  careCoordinatorName?: string;
  providerName?: string;
  representativeName?: string;
  emailSourceLabel?: string;
}

const normalizeListmonkEmail = (raw?: any): string | null => {
  if (!raw) return null;
  const cleaned = String(raw).trim().toLowerCase();
  if (
    !cleaned ||
    cleaned === 'n/a' ||
    cleaned === 'none' ||
    cleaned === 'null' ||
    cleaned === 'undefined'
  ) {
    return null;
  }
  if (cleaned.endsWith('@external.local')) {
    return null;
  }
  if (!/^[^\s@,"]+@[^\s@,"]+\.[^\s@,"]+$/.test(cleaned)) {
    return null;
  }
  return cleaned;
};

const sanitizeCsvText = (raw?: any): string => {
  if (raw === null || raw === undefined) return '';
  return String(raw)
    .replace(/[\r\n\t]+/g, ' ')
    .trim()
    .replace(/^[=+\-@]+/, '');
};

const formatAustralianDate = (dateVal?: any): string => {
  if (!dateVal) return '';
  const str = String(dateVal).trim();
  if (!str || str === 'null' || str === 'undefined' || str.toLowerCase() === 'n/a') {
    return '';
  }
  const isoMatch = str.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (isoMatch) {
    return `${isoMatch[3].padStart(2, '0')}/${isoMatch[2].padStart(2, '0')}/${isoMatch[1]}`;
  }
  const slashMatch = str.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (slashMatch) {
    const p1 = Number(slashMatch[1]);
    const p2 = Number(slashMatch[2]);
    if (p2 > 12 && p1 <= 12) {
      return `${String(p2).padStart(2, '0')}/${String(p1).padStart(2, '0')}/${slashMatch[3]}`;
    }
    return `${String(p1).padStart(2, '0')}/${String(p2).padStart(2, '0')}/${slashMatch[3]}`;
  }
  const d = new Date(str);
  if (isNaN(d.getTime())) return '';
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  return `${day}/${month}/${year}`;
};

const isHomeCareClient = (c: any): boolean =>
  c?.funding_type === 'HCP' ||
  c?.funding_type === 'Home Care' ||
  c?.funding_type === 'HOME_CARE';

export default function ListmonkExportModal({
  isOpen,
  onClose,
  initialSection,
  staffList,
  clientsList,
  token,
  onExportSuccess,
}: ListmonkExportModalProps) {
  const isStaffMode = initialSection === 'STAFF';
  const [allStaff, setAllStaff] = useState<any[]>(staffList || []);
  const [allClients, setAllClients] = useState<any[]>(clientsList || []);
  const [loadingDirectory, setLoadingDirectory] = useState(false);

  const [viewMode, setViewMode] = useState<ViewMode>('DIRECTORY');
  const [staffCategoryFilter, setStaffCategoryFilter] = useState<StaffCategoryFilter>('ALL');
  const [clientStreamFilter, setClientStreamFilter] = useState<ClientStreamFilter>('ALL');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [coordinatorFilter, setCoordinatorFilter] = useState<string>('');
  const [hideMissingEmails, setHideMissingEmails] = useState<boolean>(false);
  const [allowMissingEmails, setAllowMissingEmails] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');

  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set());
  const [customFilename, setCustomFilename] = useState<string>('');

  useEffect(() => {
    if (Array.isArray(staffList) && staffList.length > 0) {
      setAllStaff(staffList);
    }
  }, [staffList]);

  useEffect(() => {
    if (Array.isArray(clientsList) && clientsList.length > 0) {
      setAllClients(clientsList);
    }
  }, [clientsList]);

  useEffect(() => {
    if (!isOpen) return;

    setViewMode('DIRECTORY');
    setStaffCategoryFilter('ALL');
    setClientStreamFilter('ALL');
    setStatusFilter('ALL');
    setCoordinatorFilter('');
    setHideMissingEmails(false);
    setAllowMissingEmails(false);
    setSelectedKeys(new Set());
    setSearchQuery('');
    const todayIso = new Date().toISOString().slice(0, 10);
    setCustomFilename(`listmonk-${isStaffMode ? 'staff' : 'clients'}-${todayIso}.csv`);

    const authToken = token || localStorage.getItem('token') || '';
    const headers: Record<string, string> = authToken
      ? { Authorization: `Bearer ${authToken}` }
      : {};

    if (isStaffMode) {
      const needStaff = !Array.isArray(staffList) || staffList.length === 0;
      if (!needStaff) {
        setAllStaff(staffList);
        return;
      }
      let cancelled = false;
      setLoadingDirectory(true);
      fetch(`/api/staff?t=${Date.now()}`, { headers })
        .then(r => (r.ok ? r.json() : []))
        .then(fetchedStaff => {
          if (!cancelled && Array.isArray(fetchedStaff)) {
            setAllStaff(fetchedStaff);
          }
        })
        .catch(err => {
          console.error('Failed loading staff directory for Listmonk CSV export:', err);
        })
        .finally(() => {
          if (!cancelled) setLoadingDirectory(false);
        });
      return () => {
        cancelled = true;
      };
    }

    const needClients = !Array.isArray(clientsList) || clientsList.length === 0;
    if (!needClients) {
      setAllClients(clientsList);
      return;
    }
    let cancelled = false;
    setLoadingDirectory(true);
    fetch(`/api/clients?t=${Date.now()}`, { headers })
      .then(r => (r.ok ? r.json() : []))
      .then(fetchedClients => {
        if (!cancelled && Array.isArray(fetchedClients)) {
          setAllClients(fetchedClients);
        }
      })
      .catch(err => {
        console.error('Failed loading clients directory for Listmonk CSV export:', err);
      })
      .finally(() => {
        if (!cancelled) setLoadingDirectory(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, isStaffMode]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const candidates = useMemo<ExportCandidate[]>(() => {
    const sortByName = (a: { lastName: string; firstName: string }, b: { lastName: string; firstName: string }) => {
      const nameA = `${a.lastName} ${a.firstName}`.trim().toLowerCase();
      const nameB = `${b.lastName} ${b.firstName}`.trim().toLowerCase();
      return nameA.localeCompare(nameB);
    };

    if (isStaffMode) {

    const staffItems: ExportCandidate[] = (allStaff || []).map((s: any) => {
      const firstName = String(s.first_name || '').trim();
      const lastName = String(s.last_name || '').trim();
      const fullName = `${firstName} ${lastName}`.trim() || 'Unnamed Staff';
      const isExternal = Boolean(s.is_external);
      const extProvider = isExternal ? String(s.external_provider || 'Mable').trim() : '';
      const isSuspended = String(s.status || 'ACTIVE').toUpperCase() === 'SUSPENDED';
      const staffCategory: 'INTERNAL_STAFF' | 'ADMIN' | 'EXTERNAL' = isExternal
        ? 'EXTERNAL'
        : String(s.role || '').toUpperCase() === 'ADMIN'
          ? 'ADMIN'
          : 'INTERNAL_STAFF';

      const email = normalizeListmonkEmail(s.email);
      const missingEmailLabel =
        isExternal && (!s.email || String(s.email).toLowerCase().endsWith('@external.local'))
          ? `No email (${extProvider} roster-only)`
          : 'No email on profile';

      const roleLabel = isExternal
        ? `External · ${extProvider}`
        : staffCategory === 'ADMIN'
          ? 'Admin'
          : 'Staff';

      return {
        key: `staff:${s.id}`,
        entityType: 'STAFF',
        entityId: Number(s.id),
        firstName,
        lastName,
        fullName,
        subtitle: s.primary_position || (staffCategory === 'ADMIN' ? 'Administrator' : 'Support Worker'),
        email,
        missingEmailLabel,
        phone: String(s.phone || '').trim(),
        dob: formatAustralianDate(s.dob),
        joinedDate: formatAustralianDate(s.joined_date || s.created_at),
        avatarUrl: s.avatar_url,
        status: isSuspended ? 'SUSPENDED' : 'ACTIVE',
        staffCategory,
        roleLabel,
        externalProvider: extProvider,
        position: String(s.primary_position || '').trim(),
      };
    });
      staffItems.sort(sortByName);
      return staffItems;
    }

    const clientItems: ExportCandidate[] = [];
    for (const c of allClients || []) {
      const firstName = String(c.first_name || '').trim();
      const lastName = String(c.last_name || '').trim();
      const fullName = `${firstName} ${lastName}`.trim() || 'Unnamed Client';
      const isSuspended = String(c.status || 'ACTIVE').toUpperCase() === 'SUSPENDED';
      const hc = isHomeCareClient(c);
      const subType = String(c.home_care_sub_type || 'HCP').toUpperCase();
      const clientStream: 'NDIS' | 'HCP' | 'SAH' = !hc ? 'NDIS' : subType === 'SAH' ? 'SAH' : 'HCP';
      const fundingLabel =
        clientStream === 'NDIS'
          ? 'NDIS'
          : clientStream === 'SAH'
            ? 'Support at Home'
            : 'Home Care (HCP)';
      const packageLevel = hc
        ? String(c.home_care_level_or_class || (clientStream === 'SAH' ? 'Class 1' : 'Level 1')).trim()
        : '';

      const contactEmail = normalizeListmonkEmail(c.contact_email);
      const repEmail = normalizeListmonkEmail(c.representative_email);
      const repName = String(c.representative_name || '').trim();

      const primaryEmail = contactEmail || repEmail;
      const emailSourceLabel = contactEmail
        ? 'Client Email'
        : repEmail
          ? `Rep Email${repName ? ` (${repName})` : ''}`
          : undefined;

      const clientDob = formatAustralianDate(c.dob);
      const clientJoinedDate = formatAustralianDate(c.joined_date || c.created_at);

      clientItems.push({
        key: `client:${c.id}:primary`,
        entityType: 'CLIENT',
        isRepresentativeEntry: false,
        entityId: Number(c.id),
        firstName,
        lastName,
        fullName,
        subtitle: [
          packageLevel ? `${fundingLabel} · ${packageLevel}` : fundingLabel,
          c.care_coordinator_name ? `Coord: ${c.care_coordinator_name}` : '',
        ]
          .filter(Boolean)
          .join(' · '),
        email: primaryEmail,
        missingEmailLabel: 'No email on profile',
        phone: String(c.contact_phone || c.representative_phone || '').trim(),
        dob: clientDob,
        joinedDate: clientJoinedDate,
        avatarUrl: c.avatar_url,
        status: isSuspended ? 'SUSPENDED' : 'ACTIVE',
        clientStream,
        fundingLabel,
        packageLevel,
        careCoordinatorId: c.care_coordinator_id ? Number(c.care_coordinator_id) : null,
        careCoordinatorName: String(c.care_coordinator_name || '').trim(),
        providerName: String(c.provider_name || '').trim(),
        representativeName: repName,
        emailSourceLabel,
      });

      // If client ALSO has a distinct Representative Email, expose it as an optional selectable row
      if (contactEmail && repEmail && repEmail !== contactEmail) {
        const repDisplayName = repName || `${fullName} (Representative)`;
        const repParts = repDisplayName.split(/\s+/);
        clientItems.push({
          key: `client:${c.id}:rep`,
          entityType: 'CLIENT',
          isRepresentativeEntry: true,
          entityId: Number(c.id),
          firstName: repName ? repParts[0] || firstName : firstName,
          lastName: repName ? repParts.slice(1).join(' ') : lastName,
          fullName: repDisplayName,
          subtitle: `Representative for ${fullName} · ${fundingLabel}`,
          email: repEmail,
          missingEmailLabel: 'No email on profile',
          phone: String(c.representative_phone || c.contact_phone || '').trim(),
          dob: '',
          joinedDate: clientJoinedDate,
          avatarUrl: c.avatar_url,
          status: isSuspended ? 'SUSPENDED' : 'ACTIVE',
          clientStream,
          fundingLabel,
          packageLevel,
          careCoordinatorId: c.care_coordinator_id ? Number(c.care_coordinator_id) : null,
          careCoordinatorName: String(c.care_coordinator_name || '').trim(),
          providerName: String(c.provider_name || '').trim(),
          representativeName: repName || repDisplayName,
          emailSourceLabel: `Representative (${fullName})`,
        });
      }
    }
    clientItems.sort(sortByName);

    return clientItems;
  }, [isStaffMode, allStaff, allClients]);

  const coordinators = useMemo(() => {
    const map = new Map<number, string>();
    for (const item of candidates) {
      if (item.entityType === 'CLIENT' && item.careCoordinatorId && item.careCoordinatorName) {
        map.set(item.careCoordinatorId, item.careCoordinatorName);
      }
    }
    return Array.from(map.entries())
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [candidates]);

  const filteredCandidates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    return candidates.filter(item => {
      if (viewMode === 'SELECTED' && !selectedKeys.has(item.key)) return false;

      if (statusFilter === 'ACTIVE' && item.status !== 'ACTIVE') return false;
      if (statusFilter === 'SUSPENDED' && item.status !== 'SUSPENDED') return false;

      if (hideMissingEmails && !item.email) return false;

      if (isStaffMode && staffCategoryFilter !== 'ALL') {
        if (item.staffCategory !== staffCategoryFilter) return false;
      }

      if (!isStaffMode) {
        if (clientStreamFilter !== 'ALL' && item.clientStream !== clientStreamFilter) {
          return false;
        }
        if (coordinatorFilter === 'unassigned' && item.careCoordinatorId) {
          return false;
        }
        if (
          coordinatorFilter &&
          coordinatorFilter !== 'unassigned' &&
          String(item.careCoordinatorId || '') !== coordinatorFilter
        ) {
          return false;
        }
      }

      if (q) {
        const haystack = [
          item.fullName,
          item.email || '',
          item.phone,
          item.dob,
          item.joinedDate,
          item.subtitle,
          item.roleLabel || '',
          item.externalProvider || '',
          item.fundingLabel || '',
          item.packageLevel || '',
          item.careCoordinatorName || (item.entityType === 'CLIENT' ? 'Unassigned' : ''),
          item.providerName || '',
          item.representativeName || '',
          item.status,
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      return true;
    });
  }, [
    candidates,
    viewMode,
    isStaffMode,
    selectedKeys,
    statusFilter,
    hideMissingEmails,
    staffCategoryFilter,
    clientStreamFilter,
    coordinatorFilter,
    searchQuery,
  ]);

  const selectableVisible = useMemo(
    () => filteredCandidates.filter(item => allowMissingEmails || Boolean(item.email)),
    [filteredCandidates, allowMissingEmails]
  );

  const allVisibleSelected =
    selectableVisible.length > 0 &&
    selectableVisible.every(item => selectedKeys.has(item.key));

  const selectedCandidates = useMemo(
    () =>
      candidates.filter(
        item => (allowMissingEmails || Boolean(item.email)) && selectedKeys.has(item.key)
      ),
    [candidates, selectedKeys, allowMissingEmails]
  );

  const {
    selectedWithEmailCount,
    uniqueSelectedEmailCount,
    selectedWithoutEmailCount,
    sharedEmailRowCount,
    exportableRowCount,
  } = useMemo(() => {
    const seen = new Set<string>();
    let withEmail = 0;
    let withoutEmail = 0;
    for (const item of selectedCandidates) {
      if (item.email) {
        withEmail++;
        seen.add(item.email);
      } else {
        withoutEmail++;
      }
    }
    return {
      selectedWithEmailCount: withEmail,
      uniqueSelectedEmailCount: seen.size,
      selectedWithoutEmailCount: withoutEmail,
      sharedEmailRowCount: withEmail - seen.size,
      exportableRowCount: withEmail + withoutEmail,
    };
  }, [selectedCandidates]);

  const sectionCounts = useMemo(() => {
    let total = 0;
    let withEmail = 0;
    for (const c of candidates) {
      total++;
      if (c.email) withEmail++;
    }
    return { total, withEmail };
  }, [candidates]);

  const toggleCandidate = (item: ExportCandidate) => {
    if (!item.email && !allowMissingEmails) return;
    setSelectedKeys(prev => {
      const next = new Set(prev);
      if (next.has(item.key)) {
        next.delete(item.key);
      } else {
        next.add(item.key);
      }
      return next;
    });
  };

  const handleToggleSelectAllVisible = () => {
    if (selectableVisible.length === 0) return;
    setSelectedKeys(prev => {
      const next = new Set(prev);
      if (allVisibleSelected) {
        for (const item of selectableVisible) {
          next.delete(item.key);
        }
      } else {
        for (const item of selectableVisible) {
          next.add(item.key);
        }
      }
      return next;
    });
  };

  const handleQuickAddPredicate = (predicate: (item: ExportCandidate) => boolean) => {
    const matching = candidates.filter(
      item => (allowMissingEmails || Boolean(item.email)) && predicate(item)
    );
    if (matching.length === 0) return;
    const everyAlreadySelected = matching.every(item => selectedKeys.has(item.key));
    setSelectedKeys(prev => {
      const next = new Set(prev);
      for (const item of matching) {
        if (everyAlreadySelected) {
          next.delete(item.key);
        } else {
          next.add(item.key);
        }
      }
      return next;
    });
  };

  const isGroupFullySelected = (predicate: (item: ExportCandidate) => boolean): boolean => {
    const matching = candidates.filter(
      item => (allowMissingEmails || Boolean(item.email)) && predicate(item)
    );
    return matching.length > 0 && matching.every(item => selectedKeys.has(item.key));
  };

  const countGroupWithEmail = (predicate: (item: ExportCandidate) => boolean): number =>
    candidates.filter(item => (allowMissingEmails || Boolean(item.email)) && predicate(item)).length;

  const handleDownloadCsv = () => {
    if (selectedCandidates.length === 0) return;

    const rows: string[] = [
      isStaffMode ? 'email,name,attributes' : 'email,name,care_coordinator,attributes',
    ];

    for (const item of selectedCandidates) {
      if (!item.email && !allowMissingEmails) continue;

      const firstName = sanitizeCsvText(item.firstName);
      const lastName = sanitizeCsvText(item.lastName);
      const fullName =
        sanitizeCsvText(item.fullName) ||
        (item.email ? item.email.split('@')[0] : 'Unnamed Record');
      const careCoordinatorLabel =
        item.entityType === 'CLIENT'
          ? sanitizeCsvText(item.careCoordinatorName) || 'Unassigned'
          : '';

      const attributes: Record<string, string> =
        item.entityType === 'STAFF'
          ? {
              record_type: 'Staff',
              first_name: firstName,
              last_name: lastName,
              phone: sanitizeCsvText(item.phone),
              dob: sanitizeCsvText(item.dob),
              joined_date: sanitizeCsvText(item.joinedDate),
              category:
                item.staffCategory === 'EXTERNAL'
                  ? 'External / Agency'
                  : item.staffCategory === 'ADMIN'
                    ? 'Admin'
                    : 'Internal Staff',
              role:
                item.staffCategory === 'EXTERNAL'
                  ? 'EXTERNAL'
                  : item.staffCategory === 'ADMIN'
                    ? 'ADMIN'
                    : 'STAFF',
              external_provider: sanitizeCsvText(item.externalProvider),
              position: sanitizeCsvText(item.position),
              status: item.status,
            }
          : {
              record_type: item.isRepresentativeEntry ? 'Client Representative' : 'Client',
              first_name: firstName,
              last_name: lastName,
              phone: sanitizeCsvText(item.phone),
              dob: sanitizeCsvText(item.dob),
              joined_date: sanitizeCsvText(item.joinedDate),
              category: sanitizeCsvText(item.fundingLabel),
              funding_type:
                item.clientStream === 'SAH'
                  ? 'Support at Home'
                  : item.clientStream === 'HCP'
                    ? 'Home Care'
                    : 'NDIS',
              package_level: sanitizeCsvText(item.packageLevel),
              care_coordinator: careCoordinatorLabel,
              provider: sanitizeCsvText(item.providerName),
              representative_name: sanitizeCsvText(item.representativeName),
              status: item.status,
            };

      const escapedName = `"${fullName.replace(/"/g, '""')}"`;
      const escapedAttrs = `"${JSON.stringify(attributes).replace(/"/g, '""')}"`;
      const emailCell = item.email || '';

      if (isStaffMode) {
        rows.push(`${emailCell},${escapedName},${escapedAttrs}`);
      } else {
        const escapedCoordinator = `"${careCoordinatorLabel.replace(/"/g, '""')}"`;
        rows.push(`${emailCell},${escapedName},${escapedCoordinator},${escapedAttrs}`);
      }
    }

    const exportedCount = rows.length - 1;
    if (exportedCount === 0) return;

    const todayIso = new Date().toISOString().slice(0, 10);
    let finalFilename = (customFilename || '').trim() || `listmonk-subscribers-${todayIso}.csv`;
    finalFilename = finalFilename.replace(/[^a-zA-Z0-9._-]+/g, '-');
    if (!finalFilename.toLowerCase().endsWith('.csv')) {
      finalFilename += '.csv';
    }

    const blob = new Blob([rows.join('\n') + '\n'], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = finalFilename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    if (onExportSuccess) {
      onExportSuccess(
        `Exported ${exportedCount} record${exportedCount === 1 ? '' : 's'} to ${finalFilename}.`
      );
    }
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl max-h-[90vh] bg-[#121214] border border-white/[0.12] rounded-xl shadow-2xl flex flex-col overflow-hidden"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between gap-4 bg-brand-navy/60">
          <div>
            <h2 className="text-base font-semibold text-[#E6EDF3]">
              {isStaffMode ? 'Listmonk Staff CSV Builder' : 'Listmonk Clients CSV Builder'}
            </h2>
            <p className="text-xs text-[#8B949E] mt-0.5">
              {isStaffMode
                ? 'Hand-pick internal staff, admins, external agency workers, and suspended staff profiles before exporting '
                : 'Hand-pick clients across NDIS, Home Care (HCP), Support at Home, and suspended client profiles before exporting '}
              <span className="font-mono text-[#E6EDF3]">
                {isStaffMode ? 'email,name,attributes' : 'email,name,care_coordinator,attributes'}
              </span>.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-md text-[#8B949E] hover:text-[#E6EDF3] hover:bg-white/[0.06] transition-colors cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Section Tabs + Quick Group Toggles */}
        <div className="px-5 pt-3 pb-3 border-b border-white/[0.08] bg-[#16181D] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            {/* Single-Group Scope Tabs (Strict Staff-Only or Clients-Only) */}
            <div className="flex items-center gap-1 p-1 bg-black/40 border border-white/[0.08] rounded-lg">
              <button
                type="button"
                onClick={() => setViewMode('DIRECTORY')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  viewMode === 'DIRECTORY'
                    ? 'bg-brand-navy text-[#E6EDF3] border border-brand-teal/40'
                    : 'text-[#8B949E] hover:text-[#E6EDF3]'
                }`}
              >
                {isStaffMode ? 'All Staff' : 'All Clients'}{' '}
                <span className="ml-1 font-mono tabular-nums text-[11px] opacity-80">
                  ({sectionCounts.withEmail}/{sectionCounts.total})
                </span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('SELECTED')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  viewMode === 'SELECTED'
                    ? 'bg-brand-teal/20 text-brand-teal border border-brand-teal/40'
                    : 'text-[#8B949E] hover:text-[#E6EDF3]'
                }`}
              >
                Selected{' '}
                <span className="ml-1 font-mono tabular-nums text-[11px]">
                  ({selectedCandidates.length})
                </span>
              </button>
            </div>

            {/* Search Input */}
            <div className="relative flex-1 min-w-[230px] max-w-sm">
              <Search className="w-3.5 h-3.5 text-[#8B949E] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder={
                  isStaffMode
                    ? 'Search staff name, email, Mable, role, DOB...'
                    : 'Search client name, email, NDIS, HCP, SaH, coordinator...'
                }
                className="w-full bg-black/40 border border-white/[0.1] focus:border-brand-teal rounded-md pl-8 pr-7 py-1.5 text-xs text-[#E6EDF3] placeholder-[#8B949E] outline-none transition-colors"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-[#8B949E] hover:text-[#E6EDF3] cursor-pointer"
                  aria-label="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Quick Toggle Groups (Strictly Scoped to Staff OR Clients) */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-[#8B949E] mr-1">Quick toggle groups:</span>
            {(isStaffMode
              ? [
                  {
                    label: 'Active Staff',
                    pred: (i: ExportCandidate) =>
                      i.entityType === 'STAFF' &&
                      i.staffCategory === 'INTERNAL_STAFF' &&
                      i.status === 'ACTIVE',
                  },
                  {
                    label: 'Admins',
                    pred: (i: ExportCandidate) =>
                      i.entityType === 'STAFF' &&
                      i.staffCategory === 'ADMIN' &&
                      i.status === 'ACTIVE',
                  },
                  {
                    label: 'Agency / External',
                    pred: (i: ExportCandidate) =>
                      i.entityType === 'STAFF' && i.staffCategory === 'EXTERNAL',
                  },
                  {
                    label: 'Suspended Staff',
                    pred: (i: ExportCandidate) =>
                      i.entityType === 'STAFF' && i.status === 'SUSPENDED',
                  },
                ]
              : [
                  {
                    label: 'NDIS Clients',
                    pred: (i: ExportCandidate) =>
                      i.entityType === 'CLIENT' &&
                      i.clientStream === 'NDIS' &&
                      i.status === 'ACTIVE' &&
                      !i.isRepresentativeEntry,
                  },
                  {
                    label: 'HCP Clients',
                    pred: (i: ExportCandidate) =>
                      i.entityType === 'CLIENT' &&
                      i.clientStream === 'HCP' &&
                      i.status === 'ACTIVE' &&
                      !i.isRepresentativeEntry,
                  },
                  {
                    label: 'Support at Home',
                    pred: (i: ExportCandidate) =>
                      i.entityType === 'CLIENT' &&
                      i.clientStream === 'SAH' &&
                      i.status === 'ACTIVE' &&
                      !i.isRepresentativeEntry,
                  },
                  {
                    label: 'Suspended Clients',
                    pred: (i: ExportCandidate) =>
                      i.entityType === 'CLIENT' &&
                      i.status === 'SUSPENDED' &&
                      !i.isRepresentativeEntry,
                  },
                ]
            ).map(group => {
              const count = countGroupWithEmail(group.pred);
              const active = isGroupFullySelected(group.pred);
              return (
                <button
                  key={group.label}
                  type="button"
                  disabled={count === 0}
                  onClick={() => handleQuickAddPredicate(group.pred)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                    active
                      ? 'bg-brand-teal/15 text-brand-teal border-brand-teal/40'
                      : 'bg-black/30 text-[#E6EDF3] border-white/[0.08] hover:border-white/[0.2] hover:bg-white/[0.04]'
                  }`}
                >
                  {active ? '✓ ' : '+ '}
                  {group.label}{' '}
                  <span className="font-mono tabular-nums text-[10px] opacity-75">({count})</span>
                </button>
              );
            })}

            {selectedKeys.size > 0 && (
              <button
                type="button"
                onClick={() => setSelectedKeys(new Set())}
                className="ml-auto inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium text-[#8B949E] hover:text-red-300 hover:bg-red-500/10 border border-transparent hover:border-red-500/20 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                Clear All
              </button>
            )}
          </div>

          {/* Sub-filters for current view */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/[0.06]">
            <div className="flex flex-wrap items-center gap-2">
              <Filter className="w-3.5 h-3.5 text-[#8B949E]" />

              {isStaffMode && (
                <div className="flex items-center gap-1">
                  {(
                    [
                      { id: 'ALL', label: 'All Staff Types' },
                      { id: 'INTERNAL_STAFF', label: 'Internal Staff' },
                      { id: 'ADMIN', label: 'Admins' },
                      { id: 'EXTERNAL', label: 'External / Agency (Mable etc.)' },
                    ] as { id: StaffCategoryFilter; label: string }[]
                  ).map(tab => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setStaffCategoryFilter(tab.id)}
                      className={`px-2.5 py-1 rounded text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        staffCategoryFilter === tab.id
                          ? 'bg-white/[0.1] text-[#E6EDF3]'
                          : 'text-[#8B949E] hover:text-[#E6EDF3] hover:bg-white/[0.04]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              )}

              {!isStaffMode && (
                <>
                  <div className="flex items-center gap-1">
                    {(
                      [
                        { id: 'ALL', label: 'All Streams' },
                        { id: 'NDIS', label: 'NDIS' },
                        { id: 'HCP', label: 'Home Care (HCP)' },
                        { id: 'SAH', label: 'Support at Home (SaH)' },
                      ] as { id: ClientStreamFilter; label: string }[]
                    ).map(tab => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setClientStreamFilter(tab.id)}
                        className={`px-2.5 py-1 rounded text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          clientStreamFilter === tab.id
                            ? 'bg-white/[0.1] text-[#E6EDF3]'
                            : 'text-[#8B949E] hover:text-[#E6EDF3] hover:bg-white/[0.04]'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  <select
                    value={coordinatorFilter}
                    onChange={e => setCoordinatorFilter(e.target.value)}
                    className="bg-black/40 border border-white/[0.1] text-[#E6EDF3] text-[11px] rounded px-2 py-1 outline-none focus:border-brand-teal cursor-pointer"
                  >
                    <option value="">All Care Coordinators</option>
                    {coordinators.map(cc => (
                      <option key={cc.id} value={String(cc.id)}>
                        Coord: {cc.name}
                      </option>
                    ))}
                    <option value="unassigned">Unassigned Coordinator</option>
                  </select>
                </>
              )}

              {/* Status Filter */}
              <select
                value={statusFilter}
                onChange={e => setStatusFilter(e.target.value as StatusFilter)}
                className="bg-black/40 border border-white/[0.1] text-[#E6EDF3] text-[11px] rounded px-2 py-1 outline-none focus:border-brand-teal cursor-pointer"
              >
                <option value="ALL">Status: Active &amp; Suspended</option>
                <option value="ACTIVE">Status: Active Only</option>
                <option value="SUSPENDED">Status: Suspended Only</option>
              </select>

              <label className="inline-flex items-center gap-1.5 text-[11px] text-[#8B949E] hover:text-[#E6EDF3] cursor-pointer select-none ml-1">
                <input
                  type="checkbox"
                  checked={hideMissingEmails}
                  onChange={e => setHideMissingEmails(e.target.checked)}
                  className="rounded border-white/20 bg-black/40 accent-brand-teal cursor-pointer"
                />
                Hide profiles without email
              </label>

              <label className="inline-flex items-center gap-1.5 text-[11px] text-[#8B949E] hover:text-[#E6EDF3] cursor-pointer select-none ml-2">
                <input
                  type="checkbox"
                  checked={allowMissingEmails}
                  onChange={e => {
                    const checked = e.target.checked;
                    setAllowMissingEmails(checked);
                    if (checked && hideMissingEmails) {
                      setHideMissingEmails(false);
                    }
                    if (!checked) {
                      setSelectedKeys(prev => {
                        const next = new Set(prev);
                        for (const c of candidates) {
                          if (!c.email) next.delete(c.key);
                        }
                        return next;
                      });
                    }
                  }}
                  className="rounded border-white/20 bg-black/40 accent-brand-teal cursor-pointer"
                />
                <span className={allowMissingEmails ? 'text-brand-teal font-medium' : ''}>
                  Allow selecting profiles without email
                </span>
              </label>
            </div>

            {/* Select / Deselect All Visible */}
            <div className="flex items-center gap-2">
              <span className="text-[11px] text-[#8B949E] font-mono tabular-nums">
                {allowMissingEmails
                  ? `Showing ${filteredCandidates.length} (all selectable)`
                  : `Showing ${filteredCandidates.length} (${selectableVisible.length} with email)`}
              </span>
              <button
                type="button"
                disabled={selectableVisible.length === 0}
                onClick={handleToggleSelectAllVisible}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium bg-white/[0.06] hover:bg-white/[0.1] text-[#E6EDF3] border border-white/[0.1] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <UserCheck className="w-3.5 h-3.5 text-brand-teal" />
                {allVisibleSelected ? 'Deselect Visible' : `Select Visible (${selectableVisible.length})`}
              </button>
            </div>
          </div>
        </div>

        {/* Scrollable Candidate Table */}
        <div className="flex-1 overflow-y-auto min-h-[280px]">
          {loadingDirectory ? (
            <div className="p-10 text-center text-xs text-[#8B949E]">
              Loading {isStaffMode ? 'Staff' : 'Clients'} directory...
            </div>
          ) : filteredCandidates.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <Users className="w-6 h-6 text-[#8B949E] mx-auto opacity-60" />
              <div className="text-xs text-[#8B949E]">
                {viewMode === 'SELECTED'
                  ? `No ${isStaffMode ? 'staff' : 'clients'} selected yet. Switch to All ${isStaffMode ? 'Staff' : 'Clients'} to pick records.`
                  : 'No records match your current filters.'}
              </div>
            </div>
          ) : (
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 z-10 bg-[#121214] border-b border-white/[0.08]">
                <tr className="text-[11px] text-[#8B949E]">
                  <th className="w-10 px-4 py-2.5">
                    <input
                      type="checkbox"
                      checked={allVisibleSelected}
                      disabled={selectableVisible.length === 0}
                      onChange={handleToggleSelectAllVisible}
                      className="rounded border-white/20 bg-black/40 accent-brand-teal cursor-pointer disabled:opacity-40"
                      title={
                        allowMissingEmails
                          ? 'Select or deselect all visible records (including profiles without email)'
                          : 'Select or deselect all visible records with an email'
                      }
                    />
                  </th>
                  <th className="px-3 py-2.5 font-medium">Name</th>
                  <th className="px-3 py-2.5 font-medium">Email</th>
                  <th className="px-3 py-2.5 font-medium">{isStaffMode ? 'Role' : 'Stream'}</th>
                  {!isStaffMode && (
                    <th className="px-3 py-2.5 font-medium">Care Coordinator</th>
                  )}
                  <th className="px-4 py-2.5 font-medium text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05] text-xs">
                {filteredCandidates.map(item => {
                  const hasEmail = Boolean(item.email);
                  const canSelect = hasEmail || allowMissingEmails;
                  const isChecked = canSelect && selectedKeys.has(item.key);
                  const initials = `${(item.firstName || '').charAt(0)}${(item.lastName || '').charAt(0)}`.toUpperCase() || '?';

                  return (
                    <tr
                      key={item.key}
                      onClick={() => toggleCandidate(item)}
                      className={`transition-colors ${
                        !canSelect
                          ? 'opacity-50 cursor-not-allowed bg-black/10'
                          : isChecked
                            ? 'bg-brand-teal/[0.08] hover:bg-brand-teal/[0.12] cursor-pointer'
                            : 'hover:bg-white/[0.03] cursor-pointer'
                      }`}
                    >
                      <td className="px-4 py-2.5" onClick={e => e.stopPropagation()}>
                        <button
                          type="button"
                          disabled={!canSelect}
                          onClick={() => toggleCandidate(item)}
                          className={`w-4 h-4 rounded flex items-center justify-center border transition-colors ${
                            !canSelect
                              ? 'border-white/[0.08] bg-black/20 cursor-not-allowed'
                              : isChecked
                                ? 'bg-brand-teal border-brand-teal text-black cursor-pointer'
                                : 'border-white/25 bg-black/40 hover:border-brand-teal cursor-pointer'
                          }`}
                          aria-label={`Select ${item.fullName}`}
                        >
                          {isChecked && <Check className="w-3 h-3 stroke-[3]" />}
                        </button>
                      </td>

                      <td className="px-3 py-2.5">
                        <div className="flex items-center gap-2.5">
                          {item.avatarUrl ? (
                            <img
                              src={getAvatarUrl(item.avatarUrl)}
                              alt={item.fullName}
                              referrerPolicy="no-referrer"
                              className="w-6 h-6 rounded-full border border-white/[0.08] bg-[#18181B] object-cover shrink-0"
                            />
                          ) : (
                            <div className="w-6 h-6 rounded-full bg-white/[0.06] border border-white/[0.1] text-[#E6EDF3] flex items-center justify-center text-[10px] font-semibold shrink-0">
                              {initials}
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="font-medium text-[#E6EDF3] truncate">
                              {item.fullName}
                            </div>
                            <div className="text-[11px] text-[#8B949E] truncate">
                              {item.subtitle}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="px-3 py-2.5">
                        {item.email ? (
                          <div>
                            <div className="font-mono text-[#E6EDF3]">{item.email}</div>
                            {item.emailSourceLabel && item.emailSourceLabel !== 'Client Email' && (
                              <div className="text-[10px] text-[#8B949E]">{item.emailSourceLabel}</div>
                            )}
                          </div>
                        ) : (
                          <span className="text-[#8B949E] italic">{item.missingEmailLabel}</span>
                        )}
                      </td>

                      <td className="px-3 py-2.5">
                        <div className="text-[#E6EDF3]">
                          {item.entityType === 'STAFF' ? (
                            <span>
                              Staff <span aria-hidden="true" className="text-[#8B949E]">·</span>{' '}
                              <span className={item.staffCategory === 'EXTERNAL' ? 'text-amber-300' : 'text-[#8B949E]'}>
                                {item.roleLabel}
                              </span>
                            </span>
                          ) : (
                            <span>
                              Client <span aria-hidden="true" className="text-[#8B949E]">·</span>{' '}
                              <span
                                className={
                                  item.clientStream === 'SAH'
                                    ? 'text-sky-300'
                                    : item.clientStream === 'HCP'
                                      ? 'text-emerald-300'
                                      : 'text-brand-teal'
                                }
                              >
                                {item.fundingLabel}
                              </span>
                            </span>
                          )}
                        </div>
                      </td>

                      {!isStaffMode && (
                        <td className="px-3 py-2.5">
                          {item.careCoordinatorName ? (
                            <span className="text-[#E6EDF3] font-medium whitespace-nowrap">
                              {item.careCoordinatorName}
                            </span>
                          ) : (
                            <span className="text-[#8B949E] italic whitespace-nowrap">
                              Unassigned
                            </span>
                          )}
                        </td>
                      )}

                      <td className="px-4 py-2.5 text-right">
                        <span
                          className={`text-[11px] font-medium ${
                            item.status === 'SUSPENDED' ? 'text-red-400' : 'text-emerald-400'
                          }`}
                        >
                          {item.status === 'SUSPENDED' ? 'Suspended' : 'Active'}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-white/[0.08] bg-[#16181D] flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <span className="text-[#E6EDF3] font-medium font-mono tabular-nums">
              {selectedCandidates.length}{' '}
              {isStaffMode
                ? 'staff'
                : selectedCandidates.length === 1
                  ? 'client'
                  : 'clients'}{' '}
              selected
            </span>
            <span aria-hidden="true" className="text-[#8B949E]">·</span>
            <span className="text-[#8B949E] font-mono tabular-nums">
              {selectedWithEmailCount} with email
              {sharedEmailRowCount > 0 ? ` (${uniqueSelectedEmailCount} unique)` : ''}
            </span>
            {selectedWithoutEmailCount > 0 && (
              <>
                <span aria-hidden="true" className="text-[#8B949E]">·</span>
                <span className="text-brand-teal font-mono tabular-nums">
                  {selectedWithoutEmailCount} without email
                </span>
              </>
            )}
            {sharedEmailRowCount > 0 && (
              <span className="text-[11px] text-emerald-300">
                (all {selectedCandidates.length} records included)
              </span>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            <input
              type="text"
              value={customFilename}
              onChange={e => setCustomFilename(e.target.value)}
              placeholder="listmonk-subscribers.csv"
              className="w-56 bg-black/40 border border-white/[0.1] focus:border-brand-teal rounded-md px-2.5 py-1.5 text-xs font-mono text-[#E6EDF3] outline-none"
              title="Output CSV file name"
            />
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded-md text-xs font-medium text-[#8B949E] hover:text-[#E6EDF3] hover:bg-white/[0.06] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={exportableRowCount === 0}
              onClick={handleDownloadCsv}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-md text-xs font-medium bg-gradient-to-r from-brand-teal to-brand-green hover:opacity-90 text-white shadow-sm transition-opacity whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <Download className="w-3.5 h-3.5" />
              Download CSV ({exportableRowCount})
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
