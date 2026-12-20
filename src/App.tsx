import ErrorBoundary from './components/ErrorBoundary';
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { BrowserRouter, Routes, Route, NavLink, useLocation, useNavigate, Navigate, Outlet } from 'react-router-dom';
import RosterCalendar from './components/Roster/RosterCalendar';
import { Briefcase, MessageSquare, Map, Calendar, Users, FileText, Settings, Home, LogOut, FolderOpen, User, UserCheck, FileCheck, Bell, ChevronLeft, ChevronRight, Activity, Building, Heart, ClipboardEdit, RefreshCw, Bookmark, CheckSquare, Car, GraduationCap, Mail, Landmark, X, DollarSign } from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider, useTheme, ThemeToggleButton } from './context/ThemeContext';
import { ChatNotificationProvider } from './context/ChatNotificationContext';
import QuickLinksDrawer from './components/QuickLinksDrawer';
import FloatingChatIcon from './components/FloatingChatIcon';
import Login from './components/Auth/Login';
import ForgotPasswordView from './components/Auth/ForgotPasswordView';
import ResetPasswordView from './components/Auth/ResetPasswordView';
import StaffInviteAcceptView from './components/Auth/StaffInviteAcceptView';

// Core Staff & Shared PWA Views (kept 100% eagerly loaded so Staff Mobile PWAs never wait on or fail dynamic chunk loads)
import ProgressNotesView from './components/ProgressNotes/ProgressNotesView';
import FilesView from './components/Files/FilesView';
import TrainingView from './components/Training/TrainingView';
import ProfileView from './components/Profile/ProfileView';
import ActiveShiftModal from './components/Roster/ActiveShiftModal';
import OnboardingView from './components/Onboarding/OnboardingView';
import UniversalPWAInstall from './components/UniversalPWAInstall';
import NotificationsDropdown from './components/NotificationsDropdown';
import LiveChatIcon from './components/LiveChatIcon';
import TravelLogsView from './components/TravelLogsView';
import ChatView from './components/Chat/ChatView';
import VehiclesView from './components/VehiclesView';
import EmailFloatingWidget from './components/Email/EmailFloatingWidget';
import ClaimShiftView from './components/Roster/ClaimShiftView';
import { getAvatarUrl } from './utils/avatar';
import { generateCycles } from './utils/cycles';

// Deploy-safe lazy loader for Admin-only modules (auto-recovers cleanly if a new build deployed before the 60s version poll)
function lazyWithRetry<T extends React.ComponentType<any>>(
  importer: () => Promise<{ default: T }>,
  moduleKey: string
) {
  return React.lazy(async () => {
    try {
      return await importer();
    } catch (err) {
      const retryKey = `lazy_chunk_retry_${moduleKey}`;
      const lastRetry = Number(sessionStorage.getItem(retryKey) || 0);
      if (Date.now() - lastRetry > 60_000) {
        sessionStorage.setItem(retryKey, String(Date.now()));
        try {
          if ('caches' in window) {
            const keys = await caches.keys();
            await Promise.all(keys.map(k => caches.delete(k)));
          }
        } catch {
          // Ignore cache cleanup errors
        }
        window.location.reload();
      }
      throw err;
    }
  });
}

// Heavy Admin-Only Modules (lazy-loaded on demand + pre-warmed in idle time for Admins)
const loadStaffClientsView = () => import('./components/Directory/StaffClientsView');
const loadStaffDashboardView = () => import('./components/Directory/StaffDashboardView');
const loadStaffDocumentsView = () => import('./components/StaffDocuments/StaffDocumentsView');
const loadClientDashboardView = () => import('./components/Directory/ClientDashboardView');
const loadClientProfileEditView = () => import('./components/Directory/ClientProfileEditView');
const loadClientBudgetSwitchboard = () => import('./components/Directory/ClientBudgetSwitchboard');
const loadClientDocumentsView = () => import('./components/ClientDocuments/ClientDocumentsView');
const loadSettingsView = () => import('./components/Settings/SettingsView');
const loadInvoicingView = () => import('./components/Invoicing/InvoicingView');
const loadStaffActivityReport = () => import('./components/Dashboard/StaffActivityReport');
const loadComplianceDashboard = () => import('./components/Compliance/ComplianceDashboard');
const loadCareManagementView = () => import('./components/CareManagement/CareManagementView');
const loadAdminOnboardingHub = () => import('./components/AdminOnboarding/AdminOnboardingHub');
const loadWallboardView = () => import('./components/Kiosk/WallboardView');
const loadEmailView = () => import('./components/Email/EmailView');

const StaffClientsView = lazyWithRetry(loadStaffClientsView, 'StaffClientsView');
const StaffDashboardView = lazyWithRetry(loadStaffDashboardView, 'StaffDashboardView');
const StaffDocumentsView = lazyWithRetry(loadStaffDocumentsView, 'StaffDocumentsView');
const ClientDashboardView = lazyWithRetry(loadClientDashboardView, 'ClientDashboardView');
const ClientProfileEditView = lazyWithRetry(loadClientProfileEditView, 'ClientProfileEditView');
const ClientBudgetSwitchboard = lazyWithRetry(loadClientBudgetSwitchboard, 'ClientBudgetSwitchboard');
const ClientDocumentsView = lazyWithRetry(loadClientDocumentsView, 'ClientDocumentsView');
const SettingsView = lazyWithRetry(loadSettingsView, 'SettingsView');
const InvoicingView = lazyWithRetry(loadInvoicingView, 'InvoicingView');
const StaffActivityReport = lazyWithRetry(loadStaffActivityReport, 'StaffActivityReport');
const ComplianceDashboard = lazyWithRetry(loadComplianceDashboard, 'ComplianceDashboard');
const CareManagementView = lazyWithRetry(loadCareManagementView, 'CareManagementView');
const AdminOnboardingHub = lazyWithRetry(loadAdminOnboardingHub, 'AdminOnboardingHub');
const WallboardView = lazyWithRetry(loadWallboardView, 'WallboardView');
const EmailView = lazyWithRetry(loadEmailView, 'EmailView');

interface WorkspaceTabItem {
  path: string;
  pinned?: boolean;
}

const STATIC_WORKSPACE_LABELS: Record<string, { label: string; kind: 'roster' | 'client' | 'staff' | 'budget' | 'general' }> = {
  '/roster': { label: 'Roster', kind: 'roster' },
  '/clients': { label: 'Clients', kind: 'client' },
  '/clients/new': { label: 'New Client', kind: 'client' },
  '/staff': { label: 'Staff', kind: 'staff' },
  '/providers': { label: 'Providers', kind: 'general' },
  '/suppliers': { label: 'Suppliers', kind: 'general' },
  '/contractors': { label: 'Suppliers', kind: 'general' },
  '/services': { label: 'Suppliers', kind: 'general' },
  '/invoices': { label: 'Invoicing', kind: 'budget' },
  '/care-management': { label: 'Pooled Funds', kind: 'budget' },
  '/activity': { label: 'Staff Activity', kind: 'general' },
  '/progress-notes': { label: 'Progress Notes', kind: 'general' },
  '/travel-logs': { label: 'Travel Logs', kind: 'general' },
  '/vehicles': { label: 'Vehicles', kind: 'general' },
  '/compliance': { label: 'Audit Logs', kind: 'general' },
  '/files': { label: 'Files', kind: 'general' },
  '/training': { label: 'Training', kind: 'general' },
  '/admin-onboarding': { label: 'Onboarding Hub', kind: 'general' },
  '/settings': { label: 'Settings', kind: 'general' },
  '/chat': { label: 'Live Chat', kind: 'general' },
  '/profile': { label: 'Profile', kind: 'general' },
};


