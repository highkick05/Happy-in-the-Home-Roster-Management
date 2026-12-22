import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { motion } from 'motion/react';
import { Plus, Edit2, Ban, CheckCircle, UsersIcon, UserPlus, Calendar, FileText, Tractor, Sparkles, Zap, Wrench, Activity, Droplet, Apple, Footprints, Smile, Mic, Mail, Copy, Check, Download, X, RefreshCw, Landmark } from 'lucide-react';
import StaffModal from './StaffModal';
import InviteStaffModal from './InviteStaffModal';
import ClientRosterModal from './ClientRosterModal';
import ProviderModal from './ProviderModal';
import ContractorModal from './ContractorModal';
import EmploymentContractModal from './EmploymentContractModal';
import ListmonkExportModal from './ListmonkExportModal';
import { useLocalStorage } from '../../hooks/useLocalStorage';
import { getAvatarUrl } from '../../utils/avatar';
import { buildClientColorMap, getClientColor } from '../../utils/clientColors';


const ServiceIcon = ({ type }: { type: string }) => {
  switch (type) {
    case 'Gardening':
      return (
        <motion.div
          animate={{ x: [0, 5, 0, -5, 0] }}
          transition={{ repeat: Infinity, duration: 2 }}
          className="inline-flex items-center"
        >
          <Tractor className="w-3.5 h-3.5 mr-1 text-green-400" />
        </motion.div>
      );
    case 'Cleaning':
      return (
        <motion.div
          animate={{ rotate: [0, -10, 10, -10, 0] }}
          transition={{ repeat: Infinity, duration: 1.5 }}
          className="inline-flex items-center"
        >
          <Sparkles className="w-3.5 h-3.5 mr-1 text-blue-400" />
        </motion.div>
      );
    case 'Electrical':
      return (
        <motion.div
          animate={{ scale: [1, 1.2, 1] }}
          transition={{ repeat: Infinity, duration: 1 }}
          className="inline-flex items-center"
        >
          <Zap className="w-3.5 h-3.5 mr-1 text-yellow-400" />
        </motion.div>
      );
    case 'Home Maintenance':
      return (
        <motion.div
          animate={{ rotate: [0, 45, 0] }}
          transition={{ repeat: Infinity, duration: 1.5 }}
          className="inline-flex items-center"
        >
          <Wrench className="w-3.5 h-3.5 mr-1 text-orange-400" />
        </motion.div>
      );
    case 'Physiotherapy':
    case 'Occupational Therapy':
      return (
        <motion.div
          animate={{ y: [0, -3, 0] }}
          transition={{ repeat: Infinity, duration: 1.5 }}
          className="inline-flex items-center"
        >
          <Activity className="w-3.5 h-3.5 mr-1 text-purple-400" />
        </motion.div>
      );
    case 'Plumbing':
      return (
        <motion.div
          animate={{ y: [0, 3, 0] }}
          transition={{ repeat: Infinity, duration: 1.5 }}
          className="inline-flex items-center"
        >
          <Droplet className="w-3.5 h-3.5 mr-1 text-blue-500" />
        </motion.div>
      );
    case 'Dietitian':
      return (
        <motion.div
          animate={{ rotate: [0, 10, -10, 0] }}
          transition={{ repeat: Infinity, duration: 2 }}
          className="inline-flex items-center"
        >
          <Apple className="w-3.5 h-3.5 mr-1 text-red-400" />
        </motion.div>
      );
    case 'Podiatry':
      return (
        <motion.div
          animate={{ y: [0, -2, 0] }}
          transition={{ repeat: Infinity, duration: 1 }}
          className="inline-flex items-center"
        >
          <Footprints className="w-3.5 h-3.5 mr-1 text-zinc-300" />
        </motion.div>
      );
    case 'Remedial Massage':
      return (
        <motion.div
          animate={{ scale: [1, 1.1, 1] }}
          transition={{ repeat: Infinity, duration: 2 }}
          className="inline-flex items-center"
        >
          <Smile className="w-3.5 h-3.5 mr-1 text-pink-400" />
        </motion.div>
      );
    case 'Speech Pathology':
      return (
        <motion.div
          animate={{ scale: [1, 1.1, 1] }}
          transition={{ repeat: Infinity, duration: 1.5 }}
          className="inline-flex items-center"
        >
          <Mic className="w-3.5 h-3.5 mr-1 text-sky-400" />
        </motion.div>
      );
    default:
      return null;
  }
};

const formatJoinedDate = (dateVal?: any): string | null => {
  if (!dateVal) return null;
  const str = String(dateVal).trim();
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
  if (isNaN(d.getTime())) return null;
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  return `${day}/${month}/${year}`;
};