// @ts-ignore
declare const __APP_VERSION__: string | undefined;

function DateTimer() {
  const { settings } = useAuth();
  const [now, setNow] = React.useState(new Date());
  const [animIndex, setAnimIndex] = React.useState(() => Math.floor(Math.random() * 5));
  const [labelCycleIndex, setLabelCycleIndex] = React.useState(0);
  
  React.useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  React.useEffect(() => {
    let timeoutId: ReturnType<typeof setTimeout>;
    const scheduleNextRotation = () => {
      // Rotate randomly every 3 to 5 minutes (180,000ms to 300,000ms)
      const randomDelayMs = Math.floor((180 + Math.random() * 120) * 1000);
      timeoutId = setTimeout(() => {
        setAnimIndex(prev => {
          const next = Math.floor(Math.random() * 4);
          return next >= prev ? next + 1 : next;
        });
        setLabelCycleIndex(prev => prev + 1);
        scheduleNextRotation();
      }, randomDelayMs);
    };
    scheduleNextRotation();
    return () => clearTimeout(timeoutId);
  }, []);
  
  const days = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];
  const months = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  
  const dayName = days[now.getDay()];
  const dateStr = now.getDate() + ' ' + months[now.getMonth()];
  const timeStr = now.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });

  const isInvoiceDay = React.useMemo(() => {
    const invoicingFreq = settings?.invoicingFrequency || 'Weekly';
    const invoicingStart = settings?.invoicingStartDay || 'Monday';
    const toLocalYmd = (d: Date) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const todayYmd = toLocalYmd(now);
    const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const tomorrowYmd = toLocalYmd(tomorrow);
    const cycles = generateCycles(invoicingFreq, invoicingStart, now.toISOString(), 6);
    return cycles.some(c => c.end === todayYmd || c.start === tomorrowYmd);
  }, [
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    settings?.invoicingFrequency,
    settings?.invoicingStartDay,
  ]);

  const isPayDay = React.useMemo(() => {
    const payrunFreq = settings?.payrunFrequency || 'Fortnightly';
    const payrunStart = settings?.payrunStartDay || 'Monday';
    const toLocalYmd = (d: Date) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const todayYmd = toLocalYmd(now);
    const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const tomorrowYmd = toLocalYmd(tomorrow);
    const cycles = generateCycles(payrunFreq, payrunStart, now.toISOString(), 6);
    return cycles.some(c => c.end === todayYmd || c.start === tomorrowYmd);
  }, [
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    settings?.payrunFrequency,
    settings?.payrunStartDay,
  ]);

  const rotationModes: Array<{ text: string; themeClass: string }> = [
    { text: dayName, themeClass: 'magazine-day-default' },
  ];
  if (isInvoiceDay) {
    rotationModes.unshift({ text: 'INVOICE DAY', themeClass: 'magazine-day-invoice' });
  }
  if (isPayDay) {
    rotationModes.unshift({ text: 'PAYDAY', themeClass: 'magazine-day-pay' });
  }

  const currentMode = rotationModes[labelCycleIndex % rotationModes.length];
  const displayTitle = currentMode.text;
  const themeClass = currentMode.themeClass;
  const animClass = `mag-anim-${animIndex}`;
  
  return (
    <div className="flex items-center space-x-6">
      <div className="flex items-center">
        <div
          onClick={() => {
            setAnimIndex(prev => (prev + 1) % 5);
            setLabelCycleIndex(prev => prev + 1);
          }}
          title={rotationModes.length > 1 ? rotationModes.map(m => m.text).join(' • ') : dayName}
          className={`text-[26px] md:text-[28px] magazine-day-header ${themeClass} ${animClass} cursor-pointer`}
        >
          {displayTitle}
        </div>
      </div>
      <div className="flex items-center space-x-1">
        <EmailFloatingWidget />
        <LiveChatIcon />
        <NotificationsDropdown />
        <ThemeToggleButton />
      </div>
      <div className="flex flex-col text-right">
        <div className="text-xs font-semibold uppercase text-[#8B949E] tracking-wider hith-header-date">{dateStr}</div>
        <div className="text-xs font-sans font-semibold text-brand-teal uppercase mt-0.5 tracking-wider">{timeStr}</div>
      </div>
    </div>
  );
}

function Layout() {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = React.useState(false);
  const [isDesktopSidebarCollapsed, setIsDesktopSidebarCollapsed] = React.useState(() => window.innerWidth < 1024);
  const userManuallyToggled = React.useRef(false);

  React.useEffect(() => {
    const handleResize = () => {
      if (!userManuallyToggled.current) {
        setIsDesktopSidebarCollapsed(window.innerWidth < 1024);
      }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const toggleDesktopSidebar = () => {
    userManuallyToggled.current = true;
    setIsDesktopSidebarCollapsed(!isDesktopSidebarCollapsed);
  };
  
  const { isLight } = useTheme();

  const getNavClasses = ({ isActive }: { isActive: boolean }) => {
    return `flex items-center px-2 py-1.5 text-xs font-semibold tracking-normal whitespace-nowrap transition-all duration-200 rounded-lg ${
      isActive 
        ? (isLight
            ? "bg-gradient-to-r from-[#1B7EC3] via-[#1F97A5] to-[#74BC37] text-white [&>svg]:text-white shadow-[0_3px_10px_-1px_rgba(31,151,165,0.32)] keep-white-text"
            : "bg-brand-green/10 text-white [&>svg]:text-brand-green shadow-[inset_2px_0_0_0_var(--color-brand-green)]")
        : (isLight
            ? "text-[#1D4663] hover:text-[#123B56] hover:bg-[#EFF8FC] [&>svg]:text-[#1E91A3] hover:[&>svg]:text-[#68B22E]"
            : "text-[#8B949E] hover:text-white hover:bg-white/[0.03] [&>svg]:text-[#8B949E] hover:[&>svg]:text-brand-teal")
    } ${isDesktopSidebarCollapsed && !isMobileMenuOpen ? "justify-center !px-2" : ""}`;
  };

  const sidebarSectionHeaderClass = `text-[10px] font-bold ${isLight ? 'text-[#648299]' : 'text-zinc-500/80'} mb-0.5 px-2 uppercase tracking-wider ${isDesktopSidebarCollapsed && !isMobileMenuOpen ? 'hidden' : 'block'}`;

  const { logout, user, settings, token, switchRole } = useAuth();
  const activeLogoSrc = isLight ? '/logo-light.png' : settings?.websiteLogo;
  const location = useLocation();
  const navigate = useNavigate();
  const isAdmin = user?.role === 'ADMIN';
  const isRosterRoute = location.pathname === '/roster';

  // Admin Keep-Alive Roster + Multitasking Workspace Tabs (strictly Admin-only; zero caching on Staff Mobile PWA)
  const [hasMountedAdminRoster, setHasMountedAdminRoster] = React.useState(() => isAdmin && location.pathname === '/roster');
  const prevPathnameRef = React.useRef(location.pathname);

  React.useEffect(() => {
    if (!isAdmin) {
      setHasMountedAdminRoster(false);
      return;
    }
    if (isRosterRoute) {
      if (!hasMountedAdminRoster) {
        setHasMountedAdminRoster(true);
      } else if (prevPathnameRef.current !== '/roster') {
        window.dispatchEvent(new CustomEvent('roster-tab-activated'));
      }
    }
    prevPathnameRef.current = location.pathname;
  }, [isAdmin, isRosterRoute, location.pathname, hasMountedAdminRoster]);

  // Idle background pre-warming of frequent Admin chunks so first click on Client/Staff/Budget/Invoicing is instant
  React.useEffect(() => {
    if (!isAdmin) return;
    const warmTimer = setTimeout(() => {
      loadStaffClientsView().catch(() => {});
      loadClientDashboardView().catch(() => {});
      loadStaffDashboardView().catch(() => {});
      loadClientBudgetSwitchboard().catch(() => {});
      loadInvoicingView().catch(() => {});
    }, 1800);
    return () => clearTimeout(warmTimer);
  }, [isAdmin]);

  // Resolve real Client & Staff names for Admin Multitasking Workspace Tabs
  const [directoryNameMap, setDirectoryNameMap] = React.useState<{
    clients: Record<string, string>;
    staff: Record<string, string>;
  }>({ clients: {}, staff: {} });
  const directoryNameMapRef = React.useRef(directoryNameMap);
  directoryNameMapRef.current = directoryNameMap;
  const attemptedLookupKeysRef = React.useRef<Set<string>>(new Set());

  const refreshDirectoryNames = React.useCallback(async () => {
    if (!isAdmin || !token) return;
    try {
      const [cRes, sRes] = await Promise.all([
        fetch('/api/clients?lite=1', { headers: { Authorization: `Bearer ${token}` } }),
        fetch('/api/staff?lite=1', { headers: { Authorization: `Bearer ${token}` } }),
      ]);
      let nextClients: Record<string, string> | null = null;
      let nextStaff: Record<string, string> | null = null;
      if (cRes.ok) {
        const cData = await cRes.json();
        if (Array.isArray(cData)) {
          nextClients = {};
          for (const c of cData) {
            const fullName = `${c.first_name || ''} ${c.last_name || ''}`.trim();
            if (c.id != null && fullName) nextClients[String(c.id)] = fullName;
          }
        }
      }
      if (sRes.ok) {
        const sData = await sRes.json();
        if (Array.isArray(sData)) {
          nextStaff = {};
          for (const s of sData) {
            const fullName = `${s.first_name || ''} ${s.last_name || ''}`.trim();
            if (s.id != null && fullName) nextStaff[String(s.id)] = fullName;
          }
        }
      }
      if (nextClients || nextStaff) {
        setDirectoryNameMap((prev) => ({
          clients: nextClients ?? prev.clients,
          staff: nextStaff ?? prev.staff,
        }));
      }
    } catch {
      // Ignore directory lookup errors
    }
  }, [isAdmin, token]);

  React.useEffect(() => {
    if (!isAdmin) return;
    const handleRosterDirectoryLoaded = (e: Event) => {
      const detail = (e as CustomEvent<{ clients?: any[]; staff?: any[] }>).detail;
      if (!detail) return;
      const clientsMap: Record<string, string> = {};
      const staffMap: Record<string, string> = {};
      if (Array.isArray(detail.clients)) {
        for (const c of detail.clients) {
          const fullName = `${c.first_name || ''} ${c.last_name || ''}`.trim();
          if (c.id != null && fullName) clientsMap[String(c.id)] = fullName;
        }
      }
      if (Array.isArray(detail.staff)) {
        for (const s of detail.staff) {
          const fullName = `${s.first_name || ''} ${s.last_name || ''}`.trim();
          if (s.id != null && fullName) staffMap[String(s.id)] = fullName;
        }
      }
      attemptedLookupKeysRef.current.clear();
      setDirectoryNameMap((prev) => ({
        clients: Object.keys(clientsMap).length > 0 ? clientsMap : prev.clients,
        staff: Object.keys(staffMap).length > 0 ? staffMap : prev.staff,
      }));
    };
    const handleClientDirectoryUpsert = (e: Event) => {
      const detail = (e as CustomEvent<{ id?: string; name?: string }>).detail;
      if (!detail?.id || !detail?.name) return;
      setDirectoryNameMap((prev) => ({
        ...prev,
        clients: {
          ...prev.clients,
          [String(detail.id)]: detail.name,
        },
      }));
    };
    window.addEventListener('roster-directory-loaded', handleRosterDirectoryLoaded);
    window.addEventListener('client-directory-upsert', handleClientDirectoryUpsert);
    return () => {
      window.removeEventListener('roster-directory-loaded', handleRosterDirectoryLoaded);
      window.removeEventListener('client-directory-upsert', handleClientDirectoryUpsert);
    };
  }, [isAdmin]);

  React.useEffect(() => {
    if (!isAdmin || !token) return;
    attemptedLookupKeysRef.current.clear();
    // When landing directly on /roster, RosterCalendar already loads /api/clients?lite=1 & /api/staff?lite=1
    // and broadcasts them via 'roster-directory-loaded', avoiding duplicate startup API calls.
    if (location.pathname === '/roster') return;
    refreshDirectoryNames();
  }, [isAdmin, token, refreshDirectoryNames]);

  const [workspaceTabs, setWorkspaceTabs] = React.useState<WorkspaceTabItem[]>([
    { path: '/roster', pinned: true },
  ]);

  React.useEffect(() => {
    if (!isAdmin) return;
    const path = location.pathname;
    if (!path || path === '/' || path === '/login' || path === '/email') return;

    // Trigger a single lightweight name refresh per unknown client/staff ID
    const clientMatch = path.match(/^\/clients\/([^/]+)/);
    if (clientMatch && clientMatch[1] !== 'new') {
      const cid = clientMatch[1];
      const lookupKey = `client:${cid}`;
      if (!directoryNameMapRef.current.clients[cid] && !attemptedLookupKeysRef.current.has(lookupKey)) {
        attemptedLookupKeysRef.current.add(lookupKey);
        refreshDirectoryNames();
      }
    }
    const staffMatch = path.match(/^\/staff\/([^/]+)/);
    if (staffMatch) {
      const sid = staffMatch[1];
      const lookupKey = `staff:${sid}`;
      if (!directoryNameMapRef.current.staff[sid] && !attemptedLookupKeysRef.current.has(lookupKey)) {
        attemptedLookupKeysRef.current.add(lookupKey);
        refreshDirectoryNames();
      }
    }

    setWorkspaceTabs((prev) => {
      if (prev.some((t) => t.path === path)) return prev;
      const pinned = prev.filter((t) => t.pinned);
      const unpinned = prev.filter((t) => !t.pinned);
      const nextUnpinned = [...unpinned, { path }].slice(-7); // Keep Roster + up to 7 active tabs
      return [...pinned, ...nextUnpinned];
    });
  }, [isAdmin, location.pathname, refreshDirectoryNames]);

  const resolveWorkspaceTabMeta = (path: string): { label: string; kind: 'roster' | 'client' | 'staff' | 'budget' | 'general' } => {
    if (STATIC_WORKSPACE_LABELS[path]) {
      return STATIC_WORKSPACE_LABELS[path];
    }
    const clientBudgetMatch = path.match(/^\/clients\/([^/]+)\/budget$/);
    if (clientBudgetMatch) {
      const name = directoryNameMap.clients[clientBudgetMatch[1]] || `Client #${clientBudgetMatch[1]}`;
      return { label: `${name} • Budget`, kind: 'budget' };
    }
    const clientDocsMatch = path.match(/^\/clients\/([^/]+)\/documents$/);
    if (clientDocsMatch) {
      const name = directoryNameMap.clients[clientDocsMatch[1]] || `Client #${clientDocsMatch[1]}`;
      return { label: `${name} • Docs`, kind: 'client' };
    }
    const clientEditMatch = path.match(/^\/clients\/([^/]+)\/edit$/);
    if (clientEditMatch) {
      const name = directoryNameMap.clients[clientEditMatch[1]] || `Client #${clientEditMatch[1]}`;
      return { label: `${name} • Edit Profile`, kind: 'client' };
    }
    const clientMatch = path.match(/^\/clients\/([^/]+)$/);
    if (clientMatch) {
      const name = directoryNameMap.clients[clientMatch[1]] || `Client #${clientMatch[1]}`;
      return { label: name, kind: 'client' };
    }
    const staffDocsMatch = path.match(/^\/staff\/([^/]+)\/documents$/);
    if (staffDocsMatch) {
      const name = directoryNameMap.staff[staffDocsMatch[1]] || `Staff #${staffDocsMatch[1]}`;
      return { label: `${name} • Docs`, kind: 'staff' };
    }
    const staffMatch = path.match(/^\/staff\/([^/]+)$/);
    if (staffMatch) {
      const name = directoryNameMap.staff[staffMatch[1]] || `Staff #${staffMatch[1]}`;
      return { label: name, kind: 'staff' };
    }
    return { label: path.replace(/^\//, ''), kind: 'general' };
  };

  const handleCloseWorkspaceTab = (e: React.MouseEvent, targetPath: string) => {
    e.stopPropagation();
    setWorkspaceTabs((prev) => {
      const idx = prev.findIndex((t) => t.path === targetPath);
      const next = prev.filter((t) => t.path !== targetPath || t.pinned);
      if (location.pathname === targetPath) {
        const fallback = next[Math.max(0, idx - 1)]?.path || '/roster';
        navigate(fallback);
      }
      return next;
    });
  };

  const previousSidebarState = React.useRef(isDesktopSidebarCollapsed);
  const wasInEmail = React.useRef(location.pathname.includes('/email'));

  React.useEffect(() => {
    setIsMobileMenuOpen(false);
    
    const isEmail = location.pathname.includes('/email');
    if (isEmail && !wasInEmail.current) {
      previousSidebarState.current = isDesktopSidebarCollapsed;
      setIsDesktopSidebarCollapsed(true);
    } else if (!isEmail && wasInEmail.current) {
      setIsDesktopSidebarCollapsed(previousSidebarState.current);
    }
    wasInEmail.current = isEmail;
  }, [location.pathname]);

  React.useEffect(() => {
    const handleOnline = async () => {
      const pendingStr = localStorage.getItem('pending_shifts');
      if (!pendingStr || !token) return;
      
      try {
        const pendingShifts = JSON.parse(pendingStr);
        if (!Array.isArray(pendingShifts) || pendingShifts.length === 0) return;
        
        let allSynced = true;
        
        for (let i = 0; i < pendingShifts.length; i++) {
          const payload = pendingShifts[i];
          const shiftId = payload.shiftId;
          
          try {
            const res = await fetch(`/api/shifts/${shiftId}/complete`, {
              method: 'POST',
              headers: { 
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}` 
              },
              body: JSON.stringify(payload)
            });
            
            if (!res.ok) {
               console.error(`Failed to sync shift ${shiftId}`);
               throw new Error('Sync failed');
            }
            
            // Clean up old formats and individual records
            localStorage.removeItem(`shift_progress_${shiftId}`);
            localStorage.removeItem(`pending_sync_shift_${shiftId}`);
          } catch (e) {
            console.error('Offline sync loop halted for next attempt:', e);
            allSynced = false;
            // Keep the remaining shifts in the queue
            localStorage.setItem('pending_shifts', JSON.stringify(pendingShifts.slice(i)));
            break;
          }
        }
        
        if (allSynced) {
          localStorage.removeItem('pending_shifts');
        }
        
        window.dispatchEvent(new CustomEvent('offline-sync-completed'));
      } catch (e) {
        console.error('Offline sync parsing error:', e);
      }
    };

    window.addEventListener('online', handleOnline);
    
    // Attempt initial sync if online when mounted
    if (navigator.onLine) {
       handleOnline();
    }
    
    const syncInterval = setInterval(() => {
      if (navigator.onLine) {
        const pendingStr = localStorage.getItem('pending_shifts');
        if (pendingStr && pendingStr !== '[]') {
          handleOnline();
        }
      }
    }, 10000);

    return () => {
      window.removeEventListener('online', handleOnline);
      clearInterval(syncInterval);
    };
  }, [token]);

  return (
    <div className="flex flex-col md:flex-row print:block h-[100dvh] print:h-auto bg-brand-bg text-[#E6EDF3] font-sans overflow-hidden print:overflow-visible print:bg-white text-black">
      {/* Mobile Topbar */}
      <div className="md:hidden print:hidden flex items-center justify-between px-3 bg-brand-navy hith-light-header border-b border-border-subtle z-20 shrink-0 relative h-16">
        <div className="flex items-center min-w-0 h-full">
          {activeLogoSrc ? (
            <img 
              src={activeLogoSrc} 
              alt={settings?.businessName || "Company Logo"} 
              className={`h-full w-auto max-w-[200px] object-contain ${isLight ? 'mix-blend-multiply py-1.5 scale-[1.08]' : 'drop-shadow-lg scale-[1.4] py-1'} origin-left`} 
            />
          ) : (
            <h1 className="text-lg font-sans uppercase text-[#E6EDF3] truncate tracking-widest mt-1">
              {settings?.businessName || "Happy in the Home"}
            </h1>
          )}
        </div>
        <div className="flex items-center space-x-1">
          <EmailFloatingWidget />
          <LiveChatIcon />
          <NotificationsDropdown />
          <ThemeToggleButton />
          <button 
            onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
            className="p-2 text-[#8B949E] hover:text-white transition-colors rounded-md hover:bg-white/[0.04]"
          >
            {isMobileMenuOpen ? <LogOut className="w-6 h-6 rotate-180" /> : <div className="space-y-1.5"><span className="block w-6 h-0.5 bg-current"></span><span className="block w-6 h-0.5 bg-current"></span><span className="block w-6 h-0.5 bg-current"></span></div>}
          </button>
        </div>
      </div>

      {/* Sidebar overlay for mobile */}
      {isMobileMenuOpen && (
        <div 
          className="fixed inset-0 bg-brand-bg/80 backdrop-blur-sm z-30 md:hidden print:hidden"
          onClick={() => setIsMobileMenuOpen(false)}
        />
      )}

      {/* Sidebar */}
      <div className={`fixed inset-y-0 left-0 transform ${isMobileMenuOpen ? 'translate-x-0' : '-translate-x-full'} md:relative md:translate-x-0 z-40 ${isDesktopSidebarCollapsed && !isMobileMenuOpen ? 'w-14' : 'w-[148px] md:w-[148px]'} bg-brand-navy hith-light-sidebar border-r border-border-subtle flex flex-col transition-all duration-300 ease-in-out shrink-0 group print:hidden`}>
        
        {/* Collapse Toggle */}
        <button 
          onClick={toggleDesktopSidebar}
          className={`hidden md:flex absolute -right-3.5 top-14 border w-7 h-7 rounded-full items-center justify-center transition-all z-50 shadow-xs ${
            isLight
              ? 'bg-white border-[#CBE0EF] text-[#1B7EC3] hover:bg-[#1E91A3] hover:text-white hover:border-[#1E91A3] keep-white-text-hover'
              : 'bg-brand-navy border-border-subtle text-[#8B949E] hover:text-white hover:border-brand-teal hover:bg-brand-teal/10'
          }`}
        >
          {isDesktopSidebarCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
        </button>

        <div className={`pt-1.5 pb-0 px-1 flex flex-col items-center justify-center text-center ${isDesktopSidebarCollapsed && !isMobileMenuOpen ? 'px-1' : ''}`}>
          {activeLogoSrc ? (
            <img 
              src={activeLogoSrc} 
              alt={settings?.businessName || "Company Logo"} 
              className={`max-h-24 w-full object-contain object-center ${isLight ? 'mix-blend-multiply py-1' : 'drop-shadow-lg'} transition-all ${isDesktopSidebarCollapsed && !isMobileMenuOpen ? 'max-h-12 opacity-90' : ''}`} 
            />
          ) : (
            <h1 className={`font-sans uppercase text-[#E6EDF3] tracking-widest leading-tight transition-all ${isDesktopSidebarCollapsed && !isMobileMenuOpen ? 'text-xs break-words' : 'text-lg'}`}>
              {isDesktopSidebarCollapsed && !isMobileMenuOpen ? 'HJ' : (settings?.businessName || "Happy in the Home")}
            </h1>
          )}
          {isLight && (
            <div className="w-[84%] h-[2px] rounded-full bg-gradient-to-r from-[#1B7EC3]/35 via-[#2196A6]/50 to-[#89C540]/65 mt-0.5 mb-1.5 shrink-0" />
          )}
        </div>
        
        <nav className="flex-1 px-1.5 mt-0 overflow-y-auto [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none] z-10 relative flex flex-col">
          
          <div className={`${sidebarSectionHeaderClass} mt-0`}>Communication</div>
          <div className="space-y-0.5 mb-2">
            {user?.role === 'ADMIN' && (
              <NavLink replace={true} to="/email" className={getNavClasses} title="Email">
                <Mail className={`w-4 h-4 shrink-0 ${isDesktopSidebarCollapsed && !isMobileMenuOpen ? '' : 'mr-2'}`} /> {!isDesktopSidebarCollapsed || isMobileMenuOpen ? 'Email' : ''}
              </NavLink>
            )}
            <NavLink replace={true} to="/chat" className={getNavClasses} title="Live Chat">
              <MessageSquare className={`w-4 h-4 shrink-0 ${isDesktopSidebarCollapsed && !isMobileMenuOpen ? '' : 'mr-2'}`} /> {!isDesktopSidebarCollapsed || isMobileMenuOpen ? 'Live Chat' : ''}
            </NavLink>
          </div>
          
          <div className={`${sidebarSectionHeaderClass} mt-0`}>Operations</div>
          <div className="space-y-0.5">
            <NavLink replace={true} to="/roster" className={getNavClasses} title="Roster">
              <Calendar className={`w-4 h-4 shrink-0 ${isDesktopSidebarCollapsed && !isMobileMenuOpen ? '' : 'mr-2'}`} /> {!isDesktopSidebarCollapsed || isMobileMenuOpen ? 'Roster' : ''}
            </NavLink>
            <NavLink replace={true} to="/progress-notes" className={getNavClasses} title="Progress Notes">
              <ClipboardEdit className={`w-4 h-4 shrink-0 ${isDesktopSidebarCollapsed && !isMobileMenuOpen ? '' : 'mr-2'}`} /> {!isDesktopSidebarCollapsed || isMobileMenuOpen ? 'Progress Notes' : ''}
            </NavLink>
          </div>

          <div className={`${sidebarSectionHeaderClass} mt-2`}>Logistics</div>
          <div className="space-y-0.5">
            <NavLink replace={true} to="/travel-logs" className={getNavClasses} title="Travel Logs">
              <Map className={`w-4 h-4 shrink-0 ${isDesktopSidebarCollapsed && !isMobileMenuOpen ? '' : 'mr-2'}`} /> {!isDesktopSidebarCollapsed || isMobileMenuOpen ? 'Travel Logs' : ''}
            </NavLink>
            <NavLink replace={true} to="/vehicles" className={getNavClasses} title="Vehicles">
              <Car className={`w-4 h-4 shrink-0 ${isDesktopSidebarCollapsed && !isMobileMenuOpen ? '' : 'mr-2'}`} /> {!isDesktopSidebarCollapsed || isMobileMenuOpen ? 'Vehicles' : ''}
            </NavLink>
          </div>

          {user?.role === 'ADMIN' && (
            <>
              <div className={`${sidebarSectionHeaderClass} mt-2`}>Directory</div>
              <div className="space-y-0.5">
                <NavLink replace={true} to="/clients" className={getNavClasses} title="Clients">
                  <Heart className={`w-4 h-4 shrink-0 ${isDesktopSidebarCollapsed && !isMobileMenuOpen ? '' : 'mr-2'}`} /> {!isDesktopSidebarCollapsed || isMobileMenuOpen ? 'Clients' : ''}
                </NavLink>
                <NavLink replace={true} to="/staff" className={getNavClasses} title="Staff">
                  <Users className={`w-4 h-4 shrink-0 ${isDesktopSidebarCollapsed && !isMobileMenuOpen ? '' : 'mr-2'}`} /> {!isDesktopSidebarCollapsed || isMobileMenuOpen ? 'Staff' : ''}
                </NavLink>
                <NavLink replace={true} to="/providers" className={getNavClasses} title="Providers">
                  <Building className={`w-4 h-4 shrink-0 ${isDesktopSidebarCollapsed && !isMobileMenuOpen ? '' : 'mr-2'}`} /> {!isDesktopSidebarCollapsed || isMobileMenuOpen ? 'Providers' : ''}
                </NavLink>
                <NavLink replace={true} to="/suppliers" className={getNavClasses} title="Suppliers">
                  <Briefcase className={`w-4 h-4 shrink-0 ${isDesktopSidebarCollapsed && !isMobileMenuOpen ? '' : 'mr-2'}`} /> {!isDesktopSidebarCollapsed || isMobileMenuOpen ? 'Suppliers' : ''}
                </NavLink>
              </div>

              <div className={`${sidebarSectionHeaderClass} mt-2`}>Admin & Finance</div>
              <div className="space-y-0.5">
            {user?.role === 'ADMIN' && (
              <NavLink replace={true} to="/activity" className={getNavClasses} title="Staff Activity">
                <Activity className={`w-4 h-4 shrink-0 ${isDesktopSidebarCollapsed && !isMobileMenuOpen ? '' : 'mr-2'}`} /> {!isDesktopSidebarCollapsed || isMobileMenuOpen ? 'Staff Activity' : ''}
              </NavLink>
            )}
                <NavLink replace={true} to="/invoices" className={getNavClasses} title="Invoicing">
                  <FileText className={`w-4 h-4 shrink-0 ${isDesktopSidebarCollapsed && !isMobileMenuOpen ? '' : 'mr-2'}`} /> {!isDesktopSidebarCollapsed || isMobileMenuOpen ? 'Invoicing' : ''}
                </NavLink>
                {user?.role === 'ADMIN' && (
                  <NavLink replace={true} to="/care-management" className={getNavClasses} title="Pooled Funds">
                    <Landmark className={`w-4 h-4 shrink-0 ${isDesktopSidebarCollapsed && !isMobileMenuOpen ? '' : 'mr-2'}`} /> {!isDesktopSidebarCollapsed || isMobileMenuOpen ? 'Pooled Funds' : ''}
                  </NavLink>
                )}
                {user?.role === 'ADMIN' && (
              <NavLink replace={true} to="/admin-onboarding" className={getNavClasses} title="Admin Onboarding">
                <UserCheck className={`w-4 h-4 shrink-0 ${isDesktopSidebarCollapsed && !isMobileMenuOpen ? '' : 'mr-2'}`} /> {!isDesktopSidebarCollapsed || isMobileMenuOpen ? 'Onboarding Hub' : ''}
              </NavLink>
            )}
            <NavLink replace={true} to="/compliance" className={getNavClasses} title="Audit Logs">
                  <FileCheck className={`w-4 h-4 shrink-0 ${isDesktopSidebarCollapsed && !isMobileMenuOpen ? '' : 'mr-2'}`} /> {!isDesktopSidebarCollapsed || isMobileMenuOpen ? 'Audit Logs' : ''}
                </NavLink>
              </div>
            </>
          )}

          <div className={`${sidebarSectionHeaderClass} mt-2`}>Resources</div>
          <div className="space-y-0.5">
            {user?.role === 'STAFF' && (
              <NavLink replace={true} to="/onboarding" className={getNavClasses} title="Onboarding Hub">
                <UserCheck className={`w-4 h-4 shrink-0 ${isDesktopSidebarCollapsed && !isMobileMenuOpen ? '' : 'mr-2'}`} /> {!isDesktopSidebarCollapsed || isMobileMenuOpen ? 'Onboarding Hub' : ''}
              </NavLink>
            )}
            <NavLink replace={true} to="/training" className={getNavClasses} title="Training">
              <GraduationCap className={`w-4 h-4 shrink-0 ${isDesktopSidebarCollapsed && !isMobileMenuOpen ? '' : 'mr-2'}`} /> {!isDesktopSidebarCollapsed || isMobileMenuOpen ? 'Training' : ''}
            </NavLink>
            <NavLink replace={true} to="/files" className={getNavClasses} title="Files">
              <FolderOpen className={`w-4 h-4 shrink-0 ${isDesktopSidebarCollapsed && !isMobileMenuOpen ? '' : 'mr-2'}`} /> {!isDesktopSidebarCollapsed || isMobileMenuOpen ? 'Files' : ''}
            </NavLink>
          </div>

          {user?.role === 'ADMIN' && (
            <>
              <div className={`${sidebarSectionHeaderClass} mt-2`}>System</div>
              <div className="space-y-0.5">
                <NavLink replace={true} to="/settings" className={getNavClasses} title="Settings">
                  <Settings className={`w-4 h-4 shrink-0 ${isDesktopSidebarCollapsed && !isMobileMenuOpen ? '' : 'mr-2'}`} /> {!isDesktopSidebarCollapsed || isMobileMenuOpen ? 'Settings' : ''}
                </NavLink>
              </div>
            </>
          )}

          <div className="pt-4 mt-auto">
          </div>
        </nav>

        {(!isDesktopSidebarCollapsed || isMobileMenuOpen) && (
          <div 
            className="px-2.5 py-1.5 text-[9px] text-zinc-500/50 font-mono text-left tracking-tight whitespace-nowrap select-none cursor-pointer hover:text-white transition-colors"
            onClick={async () => {
              if ('serviceWorker' in navigator) {
                const registrations = await navigator.serviceWorker.getRegistrations();
                for(let registration of registrations) {
                  await registration.unregister();
                }
              }
              // Clear all caches
              if ('caches' in window) {
                 const cacheNames = await caches.keys();
                 await Promise.all(cacheNames.map(name => caches.delete(name)));
              }
              // Hard reload the window bypassing the cache, stripping existing query params
              window.location.href = window.location.href.split('#')[0].split('?')[0] + '?v=' + new Date().getTime();
            }}
            title="Click to force update the app"
          >
            v{typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : 'dev'} (Auto-update)
          </div>
        )}

        <div className={`p-1.5 border-t space-y-1 shrink-0 z-10 relative ${isLight ? 'bg-white/85 backdrop-blur-xs border-[#DFECF5]' : 'bg-brand-navy border-border-subtle'} ${isDesktopSidebarCollapsed && !isMobileMenuOpen ? '!px-2' : ''}`}>
          {!isDesktopSidebarCollapsed || isMobileMenuOpen ? (
            <div className={`mb-1.5 px-1.5 flex items-center gap-1.5 text-[11px] font-semibold tracking-normal truncate ${isLight ? 'text-[#123B56]' : 'text-brand-teal font-medium'}`}>
              {user?.avatarUrl ? (
                <img src={getAvatarUrl(user.avatarUrl)} alt={user.firstName} className="w-5 h-5 rounded-full object-cover shrink-0 bg-[#151515] border border-brand-teal/30" />
              ) : (
                <div className="w-5 h-5 rounded-full bg-brand-teal/15 border border-brand-teal/30 text-brand-teal flex items-center justify-center shrink-0 text-[9px] font-bold">
                  {user?.firstName?.charAt(0) || '?'}
                </div>
              )}
              <span className="truncate">{user?.firstName} {user?.lastName}</span>
            </div>
          ) : null}
          {user?.canSwitchAdmin && (
            <div className="flex px-0.5 pb-1">
              <button 
                onClick={() => switchRole(user.role === 'ADMIN' ? 'STAFF' : 'ADMIN')}
                className={`w-full flex items-center justify-center px-1.5 py-1 text-[10.5px] font-semibold tracking-normal whitespace-nowrap rounded-md transition-colors ${
                  isLight
                    ? 'bg-[#F0F9FC] text-[#15698F] hover:bg-[#E1F3F9] border border-[#2196A6]/35 shadow-2xs'
                    : 'bg-brand-teal/10 text-brand-teal hover:bg-brand-teal/20 border border-brand-teal/30'
                }`}
              >
                <RefreshCw className="w-3 h-3 mr-1.5 shrink-0" /> 
                {!isDesktopSidebarCollapsed || isMobileMenuOpen ? (user.role === 'ADMIN' ? 'Switch to Staff' : 'Switch to Admin') : ''}
              </button>
            </div>
          )}
          <div className={isDesktopSidebarCollapsed && !isMobileMenuOpen ? "flex flex-col space-y-1" : "flex items-center space-x-1"}>
            <NavLink replace={true} to="/profile" className={(props: {isActive: boolean}) => `${getNavClasses(props)} ${isDesktopSidebarCollapsed && !isMobileMenuOpen ? 'w-full' : 'flex-1'}`} title="Profile">
              <User className={`w-4 h-4 shrink-0 ${isDesktopSidebarCollapsed && !isMobileMenuOpen ? '' : 'mr-2'}`} /> {!isDesktopSidebarCollapsed || isMobileMenuOpen ? 'Profile' : ''}
            </NavLink>
          </div>
          <button
            onClick={logout}
            className={`flex items-center px-2 py-1.5 text-xs font-semibold tracking-normal whitespace-nowrap transition-all duration-200 rounded-lg w-full ${
              isLight
                ? 'text-[#1D4663] hover:text-[#DC2626] hover:bg-red-50/90 [&>svg]:text-[#1E91A3] hover:[&>svg]:text-[#DC2626]'
                : 'text-[#8B949E] hover:text-[#E6EDF3] hover:bg-white/[0.03] [&>svg]:text-[#8B949E] hover:[&>svg]:text-white'
            } ${isDesktopSidebarCollapsed && !isMobileMenuOpen ? "justify-center !px-2" : ""}`}
            title="Sign Out"
          >
            <LogOut className={`w-4 h-4 shrink-0 ${isDesktopSidebarCollapsed && !isMobileMenuOpen ? '' : 'mr-2'}`} /> {!isDesktopSidebarCollapsed || isMobileMenuOpen ? 'Sign Out' : ''}
          </button>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 flex flex-col overflow-hidden print:overflow-visible bg-brand-bg print:bg-white relative">
        {!location.pathname.includes('/email') && (
          <header className="h-12 shrink-0 border-b border-border-subtle bg-brand-bg/80 hith-light-header text-[#E6EDF3] backdrop-blur-md items-center justify-between gap-3 px-4 md:px-6 hidden md:flex sticky top-0 z-[100] print:hidden relative">
            {/* Admin Multitasking Workspace Tabs Strip */}
            {isAdmin ? (
              <div className="flex items-center gap-1.5 min-w-0 flex-1 overflow-x-auto no-scrollbar py-1">
                {workspaceTabs.map((tab) => {
                  const isActiveTab = location.pathname === tab.path;
                  const meta = resolveWorkspaceTabMeta(tab.path);
                  return (
                    <div
                      key={tab.path}
                      role="button"
                      tabIndex={0}
                      onClick={() => {
                        if (!isActiveTab) navigate(tab.path);
                      }}
                      onAuxClick={(e) => {
                        if (e.button === 1 && !tab.pinned) {
                          handleCloseWorkspaceTab(e, tab.path);
                        }
                      }}
                      onKeyDown={(e) => {
                        if ((e.key === 'Enter' || e.key === ' ') && !isActiveTab) {
                          e.preventDefault();
                          navigate(tab.path);
                        }
                      }}
                      title={meta.label}
                      className={`group inline-flex items-center gap-1.5 h-7 px-2.5 rounded-md text-xs font-medium border transition-all shrink-0 max-w-[210px] cursor-pointer select-none ${
                        isActiveTab
                          ? (isLight
                              ? 'bg-white border-[#2196A6]/55 text-[#123B56] font-semibold shadow-[0_1px_4px_rgba(27,126,195,0.10),inset_0_-2px_0_0_#2196A6]'
                              : 'bg-brand-teal/15 border-brand-teal/45 text-white shadow-xs')
                          : (isLight
                              ? 'bg-[#F4F9FC] border-[#DCEAF4] text-[#45667E] hover:text-[#123B56] hover:bg-white hover:border-[#2196A6]/45'
                              : 'bg-white/[0.03] border-white/[0.07] text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06] hover:border-white/[0.14]')
                      }`}
                    >
                      {meta.kind === 'roster' ? (
                        <Calendar className={`w-3.5 h-3.5 shrink-0 ${isActiveTab ? 'text-brand-teal' : 'text-zinc-400'}`} />
                      ) : meta.kind === 'client' ? (
                        <Heart className={`w-3.5 h-3.5 shrink-0 ${isActiveTab ? (isLight ? 'text-rose-600' : 'text-rose-400') : (isLight ? 'text-rose-500/80' : 'text-rose-400/70')}`} />
                      ) : meta.kind === 'staff' ? (
                        <User className={`w-3.5 h-3.5 shrink-0 ${isActiveTab ? (isLight ? 'text-sky-600' : 'text-sky-400') : (isLight ? 'text-sky-600/80' : 'text-sky-400/70')}`} />
                      ) : meta.kind === 'budget' ? (
                        <DollarSign className={`w-3.5 h-3.5 shrink-0 ${isActiveTab ? (isLight ? 'text-emerald-600' : 'text-emerald-400') : (isLight ? 'text-emerald-600/80' : 'text-emerald-400/70')}`} />
                      ) : (
                        <Bookmark className={`w-3 h-3 shrink-0 ${isActiveTab ? 'text-brand-teal' : 'text-zinc-500'}`} />
                      )}
                      <span className="truncate">{meta.label}</span>
                      {!tab.pinned && (
                        <button
                          type="button"
                          onClick={(e) => handleCloseWorkspaceTab(e, tab.path)}
                          title="Close tab"
                          className="ml-0.5 p-0.5 rounded hover:bg-white/[0.12] text-zinc-500 hover:text-white transition-colors cursor-pointer shrink-0"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  );
                })}
                {workspaceTabs.length > 2 && (
                  <button
                    type="button"
                    onClick={() => {
                      setWorkspaceTabs([{ path: '/roster', pinned: true }]);
                      if (location.pathname !== '/roster') navigate('/roster');
                    }}
                    title="Close all extra tabs and return to Roster"
                    className="px-2 h-7 rounded-md text-[11px] font-medium text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.05] transition-colors shrink-0 cursor-pointer"
                  >
                    Clear tabs
                  </button>
                )}
              </div>
            ) : (
              <div />
            )}
            <div className="shrink-0">
              <DateTimer />
            </div>
          </header>
        )}
        <main className={`flex-1 ${location.pathname.includes('/travel-logs') || location.pathname.includes('/vehicles') || location.pathname.includes('/roster') || location.pathname.includes('/kiosk') || location.pathname.includes('/files') || location.pathname.includes('/chat') || location.pathname.includes('/email') || location.pathname.includes('/documents') || location.pathname.endsWith('/edit') || location.pathname === '/clients/new' ? 'overflow-hidden flex flex-col min-h-0' : 'overflow-auto'} print:overflow-visible ${location.pathname.includes('/files') || location.pathname.includes('/chat') || location.pathname.includes('/email') || location.pathname.includes('/documents') ? 'p-0' : location.pathname.includes('/roster') ? 'p-0 md:py-2 md:pl-4 md:pr-3' : location.pathname.includes('/kiosk') ? 'p-0 md:pt-4 md:pb-6 md:px-8' : 'p-4 md:pt-4 md:pb-6 md:px-8'} print:p-0 relative`}>
          {/* Admin Keep-Alive Roster: stays mounted in memory for 0ms instant switching while Staff Mobile PWA mounts fresh via Outlet */}
          {isAdmin && hasMountedAdminRoster && (
            <div className={isRosterRoute ? 'flex-1 flex flex-col min-h-0 h-full w-full' : 'hidden print:hidden'}>
              <RosterCalendar isKeepAliveVisible={isRosterRoute} />
            </div>
          )}
          {!(isAdmin && isRosterRoute) && (
            <React.Suspense
              fallback={
                <div className="flex-1 flex items-center justify-center p-8 text-zinc-400 text-sm">
                  Loading...
                </div>
              }
            >
              <Outlet />
            </React.Suspense>
          )}
        </main>
      </div>

      {/* Quick Links Floating Hover Tab */}
      {user?.role === 'ADMIN' && <QuickLinksDrawer />}
      <FloatingChatIcon />
    </div>
  );
}

function RosterRouteElement() {
  const { user } = useAuth();
  if (user?.role === 'ADMIN') {
    // Rendered persistently by Layout's Admin Keep-Alive container
    return null;
  }
  return <RosterCalendar />;
}

function ProtectedRoute({ children, adminOnly = false, staffOnly = false }: { children: React.ReactNode, adminOnly?: boolean, staffOnly?: boolean }) {
  const { user, isLoading } = useAuth();
  
  if (isLoading) {
    return <div className="flex h-screen w-full items-center justify-center bg-brand-bg text-[#8B949E]">Loading...</div>;
  }
  
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  
  if (adminOnly && user.role !== 'ADMIN') {
    return <Navigate to="/roster" replace />;
  }

  if (staffOnly && user.role !== 'STAFF') {
    return <Navigate to="/" replace />;
  }
  
  return <>{children}</>;
}

function RootRedirect() {
  return <Navigate to="/roster" replace />;
}

function ClientProgressNotesRedirect() {
  const pathParts = window.location.pathname.split('/');
  const clientId = pathParts[2] || '';
  return <Navigate to={clientId ? `/progress-notes?client=${encodeURIComponent(clientId)}` : '/progress-notes'} replace />;
}

export default function App() {

  React.useEffect(() => {
    const promptForNotifications = () => {
      if ('Notification' in window && Notification.permission === 'default') {
        Notification.requestPermission().catch(() => {});
      }
      document.removeEventListener('click', promptForNotifications);
    };
    
    document.addEventListener('click', promptForNotifications);
    return () => document.removeEventListener('click', promptForNotifications);
  }, []);

  React.useEffect(() => {
    fetch('/api/app-manifest.json').then(r => r.json()).then(data => {
      const link = document.querySelector("link[rel='apple-touch-icon']") as HTMLLinkElement;
      if (link && data.icons?.[0]?.src) {
        link.href = data.icons[0]?.src;
      }
      if (data.name) {
        document.title = data.name;
        const meta = document.querySelector("meta[name='apple-mobile-web-app-title']") as HTMLMetaElement;
        if(meta) meta.content = data.short_name || data.name;
      }
    }).catch(console.error);
  }, []);

  return (
    <ErrorBoundary>
      <ThemeProvider>
        <AuthProvider>
          <BrowserRouter>
            <ChatNotificationProvider>
              <UniversalPWAInstall />
              <React.Suspense
                fallback={
                  <div className="flex h-screen w-full items-center justify-center bg-brand-bg text-[#8B949E]">
                    Loading...
                  </div>
                }
              >
              <Routes>
                <Route path="/login" element={<Login />} />
                <Route path="/forgot-password" element={<ForgotPasswordView />} />
                <Route path="/reset-password/:token" element={<ResetPasswordView />} />
                <Route path="/invite/:token" element={<StaffInviteAcceptView />} />
                <Route path="/shifts/claim/:id" element={<ClaimShiftView />} />
                <Route path="/kiosk/wallboard" element={<WallboardView />} />
                <Route path="/" element={<ProtectedRoute><RootRedirect /></ProtectedRoute>} />
                <Route path="/clients/:id/progress-notes" element={<ProtectedRoute><ClientProgressNotesRedirect /></ProtectedRoute>} />

                {/* Persistent Shell Layout across authenticated pages (avoids tearing down sidebar/widgets on every route change) */}
                <Route element={<ProtectedRoute><Layout /></ProtectedRoute>}>
                  <Route path="/email" element={<ProtectedRoute adminOnly><EmailView /></ProtectedRoute>} />
                  <Route path="/chat" element={<ChatView />} />
                  <Route path="/travel-logs" element={<TravelLogsView />} />
                  <Route path="/vehicles" element={<VehiclesView />} />
                  <Route path="/roster" element={<RosterRouteElement />} />
                  <Route path="/staff" element={<ProtectedRoute adminOnly><StaffClientsView type="STAFF" /></ProtectedRoute>} />
                  <Route path="/staff/:id" element={<ProtectedRoute adminOnly><StaffDashboardView /></ProtectedRoute>} />
                  <Route path="/staff/:id/documents" element={<ProtectedRoute adminOnly><StaffDocumentsView /></ProtectedRoute>} />
                  <Route path="/clients" element={<ProtectedRoute adminOnly><StaffClientsView type="CLIENTS" /></ProtectedRoute>} />
                  <Route path="/clients/new" element={<ProtectedRoute adminOnly><ClientProfileEditView /></ProtectedRoute>} />
                  <Route path="/clients/:id" element={<ProtectedRoute adminOnly><ClientDashboardView /></ProtectedRoute>} />
                  <Route path="/clients/:id/edit" element={<ProtectedRoute adminOnly><ClientProfileEditView /></ProtectedRoute>} />
                  <Route path="/clients/:id/budget" element={<ProtectedRoute adminOnly><ClientBudgetSwitchboard /></ProtectedRoute>} />
                  <Route path="/clients/:id/documents" element={<ProtectedRoute adminOnly><ClientDocumentsView /></ProtectedRoute>} />
                  <Route path="/providers" element={<ProtectedRoute adminOnly><StaffClientsView type="PROVIDERS" /></ProtectedRoute>} />
                  <Route path="/suppliers" element={<ProtectedRoute adminOnly><StaffClientsView type="CONTRACTORS" /></ProtectedRoute>} />
                  <Route path="/contractors" element={<ProtectedRoute adminOnly><StaffClientsView type="CONTRACTORS" /></ProtectedRoute>} />
                  <Route path="/services" element={<ProtectedRoute adminOnly><StaffClientsView type="CONTRACTORS" /></ProtectedRoute>} />
                  <Route path="/invoices" element={<ProtectedRoute adminOnly><InvoicingView /></ProtectedRoute>} />
                  <Route path="/care-management" element={<ProtectedRoute adminOnly><CareManagementView /></ProtectedRoute>} />
                  <Route path="/activity" element={<ProtectedRoute adminOnly><StaffActivityReport /></ProtectedRoute>} />
                  <Route path="/progress-notes" element={<ProgressNotesView />} />
                  <Route path="/compliance" element={<ProtectedRoute adminOnly><ComplianceDashboard /></ProtectedRoute>} />
                  <Route path="/files" element={<FilesView />} />
                  <Route path="/training" element={<TrainingView />} />
                  <Route path="/onboarding" element={<ProtectedRoute staffOnly><OnboardingView /></ProtectedRoute>} />
                  <Route path="/admin-onboarding" element={<ProtectedRoute adminOnly><AdminOnboardingHub /></ProtectedRoute>} />
                  <Route path="/settings" element={<ProtectedRoute adminOnly><SettingsView /></ProtectedRoute>} />
                  <Route path="/profile" element={<ProfileView />} />
                </Route>
              </Routes>
            </React.Suspense>
            </ChatNotificationProvider>
          </BrowserRouter>
        </AuthProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