export default function StaffClientsView({ type = 'STAFF' }: { type?: 'STAFF' | 'CLIENTS' | 'PROVIDERS' | 'CONTRACTORS' }) {
  const { token, user } = useAuth();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<'STAFF' | 'CLIENTS' | 'PROVIDERS' | 'CONTRACTORS'>(type);

  useEffect(() => {
    setActiveTab(type);
  }, [type]);

  const [loading, setLoading] = useState(true);
  const [staff, setStaff] = useState<any[]>([]);
  const [positions, setPositions] = useState<any[]>([]);
  const [updatingPositionStaffId, setUpdatingPositionStaffId] = useState<number | null>(null);
  const [clients, setClients] = useState<any[]>([]);
  const [providers, setProviders] = useState<any[]>([]);
  const [contractors, setContractors] = useState<any[]>([]);
  const [clientTab, setClientTab] = useLocalStorage<'NDIS' | 'HOME_CARE' | 'SUSPENDED'>('directory_client_tab', 'NDIS');
  const [staffTab, setStaffTab] = useLocalStorage<'STAFF' | 'EXTERNAL' | 'ADMIN' | 'SUSPENDED'>('directory_staff_tab', 'STAFF');

  const [isStaffModalOpen, setIsStaffModalOpen] = useState(false);
  const [isInviteStaffModalOpen, setIsInviteStaffModalOpen] = useState(false);
  const [selectedStaff, setSelectedStaff] = useState<any>(null);

  const [isContractModalOpen, setIsContractModalOpen] = useState(false);
  const [contractStaffMember, setContractStaffMember] = useState<any>(null);

  const [isRosterModalOpen, setIsRosterModalOpen] = useState(false);
  const [selectedRosterClient, setSelectedRosterClient] = useState<any>(null);

  const [isProviderModalOpen, setIsProviderModalOpen] = useState(false);
  const [selectedProvider, setSelectedProvider] = useState<any>(null);
  const [isContractorModalOpen, setIsContractorModalOpen] = useState(false);
  const [selectedContractor, setSelectedContractor] = useState<any>(null);
  const [payCategories, setPayCategories] = useState<any[]>([]);
  const [updatingPayCategoryStaffId, setUpdatingPayCategoryStaffId] = useState<number | null>(null);
  const [updatingCoordinatorClientId, setUpdatingCoordinatorClientId] = useState<number | null>(null);
  const [coordinatorFilter, setCoordinatorFilter] = useState<string>('');
  const [clientBudgetHealthMap, setClientBudgetHealthMap] = useState<Record<number, any>>({});
  const [budgetHealthLoaded, setBudgetHealthLoaded] = useState<boolean>(false);
  const [copiedFieldKey, setCopiedFieldKey] = useState<string | null>(null);
  const [isListmonkModalOpen, setIsListmonkModalOpen] = useState(false);
  const [exportNotice, setExportNotice] = useState<{ type: 'success' | 'warning'; message: string } | null>(null);
  const [isSyncingSuppliersXero, setIsSyncingSuppliersXero] = useState(false);
  const [togglingAutoRemittanceId, setTogglingAutoRemittanceId] = useState<number | null>(null);
  const exportNoticeTimerRef = React.useRef<number | null>(null);
  const hasInitializedCoordinatorDefaultRef = React.useRef(false);

  useEffect(() => {
    setExportNotice(null);
  }, [activeTab]);

  useEffect(() => {
    return () => {
      if (exportNoticeTimerRef.current) {
        window.clearTimeout(exportNoticeTimerRef.current);
      }
    };
  }, []);

  const handleCopyField = (e: React.MouseEvent, key: string, value: string) => {
    e.stopPropagation();
    const cleaned = (value || '').trim();
    if (!cleaned || cleaned === 'N/A') return;
    navigator.clipboard.writeText(cleaned).catch(() => {});
    setCopiedFieldKey(key);
    setTimeout(() => {
      setCopiedFieldKey(prev => (prev === key ? null : prev));
    }, 1500);
  };

  const isStaffCareCoordinator = (s: any): boolean => {
    if (!s || s.status === 'SUSPENDED') return false;
    if (s.primary_position === 'Care Coordinator') return true;
    if (!s.additional_positions) return false;
    try {
      const parsed = Array.isArray(s.additional_positions)
        ? s.additional_positions
        : JSON.parse(s.additional_positions);
      return Array.isArray(parsed) && parsed.includes('Care Coordinator');
    } catch {
      return false;
    }
  };

  const findMatchingCareCoordinator = (coordinators: any[], currentUser: any) => {
    if (!currentUser || !Array.isArray(coordinators) || coordinators.length === 0) return null;
    if (currentUser.id != null) {
      const byId = coordinators.find(cc => Number(cc.id) === Number(currentUser.id));
      if (byId) return byId;
    }
    const userEmail = String(currentUser.email || '').trim().toLowerCase();
    if (userEmail) {
      const byEmail = coordinators.find(cc => String(cc.email || '').trim().toLowerCase() === userEmail);
      if (byEmail) return byEmail;
    }
    const userFullName = `${currentUser.firstName || currentUser.first_name || ''} ${currentUser.lastName || currentUser.last_name || ''}`
      .trim()
      .toLowerCase()
      .replace(/\s+/g, ' ');
    if (userFullName) {
      const byName = coordinators.find(
        cc =>
          `${cc.first_name || cc.firstName || ''} ${cc.last_name || cc.lastName || ''}`
            .trim()
            .toLowerCase()
            .replace(/\s+/g, ' ') === userFullName
      );
      if (byName) return byName;
    }
    return null;
  };

  useEffect(() => {
    if (type === 'CLIENTS') {
      hasInitializedCoordinatorDefaultRef.current = false;
      if (staff.length > 0 && user) {
        const matchedCoord = findMatchingCareCoordinator(staff.filter(isStaffCareCoordinator), user);
        if (matchedCoord) {
          setCoordinatorFilter(String(matchedCoord.id));
          hasInitializedCoordinatorDefaultRef.current = true;
        }
      }
    }
  }, [type]);

  const fetchPositions = async () => {
    try {
      const res = await fetch('/api/positions', {
        headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}) }
      });
      if (res.ok) {
        const data = await res.json();
        setPositions(Array.isArray(data) ? data : []);
      }
    } catch (err) {
      console.error('Error fetching positions:', err);
    }
  };

  const fetchPayCategories = async () => {
    try {
      const res = await fetch('/api/pay-categories', {
        headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}) }
      });
      if (res.ok) {
        const data = await res.json();
        setPayCategories(Array.isArray(data) ? data : []);
      }
    } catch (err) {
      console.error('Error fetching pay categories:', err);
    }
  };

  useEffect(() => {
    fetchData();
    if (activeTab === 'STAFF') {
      fetchPositions();
      fetchPayCategories();
    }
  }, [activeTab]);

  const handleUpdateStaffPayCategory = async (staffId: number, newCatId: string) => {
    setUpdatingPayCategoryStaffId(staffId);
    const numId = newCatId ? Number(newCatId) : null;
    const matchedCat = payCategories.find(c => c.id === numId);

    // Instant local optimistic update
    setStaff(prev => prev.map(s => {
      if (s.id === staffId) {
        return {
          ...s,
          pay_category_id: numId,
          pay_category_name: matchedCat ? matchedCat.name : ''
        };
      }
      return s;
    }));

    try {
      const authToken = token || localStorage.getItem('token') || '';
      const res = await fetch(`/api/staff/${staffId}/pay-category`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {})
        },
        body: JSON.stringify({ payCategoryId: numId })
      });
      if (!res.ok) {
        fetchData();
      }
    } catch (err) {
      console.error('Failed to update staff pay category:', err);
      fetchData();
    } finally {
      setUpdatingPayCategoryStaffId(null);
    }
  };

  const handleUpdateClientCoordinator = async (clientId: number, newCoordId: string) => {
    setUpdatingCoordinatorClientId(clientId);
    const numId = newCoordId ? Number(newCoordId) : null;
    const matchedCoord = staff.find(s => s.id === numId);
    const coordName = matchedCoord
      ? `${matchedCoord.first_name || ''} ${matchedCoord.last_name || ''}`.trim()
      : '';

    setClients(prev =>
      prev.map(c => {
        if (c.id === clientId) {
          return {
            ...c,
            care_coordinator_id: numId,
            care_coordinator_name: coordName,
          };
        }
        return c;
      })
    );

    try {
      const authToken = token || localStorage.getItem('token') || '';
      const res = await fetch(`/api/clients/${clientId}/care-coordinator`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        },
        body: JSON.stringify({ careCoordinatorId: numId }),
      });
      if (!res.ok) {
        fetchData();
      }
    } catch (err) {
      console.error('Failed to update client care coordinator:', err);
      fetchData();
    } finally {
      setUpdatingCoordinatorClientId(null);
    }
  };

  const fetchSeqRef = React.useRef(0);

  const fetchData = async () => {
    const seq = ++fetchSeqRef.current;
    setLoading(true);
    try {
      const endpoint = (activeTab === "STAFF" ? "/api/staff" : activeTab === "CLIENTS" ? "/api/clients" : activeTab === "CONTRACTORS" ? "/api/suppliers" : "/api/providers") + "?t=" + Date.now();
      const requests: Promise<Response>[] = [
        fetch(endpoint, { headers: { Authorization: `Bearer ${token}` } }),
      ];
      if (activeTab === 'CLIENTS') {
        requests.push(
          fetch('/api/staff?t=' + Date.now(), { headers: { Authorization: `Bearer ${token}` } })
        );

        // Fetch Budget Health in parallel without blocking the Clients table from rendering immediately
        fetch('/api/clients-budget-health?t=' + Date.now(), {
          headers: { Authorization: `Bearer ${token}` },
        })
          .then(async (bhRes) => {
            if (seq !== fetchSeqRef.current) return;
            if (bhRes.ok) {
              const bhData = await bhRes.json();
              if (seq === fetchSeqRef.current && bhData && typeof bhData === 'object') {
                setClientBudgetHealthMap(bhData);
              }
            }
            if (seq === fetchSeqRef.current) setBudgetHealthLoaded(true);
          })
          .catch(() => {
            if (seq === fetchSeqRef.current) setBudgetHealthLoaded(true);
          });
      }

      const [res, staffRes] = await Promise.all(requests);
      if (seq !== fetchSeqRef.current) return;

      if (res.ok) {
        const data = await res.json();
        if (seq !== fetchSeqRef.current) return;
        if (activeTab === 'STAFF') setStaff(data);
        else if (activeTab === 'CLIENTS') setClients(data);
        else if (activeTab === 'CONTRACTORS') setContractors(data);
        else setProviders(data);
      }
      if (staffRes && staffRes.ok) {
        const staffData = await staffRes.json();
        if (seq === fetchSeqRef.current && Array.isArray(staffData)) {
          setStaff(staffData);
          if (!hasInitializedCoordinatorDefaultRef.current && user) {
            const matchedCoord = findMatchingCareCoordinator(
              staffData.filter(isStaffCareCoordinator),
              user
            );
            if (matchedCoord) {
              setCoordinatorFilter(String(matchedCoord.id));
            }
            hasInitializedCoordinatorDefaultRef.current = true;
          }
        }
      }
    } catch (e) {
      console.error(e);
    } finally {
      if (seq === fetchSeqRef.current) {
        setLoading(false);
      }
    }
  };

  const handleToggleStatus = async (id: number, currentStatus: string) => {
    const newStatus = currentStatus === 'SUSPENDED' ? 'ACTIVE' : 'SUSPENDED';
    
    try {
      const endpoint = activeTab === 'STAFF' ? `/api/staff/${id}/status` : activeTab === 'CLIENTS' ? `/api/clients/${id}/status` : activeTab === 'CONTRACTORS' ? `/api/suppliers/${id}/status` : `/api/providers/${id}/status`;
      const res = await fetch(endpoint, {
        method: 'PUT',
        headers: { 
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}` 
        },
        body: JSON.stringify({ status: newStatus })
      });
      if (res.ok) {
        fetchData();
      }
    } catch (e) {
      console.error(e);
    }
  };

  const showTimedNotice = (type: 'success' | 'warning', message: string) => {
    setExportNotice({ type, message });
    if (exportNoticeTimerRef.current) {
      window.clearTimeout(exportNoticeTimerRef.current);
    }
    exportNoticeTimerRef.current = window.setTimeout(() => {
      setExportNotice(null);
    }, 6000);
  };

  const handleSyncSuppliersFromXero = async () => {
    setIsSyncingSuppliersXero(true);
    try {
      const res = await fetch('/api/xero/suppliers/sync', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showTimedNotice('warning', data.error || 'Could not sync suppliers from Xero.');
        return;
      }
      showTimedNotice(
        'success',
        `Xero supplier sync complete: ${data.created || 0} imported, ${data.updated || 0} updated (Auto-Send Remittance defaults to OFF until email is verified).`
      );
      await fetchData();
    } catch (err) {
      console.error(err);
      showTimedNotice('warning', 'Network error while syncing suppliers from Xero.');
    } finally {
      setIsSyncingSuppliersXero(false);
    }
  };

  const handleToggleAutoRemittance = async (e: React.MouseEvent, supplier: any) => {
    e.stopPropagation();
    const nextValue = !Boolean(Number(supplier.auto_send_remittance));
    if (nextValue && !String(supplier.email || '').trim()) {
      showTimedNotice('warning', `Add a verified email address for ${supplier.company_name} before turning on Auto-Send Remittance.`);
      return;
    }
    setTogglingAutoRemittanceId(supplier.id);
    setContractors(prev =>
      prev.map(item => (item.id === supplier.id ? { ...item, auto_send_remittance: nextValue ? 1 : 0 } : item))
    );
    try {
      const res = await fetch(`/api/suppliers/${supplier.id}/auto-remittance`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ autoSendRemittance: nextValue })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setContractors(prev =>
          prev.map(item => (item.id === supplier.id ? { ...item, auto_send_remittance: nextValue ? 0 : 1 } : item))
        );
        showTimedNotice('warning', data.error || 'Failed to update auto-remittance setting.');
        return;
      }
      showTimedNotice(
        'success',
        nextValue
          ? `Auto-Send Remittance enabled for ${supplier.company_name} (${supplier.email}).`
          : `Auto-Send Remittance paused for ${supplier.company_name}. You can still send remittances manually.`
      );
    } catch (err) {
      console.error(err);
      setContractors(prev =>
        prev.map(item => (item.id === supplier.id ? { ...item, auto_send_remittance: nextValue ? 0 : 1 } : item))
      );
      showTimedNotice('warning', 'Network error updating auto-remittance setting.');
    } finally {
      setTogglingAutoRemittanceId(null);
    }
  };

  const handleAddNew = async () => {
    if (activeTab === 'STAFF') {
      setSelectedStaff(null);
      setIsStaffModalOpen(true);
    } else if (activeTab === 'CLIENTS') {
      navigate(clientTab === 'HOME_CARE' ? '/clients/new?funding=HOME_CARE' : '/clients/new', { replace: true });
    } else if (activeTab === 'CONTRACTORS') {
      setSelectedContractor(null);
      setIsContractorModalOpen(true);
    } else {
      setSelectedProvider(null);
      setIsProviderModalOpen(true);
    }
  };

  const handleEditStaff = (s: any) => {
    navigate(`/staff/${s.id}`, { replace: true });
  };

  const handleEditClient = (c: any) => {
    navigate(`/clients/${c.id}/edit`, { replace: true });
  };

  const handleRosterBuilder = (c: any) => {
    setSelectedRosterClient(c);
    setIsRosterModalOpen(true);
  };

  const handleEditProvider = (p: any) => {
    setSelectedProvider(p);
    setIsProviderModalOpen(true);
  };


  const handleEditContractor = (c: any) => {
    setSelectedContractor(c);
    setIsContractorModalOpen(true);
  };

  if (user?.role !== 'ADMIN') {
    return <div className="p-4 text-zinc-400">You do not have permission to view this page.</div>;
  }

  const isHomeCare = (c: any) => c.funding_type === 'HCP' || c.funding_type === 'Home Care' || c.funding_type === 'HOME_CARE';
  
  const sortClients = (a: any, b: any) => {
    const nameA = `${a.last_name || ''} ${a.first_name || ''}`.trim().toLowerCase();
    const nameB = `${b.last_name || ''} ${b.first_name || ''}`.trim().toLowerCase();
    return nameA.localeCompare(nameB);
  };

  const careCoordinators = [...staff]
    .filter(isStaffCareCoordinator)
    .sort(sortClients);

  const matchesCoordinatorFilter = (c: any) => {
    if (!coordinatorFilter) return true;
    if (coordinatorFilter === 'unassigned') return !c.care_coordinator_id;
    return String(c.care_coordinator_id || '') === String(coordinatorFilter);
  };

  const clientColorMap = buildClientColorMap(clients);
  const filteredClientsPool = clients.filter(matchesCoordinatorFilter);
  const activeClients = filteredClientsPool.filter(c => c.status !== 'SUSPENDED');
  const suspendedClients = filteredClientsPool.filter(c => c.status === 'SUSPENDED').sort(sortClients);
  const ndisClients = activeClients.filter(c => !isHomeCare(c)).sort(sortClients);
  const homeCareClients = activeClients.filter(c => isHomeCare(c)).sort(sortClients);
  const displayClients = clientTab === 'NDIS' 
    ? ndisClients 
    : clientTab === 'HOME_CARE' 
      ? homeCareClients 
      : suspendedClients;

  const sortedStaff = [...staff].sort(sortClients);
  const staffRoleStaff = sortedStaff.filter(s => s.role === 'STAFF' && !Boolean(s.is_external) && s.status !== 'SUSPENDED');
  const staffRoleExternal = sortedStaff.filter(s => Boolean(s.is_external) && s.status !== 'SUSPENDED');
  const staffRoleAdmin = sortedStaff.filter(s => s.role === 'ADMIN' && !Boolean(s.is_external) && s.status !== 'SUSPENDED');
  const staffRoleSuspended = sortedStaff.filter(s => s.status === 'SUSPENDED');
  const displayStaff = staffTab === 'STAFF' 
    ? staffRoleStaff 
    : staffTab === 'EXTERNAL'
      ? staffRoleExternal
      : staffTab === 'ADMIN' 
        ? staffRoleAdmin 
        : staffRoleSuspended;

  const sortedProviders = [...providers].sort((a: any, b: any) => {
    const nameA = a.company_name?.toLowerCase() || '';
    const nameB = b.company_name?.toLowerCase() || '';
    return nameA.localeCompare(nameB);
  });

  const showExportFeedback = (type: 'success' | 'warning', message: string) => {
    setExportNotice({ type, message });
    if (exportNoticeTimerRef.current) {
      window.clearTimeout(exportNoticeTimerRef.current);
    }
    exportNoticeTimerRef.current = window.setTimeout(() => {
      setExportNotice(null);
    }, 5500);
  };

  return (
    <div className="h-full flex flex-col">
      <div className="flex-1 bg-brand-navy border border-border-subtle rounded-xl flex flex-col shadow-sm overflow-hidden">
        <div className="flex justify-between items-center border-b border-border-subtle bg-brand-bg/30 pr-4">
          {activeTab === 'CLIENTS' ? (
            <div className="flex">
              <button
                onClick={() => setClientTab('NDIS')}
                className={`flex items-center px-4 py-2 text-xs font-medium transition-colors border-b-2 mb-[-1px] ${clientTab === 'NDIS' ? 'border-brand-teal text-[#E6EDF3] bg-brand-navy' : 'border-transparent text-[#8B949E] hover:text-[#E6EDF3] hover:bg-brand-navy/50'}`}
              >
                NDIS <span className={`ml-2 px-1.5 py-0.5 rounded text-[10px] ${clientTab === 'NDIS' ? 'bg-brand-teal/10 text-brand-teal' : 'bg-brand-navy border border-border-subtle text-[#8B949E]'}`}>{ndisClients.length}</span>
              </button>
              <button
                onClick={() => setClientTab('HOME_CARE')}
                className={`flex items-center px-4 py-2 text-xs font-medium transition-colors border-b-2 mb-[-1px] ${clientTab === 'HOME_CARE' ? 'border-brand-green text-[#E6EDF3] bg-brand-navy' : 'border-transparent text-[#8B949E] hover:text-[#E6EDF3] hover:bg-brand-navy/50'}`}
              >
                Home Care <span className={`ml-2 px-1.5 py-0.5 rounded text-[10px] ${clientTab === 'HOME_CARE' ? 'bg-brand-green/10 text-brand-green' : 'bg-brand-navy border border-border-subtle text-[#8B949E]'}`}>{homeCareClients.length}</span>
              </button>
              <button
                onClick={() => setClientTab('SUSPENDED')}
                className={`flex items-center px-4 py-2 text-xs font-medium transition-colors border-b-2 mb-[-1px] ${clientTab === 'SUSPENDED' ? 'border-red-500 text-[#E6EDF3] bg-brand-navy' : 'border-transparent text-[#8B949E] hover:text-[#E6EDF3] hover:bg-brand-navy/50'}`}
              >
                Suspended <span className={`ml-2 px-1.5 py-0.5 rounded text-[10px] ${clientTab === 'SUSPENDED' ? 'bg-red-500/10 text-red-400 border border-red-500/20' : 'bg-brand-navy border border-border-subtle text-[#8B949E]'}`}>{suspendedClients.length}</span>
              </button>
            </div>
          ) : activeTab === 'STAFF' ? (
            <div className="flex">
              <button
                onClick={() => setStaffTab('STAFF')}
                className={`flex items-center px-4 py-2 text-xs font-medium transition-colors border-b-2 mb-[-1px] ${staffTab === 'STAFF' ? 'border-brand-teal text-[#E6EDF3] bg-brand-navy' : 'border-transparent text-[#8B949E] hover:text-[#E6EDF3] hover:bg-brand-navy/50'}`}
              >
                Staff <span className={`ml-2 px-1.5 py-0.5 rounded text-[10px] ${staffTab === 'STAFF' ? 'bg-brand-teal/10 text-brand-teal' : 'bg-brand-navy border border-border-subtle text-[#8B949E]'}`}>{staffRoleStaff.length}</span>
              </button>
              <button
                onClick={() => setStaffTab('EXTERNAL')}
                className={`flex items-center px-4 py-2 text-xs font-medium transition-colors border-b-2 mb-[-1px] ${staffTab === 'EXTERNAL' ? 'border-amber-500 text-[#E6EDF3] bg-brand-navy' : 'border-transparent text-[#8B949E] hover:text-[#E6EDF3] hover:bg-brand-navy/50'}`}
              >
                External <span className={`ml-2 px-1.5 py-0.5 rounded text-[10px] ${staffTab === 'EXTERNAL' ? 'bg-amber-500/10 text-amber-400 border border-amber-500/20' : 'bg-brand-navy border border-border-subtle text-[#8B949E]'}`}>{staffRoleExternal.length}</span>
              </button>
              <button
                onClick={() => setStaffTab('ADMIN')}
                className={`flex items-center px-4 py-2 text-xs font-medium transition-colors border-b-2 mb-[-1px] ${staffTab === 'ADMIN' ? 'border-brand-green text-[#E6EDF3] bg-brand-navy' : 'border-transparent text-[#8B949E] hover:text-[#E6EDF3] hover:bg-brand-navy/50'}`}
              >
                Admins <span className={`ml-2 px-1.5 py-0.5 rounded text-[10px] ${staffTab === 'ADMIN' ? 'bg-brand-green/10 text-brand-green' : 'bg-brand-navy border border-border-subtle text-[#8B949E]'}`}>{staffRoleAdmin.length}</span>
              </button>
              <button
                onClick={() => setStaffTab('SUSPENDED')}
                className={`flex items-center px-4 py-2 text-xs font-medium transition-colors border-b-2 mb-[-1px] ${staffTab === 'SUSPENDED' ? 'border-red-500 text-[#E6EDF3] bg-brand-navy' : 'border-transparent text-[#8B949E] hover:text-[#E6EDF3] hover:bg-brand-navy/50'}`}
              >
                Suspended <span className={`ml-2 px-1.5 py-0.5 rounded text-[10px] ${staffTab === 'SUSPENDED' ? 'bg-red-500/10 text-red-400 border border-red-500/20' : 'bg-brand-navy border border-border-subtle text-[#8B949E]'}`}>{staffRoleSuspended.length}</span>
              </button>
            </div>
          ) : (
            <div className="px-4 py-2 text-xs font-medium text-[#E6EDF3] flex items-center">
              {activeTab === 'CONTRACTORS' ? 'Suppliers' : 'Providers'} <span className="ml-2 px-1.5 py-0.5 rounded text-[10px] bg-brand-navy border border-border-subtle text-[#8B949E]">{activeTab === 'CONTRACTORS' ? contractors.length : sortedProviders.length}</span>
            </div>
          )}
          <div className="flex items-center gap-2 shrink-0">
            {activeTab === 'CLIENTS' && (
              <div className="flex items-center gap-1.5">
                <select
                  value={coordinatorFilter}
                  onChange={(e) => setCoordinatorFilter(e.target.value)}
                  className="bg-[#121214] border border-white/[0.1] hover:border-brand-teal/50 focus:border-brand-teal text-[#E6EDF3] text-xs rounded-md px-2.5 py-1.5 outline-none transition-colors cursor-pointer"
                  title="Filter Clients by Care Coordinator Portfolio"
                >
                  <option value="">All Care Coordinators ({clients.filter(c => c.status !== 'SUSPENDED').length})</option>
                  {(() => {
                    const myCoordinator = findMatchingCareCoordinator(careCoordinators, user);
                    return careCoordinators.map(cc => {
                      const count = clients.filter(c => c.status !== 'SUSPENDED' && Number(c.care_coordinator_id) === Number(cc.id)).length;
                      const isMe = Boolean(myCoordinator && Number(cc.id) === Number(myCoordinator.id));
                      return (
                        <option key={cc.id} value={String(cc.id)}>
                          {isMe ? `My Clients — ${cc.first_name} ${cc.last_name} (${count})` : `Coordinator: ${cc.first_name} ${cc.last_name} (${count})`}
                        </option>
                      );
                    });
                  })()}
                  <option value="unassigned">
                    Unassigned Coordinator ({clients.filter(c => c.status !== 'SUSPENDED' && !c.care_coordinator_id).length})
                  </option>
                </select>
              </div>
            )}
            {(activeTab === 'STAFF' || activeTab === 'CLIENTS') && (
              <button
                type="button"
                onClick={() => setIsListmonkModalOpen(true)}
                disabled={loading}
                className="flex items-center px-3 py-1.5 bg-[#121214] hover:bg-white/[0.06] text-[#E6EDF3] border border-white/[0.12] hover:border-brand-teal/50 text-xs font-medium rounded-md transition-colors shadow-sm whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                title={
                  activeTab === 'CLIENTS'
                    ? 'Choose clients to export as a CSV'
                    : 'Choose staff to export as a CSV'
                }
              >
                <Download className="w-3.5 h-3.5 mr-1.5 text-brand-teal" />
                Export CSV
              </button>
            )}
            {activeTab === 'CONTRACTORS' && (
              <button
                type="button"
                onClick={handleSyncSuppliersFromXero}
                disabled={isSyncingSuppliersXero || loading}
                className="flex items-center px-3 py-1.5 bg-[#121214] hover:bg-white/[0.06] text-[#E6EDF3] border border-white/[0.12] hover:border-brand-teal/50 text-xs font-medium rounded-md transition-colors shadow-sm whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                title="Import or refresh suppliers and bank details from Xero"
              >
                <RefreshCw className={`w-3.5 h-3.5 mr-1.5 text-brand-teal ${isSyncingSuppliersXero ? 'animate-spin' : ''}`} />
                {isSyncingSuppliersXero ? 'Syncing Xero...' : 'Sync from Xero'}
              </button>
            )}
            <button 
              onClick={handleAddNew}
              className="flex items-center px-3 py-1.5 bg-gradient-to-r from-brand-teal to-brand-green hover:opacity-90 text-white text-xs font-medium rounded-md transition-all shadow-sm shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4 mr-1.5" />
              Add {activeTab === 'STAFF' ? 'Staff' : activeTab === 'CLIENTS' ? 'Client' : activeTab === 'CONTRACTORS' ? 'Supplier' : 'Provider'}
            </button>
            {activeTab === 'STAFF' && (
              <button 
                onClick={() => setIsInviteStaffModalOpen(true)}
                className="flex items-center px-3 py-1.5 bg-sky-500/10 hover:bg-sky-500/20 text-sky-400 hover:text-sky-300 border border-sky-500/30 text-xs font-medium rounded-md transition-all shadow-sm shrink-0 cursor-pointer"
                title="Send an email invitation link for a staff member to create their account"
              >
                <Mail className="w-3.5 h-3.5 mr-1.5" />
                Invite New Staff
              </button>
            )}
          </div>
        </div>

        {exportNotice && (
          <div
            className={`px-4 py-2 border-b text-xs flex items-center justify-between gap-3 ${
              exportNotice.type === 'success'
                ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-300'
                : 'bg-amber-500/10 border-amber-500/25 text-amber-300'
            }`}
          >
            <span>{exportNotice.message}</span>
            <button
              type="button"
              onClick={() => setExportNotice(null)}
              className="p-0.5 rounded hover:bg-white/[0.08] text-current transition-colors cursor-pointer"
              aria-label="Dismiss export notice"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        <div className="flex-1 overflow-x-auto">
          {loading ? (
          <div className="p-8 text-center text-[#8B949E]">Loading directory...</div>
        ) : (
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-brand-bg border-b border-border-subtle text-[10px] uppercase tracking-wider text-[#8B949E]">
                {activeTab === 'STAFF' ? (
                  <>
                    <th className="px-4 py-2 font-semibold">Name</th>
                    <th className="px-4 py-2 font-semibold">Contact Info</th>
                    <th className="px-4 py-2 font-semibold">Role</th>
                    <th className="px-4 py-2 font-semibold">Xero Payroll &amp; Pay Category</th>
                    <th className="px-4 py-2 font-semibold text-right">Actions</th>
                  </>
                ) : (
                  <>
                    <th className="px-4 py-2 font-semibold">{activeTab === 'PROVIDERS' || activeTab === 'CONTRACTORS' ? 'Company Name' : 'Name'}</th>
                    {activeTab === 'CLIENTS' && <th className="px-4 py-2 font-semibold">Contact Info</th>}
                    {(activeTab === 'PROVIDERS' || activeTab === 'CONTRACTORS') && <th className="px-4 py-2 font-semibold">Type</th>}
                    
                    {activeTab === 'CLIENTS' && clientTab === 'HOME_CARE' ? (
                      <>
                        <th className="px-4 py-2 font-semibold">Funding Model</th>
                        <th className="px-4 py-2 font-semibold">Level</th>
                        <th className="px-4 py-2 font-semibold">Billing / Contribution Tier</th>
                        <th className="px-4 py-2 font-semibold">Provider</th>
                      </>
                    ) : (
                      activeTab === 'CLIENTS' && (
                        <>
                          <th className="px-4 py-2 font-semibold">Provider</th>
                          <th className="px-4 py-2 font-semibold">Funding</th>
                        </>
                      )
                    )}
                    {activeTab === 'CLIENTS' && <th className="px-4 py-2 font-semibold">Care Coordinator</th>}
                    {activeTab !== 'CLIENTS' && <th className="px-4 py-2 font-semibold">Contact Info</th>}
                    {activeTab === 'CONTRACTORS' && <th className="px-4 py-2 font-semibold">Bank &amp; Xero</th>}
                    {activeTab === 'CONTRACTORS' && <th className="px-4 py-2 font-semibold">Auto-Send Remittance</th>}
                    {activeTab === 'CLIENTS' && <th className="px-4 py-2 font-semibold">Budget Health</th>}
                    <th className="px-4 py-2 font-semibold text-right">Actions</th>
                  </>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle text-xs">
              {activeTab === 'STAFF' && displayStaff.map(s => {
                const initials = `${(s.first_name || '').charAt(0)}${(s.last_name || '').charAt(0)}`.toUpperCase();
                return (
                  <tr key={s.id} onClick={() => handleEditStaff(s)} className={`hover:bg-brand-bg/50 transition-colors cursor-pointer`}>
                    <td className="px-4 py-2">
                      <div className="flex items-center gap-3">
                        {s.avatar_url ? (
                          <img src={getAvatarUrl(s.avatar_url)} alt={`${s.first_name}`} className="w-7 h-7 rounded-full border border-white/[0.08] bg-[#151515] shrink-0 object-cover" />
                        ) : (
                          <div className="w-7 h-7 rounded-full bg-brand-teal/10 border border-brand-teal/20 text-brand-teal flex items-center justify-center text-[11px] font-semibold shrink-0">
                            {initials || '?'}
                          </div>
                        )}
                        <div>
                          <div className="font-medium text-[#E6EDF3] flex items-center">
                            {s.first_name} {s.last_name}
                            {s.status === 'SUSPENDED' && (
                              <span className="ml-2 px-1.5 py-0.2 rounded text-[9px] font-semibold tracking-wider bg-red-500/10 border border-red-500/20 text-red-400 uppercase">
                                SUSPENDED
                              </span>
                            )}
                          </div>
                          <div className="text-[#8B949E] text-xs mt-0.5">
                            {(() => {
                              const dobStr = formatJoinedDate(s.dob);
                              if (!dobStr) {
                                return <span className="text-[#8B949E]/70">DOB: —</span>;
                              }
                              const dobKey = `staff:${s.id}:dob`;
                              const isDobCopied = copiedFieldKey === dobKey;
                              return (
                                <button
                                  type="button"
                                  onClick={(e) => handleCopyField(e, dobKey, dobStr)}
                                  title={isDobCopied ? 'Copied!' : `Copy DOB ${dobStr}`}
                                  className="inline-flex items-center gap-1.5 text-[#8B949E] hover:text-brand-teal transition-colors cursor-pointer group"
                                >
                                  <span>
                                    DOB: <span className="text-[#C9D1D9] group-hover:text-brand-teal transition-colors">{dobStr}</span>
                                  </span>
                                  {isDobCopied ? (
                                    <Check className="w-3 h-3 text-emerald-400 shrink-0" />
                                  ) : (
                                    <Copy className="w-3 h-3 opacity-70 group-hover:opacity-100 shrink-0" />
                                  )}
                                </button>
                              );
                            })()}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-2 max-w-[320px]">
                      {(() => {
                        const isExternalPlaceholderEmail =
                          Boolean(s.is_external) && (!s.email || String(s.email).endsWith('@external.local'));
                        const emailStr = isExternalPlaceholderEmail ? '' : String(s.email || '').trim();
                        const phoneStr = String(s.phone || '').trim();
                        const addressStr = String(s.address || '').trim();
                        const emailKey = `staff:${s.id}:email`;
                        const phoneKey = `staff:${s.id}:phone`;
                        const addressKey = `staff:${s.id}:address`;

                        if (!isExternalPlaceholderEmail && !emailStr && !phoneStr && !addressStr) {
                          return <div className="text-[#8B949E] text-xs italic">No contact info</div>;
                        }

                        return (
                          <div className="space-y-0.5 min-w-0">
                            {(isExternalPlaceholderEmail || emailStr || phoneStr) && (
                              <div className="flex items-center flex-wrap gap-x-2 gap-y-0.5 text-[#E6EDF3]">
                                {isExternalPlaceholderEmail ? (
                                  <span className="text-[#8B949E] italic text-xs">
                                    Roster-Only Profile ({s.external_provider || 'Mable'})
                                  </span>
                                ) : (
                                  emailStr && (
                                    <button
                                      type="button"
                                      onClick={(e) => handleCopyField(e, emailKey, emailStr)}
                                      title={copiedFieldKey === emailKey ? 'Copied!' : `Copy ${emailStr}`}
                                      className="inline-flex items-center gap-1 text-left hover:text-brand-teal transition-colors cursor-pointer group max-w-[200px]"
                                    >
                                      <span className="truncate">{emailStr}</span>
                                      {copiedFieldKey === emailKey ? (
                                        <Check className="w-3 h-3 text-emerald-400 shrink-0" />
                                      ) : (
                                        <Copy className="w-3 h-3 text-[#8B949E] group-hover:text-brand-teal shrink-0" />
                                      )}
                                    </button>
                                  )
                                )}
                                {(isExternalPlaceholderEmail || emailStr) && phoneStr && (
                                  <span className="text-[#8B949E]">•</span>
                                )}
                                {phoneStr && (
                                  <button
                                    type="button"
                                    onClick={(e) => handleCopyField(e, phoneKey, phoneStr)}
                                    title={copiedFieldKey === phoneKey ? 'Copied!' : `Copy ${phoneStr}`}
                                    className="inline-flex items-center gap-1 text-left hover:text-brand-teal transition-colors cursor-pointer group whitespace-nowrap"
                                  >
                                    <span>{phoneStr}</span>
                                    {copiedFieldKey === phoneKey ? (
                                      <Check className="w-3 h-3 text-emerald-400 shrink-0" />
                                    ) : (
                                      <Copy className="w-3 h-3 text-[#8B949E] group-hover:text-brand-teal shrink-0" />
                                    )}
                                  </button>
                                )}
                              </div>
                            )}
                            {addressStr && (
                              <div>
                                <button
                                  type="button"
                                  onClick={(e) => handleCopyField(e, addressKey, addressStr)}
                                  title={copiedFieldKey === addressKey ? 'Copied!' : `Copy ${addressStr}`}
                                  className="inline-flex items-center gap-1 text-[#8B949E] hover:text-brand-teal text-[11px] transition-colors cursor-pointer group max-w-[290px]"
                                >
                                  <span className="truncate">{addressStr}</span>
                                  {copiedFieldKey === addressKey ? (
                                    <Check className="w-3 h-3 text-emerald-400 shrink-0" />
                                  ) : (
                                    <Copy className="w-3 h-3 opacity-75 group-hover:opacity-100 shrink-0" />
                                  )}
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })()}
                    </td>
                    <td className="px-4 py-2">
                      <div className="flex flex-col gap-0.5 items-start">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {Boolean(s.is_external) ? (
                            <span className="inline-flex items-center px-1.5 py-0.2 rounded text-[9px] font-semibold tracking-wider uppercase bg-amber-500/15 text-amber-300 border border-amber-500/30">
                              EXTERNAL • {s.external_provider || 'Mable'}
                            </span>
                          ) : (
                            <span className={`inline-flex items-center px-1.5 py-0.2 rounded text-[9px] font-semibold tracking-wider uppercase border ${
                              s.role === 'ADMIN' 
                                ? 'bg-purple-500/10 text-purple-300 border-purple-500/30' 
                                : 'bg-brand-bg text-[#8B949E] border-border-subtle'
                            }`}>
                              {s.role}
                            </span>
                          )}
                          {!s.is_external && isStaffCareCoordinator(s) && (
                            <span className="inline-flex items-center px-1.5 py-0.2 rounded text-[9px] font-semibold tracking-wider uppercase bg-purple-500/15 text-purple-300 border border-purple-500/30">
                              Care Coordinator
                            </span>
                          )}
                        </div>
                        {s.primary_position && (
                          <span className="text-[11px] text-zinc-300 font-medium truncate max-w-[170px]" title={s.primary_position}>
                            {s.primary_position}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-2" onClick={(e) => e.stopPropagation()}>
                      {Boolean(s.is_external) ? (
                        <div className="space-y-1">
                          <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[9px] font-semibold uppercase tracking-wider bg-amber-500/10 text-amber-300 border border-amber-500/30">
                            <span className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0" />
                            EXTERNAL • {(s.external_provider || 'MABLE').toUpperCase()}
                          </div>
                          <div className="text-[10px] text-[#8B949E]">
                            Excluded from Xero Pay Run &amp; Travel
                          </div>
                        </div>
                      ) : (
                        <div className="space-y-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {(s.xero_employee_name || s.xero_employee_id) ? (
                              <div 
                                className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[9px] font-medium bg-sky-500/10 text-sky-300 border border-sky-500/30"
                                title={`Linked to Xero Employee: ${s.xero_employee_name || s.xero_employee_id}`}
                              >
                                <span className="w-1.5 h-1.5 rounded-full bg-sky-400 shrink-0" />
                                <span className="font-bold text-sky-400 tracking-wider text-[8px]">XERO:</span>
                                <span className="text-[#E6EDF3] font-medium truncate max-w-[120px]">{s.xero_employee_name || 'Linked'}</span>
                              </div>
                            ) : (
                              <span 
                                className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[9px] font-medium bg-zinc-800/60 text-zinc-500 border border-zinc-700/50"
                                title="Not linked to Xero Employee"
                              >
                                <span className="w-1.5 h-1.5 rounded-full bg-zinc-600 shrink-0" />
                                Not Linked
                              </span>
                            )}
                          </div>

                          {/* Pay Category Selector */}
                          <div className="flex items-center gap-1">
                            <select
                              value={s.pay_category_id || ''}
                              onChange={(e) => handleUpdateStaffPayCategory(s.id, e.target.value)}
                              disabled={updatingPayCategoryStaffId === s.id}
                              className="bg-[#121214] border border-white/10 hover:border-brand-teal/50 focus:border-brand-teal text-[#E6EDF3] text-[10px] rounded px-1.5 py-0.5 outline-none transition-colors cursor-pointer max-w-[190px] truncate shadow-sm disabled:opacity-50"
                              title={s.pay_category_name ? `Assigned Xero Pay Category: ${s.pay_category_name}` : 'Assign a Xero Pay Category to inherit award rates'}
                            >
                              <option value="">-- Pay Category --</option>
                              {payCategories.map(c => (
                                <option key={c.id} value={c.id}>
                                  {c.name}
                                </option>
                              ))}
                            </select>
                            {updatingPayCategoryStaffId === s.id && (
                              <span className="w-1.5 h-1.5 rounded-full bg-brand-teal animate-ping" title="Saving pay category..." />
                            )}
                          </div>
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-2 text-right" onClick={(e) => e.stopPropagation()}>
                      {!s.is_external && (
                        <button 
                          onClick={() => { setContractStaffMember(s); setIsContractModalOpen(true); }}
                          className="p-1.5 text-[#8B949E] hover:text-emerald-400 transition-colors rounded-md hover:bg-white/[0.04]"
                          title="Generate Employment Contract"
                        >
                          <FileText className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button onClick={() => handleEditStaff(s)} className="p-1.5 text-[#8B949E] hover:text-brand-teal transition-colors rounded-md hover:bg-white/[0.04]">
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button 
                        onClick={() => handleToggleStatus(s.id, s.status || 'ACTIVE')} 
                        className={`p-1.5 transition-colors rounded-md hover:bg-white/[0.04] ${s.status === 'SUSPENDED' ? 'text-emerald-400 hover:text-emerald-300' : 'text-[#8B949E] hover:text-red-400'}`}
                        title={s.status === 'SUSPENDED' ? 'Unsuspend' : 'Suspend'}
                      >
                        {s.status === 'SUSPENDED' ? <CheckCircle className="w-3.5 h-3.5" /> : <Ban className="w-3.5 h-3.5" />}
                      </button>
                    </td>
                  </tr>
                );
              })}
              
              {activeTab === 'CLIENTS' && displayClients.map(c => {
                const initials = `${(c.first_name || '').charAt(0)}${(c.last_name || '').charAt(0)}`.toUpperCase();
                const clientBorderColor = getClientColor(c.id, `${c.first_name || ''} ${c.last_name || ''}`.trim(), clientColorMap);
                return (
                  <tr key={c.id} onClick={() => navigate(`/clients/${c.id}`, { replace: true })} className={`hover:bg-brand-bg/50 transition-colors cursor-pointer`}>
                    <td className="px-4 py-2" style={{ borderLeft: `6px solid ${clientBorderColor}` }}>
                      <div className="flex items-center gap-3">
                        {c.avatar_url ? (
                          <img src={getAvatarUrl(c.avatar_url)} alt={`${c.first_name}`} className="w-7 h-7 rounded-full border border-white/[0.08] bg-[#151515] shrink-0 object-cover" />
                        ) : (
                          <div className="w-7 h-7 rounded-full bg-brand-green/10 border border-brand-green/20 text-brand-green flex items-center justify-center text-[11px] font-semibold shrink-0">
                            {initials || '?'}
                          </div>
                        )}
                        <div>
                          <div className="font-medium text-[#E6EDF3] flex items-center">
                            {c.first_name} {c.last_name}
                            {c.status === 'SUSPENDED' && (
                              <span className="ml-2 px-1.5 py-0.2 rounded text-[9px] font-semibold tracking-wider bg-red-500/10 border border-red-500/20 text-red-400 uppercase">
                                SUSPENDED
                              </span>
                            )}
                          </div>
                          <div className="text-[#8B949E] text-xs mt-0.5">
                            {(() => {
                              const dobStr = formatJoinedDate(c.dob);
                              if (!dobStr) {
                                return <span className="text-[#8B949E]/70">DOB: —</span>;
                              }
                              const dobKey = `${c.id}:dob`;
                              const isDobCopied = copiedFieldKey === dobKey;
                              return (
                                <button
                                  type="button"
                                  onClick={(e) => handleCopyField(e, dobKey, dobStr)}
                                  title={isDobCopied ? 'Copied!' : `Copy DOB ${dobStr}`}
                                  className="inline-flex items-center gap-1.5 text-[#8B949E] hover:text-brand-teal transition-colors cursor-pointer group"
                                >
                                  <span>
                                    DOB: <span className="text-[#C9D1D9] group-hover:text-brand-teal transition-colors">{dobStr}</span>
                                  </span>
                                  {isDobCopied ? (
                                    <Check className="w-3 h-3 text-emerald-400 shrink-0" />
                                  ) : (
                                    <Copy className="w-3 h-3 opacity-70 group-hover:opacity-100 shrink-0" />
                                  )}
                                </button>
                              );
                            })()}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-2 max-w-[320px]">
                      {(() => {
                        const emailStr = String(c.contact_email || '').trim();
                        const phoneStr = String(c.contact_phone || '').trim();
                        const addressStr = String(c.address || '').trim();
                        const emailKey = `${c.id}:email`;
                        const phoneKey = `${c.id}:phone`;
                        const addressKey = `${c.id}:address`;

                        if (!emailStr && !phoneStr && !addressStr) {
                          return <div className="text-[#8B949E] text-xs italic">No contact info</div>;
                        }

                        return (
                          <div className="space-y-0.5 min-w-0">
                            {(emailStr || phoneStr) && (
                              <div className="flex items-center flex-wrap gap-x-2 gap-y-0.5 text-[#E6EDF3]">
                                {emailStr && (
                                  <button
                                    type="button"
                                    onClick={(e) => handleCopyField(e, emailKey, emailStr)}
                                    title={copiedFieldKey === emailKey ? 'Copied!' : `Copy ${emailStr}`}
                                    className="inline-flex items-center gap-1 text-left hover:text-brand-teal transition-colors cursor-pointer group max-w-[200px]"
                                  >
                                    <span className="truncate">{emailStr}</span>
                                    {copiedFieldKey === emailKey ? (
                                      <Check className="w-3 h-3 text-emerald-400 shrink-0" />
                                    ) : (
                                      <Copy className="w-3 h-3 text-[#8B949E] group-hover:text-brand-teal shrink-0" />
                                    )}
                                  </button>
                                )}
                                {emailStr && phoneStr && <span className="text-[#8B949E]">•</span>}
                                {phoneStr && (
                                  <button
                                    type="button"
                                    onClick={(e) => handleCopyField(e, phoneKey, phoneStr)}
                                    title={copiedFieldKey === phoneKey ? 'Copied!' : `Copy ${phoneStr}`}
                                    className="inline-flex items-center gap-1 text-left hover:text-brand-teal transition-colors cursor-pointer group whitespace-nowrap"
                                  >
                                    <span>{phoneStr}</span>
                                    {copiedFieldKey === phoneKey ? (
                                      <Check className="w-3 h-3 text-emerald-400 shrink-0" />
                                    ) : (
                                      <Copy className="w-3 h-3 text-[#8B949E] group-hover:text-brand-teal shrink-0" />
                                    )}
                                  </button>
                                )}
                              </div>
                            )}
                            {addressStr && (
                              <div>
                                <button
                                  type="button"
                                  onClick={(e) => handleCopyField(e, addressKey, addressStr)}
                                  title={copiedFieldKey === addressKey ? 'Copied!' : `Copy ${addressStr}`}
                                  className="inline-flex items-center gap-1 text-[#8B949E] hover:text-brand-teal text-[11px] transition-colors cursor-pointer group max-w-[290px]"
                                >
                                  <span className="truncate">{addressStr}</span>
                                  {copiedFieldKey === addressKey ? (
                                    <Check className="w-3 h-3 text-emerald-400 shrink-0" />
                                  ) : (
                                    <Copy className="w-3 h-3 opacity-75 group-hover:opacity-100 shrink-0" />
                                  )}
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })()}
                    </td>
                    {clientTab === 'HOME_CARE' ? (
                      <>
                        {/* Column 1: Funding Model */}
                        <td className="px-4 py-2">
                          {(() => {
                            const subType = String(c.home_care_sub_type || 'HCP').toUpperCase();
                            const isSah = subType === 'SAH';
                            return (
                              <span
                                className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider border ${
                                  isSah
                                    ? 'bg-sky-500/10 text-sky-300 border-sky-500/25'
                                    : 'bg-brand-green/10 text-brand-green border-brand-green/25'
                                }`}
                              >
                                {isSah ? 'Support at Home' : 'Home Care Package'}
                              </span>
                            );
                          })()}
                        </td>

                        {/* Column 2: Level */}
                        <td className="px-4 py-2">
                          {(() => {
                            const subType = String(c.home_care_sub_type || 'HCP').toUpperCase();
                            const isSah = subType === 'SAH';
                            const levelLabel =
                              c.home_care_level_or_class || (isSah ? 'Class 1' : 'Level 1');
                            return (
                              <span
                                className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-mono font-semibold border ${
                                  isSah
                                    ? 'bg-sky-500/10 text-sky-300 border-sky-500/25'
                                    : 'bg-brand-green/10 text-brand-green border-brand-green/25'
                                }`}
                              >
                                {levelLabel}
                              </span>
                            );
                          })()}
                        </td>

                        {/* Column 3: Billing / Contribution Tier */}
                        <td className="px-4 py-2">
                          {(() => {
                            const tier = c.billing_tier || 'SAH_Full_Pensioner';
                            const indPct =
                              tier === 'Grandfathered'
                                ? 0
                                : tier === 'SAH_Full_Pensioner'
                                ? 5
                                : tier === 'SAH_Self_Funded'
                                ? 50
                                : c.assessed_independence_pct !== undefined &&
                                  c.assessed_independence_pct !== null &&
                                  Number(c.assessed_independence_pct) > 0
                                ? Number(c.assessed_independence_pct)
                                : 5;
                            const evPct =
                              tier === 'Grandfathered'
                                ? 0
                                : tier === 'SAH_Full_Pensioner'
                                ? 17.5
                                : tier === 'SAH_Self_Funded'
                                ? 80
                                : c.assessed_everyday_living_pct !== undefined &&
                                  c.assessed_everyday_living_pct !== null &&
                                  Number(c.assessed_everyday_living_pct) > 0
                                ? Number(c.assessed_everyday_living_pct)
                                : 17.5;
                            const cap = Number(c.historical_monthly_cap || 0);

                            let tierLabel = 'Full Pensioner';
                            let badgeClass = 'bg-brand-teal/10 text-brand-teal border-brand-teal/25';
                            let subLabel = `${indPct}% Ind. / ${evPct}% Everyday`;

                            if (tier === 'Grandfathered') {
                              tierLabel = 'Grandfathered';
                              badgeClass = 'bg-emerald-500/10 text-emerald-300 border-emerald-500/25';
                              subLabel = '0% Co-pay (Transitional)';
                            } else if (tier === 'Hybrid') {
                              tierLabel = 'Hybrid (Capped)';
                              badgeClass = 'bg-amber-500/10 text-amber-300 border-amber-500/25';
                              subLabel =
                                cap > 0
                                  ? `${indPct}% / ${evPct}% • $${cap.toFixed(0)}/mo cap`
                                  : `${indPct}% Ind. / ${evPct}% Everyday`;
                            } else if (tier === 'SAH_Part_Pensioner') {
                              tierLabel = 'Part Pensioner / CSHC';
                              badgeClass = 'bg-indigo-500/10 text-indigo-300 border-indigo-500/25';
                            } else if (tier === 'SAH_Self_Funded') {
                              tierLabel = 'Self-Funded';
                              badgeClass = 'bg-purple-500/10 text-purple-300 border-purple-500/25';
                            }

                            return (
                              <div className="flex flex-col items-start gap-0.5">
                                <span className={`px-2 py-0.5 rounded text-[10px] font-semibold border ${badgeClass}`}>
                                  {tierLabel}
                                </span>
                                <span className="text-[11px] font-mono text-[#8B949E]">{subLabel}</span>
                              </div>
                            );
                          })()}
                        </td>

                        {/* Column 4: Provider */}
                        <td className="px-4 py-2">
                          <div className="text-[#E6EDF3]">{c.provider_name || 'No Provider'}</div>
                          {(() => {
                            const rawHcId = (c.my_aged_care_id || c.ndis_number || '').trim();
                            const displayHcId = rawHcId || 'N/A';
                            const hcIdKey = `${c.id}:hcId`;
                            const isCopied = copiedFieldKey === hcIdKey;
                            return (
                              <div className="text-[#8B949E] font-mono text-[11px] mt-0.5 inline-flex items-center gap-1.5">
                                <span>
                                  Home Care ID: <span className="text-[#E6EDF3]">{displayHcId}</span>
                                </span>
                                {rawHcId && (
                                  <button
                                    type="button"
                                    onClick={(e) => handleCopyField(e, hcIdKey, rawHcId)}
                                    title={isCopied ? 'Copied!' : `Copy ${rawHcId}`}
                                    className="p-0.5 rounded hover:bg-white/[0.08] text-[#8B949E] hover:text-brand-teal transition-colors cursor-pointer"
                                  >
                                    {isCopied ? (
                                      <Check className="w-3 h-3 text-emerald-400" />
                                    ) : (
                                      <Copy className="w-3 h-3" />
                                    )}
                                  </button>
                                )}
                              </div>
                            );
                          })()}
                        </td>
                      </>
                    ) : (
                      <>
                        <td className="px-4 py-2">
                          <div className="text-[#E6EDF3]">{c.provider_name || 'No Provider'}</div>
                        </td>
                        <td className="px-4 py-2">
                          <div className="flex items-center gap-1.5 mb-1">
                            <span className={`px-1.5 py-0.2 rounded text-[9px] font-bold uppercase tracking-wider ${isHomeCare(c) ? 'bg-brand-green/10 text-brand-green border border-brand-green/20' : 'bg-brand-teal/10 text-brand-teal border border-brand-teal/20'}`}>
                              {isHomeCare(c) ? 'Home Care' : 'NDIS'}
                            </span>
                          </div>
                          <div className="text-[#E6EDF3] font-mono text-xs">
                            {isHomeCare(c) ? (
                              <>Home Care ID: {c.my_aged_care_id || c.ndis_number || 'N/A'}</>
                            ) : (
                              <>NDIS Number: {c.ndis_number || 'N/A'}</>
                            )}
                          </div>
                        </td>
                      </>
                    )}
                    <td className="px-4 py-2" onClick={(e) => e.stopPropagation()}>
                      <div className="space-y-1">
                        <div className="flex items-center gap-1.5">
                          {c.care_coordinator_id ? (
                            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[9px] font-medium bg-purple-500/10 text-purple-300 border border-purple-500/30">
                              <span className="w-1.5 h-1.5 rounded-full bg-purple-400 shrink-0" />
                              <span className="font-bold text-purple-300 tracking-wider uppercase text-[8px]">COORDINATOR</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[9px] font-medium bg-zinc-800/60 text-zinc-500 border border-zinc-700/50">
                              <span className="w-1.5 h-1.5 rounded-full bg-zinc-600 shrink-0" />
                              Unassigned
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1">
                          <select
                            value={c.care_coordinator_id || ''}
                            onChange={(e) => handleUpdateClientCoordinator(c.id, e.target.value)}
                            disabled={updatingCoordinatorClientId === c.id}
                            className="bg-[#121214] border border-white/10 hover:border-purple-400/50 focus:border-purple-400 text-[#E6EDF3] text-[10px] rounded px-1.5 py-0.5 outline-none transition-colors cursor-pointer max-w-[190px] truncate shadow-sm disabled:opacity-50"
                            title={c.care_coordinator_name ? `Assigned Care Coordinator: ${c.care_coordinator_name}` : 'Assign a Care Coordinator to this client'}
                          >
                            <option value="">-- Care Coordinator --</option>
                            {careCoordinators.map(cc => (
                              <option key={cc.id} value={cc.id}>
                                {cc.first_name} {cc.last_name}
                              </option>
                            ))}
                          </select>
                          {updatingCoordinatorClientId === c.id && (
                            <span className="w-1.5 h-1.5 rounded-full bg-purple-400 animate-ping" title="Saving Care Coordinator..." />
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-2" onClick={(e) => { e.stopPropagation(); navigate(`/clients/${c.id}/budget`); }}>
                      {(() => {
                        const bh = clientBudgetHealthMap[c.id];
                        if (!bh) {
                          return (
                            <span className="text-[11px] text-[#8B949E] italic">
                              {budgetHealthLoaded ? 'No Active Plan' : 'Calculating...'}
                            </span>
                          );
                        }
                        if (!bh.hasBudget) {
                          return (
                            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[10px] font-medium bg-zinc-800/60 text-zinc-400 border border-zinc-700/50">
                              <span className="w-1.5 h-1.5 rounded-full bg-zinc-500 shrink-0" />
                              No Active Plan
                            </span>
                          );
                        }
                        const fmtMoney = (val: number) =>
                          new Intl.NumberFormat('en-AU', { style: 'currency', currency: 'AUD' }).format(val || 0);
                        const rem = Number(bh.remainingBalance || 0);
                        const util = Number(bh.utilizationPct || 0);
                        const isCrit = bh.status === 'CRITICAL' || rem < 0;
                        const isWarn = !isCrit && bh.status === 'WARNING';

                        const pillClasses = isCrit
                          ? 'bg-red-500/10 text-red-300 border-red-500/30'
                          : isWarn
                          ? 'bg-amber-500/10 text-amber-300 border-amber-500/30'
                          : 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30';
                        const dotClass = isCrit
                          ? 'bg-red-400'
                          : isWarn
                          ? 'bg-amber-400'
                          : 'bg-emerald-400';
                        const barClass = isCrit
                          ? 'bg-red-500'
                          : isWarn
                          ? 'bg-amber-500'
                          : 'bg-emerald-500';

                        return (
                          <div
                            className="space-y-1 min-w-[165px] max-w-[200px]"
                            title={`${bh.packageLabel ? bh.packageLabel + ' • ' : ''}${bh.periodLabel || ''} — Allocated: ${fmtMoney(bh.totalAllocated)} • Spent: ${fmtMoney(bh.totalSpent)} • Remaining: ${fmtMoney(rem)} (${util.toFixed(0)}% used)`}
                          >
                            <div className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded border text-[10.5px] font-mono font-semibold ${pillClasses}`}>
                              <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotClass}`} />
                              <span className="truncate">
                                {rem >= 0 ? `${fmtMoney(rem)} left` : `${fmtMoney(Math.abs(rem))} over`} • {util.toFixed(0)}% used
                              </span>
                            </div>
                            <div className="h-1.5 w-full bg-black/50 rounded-full border border-white/[0.06] overflow-hidden">
                              <div
                                className={`h-full rounded-full transition-all duration-300 ${barClass}`}
                                style={{ width: `${Math.min(100, Math.max(3, util))}%` }}
                              />
                            </div>
                          </div>
                        );
                      })()}
                    </td>
                    <td className="px-4 py-2 text-right" onClick={(e) => e.stopPropagation()}>
                      <button onClick={() => handleEditClient(c)} className="p-1.5 text-[#8B949E] hover:text-brand-teal transition-colors rounded-md hover:bg-white/[0.04]" title="Edit Client Details">
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button onClick={() => handleRosterBuilder(c)} className="p-1.5 text-[#8B949E] hover:text-brand-blue transition-colors rounded-md hover:bg-white/[0.04]" title="Roster Builder">
                        <Calendar className="w-3.5 h-3.5" />
                      </button>
                      <button 
                        onClick={() => handleToggleStatus(c.id, c.status || 'ACTIVE')} 
                        className={`p-1.5 transition-colors rounded-md hover:bg-white/[0.04] ${c.status === 'SUSPENDED' ? 'text-emerald-400 hover:text-emerald-300' : 'text-[#8B949E] hover:text-red-400'}`}
                        title={c.status === 'SUSPENDED' ? 'Unsuspend' : 'Suspend'}
                      >
                        {c.status === 'SUSPENDED' ? <CheckCircle className="w-3.5 h-3.5" /> : <Ban className="w-3.5 h-3.5" />}
                      </button>
                    </td>
                  </tr>
                );
              })}

              
              {activeTab === 'CONTRACTORS' && contractors.map(c => {
                const initials = (c.company_name || '').slice(0, 2).toUpperCase();
                const autoRemittanceOn = Boolean(Number(c.auto_send_remittance));
                const hasBankDetails = Boolean(String(c.bank_bsb || '').trim() && String(c.bank_acc || '').trim());
                const hasEmail = Boolean(String(c.email || '').trim());
                return (
                  <tr key={c.id} onClick={() => handleEditContractor(c)} className={`hover:bg-brand-bg/50 transition-colors cursor-pointer`}>
                    <td className="px-4 py-2">
                      <div className="flex items-center gap-3">
                        <div className="w-7 h-7 rounded-full bg-brand-teal/10 border border-brand-teal/20 text-brand-teal flex items-center justify-center text-[11px] font-semibold shrink-0">
                          {initials || '?'}
                        </div>
                        <div>
                          <div className="font-medium text-[#E6EDF3] flex items-center gap-2">
                            <span>{c.company_name}</span>
                            {c.status === 'SUSPENDED' && (
                              <span className="px-1.5 py-0.2 rounded text-[9px] font-semibold tracking-wider bg-red-500/10 border border-red-500/20 text-red-400 uppercase">
                                SUSPENDED
                              </span>
                            )}
                          </div>
                          <div className="text-[#8B949E] text-xs mt-0.5">
                            {c.abn ? `ABN ${c.abn}` : (() => {
                              const joinedStr = formatJoinedDate(c.joined_date || c.created_at);
                              return joinedStr ? `Joined ${joinedStr}` : (c.contractor_type || 'Supplier');
                            })()}
                          </div>
                        </div>
                      </div>
                    </td>
                    
                    <td className="px-4 py-2">
                      <span className="px-1.5 py-0.5 rounded text-[10px] uppercase font-bold tracking-wider bg-[#1d1f23] text-brand-teal border border-brand-teal/20 inline-flex items-center">
                        <ServiceIcon type={c.contractor_type || 'Other'} />
                        {c.contractor_type || 'Other'}
                      </span>
                    </td>
                    
                    <td className="px-4 py-2">
                      <div className="text-[#E6EDF3]">{c.contact_name || 'No Contact Name'}</div>
                      <div className="text-[#8B949E] text-xs mt-0.5">
                        {c.email || <span className="text-amber-400/80">No email</span>}
                        {c.phone && ` • ${c.phone}`}
                      </div>
                    </td>

                    <td className="px-4 py-2">
                      <div className="flex flex-col gap-1">
                        {hasBankDetails ? (
                          <span className="inline-flex items-center gap-1 text-[11px] text-emerald-300">
                            <Landmark className="w-3 h-3 text-emerald-400 shrink-0" />
                            <span>BSB {c.bank_bsb} • {c.bank_acc}</span>
                          </span>
                        ) : (
                          <span className="text-[11px] text-[#8B949E]">Bank details not set</span>
                        )}
                        <div className="flex items-center gap-1.5">
                          {c.xero_contact_id ? (
                            <span className="px-1.5 py-0.5 rounded text-[9px] font-semibold uppercase tracking-wider bg-sky-500/10 border border-sky-500/25 text-sky-300">
                              Xero Linked
                            </span>
                          ) : (
                            <span className="text-[10px] text-[#8B949E]">Not synced to Xero</span>
                          )}
                          {c.default_expense_account_code && (
                            <span className="text-[10px] text-[#8B949E]">• Acct {c.default_expense_account_code}</span>
                          )}
                        </div>
                      </div>
                    </td>

                    <td className="px-4 py-2" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        disabled={togglingAutoRemittanceId === c.id}
                        onClick={(e) => handleToggleAutoRemittance(e, c)}
                        className={`inline-flex items-center gap-2 px-2 py-1 rounded-md border text-[11px] font-medium transition-colors cursor-pointer disabled:opacity-50 ${
                          autoRemittanceOn
                            ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/15'
                            : 'bg-[#121214] border-white/[0.1] text-[#8B949E] hover:text-[#E6EDF3] hover:border-white/[0.2]'
                        }`}
                        title={
                          hasEmail
                            ? autoRemittanceOn
                              ? `Automatically emails Remittance PDF to ${c.email} once paid in Xero`
                              : `Paused — click to auto-email Remittance PDF to ${c.email} when paid in Xero`
                            : 'Add a verified email address first to enable automatic remittances'
                        }
                      >
                        <span className={`w-7 h-4 rounded-full relative transition-colors inline-flex items-center ${autoRemittanceOn ? 'bg-emerald-500' : 'bg-zinc-700'}`}>
                          <span className={`w-3 h-3 rounded-full bg-white shadow transition-transform ${autoRemittanceOn ? 'translate-x-3.5' : 'translate-x-0.5'}`} />
                        </span>
                        <span>{autoRemittanceOn ? 'Auto ON' : 'Manual'}</span>
                      </button>
                    </td>

                    <td className="px-4 py-2 text-right" onClick={(e) => e.stopPropagation()}>
                      <button onClick={() => handleEditContractor(c)} className="p-1.5 text-[#8B949E] hover:text-brand-teal transition-colors rounded-md hover:bg-white/[0.04]" title="Edit Supplier">
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button 
                        onClick={() => handleToggleStatus(c.id, c.status || 'ACTIVE')} 
                        className="p-1.5 text-[#8B949E] hover:text-red-400 transition-colors rounded-md hover:bg-white/[0.04]"
                        title={c.status === 'SUSPENDED' ? 'Reactivate' : 'Suspend'}
                      >
                        {c.status === 'SUSPENDED' ? <CheckCircle className="w-3.5 h-3.5" /> : <Ban className="w-3.5 h-3.5" />}
                      </button>
                    </td>
                  </tr>
                );
              })}

              {activeTab === 'PROVIDERS' && sortedProviders.map(p => {
                const initials = (p.company_name || '').slice(0, 2).toUpperCase();
                return (
                  <tr key={p.id} onClick={() => handleEditProvider(p)} className={`hover:bg-brand-bg/50 transition-colors cursor-pointer`}>
                    <td className="px-4 py-2">
                      <div className="flex items-center gap-3">
                        <div className="w-7 h-7 rounded-full bg-brand-teal/10 border border-brand-teal/20 text-brand-teal flex items-center justify-center text-[11px] font-semibold shrink-0">
                          {initials || '?'}
                        </div>
                        <div>
                          <div className="font-medium text-[#E6EDF3] flex items-center">
                            {p.company_name}
                            {p.status === 'SUSPENDED' && (
                              <span className="ml-2 px-1.5 py-0.2 rounded text-[9px] font-semibold tracking-wider bg-red-500/10 border border-red-500/20 text-red-400 uppercase">
                                SUSPENDED
                              </span>
                            )}
                          </div>
                          <div className="text-[#8B949E] text-xs mt-0.5">
                            {(() => {
                              const joinedStr = formatJoinedDate(p.joined_date || p.created_at);
                              return joinedStr ? `Joined ${joinedStr}` : (p.provider_type || 'Provider');
                            })()}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-2">
                      <div className="flex gap-2 items-center">
                        <span className="px-1.5 py-0.2 rounded text-[10px] uppercase font-bold tracking-wider bg-[#1d1f23] text-brand-teal border border-brand-teal/20">
                          {p.provider_type || 'NDIS'}
                        </span>
                        {(p.provider_type === 'Home Care' && p.management_fee !== undefined) && (
                          <span className="text-[10px] text-[#8B949E]">
                            {p.management_fee}% Fee
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-2">
                      <div className="text-[#E6EDF3]">{p.contact_name || 'No Contact Name'}</div>
                      <div className="text-[#8B949E] text-xs mt-0.5">{p.email} {p.phone && `• ${p.phone}`}</div>
                    </td>
                    <td className="px-4 py-2 text-right" onClick={(e) => e.stopPropagation()}>
                      <button onClick={() => handleEditProvider(p)} className="p-1.5 text-[#8B949E] hover:text-brand-teal transition-colors rounded-md hover:bg-white/[0.04]">
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button 
                        onClick={() => handleToggleStatus(p.id, p.status || 'ACTIVE')} 
                        className="p-1.5 text-[#8B949E] hover:text-red-400 transition-colors rounded-md hover:bg-white/[0.04]"
                        title={p.status === 'SUSPENDED' ? 'Reactivate' : 'Suspend'}
                      >
                        {p.status === 'SUSPENDED' ? <CheckCircle className="w-3.5 h-3.5" /> : <Ban className="w-3.5 h-3.5" />}
                      </button>
                    </td>
                  </tr>
                );
              })}

              {(activeTab === 'STAFF' && displayStaff.length === 0) && (
                <tr><td colSpan={5} className="px-4 py-6 text-center text-[#8B949E]">No {staffTab === 'SUSPENDED' ? 'suspended personnel' : staffTab === 'ADMIN' ? 'admins' : 'staff'} found.</td></tr>
              )}
              {(activeTab === 'CLIENTS' && displayClients.length === 0) && (
                <tr><td colSpan={5} className="px-4 py-6 text-center text-[#8B949E]">No {clientTab === 'SUSPENDED' ? 'suspended clients' : clientTab === 'HOME_CARE' ? 'Home Care clients' : 'NDIS clients'} found.</td></tr>
              )}
              {(activeTab === 'CONTRACTORS' && contractors.length === 0) && (
                <tr><td colSpan={6} className="px-4 py-6 text-center text-[#8B949E]">No suppliers found.</td></tr>
              )}
              {(activeTab === 'PROVIDERS' && providers.length === 0) && (
                <tr><td colSpan={4} className="px-4 py-6 text-center text-[#8B949E]">No providers found.</td></tr>
              )}
            </tbody>
          </table>
        )}
        </div>
      </div>

      
      
      <StaffModal
        isOpen={isStaffModalOpen}
        onClose={() => setIsStaffModalOpen(false)}
        onSave={() => {
          setIsStaffModalOpen(false);
          fetchData();
        }}
        token={token!}
        staff={selectedStaff}
      />

      <InviteStaffModal
        isOpen={isInviteStaffModalOpen}
        onClose={() => setIsInviteStaffModalOpen(false)}
        token={token!}
      />

      <ClientRosterModal
        isOpen={isRosterModalOpen}
        onClose={() => setIsRosterModalOpen(false)}
        client={selectedRosterClient}
      />

      <ProviderModal
        isOpen={isProviderModalOpen}
        onClose={() => setIsProviderModalOpen(false)}
        onSave={() => {
          setIsProviderModalOpen(false);
          fetchData();
        }}
        token={token!}
        provider={selectedProvider}
      />
      <ContractorModal
        isOpen={isContractorModalOpen}
        onClose={() => setIsContractorModalOpen(false)}
        onSave={() => {
          setIsContractorModalOpen(false);
          fetchData();
        }}
        token={token!}
        contractor={selectedContractor}
      />

      {isContractModalOpen && contractStaffMember && (
        <EmploymentContractModal
          staffMember={contractStaffMember}
          onClose={() => {
            setIsContractModalOpen(false);
            setContractStaffMember(null);
          }}
        />
      )}

      <ListmonkExportModal
        isOpen={isListmonkModalOpen}
        onClose={() => setIsListmonkModalOpen(false)}
        initialSection={activeTab === 'CLIENTS' ? 'CLIENTS' : 'STAFF'}
        staffList={staff}
        clientsList={clients}
        token={token || ''}
        onExportSuccess={(msg) => showExportFeedback('success', msg)}
      />
    </div>
  );
}
