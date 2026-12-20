import React, { useState, useEffect, useRef } from 'react';
import { useAuth } from '../../context/AuthContext';
import {  Upload, FileDown, Plus, Save, X, Database, CheckSquare, ExternalLink, Download , RefreshCw, MessageSquare, Send, Smartphone, AlertCircle, CheckCircle2, Info, Building2, Award, Cloud, Pencil, Trash2, FolderPlus, ChevronUp, ChevronDown, Check, KeyRound, Eye, Sun, Moon } from 'lucide-react';
import DatabaseSettings from './DatabaseSettings';
import PayItemsSettings from './PayItemsSettings';
import FundingTypesSettings from './FundingTypesSettings';
import EmailWidgetSettings from './EmailWidgetSettings';
import XeroSettings from './XeroSettings';
import SharePointSettings from './SharePointSettings';
import ExternalApiSettings from './ExternalApiSettings';
import { useLocalStorage } from '../../hooks/useLocalStorage';

export default function SettingsView() {
  const { token, user, updateSettings } = useAuth();
  const [activeTab, setActiveTab] = useLocalStorage<'GENERAL' | 'BILLING' | 'NDIS' | 'HOME_CARE' | 'BRANDING' | 'CHAT' | 'EMAIL' | 'EMAIL_WIDGET' | 'FUNDING_TYPES' | 'DATABASE' | 'AWARD_RATES' | 'SMS' | 'XERO' | 'SHAREPOINT' | 'EXTERNAL_API'>('settings_active_tab', 'GENERAL');

  useEffect(() => {
    if ((activeTab as string) === 'AI') {
      setActiveTab('GENERAL');
    }
  }, [activeTab, setActiveTab]);
  const [ndisServices, setNdisServices] = useState<any[]>([]);
  const [homeCareServices, setHomeCareServices] = useState<any[]>([]);
  const [services, setServices] = useState<any[]>([]);
  const [priceLists, setPriceLists] = useState<any[]>([]);
  const [showPriceListModal, setShowPriceListModal] = useState(false);
  const [showEditPriceListModal, setShowEditPriceListModal] = useState(false);
  const [editingPriceList, setEditingPriceList] = useState<any>(null);
  const [priceListForm, setPriceListForm] = useState({ name: '', isMaster: false, effectiveDate: '', createdDate: '' });
  const [priceListFile, setPriceListFile] = useState<File | null>(null);
  const [savingCategoryIds, setSavingCategoryIds] = useState<Set<string>>(new Set());
  const [savedCategoryIds, setSavedCategoryIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(false);
  const [generalLoading, setGeneralLoading] = useState(false);
  const [testingEmailType, setTestingEmailType] = useState<'system' | 'invoices' | null>(null);
  const [testEmailResult, setTestEmailResult] = useState<{success: boolean, message: string, details?: string} | null>(null);

  const [testSmsMobile, setTestSmsMobile] = useState('');
  const [testSmsIncludeUrl, setTestSmsIncludeUrl] = useState(false);
  const [testSmsLoading, setTestSmsLoading] = useState(false);
  const [testSmsResult, setTestSmsResult] = useState<any>(null);
  const [clicksendStatusLoading, setClicksendStatusLoading] = useState(false);
  const [clicksendStatus, setClicksendStatus] = useState<any>(null);
  const [clicksendStatusError, setClicksendStatusError] = useState<string | null>(null);

  const handleCheckClicksendStatus = async () => {
    setClicksendStatusLoading(true);
    setClicksendStatusError(null);
    try {
      const res = await fetch('/api/settings/clicksend/status', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const data = await res.json();
      if (res.ok) {
        setClicksendStatus(data);
      } else {
        setClicksendStatusError(data.error || 'Failed to check ClickSend status');
      }
    } catch (err: any) {
      setClicksendStatusError(err.message || 'Network error querying ClickSend');
    } finally {
      setClicksendStatusLoading(false);
    }
  };

  const handleSendTestSms = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!testSmsMobile) return;
    setTestSmsLoading(true);
    setTestSmsResult(null);
    try {
      const res = await fetch('/api/settings/test-sms', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          mobile: testSmsMobile,
          includeUrl: testSmsIncludeUrl,
          username: settings.clicksend_username,
          apiKey: settings.clicksend_api_key
        })
      });
      const data = await res.json();
      setTestSmsResult(data);
    } catch (err: any) {
      setTestSmsResult({ error: err.message || 'Failed to dispatch test SMS' });
    } finally {
      setTestSmsLoading(false);
    }
  };

  const handleTestEmail = async (type: 'system' | 'invoices') => {
    setTestingEmailType(type);
    setTestEmailResult(null);
    try {
      const res = await fetch('/api/settings/test-email', {
        method: 'POST',
        headers: { 
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ type, settings })
      });
      const data = await res.json();
      if (res.ok) {
        setTestEmailResult({ success: true, message: data.message });
      } else {
        setTestEmailResult({ success: false, message: data.error, details: data.details });
      }
    } catch (e: any) {
      setTestEmailResult({ success: false, message: e.message || 'Network error occurred' });
    } finally {
      setTestingEmailType(null);
    }
  };
  const [settings, setSettings] = useState({
    businessName: '',
    abn: '',
    businessAddress: '',
    contactEmail: '',
    contactPhone: '',
    timezone: 'Australia/Perth',
    invoicePrefix: 'INV-',
    ndisInvoicePrefix: 'INV-',
    hcInvoicePrefix: 'HC-',
    cancellationNoticePeriod: '24',
    smtpHost: '',
    smtpPort: '587',
    smtpUser: '',
    smtpPass: '',
    smtpFrom: '',
    smtpSecure: false,
    smtpSecurity: 'STARTTLS',
    smtpHostInvoices: '',
    smtpPortInvoices: '587',
    smtpUserInvoices: '',
    smtpPassInvoices: '',
    smtpFromInvoices: '',
    smtpSecurityInvoices: 'STARTTLS',
    clicksend_username: '',
    clicksend_api_key: '',
    invoiceEmailSignature: `<table cellpadding="0" cellspacing="0" border="0" style="font-family: Arial, Helvetica, sans-serif; font-size: 14px; line-height: 1.5; max-width: 450px;">
  <tbody><tr>
    <td style="padding-bottom: 20px;">
      <span style="margin-bottom: 8px; display: block;">Best regards,</span><br>
      <strong style="font-size: 16px;">Matt Willis</strong><br>
      <span>Registered Nurse / Director</span><br>
      <strong style="color: #1a8cff; font-size: 14px;">Happy in the Home</strong><br>
      <span style="font-size: 13px; margin-top: 6px; display: block;">
        <a href="tel:0448909774" style="text-decoration: none; color: inherit;">0448909774</a> | 
        <a href="mailto:info@happyinthehome.org" style="color: #1a8cff; text-decoration: none;">info@happyinthehome.org</a>
      </span>
    </td>
  </tr>
  <tr>
    <td style="padding-bottom: 12px;">
      <img src="https://i.imgur.com/s6Z6Dhx.png" alt="Happy in the Home Logo" width="540" style="display: block; border: none; width: 600px; height: auto;">
    </td>
  </tr>
  <tr>
    <td>
      <span style="font-size: 12px; font-style: italic; line-height: 1.4; display: block; opacity: 0.8;">
        We acknowledge the Traditional Custodians of the Geraldton region, the Amangu people of the Yamatji Nation, and pay our respects to their Elders past, present, and emerging.
      </span>
    </td>
  </tr>
</tbody></table>`,
    
    bankName: 'National Australia Bank',
    bankAccountName: 'Happy in the Home',
    bankBsb: '086-554',
    bankAcc: '506627847',
    nabApcaUserId: '',
    invoicingFrequency: 'Weekly',
    invoicingStartDay: 'Monday',
    payrunFrequency: 'Fortnightly',
    payrunStartDay: 'Monday',
    paymentDueDays: 7,
    max_early_clockin_minutes: 180,
    ndisRegion: 'NSW',
    giphyApiKey: '1DZoHBs8dDry795Nu0JqbYMYXuhcmrRo',
    state: 'WA',
    websiteLogo: '',
    letterheadLogo: '',
    pwaIcon192: '',
    pwaIcon512: '',
    chatBackgroundImage: '',
    chatBackgroundOpacity: '100',
    chatBackgroundTint: '#000000'
  });
  const [successMsg, setSuccessMsg] = useState('');
  const [chatMediaFiles, setChatMediaFiles] = useState<any[]>([]);

  const REGIONS = ['ACT', 'NSW', 'NT', 'QLD', 'SA', 'TAS', 'VIC', 'WA', 'Remote', 'Very Remote'];
  const STATES = ['ACT', 'NSW', 'NT', 'QLD', 'SA', 'TAS', 'VIC', 'WA'];
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [region, setRegion] = useState('NSW');
  const [homeCareSubTab, setHomeCareSubTab] = useState<'PRICING' | 'FUNDING'>('PRICING');
  const authSettings = useAuth().settings;
  
  const DEFAULT_HOME_CARE_GROUPS = [
    'Equipment and Products',
    'Social support and community engagement',
    'Transport',
    'Home or community general respite',
    'Home Adjustments',
    'Therapeutic services for independent living',
    'Domestic assistance',
    'Home maintenance and repairs',
    'Meals',
    'Personal care',
    'Nursing care',
    'Allied health and therapy',
    'Nutrition'
  ];

  const DEFAULT_HOME_CARE_FUNDING_STREAMS = [
    { code: 'ON', name: 'ON Ongoing Funds', isDefault: true },
    { code: 'HC', name: 'HC Home Care Account', isDefault: true },
    { code: 'RC', name: 'RC Restorative Care Pathway', isDefault: true },
    { code: 'EL', name: 'EL End of Life Pathway', isDefault: true },
    { code: 'AT', name: 'AT Assistive Technology', isDefault: true },
    { code: 'HM', name: 'HM Home Modifications', isDefault: true },
    { code: 'AS', name: 'AS Assistive Technology Specific Needs', isDefault: true },
    { code: 'VC', name: 'VC Voluntary Contributions', isDefault: true }
  ];

  const [homeCareGroups, setHomeCareGroups] = useState<string[]>(DEFAULT_HOME_CARE_GROUPS);
  const [homeCareFundingStreams, setHomeCareFundingStreams] = useState<Array<{ code: string; name: string; isDefault?: boolean }>>(DEFAULT_HOME_CARE_FUNDING_STREAMS);
  const [showManageGroupsModal, setShowManageGroupsModal] = useState(false);
  const [newGroupNameInput, setNewGroupNameInput] = useState('');
  const [editingGroupIndex, setEditingGroupIndex] = useState<number | null>(null);
  const [editingGroupText, setEditingGroupText] = useState('');
  const [savingGroups, setSavingGroups] = useState(false);

  const [showAddServiceModal, setShowAddServiceModal] = useState(false);
  const [editingServiceId, setEditingServiceId] = useState<number | null>(null);
  const [openFundingStreamDropdownId, setOpenFundingStreamDropdownId] = useState<string | number | null>(null);
  const [isAddingInlineGroup, setIsAddingInlineGroup] = useState(false);
  const [inlineNewGroupName, setInlineNewGroupName] = useState('');
  const [creatingService, setCreatingService] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [newServiceForm, setNewServiceForm] = useState({
    name: '',
    service_group: 'Equipment and Products',
    service_category: 'Independence',
    funding_stream: '',
    unit: 'Hour',
    rates_json: {
      'Weekday': 0,
      'Weekday (Non-Standard)': 0,
      'Saturday': 0,
      'Sunday': 0,
      'Public Holiday': 0
    }
  });

  const fetchHomeCareGroups = async () => {
    try {
      const res = await fetch('/api/settings/home-care-groups', {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.groups) && data.groups.length > 0) {
          setHomeCareGroups(data.groups);
        }
      }
    } catch (e) {
      console.error('Failed to load home care groups', e);
    }
  };

  const fetchHomeCareFundingStreams = async () => {
    try {
      const res = await fetch('/api/settings/home-care-funding-streams', {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.streams) && data.streams.length > 0) {
          setHomeCareFundingStreams(data.streams);
        }
      }
    } catch (e) {
      console.error('Failed to load home care funding streams', e);
    }
  };

  useEffect(() => {
    if (authSettings?.ndisRegion && authSettings.ndisRegion !== region) {
      setRegion(authSettings.ndisRegion);
    }
  }, [authSettings?.ndisRegion]);

  const handleRegionChange = async (newRegion: string) => {
    setRegion(newRegion);
    try {
      await fetch('/api/settings', {
        method: 'PUT',
        headers: { 
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}` 
        },
        body: JSON.stringify({ ...settings, ndisRegion: newRegion })
      });
      updateSettings({ ...authSettings, ndisRegion: newRegion });
    } catch(e) {
      console.error('Failed to save region', e);
    }
  };

  useEffect(() => {
    if (activeTab === 'GENERAL' || activeTab === 'BILLING' || activeTab === 'BRANDING' || activeTab === 'EMAIL' || activeTab === 'CHAT' || activeTab === 'SMS') fetchSettings();
    if (activeTab === 'CHAT') fetchChatMediaFiles();
    if (activeTab === 'NDIS') {
      fetchServices('NDIS');
      fetchPriceLists();
    }
    if (activeTab === 'HOME_CARE') {
      fetchServices('HOME_CARE');
      fetchHomeCareGroups();
      fetchHomeCareFundingStreams();
    }
  }, [activeTab]);

  useEffect(() => {
    if (activeTab === 'HOME_CARE' && homeCareSubTab === 'PRICING') {
      fetchServices('HOME_CARE');
      fetchHomeCareGroups();
      fetchHomeCareFundingStreams();
    }
  }, [activeTab, homeCareSubTab]);

  const fetchPriceLists = async () => {
    try {
      const res = await fetch('/api/settings/price_lists', {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        setPriceLists(await res.json());
      }
    } catch (e) {
      console.error(e);
    }
  };

  const fetchSettings = async () => {
    try {
      const res = await fetch('/api/settings', {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setSettings(prev => ({ ...prev, ...data }));
      }
    } catch (e) {
      console.error(e);
    }
  };

  const fetchChatMediaFiles = async () => {
    try {
      const res = await fetch('/api/files', {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setChatMediaFiles(data.filter((f: any) => f.folder_path === '/Settings/Chat'));
      }
    } catch (e) {
      console.error(e);
    }
  };

  
  const [signaturePreviewTheme, setSignaturePreviewTheme] = useState<'light' | 'dark'>('light');

  const buildSignaturePreviewSrcDoc = (rawHtml: string, theme: 'light' | 'dark') => {
    const sanitized = String(rawHtml || '')
      .replace(/<\s*(script|iframe|object|embed|applet|meta|base)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, '')
      .replace(/<\s*(script|iframe|object|embed|applet|meta|base)[^>]*\/?>/gi, '')
      .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
      .replace(/(href|src)\s*=\s*(["'])\s*(?:javascript|vbscript):[\s\S]*?\2/gi, '$1=$2#$2');

    const bg = theme === 'light' ? '#ffffff' : '#161b22';
    const fg = theme === 'light' ? '#1f2937' : '#e6edf3';
    const muted = theme === 'light' ? '#6b7280' : '#8b949e';

    const bodyContent = sanitized.trim()
      ? sanitized
      : `<p style="color:${muted};font-style:italic;margin:0;font-size:13px;">Enter HTML above to preview your invoice email signature.</p>`;

    return `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src https: http: data:; style-src 'unsafe-inline';" />
    <style>
      html, body {
        margin: 0;
        padding: 16px;
        background: ${bg};
        color: ${fg};
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, Helvetica, sans-serif;
        font-size: 14px;
        line-height: 1.5;
        box-sizing: border-box;
      }
      img { max-width: 100%; height: auto; }
      a { pointer-events: none; }
    </style>
  </head>
  <body>${bodyContent}</body>
</html>`;
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setGeneralLoading(true);
    setSuccessMsg('');
    try {
      const res = await fetch('/api/settings', {
        method: 'PUT',
        headers: { 
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}` 
        },
        body: JSON.stringify(settings)
      });
      if (res.ok) {
        const data = await res.json();
        setSuccessMsg('Settings saved successfully.');
        setTimeout(() => setSuccessMsg(''), 3000);
        if (data.settings) {
          setSettings(data.settings);
          updateSettings(data.settings);
        } else {
          updateSettings(settings); // Fallback
        }
      }
    } catch (e) {
      console.error(e);
    } finally {
      setGeneralLoading(false);
    }
  };

  const fetchServices = async (type: string) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/services?type=${type}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setServices(data);
        if (type === 'NDIS') {
          setNdisServices(data);
        } else if (type === 'HOME_CARE') {
          setHomeCareServices(data);
        }
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const handleCategoryChange = async (id: string, category: string) => {
    // Optimistic UI update
    setServices(prev => prev.map(s => s.id === id ? { ...s, service_category: category } : s));
    setHomeCareServices(prev => prev.map(s => s.id === id ? { ...s, service_category: category } : s));
    setSavingCategoryIds(prev => new Set([...prev, id]));
    
    try {
      const res = await fetch(`/api/settings/services/${id}/category`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ service_category: category })
      });

      if (res.ok) {
        setSavingCategoryIds(prev => {
          const next = new Set(prev);
          next.delete(id);
          return next;
        });
        setSavedCategoryIds(prev => new Set([...prev, id]));
        setTimeout(() => {
          setSavedCategoryIds(prev => {
            const next = new Set(prev);
            next.delete(id);
            return next;
          });
        }, 2000);
      } else {
        // Revert on error - assuming we want to re-fetch if it fails, or just let them try again.
        console.error('Failed to update category');
        fetchServices(activeTab === 'NDIS' ? 'NDIS' : 'HOME_CARE');
        setSavingCategoryIds(prev => {
          const next = new Set(prev);
          next.delete(id);
          return next;
        });
      }
    } catch (e) {
      console.error(e);
      setSavingCategoryIds(prev => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
      fetchServices(activeTab === 'NDIS' ? 'NDIS' : 'HOME_CARE');
    }
  };

  const handleFundingStreamChange = async (id: string, funding_stream: string) => {
    setServices(prev => prev.map(s => s.id === id ? { ...s, funding_stream } : s));
    setHomeCareServices(prev => prev.map(s => s.id === id ? { ...s, funding_stream } : s));
    setSavingCategoryIds(prev => new Set([...prev, id]));

    try {
      const res = await fetch(`/api/settings/services/${id}/funding-stream`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ funding_stream })
      });

      if (res.ok) {
        setSavingCategoryIds(prev => {
          const next = new Set(prev);
          next.delete(id);
          return next;
        });
        setSavedCategoryIds(prev => new Set([...prev, id]));
        setTimeout(() => {
          setSavedCategoryIds(prev => {
            const next = new Set(prev);
            next.delete(id);
            return next;
          });
        }, 2000);
      } else {
        console.error('Failed to update funding stream');
        fetchServices(activeTab === 'NDIS' ? 'NDIS' : 'HOME_CARE');
        setSavingCategoryIds(prev => {
          const next = new Set(prev);
          next.delete(id);
          return next;
        });
      }
    } catch (e) {
      console.error(e);
      setSavingCategoryIds(prev => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
      fetchServices(activeTab === 'NDIS' ? 'NDIS' : 'HOME_CARE');
    }
  };

  const parseFundingStreamCodes = (raw?: string | null): string[] => {
    if (!raw) return [];
    return String(raw)
      .split(',')
      .map(c => c.trim().toUpperCase())
      .filter(Boolean);
  };

  const formatCanonicalFundingStreams = (codes: string[]): string => {
    const unique = Array.from(new Set(codes.map(c => c.trim().toUpperCase()).filter(Boolean)));
    const orderMap = new Map(homeCareFundingStreams.map((fs, idx) => [fs.code.toUpperCase(), idx]));
    unique.sort((a, b) => {
      const idxA = orderMap.has(a) ? orderMap.get(a)! : 999;
      const idxB = orderMap.has(b) ? orderMap.get(b)! : 999;
      if (idxA !== idxB) return idxA - idxB;
      return a.localeCompare(b);
    });
    return unique.join(',');
  };

  const toggleServiceFundingStreamCode = (currentRaw: string, code: string): string => {
    const currentCodes = parseFundingStreamCodes(currentRaw);
    const upper = code.trim().toUpperCase();
    const nextCodes = currentCodes.includes(upper)
      ? currentCodes.filter(c => c !== upper)
      : [...currentCodes, upper];
    return formatCanonicalFundingStreams(nextCodes);
  };

  const getDefaultFundingStreamForGroup = (groupName?: string | null, serviceName?: string | null): string => {
    const grp = String(groupName || '').trim().toLowerCase();
    const nm = String(serviceName || '').trim().toLowerCase();
    if (
      grp === 'equipment and products' ||
      nm.includes('assistive technology') ||
      nm === 'mobility products' ||
      nm === 'domestic life products' ||
      nm === 'managing body functions' ||
      nm === 'self-care products' ||
      nm === 'communication and information management products'
    ) {
      return 'HC,AT';
    }
    if (grp === 'home adjustments' || nm.includes('home modification')) {
      return 'HC,HM';
    }
    return 'ON,HC';
  };

  const handleOpenAddServiceModal = (preselectedGroup?: string) => {
    const initialGroup = preselectedGroup || homeCareGroups[0] || 'Equipment and Products';
    setEditingServiceId(null);
    setIsAddingInlineGroup(false);
    setInlineNewGroupName('');
    setNewServiceForm({
      name: '',
      service_group: initialGroup,
      service_category: 'Independence',
      funding_stream: getDefaultFundingStreamForGroup(initialGroup),
      unit: initialGroup === 'Equipment and Products' || initialGroup === 'Home Adjustments' ? 'Each' : 'Hour',
      rates_json: {
        'Weekday': 0,
        'Weekday (Non-Standard)': 0,
        'Saturday': 0,
        'Sunday': 0,
        'Public Holiday': 0
      }
    });
    setShowAddServiceModal(true);
  };

  const handleOpenEditServiceModal = (service: any) => {
    let parsedRates = {
      'Weekday': 0,
      'Weekday (Non-Standard)': 0,
      'Saturday': 0,
      'Sunday': 0,
      'Public Holiday': 0
    };
    try {
      if (service.rates_json) {
        const raw = typeof service.rates_json === 'string' ? JSON.parse(service.rates_json) : service.rates_json;
        parsedRates = {
          'Weekday': raw['Weekday'] !== undefined ? Number(raw['Weekday']) || 0 : Number(service.rate) || 0,
          'Weekday (Non-Standard)': raw['Weekday (Non-Standard)'] !== undefined ? Number(raw['Weekday (Non-Standard)']) || 0 : 0,
          'Saturday': raw['Saturday'] !== undefined ? Number(raw['Saturday']) || 0 : 0,
          'Sunday': raw['Sunday'] !== undefined ? Number(raw['Sunday']) || 0 : 0,
          'Public Holiday': raw['Public Holiday'] !== undefined ? Number(raw['Public Holiday']) || 0 : 0
        };
      } else if (service.rate) {
        parsedRates['Weekday'] = Number(service.rate) || 0;
      }
    } catch (e) {}

    const groupVal = service.service_group || homeCareGroups[0] || 'Equipment and Products';

    setEditingServiceId(service.id);
    setIsAddingInlineGroup(false);
    setInlineNewGroupName('');
    setNewServiceForm({
      name: service.name || '',
      service_group: groupVal,
      service_category: service.service_category || 'Independence',
      funding_stream: service.funding_stream || getDefaultFundingStreamForGroup(groupVal, service.name),
      unit: service.unit || 'Hour',
      rates_json: parsedRates
    });
    setShowAddServiceModal(true);
  };

  const handleDeleteService = async (service: any) => {
    if (!window.confirm(`Are you sure you want to remove "${service.name}" (${service.code})?`)) return;
    try {
      const res = await fetch(`/api/settings/services/${service.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        setServices(prev => prev.filter(s => s.id !== service.id));
        setHomeCareServices(prev => prev.filter(s => s.id !== service.id));
        setSuccessMsg(`Removed service "${service.name}".`);
        setTimeout(() => setSuccessMsg(''), 3000);
      }
    } catch (e) {
      console.error('Failed to delete service:', e);
    }
  };

  const handlePersistHomeCareGroups = async (updatedGroups: string[], renamedFrom?: string, renamedTo?: string) => {
    setSavingGroups(true);
    try {
      const res = await fetch('/api/settings/home-care-groups', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ groups: updatedGroups, renamedFrom, renamedTo })
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.groups)) {
          setHomeCareGroups(data.groups);
        }
        if (renamedFrom && renamedTo && renamedFrom !== renamedTo) {
          setServices(prev => prev.map(s => s.service_group === renamedFrom ? { ...s, service_group: renamedTo } : s));
          setHomeCareServices(prev => prev.map(s => s.service_group === renamedFrom ? { ...s, service_group: renamedTo } : s));
        }
      }
    } catch (e) {
      console.error('Failed to save Home Care groups:', e);
    } finally {
      setSavingGroups(false);
    }
  };

  const handleAddNewGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newGroupNameInput.trim();
    if (!trimmed) return;
    if (homeCareGroups.some(g => g.toLowerCase() === trimmed.toLowerCase())) {
      setNewGroupNameInput('');
      return;
    }
    const next = [...homeCareGroups, trimmed];
    setNewGroupNameInput('');
    await handlePersistHomeCareGroups(next);
  };

  const handleConfirmRenameGroup = async (idx: number) => {
    const oldName = homeCareGroups[idx];
    const trimmed = editingGroupText.trim();
    setEditingGroupIndex(null);
    setEditingGroupText('');
    if (!trimmed || trimmed === oldName) return;
    const next = homeCareGroups.map((g, i) => (i === idx ? trimmed : g));
    await handlePersistHomeCareGroups(next, oldName, trimmed);
  };

  const handleMoveGroup = async (idx: number, direction: -1 | 1) => {
    const targetIdx = idx + direction;
    if (targetIdx < 0 || targetIdx >= homeCareGroups.length) return;
    const next = [...homeCareGroups];
    const temp = next[idx];
    next[idx] = next[targetIdx];
    next[targetIdx] = temp;
    setHomeCareGroups(next);
    await handlePersistHomeCareGroups(next);
  };

  const handleDeleteGroup = async (groupName: string) => {
    const countInGroup = filteredHomeCareServices.filter(s => (s.service_group || '') === groupName).length;
    if (countInGroup > 0) {
      if (!window.confirm(`"${groupName}" currently contains ${countInGroup} service(s). If you remove this category from the list, those services will appear under "Other / Custom Services" until reassigned. Continue?`)) {
        return;
      }
    }
    const next = homeCareGroups.filter(g => g !== groupName);
    await handlePersistHomeCareGroups(next);
  };

  const handleAddCustomService = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newServiceForm.name.trim()) return;

    const finalGroup = isAddingInlineGroup && inlineNewGroupName.trim()
      ? inlineNewGroupName.trim()
      : newServiceForm.service_group;

    setCreatingService(true);
    try {
      const isEditing = editingServiceId !== null;
      const url = isEditing ? `/api/settings/services/${editingServiceId}` : '/api/settings/services';
      const method = isEditing ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          name: newServiceForm.name.trim(),
          service_group: finalGroup,
          service_category: newServiceForm.service_category,
          funding_stream: newServiceForm.funding_stream,
          unit: newServiceForm.unit,
          rates_json: newServiceForm.rates_json,
          type: activeTab === 'NDIS' ? 'NDIS' : 'HOME_CARE'
        })
      });

      if (res.ok) {
        const savedService = await res.json();
        if (finalGroup && !homeCareGroups.includes(finalGroup)) {
          setHomeCareGroups(prev => [...prev, finalGroup]);
        }
        if (isEditing) {
          setServices(prev => prev.map(s => s.id === savedService.id ? savedService : s));
          if (activeTab === 'HOME_CARE') {
            setHomeCareServices(prev => prev.map(s => s.id === savedService.id ? savedService : s));
          } else {
            setNdisServices(prev => prev.map(s => s.id === savedService.id ? savedService : s));
          }
        } else {
          setServices(prev => [...prev, savedService]);
          if (activeTab === 'HOME_CARE') {
            setHomeCareServices(prev => [...prev, savedService]);
          } else {
            setNdisServices(prev => [...prev, savedService]);
          }
        }
        setShowAddServiceModal(false);
        setEditingServiceId(null);
        setIsAddingInlineGroup(false);
        setInlineNewGroupName('');
        setSuccessMsg(isEditing ? 'Service updated successfully!' : 'Custom service created successfully!');
        setTimeout(() => setSuccessMsg(''), 3000);
      } else {
        console.error('Failed to save service');
      }
    } catch (error) {
      console.error('Error saving service:', error);
    } finally {
      setCreatingService(false);
    }
  };

  const handleExportPricing = async () => {
    try {
      const res = await fetch('/api/settings/services/export', {
        headers: {
          Authorization: `Bearer ${token}`
        }
      });
      if (!res.ok) throw new Error('Export failed');
      
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'home_care_pricing_export.xlsx';
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
    } catch (error) {
      console.error('Export error:', error);
      alert('Failed to export pricing. Please try again.');
    }
  };

  const handleExportNdisPricing = async () => {
    try {
      const res = await fetch('/api/settings/services/export-ndis', {
        headers: {
          Authorization: `Bearer ${token}`
        }
      });
      if (!res.ok) throw new Error('Export failed');
      
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'ndis_pricing_export.xlsx';
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
    } catch (error) {
      console.error('Export error:', error);
      alert('Failed to export NDIS pricing. Please try again.');
    }
  };

  const handleArchiveCurrentPricing = async () => {
    const name = prompt("Enter a name for the archived price list:");
    if (!name) return;
    
    setLoading(true);
    try {
      const res = await fetch('/api/settings/price_lists/archive', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}` 
        },
        body: JSON.stringify({ name })
      });
      if (res.ok) {
        alert('Archived current pricing successfully.');
        fetchPriceLists();
      } else {
        alert('Failed to archive pricing.');
      }
    } catch (e) {
      console.error(e);
      alert('Failed to archive pricing.');
    } finally {
      setLoading(false);
    }
  };

  const handleDeletePriceList = async (id: number) => {
    if (!confirm('Are you sure you want to delete this price list?')) return;
    
    setLoading(true);
    try {
      const res = await fetch(`/api/settings/price_lists/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        fetchPriceLists();
        fetchServices('NDIS');
      } else {
        const data = await res.json();
        alert(data.error || 'Failed to delete price list.');
      }
    } catch (e) {
      console.error(e);
      alert('Failed to delete price list.');
    } finally {
      setLoading(false);
    }
  };

  const handleEditPriceList = (pl: any) => {
    setEditingPriceList(pl);
    setPriceListForm({
      name: pl.name,
      isMaster: pl.is_master,
      effectiveDate: pl.effective_date ? pl.effective_date.split('T')[0] : '',
      createdDate: pl.created_at ? pl.created_at.split('T')[0] : ''
    });
    setShowEditPriceListModal(true);
  };

  const handleUpdatePriceList = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPriceList) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/settings/price_lists/${editingPriceList.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          name: priceListForm.name,
          effective_date: priceListForm.effectiveDate,
          created_at: priceListForm.createdDate
        })
      });
      if (res.ok) {
        fetchPriceLists();
        setShowEditPriceListModal(false);
        setEditingPriceList(null);
        setPriceListForm({ name: '', isMaster: false, effectiveDate: '', createdDate: '' });
      } else {
        alert('Failed to update price list.');
      }
    } catch (e) {
      console.error(e);
      alert('Failed to update price list.');
    } finally {
      setLoading(false);
    }
  };

  const handleMakeMaster = async (id: number) => {
    if (!confirm('Are you sure you want to make this the Master Price List? This will update all NDIS prices across the system.')) return;
    
    setLoading(true);
    try {
      const res = await fetch(`/api/settings/price_lists/${id}/make_master`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        alert('Master Price List updated successfully.');
        fetchPriceLists();
        fetchServices(activeTab);
      } else {
        alert('Failed to apply Master Price List.');
      }
    } catch (e) {
      console.error(e);
      alert('Failed to apply Master Price List.');
    } finally {
      setLoading(false);
    }
  };

  const handlePriceListUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!priceListFile || !priceListForm.name.trim()) return;

    if (user?.role !== 'ADMIN') {
      alert("Only admins can import pricing.");
      return;
    }

    const formData = new FormData();
    formData.append('file', priceListFile);
    formData.append('type', 'NDIS');
    formData.append('region', region);
    formData.append('priceListName', priceListForm.name);
    formData.append('isMaster', String(priceListForm.isMaster));
    if (priceListForm.effectiveDate) {
      formData.append('effectiveDate', priceListForm.effectiveDate);
    }

    setLoading(true);
    try {
      const res = await fetch('/api/services/import?folderPath=/Settings/Pricing', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: formData
      });
      const data = await res.json();
      if (res.ok) {
        alert(`Successfully imported price list.`);
        setShowPriceListModal(false);
        setPriceListForm({ name: '', isMaster: false, effectiveDate: '', createdDate: '' });
        setPriceListFile(null);
        fetchPriceLists();
        fetchServices('NDIS');
      } else {
        alert(`Error: ${data.error}`);
      }
    } catch (e) {
      console.error(e);
      alert('Upload failed');
    } finally {
      setLoading(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (user?.role !== 'ADMIN') {
      alert("Only admins can import pricing.");
      return;
    }

    const formData = new FormData();
    formData.append('file', file);
    formData.append('type', activeTab);
    if (activeTab === 'NDIS') {
      formData.append('region', region);
    }

    setLoading(true);
    try {
      const res = await fetch('/api/services/import?folderPath=/Settings/Pricing', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: formData
      });
      const data = await res.json();
      if (res.ok) {
        alert(`Successfully imported ${data.imported} services and updated ${data.updated} services.`);
        fetchServices(activeTab);
      } else {
        alert(`Error: ${data.error}`);
      }
    } catch (e) {
      console.error(e);
      alert('Upload failed');
    } finally {
      setLoading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>, key: 'websiteLogo' | 'letterheadLogo' | 'pwaIcon192' | 'pwaIcon512' | 'chatBackgroundImage') => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (user?.role !== 'ADMIN') {
      alert("Only admins can update branding.");
      return;
    }

    const formData = new FormData();
    formData.append('logo', file);
    formData.append('key', key);

    try {
      const token = localStorage.getItem('token');
      const res = await fetch('/api/settings/upload-logo', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: formData
      });
      const data = await res.json();
      if (res.ok) {
        setSettings({ ...settings, [key]: data.path });
      } else {
        alert(`Error: ${data.error}`);
      }
    } catch (e) {
      console.error(e);
      alert('Upload failed');
    }
    e.target.value = '';
  };

  const handleChatMediaUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (user?.role !== 'ADMIN') {
      alert("Only admins can update chat media.");
      return;
    }

    const formData = new FormData();
    formData.append('file', file);
    formData.append('folderPath', '/Settings/Chat');

    try {
      setGeneralLoading(true);
      const token = localStorage.getItem('token');
      const res = await fetch(`/api/files?folderPath=${encodeURIComponent('/Settings/Chat')}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: formData
      });
      
      if (res.ok) {
        await fetchChatMediaFiles();
      } else {
        alert('File upload failed');
      }
    } catch (e) {
      console.error(e);
      alert('Upload failed');
    } finally {
      setGeneralLoading(false);
      e.target.value = '';
    }
  };

  const handleDeleteChatMedia = async (id: number) => {
    if (!confirm("Are you sure you want to delete this media file?")) return;
    try {
      const res = await fetch(`/api/files/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        await fetchChatMediaFiles();
        // If the deleted file was the background, clear it
        const file = chatMediaFiles.find(f => f.id === id);
        if (file && settings.chatBackgroundImage === `/api/files/download/${file.id}`) {
           setSettings(s => ({ ...s, chatBackgroundImage: '' }));
        }
      }
    } catch (e) {
      console.error(e);
    }
  };

  const filteredNdisServices = (ndisServices.length > 0 ? ndisServices : services).filter(s => {
    if (s.type && s.type !== 'NDIS') return false;
    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    const regGroupNum = String(s.reg_group_number || '');
    const regGroupName = String(s.reg_group_name || '');
    return (
      String(s.code || '').toLowerCase().includes(q) ||
      String(s.name || '').toLowerCase().includes(q) ||
      String(s.rate || '').toLowerCase().includes(q) ||
      regGroupNum.toLowerCase().includes(q) ||
      regGroupName.toLowerCase().includes(q)
    );
  });

  const filteredHomeCareServices = (homeCareServices.length > 0 ? homeCareServices : services).filter(s => {
    // Strictly exclude any NDIS services from Home Care Pricing
    if (s.type === 'NDIS') return false;
    const isHc = s.type === 'HOME_CARE' || s.type === 'Home Care' || s.type === 'HCP' || 
      (s.rates_json && (typeof s.rates_json === 'string' ? s.rates_json.includes('Weekday') : (s.rates_json?.['Weekday'] !== undefined || s.rates_json?.['Weekday (Non-Standard)'] !== undefined)));
    if (!isHc) return false;

    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    const regGroupNum = String(s.reg_group_number || '');
    const regGroupName = String(s.reg_group_name || '');
    const serviceGroup = String(s.service_group || '');
    const serviceCategory = String(s.service_category || '');
    return (
      String(s.code || '').toLowerCase().includes(q) ||
      String(s.name || '').toLowerCase().includes(q) ||
      String(s.rate || '').toLowerCase().includes(q) ||
      serviceGroup.toLowerCase().includes(q) ||
      serviceCategory.toLowerCase().includes(q) ||
      regGroupNum.toLowerCase().includes(q) ||
      regGroupName.toLowerCase().includes(q)
    );
  });

  const groupedHomeCareServices = (() => {
    const orderedGroups = [...homeCareGroups];
    for (const s of filteredHomeCareServices) {
      const grp = String(s.service_group || '').trim();
      if (grp && !orderedGroups.includes(grp)) {
        orderedGroups.push(grp);
      }
    }

    const sections: Array<{ groupName: string; items: any[] }> = [];
    for (const grp of orderedGroups) {
      const items = filteredHomeCareServices.filter(s => String(s.service_group || '').trim() === grp);
      if (items.length > 0 || !searchQuery.trim()) {
        sections.push({ groupName: grp, items });
      }
    }

    const uncategorised = filteredHomeCareServices.filter(s => !String(s.service_group || '').trim());
    if (uncategorised.length > 0) {
      sections.push({ groupName: 'Uncategorised / Custom Services', items: uncategorised });
    }

    return sections;
  })();

  const filteredServices = filteredNdisServices;

  return (
    <div className="h-full flex flex-col space-y-3">
      <div className="flex justify-between items-center">
        <h2 className="text-base font-sans font-semibold text-[#E6EDF3] tracking-tight mb-0">System Settings</h2>
      </div>

      <div className="flex space-x-1 bg-brand-navy border border-border-subtle p-1 rounded-lg w-fit max-w-full overflow-x-auto overflow-y-hidden shadow-sm hidden-scrollbar">
        <button
          onClick={() => setActiveTab('GENERAL')}
          className={`px-3 py-1 text-[11px] rounded-md transition-colors uppercase tracking-wider ${activeTab === 'GENERAL' ? 'bg-brand-bg text-[#E6EDF3] shadow-sm' : 'text-[#8B949E] hover:text-[#E6EDF3]'}`}
        >
          General
        </button>
        <button
          onClick={() => setActiveTab('BILLING')}
          className={`px-3 py-1 text-[11px] rounded-md transition-colors uppercase tracking-wider ${activeTab === 'BILLING' ? 'bg-brand-bg text-[#E6EDF3] shadow-sm' : 'text-[#8B949E] hover:text-[#E6EDF3]'}`}
        >
          Billing & Finance
        </button>
        <button
          onClick={() => setActiveTab('NDIS')}
          className={`px-3 py-1 text-[11px] rounded-md transition-colors uppercase tracking-wider ${activeTab === 'NDIS' ? 'bg-brand-bg text-[#E6EDF3] shadow-sm' : 'text-[#8B949E] hover:text-[#E6EDF3]'}`}
        >
          NDIS Pricing
        </button>
        <button
          onClick={() => setActiveTab('HOME_CARE')}
          className={`px-3 py-1 text-[11px] rounded-md transition-colors uppercase tracking-wider ${activeTab === 'HOME_CARE' ? 'bg-brand-bg text-[#E6EDF3] shadow-sm' : 'text-[#8B949E] hover:text-[#E6EDF3]'}`}
        >
          Home Care
        </button>
        <button
          onClick={() => setActiveTab('BRANDING')}
          className={`px-3 py-1 text-[11px] rounded-md transition-colors uppercase tracking-wider ${activeTab === 'BRANDING' ? 'bg-brand-bg text-[#E6EDF3] shadow-sm' : 'text-[#8B949E] hover:text-[#E6EDF3]'}`}
        >
          Branding
        </button>
        <button
          onClick={() => setActiveTab('CHAT')}
          className={`px-3 py-1 text-[11px] rounded-md transition-colors uppercase tracking-wider ${activeTab === 'CHAT' ? 'bg-brand-bg text-[#E6EDF3] shadow-sm' : 'text-[#8B949E] hover:text-[#E6EDF3]'}`}
        >
          Chat Settings
        </button>
        <button
          onClick={() => setActiveTab('EMAIL')}
          className={`px-3 py-1 text-[11px] rounded-md transition-colors uppercase tracking-wider ${activeTab === 'EMAIL' ? 'bg-brand-bg text-[#E6EDF3] shadow-sm' : 'text-[#8B949E] hover:text-[#E6EDF3]'}`}
        >
          Email Settings
        </button>
        <button
          onClick={() => setActiveTab('EMAIL_WIDGET')}
          className={`px-3 py-1 text-[11px] rounded-md transition-colors uppercase tracking-wider ${activeTab === 'EMAIL_WIDGET' ? 'bg-brand-bg text-[#E6EDF3] shadow-sm' : 'text-[#8B949E] hover:text-[#E6EDF3]'}`}
        >
          Email Widget
        </button>
        {user?.role === 'ADMIN' && (
          <>
            <button
              onClick={() => setActiveTab('AWARD_RATES')}
              className={`px-3 py-1 text-[11px] rounded-md transition-colors uppercase tracking-wider flex items-center gap-1.5 ${activeTab === 'AWARD_RATES' ? 'bg-brand-bg text-brand-teal shadow-sm' : 'text-[#8B949E] hover:text-brand-teal'}`}
            >
              <Award className="w-3.5 h-3.5" />
              Award Pay Rates
            </button>
            <button
              onClick={() => setActiveTab('DATABASE')}
              className={`px-3 py-1 text-[11px] rounded-md transition-colors uppercase tracking-wider flex items-center gap-2 ${activeTab === 'DATABASE' ? 'bg-brand-bg text-brand-teal shadow-sm' : 'text-[#8B949E] hover:text-brand-teal'}`}
            >
              <Database className="w-3.5 h-3.5" />
              Database
            </button>
            <button
              onClick={() => setActiveTab('SMS')}
              className={`px-3 py-1 text-[11px] rounded-md transition-colors uppercase tracking-wider flex items-center gap-2 ${activeTab === 'SMS' ? 'bg-brand-bg text-[#E6EDF3] shadow-sm' : 'text-[#8B949E] hover:text-[#E6EDF3]'}`}
            >
              <MessageSquare className="w-3.5 h-3.5" />
              SMS Settings (ClickSend)
            </button>
            <button
              onClick={() => setActiveTab('XERO')}
              className={`px-3 py-1 text-[11px] rounded-md transition-colors uppercase tracking-wider flex items-center gap-1.5 ${activeTab === 'XERO' ? 'bg-brand-bg text-sky-400 shadow-sm' : 'text-[#8B949E] hover:text-sky-400'}`}
            >
              <Building2 className="w-3.5 h-3.5" />
              Xero
            </button>
            <button
              onClick={() => setActiveTab('SHAREPOINT')}
              className={`px-3 py-1 text-[11px] rounded-md transition-colors uppercase tracking-wider flex items-center gap-1.5 ${activeTab === 'SHAREPOINT' ? 'bg-brand-bg text-brand-teal shadow-sm' : 'text-[#8B949E] hover:text-brand-teal'}`}
            >
              <Cloud className="w-3.5 h-3.5" />
              SharePoint
            </button>
            <button
              onClick={() => setActiveTab('EXTERNAL_API')}
              className={`px-3 py-1 text-[11px] rounded-md transition-colors uppercase tracking-wider flex items-center gap-1.5 ${activeTab === 'EXTERNAL_API' ? 'bg-brand-bg text-brand-teal shadow-sm' : 'text-[#8B949E] hover:text-brand-teal'}`}
            >
              <KeyRound className="w-3.5 h-3.5" />
              External API
            </button>
          </>
        )}
      </div>

      <div className="flex-1 bg-brand-navy border border-border-subtle rounded-xl overflow-x-auto flex flex-col shadow-sm">
        {activeTab === 'DATABASE' && <DatabaseSettings />}
        {activeTab === 'AWARD_RATES' && <PayItemsSettings />}
        {activeTab === 'XERO' && <XeroSettings />}
        {activeTab === 'SHAREPOINT' && <SharePointSettings />}
        {activeTab === 'EXTERNAL_API' && <ExternalApiSettings />}
        {activeTab === 'GENERAL' && (
          <div className="p-4 max-w-4xl">
            <div className="mb-4">
              <h3 className="text-sm font-medium text-[#E6EDF3] mb-2">General Settings</h3>
              <p className="text-xs text-[#8B949E] mt-0">Configure business details, global preferences, and timezone.</p>
            </div>
            
            <form onSubmit={handleSaveSettings} className="space-y-3">
              {successMsg && <div className="p-3 bg-brand-green/20 text-brand-green border border-brand-green/50 rounded-md text-sm">{successMsg}</div>}
              
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-medium text-[#8B949E] mb-2">Business Name</label>
                  <input type="text" value={settings.businessName} onChange={e => setSettings({...settings, businessName: e.target.value})} className="w-full bg-brand-navy border border-border-subtle rounded-md px-3 py-1.5 text-xs text-[#E6EDF3] outline-none focus:ring-1 focus:ring-brand-teal transition-colors placeholder-[#8B949E]" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#8B949E] mb-2">ABN</label>
                  <input type="text" value={settings.abn} onChange={e => setSettings({...settings, abn: e.target.value})} className="w-full bg-brand-navy border border-border-subtle rounded-md px-3 py-1.5 text-xs text-[#E6EDF3] outline-none focus:ring-1 focus:ring-brand-teal transition-colors placeholder-[#8B949E]" />
                </div>
                <div className="col-span-2">
                  <label className="block text-xs font-medium text-[#8B949E] mb-2">Business Address</label>
                  <input type="text" value={settings.businessAddress} onChange={e => setSettings({...settings, businessAddress: e.target.value})} className="w-full bg-brand-navy border border-border-subtle rounded-md px-3 py-1.5 text-xs text-[#E6EDF3] outline-none focus:ring-1 focus:ring-brand-teal transition-colors placeholder-[#8B949E]" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#8B949E] mb-2">Contact Email</label>
                  <input type="email" value={settings.contactEmail} onChange={e => setSettings({...settings, contactEmail: e.target.value})} className="w-full bg-brand-navy border border-border-subtle rounded-md px-3 py-1.5 text-xs text-[#E6EDF3] outline-none focus:ring-1 focus:ring-brand-teal transition-colors placeholder-[#8B949E]" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#8B949E] mb-2">Contact Phone</label>
                  <input type="text" value={settings.contactPhone} onChange={e => setSettings({...settings, contactPhone: e.target.value})} className="w-full bg-brand-navy border border-border-subtle rounded-md px-3 py-1.5 text-xs text-[#E6EDF3] outline-none focus:ring-1 focus:ring-brand-teal transition-colors placeholder-[#8B949E]" />
                </div>
                
                <div className="col-span-2 border-t border-border-subtle pt-6 mt-2">
                  <h4 className="text-md font-medium text-[#E6EDF3] mb-4">Localization & System</h4>
                </div>
                
                <div>
                  <label className="block text-xs font-medium text-[#8B949E] mb-2">Timezone</label>
                  <select value={settings.timezone} onChange={e => setSettings({...settings, timezone: e.target.value})} className="w-full bg-brand-navy border border-border-subtle rounded-md px-3 py-1.5 text-xs text-[#E6EDF3] outline-none focus:ring-1 focus:ring-brand-teal transition-colors placeholder-[#8B949E]">
                    <optgroup label="Australia">
                      <option value="Australia/Perth">Australia/Perth (AWST)</option>
                      <option value="Australia/Adelaide">Australia/Adelaide (ACST)</option>
                      <option value="Australia/Brisbane">Australia/Brisbane (AEST)</option>
                      <option value="Australia/Darwin">Australia/Darwin (ACST)</option>
                      <option value="Australia/Hobart">Australia/Hobart (AEST)</option>
                      <option value="Australia/Melbourne">Australia/Melbourne (AEST)</option>
                      <option value="Australia/Sydney">Australia/Sydney (AEST)</option>
                    </optgroup>
                  </select>
                </div>
                
                <div>
                  <label className="block text-xs font-medium text-[#8B949E] mb-1.5">State / Territory</label>
                  <select value={settings.state} onChange={e => setSettings({...settings, state: e.target.value})} className="w-full bg-brand-navy border border-border-subtle rounded-md px-3 py-1.5 text-xs text-[#E6EDF3] outline-none focus:ring-1 focus:ring-brand-teal transition-colors placeholder-[#8B949E]">
                    {STATES.map(r => <option key={r} value={r}>{r}</option>)}
                  </select>
                  <p className="text-[10px] text-[#8B949E] italic mt-1">Powered by date-holidays library for Australian compliance.</p>
                </div>
              </div>

              <div className="col-span-2 border-t border-border-subtle pt-6 mt-6">
                 <h4 className="text-md font-medium text-[#E6EDF3] mb-4">Kiosk & Monitoring Display</h4>
                 <div className="bg-brand-navy border border-border-subtle rounded-xl p-5 relative">
                    <p className="text-xs text-[#8B949E] mb-4">Use these URLs to configure standalone, wall-mounted monitoring displays in Kiosk mode. It dynamically auto-refreshes every 30 seconds.</p>
                    
                    <div className="space-y-4">
                      <div className="flex flex-col gap-2">
                        <label className="text-xs font-medium text-[#8B949E]">Auto-Detect (Recommended)</label>
                        <div className="flex items-center gap-3">
                           <input readOnly value={`${window.location.origin}/kiosk/wallboard`} className="flex-1 bg-brand-bg border border-border-subtle rounded-md px-3 py-1.5 text-xs text-[#E6EDF3] outline-none" />
                           <button type="button" onClick={() => navigator.clipboard.writeText(`${window.location.origin}/kiosk/wallboard`)} className="px-3 py-1.5 bg-[#2D333B] border border-border-subtle text-[#E6EDF3] rounded-md hover:bg-white/[0.04] transition-colors text-[13px]">Copy Link</button>
                           <a href="/kiosk/wallboard" target="_blank" rel="noopener noreferrer" className="p-2 bg-[#2D333B] border border-border-subtle text-[#E6EDF3] rounded-md hover:bg-white/[0.04] transition-colors">
                              <ExternalLink className="w-4 h-4" />
                           </a>
                        </div>
                      </div>
                      
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                        <div className="flex flex-col gap-2">
                          <label className="text-xs font-medium text-[#8B949E]">Force Landscape</label>
                          <div className="flex items-center gap-3">
                             <input readOnly value={`${window.location.origin}/kiosk/wallboard?mode=landscape`} className="flex-1 bg-brand-bg border border-border-subtle rounded-md px-2 py-1.5 text-[12px] text-[#E6EDF3] outline-none" />
                             <button type="button" onClick={() => navigator.clipboard.writeText(`${window.location.origin}/kiosk/wallboard?mode=landscape`)} className="px-2 py-1.5 bg-[#2D333B] border border-border-subtle text-[#E6EDF3] rounded-md hover:bg-white/[0.04] transition-colors text-[12px]">Copy</button>
                          </div>
                        </div>
                        <div className="flex flex-col gap-2">
                          <label className="text-xs font-medium text-[#8B949E]">Force Portrait</label>
                          <div className="flex items-center gap-3">
                             <input readOnly value={`${window.location.origin}/kiosk/wallboard?mode=portrait`} className="flex-1 bg-brand-bg border border-border-subtle rounded-md px-2 py-1.5 text-[12px] text-[#E6EDF3] outline-none" />
                             <button type="button" onClick={() => navigator.clipboard.writeText(`${window.location.origin}/kiosk/wallboard?mode=portrait`)} className="px-2 py-1.5 bg-[#2D333B] border border-border-subtle text-[#E6EDF3] rounded-md hover:bg-white/[0.04] transition-colors text-[12px]">Copy</button>
                          </div>
                        </div>
                      </div>
                    </div>
                 </div>
              </div>

              <div className="col-span-2 border-t border-border-subtle pt-6 mt-6">
                 <h4 className="text-md font-medium text-[#E6EDF3] mb-4">Shift & Clock-in Settings</h4>
                 <div className="flex flex-col gap-2 p-4 border border-border-subtle bg-brand-navy rounded-xl shadow-sm">
                   <label className="text-sm font-medium text-slate-400">Maximum Early Clock-In Window (Minutes)</label>
                   <input 
                     type="number" 
                     name="max_early_clockin_minutes"
                     value={settings.max_early_clockin_minutes !== undefined ? settings.max_early_clockin_minutes : 180}
                     onChange={e => setSettings({...settings, max_early_clockin_minutes: parseInt(e.target.value)})}
                     className="w-full md:w-1/3 bg-slate-900 border border-slate-700 rounded p-2 text-white"
                     placeholder="e.g., 180"
                   />
                   <p className="text-xs text-slate-500">Controls how many minutes before a shift starts that a support worker can tap 'Start Shift'. Default is 3 hours.</p>
                 </div>
              </div>

              <div className="col-span-2 border-t border-border-subtle pt-6 mt-6">
                 <h4 className="text-md font-medium text-[#E6EDF3] mb-4">Cancellation Policy</h4>
                 <div className="flex flex-col gap-2 p-4 border border-border-subtle bg-brand-navy rounded-xl shadow-sm">
                   <label className="text-sm font-medium text-slate-400">Cancellation Notice Period (Hours)</label>
                   <input
                      type="number"
                      name="cancellationNoticePeriod"
                     value={settings.cancellationNoticePeriod !== undefined ? settings.cancellationNoticePeriod : 24}
                     onChange={e => setSettings({...settings, cancellationNoticePeriod: e.target.value})}
                     className="w-full md:w-1/3 bg-slate-900 border border-slate-700 rounded p-2 text-white"
                     placeholder="e.g., 24"
                   />
                   <p className="text-xs text-slate-500">Default number of hours required for shift cancellation notice.</p>
                 </div>
              </div>
                            <div className="pt-6">
                <button type="submit" disabled={generalLoading || user?.role !== 'ADMIN'} className="flex items-center px-5 py-2.5 bg-gradient-to-r from-brand-teal to-brand-green text-white text-[13px] font-medium rounded-md transition-colors disabled:opacity-50 shadow-sm">
                  <Save className="w-4 h-4 mr-2" />
                  {generalLoading ? 'Saving...' : 'Save Settings'}
                </button>
                
              </div>
            </form>
          </div>
        )}

        {activeTab === 'BILLING' && (
          <div className="p-4 max-w-4xl">
            <div className="mb-4">
              <h3 className="text-sm font-medium text-[#E6EDF3] mb-2">Billing & Finance</h3>
              <p className="text-xs text-[#8B949E] mt-0">Configure business bank details and invoicing cycles.</p>
            </div>
            
            <form onSubmit={handleSaveSettings} className="space-y-3">
              {successMsg && <div className="p-3 bg-brand-green/20 text-brand-green border border-brand-green/50 rounded-md text-sm">{successMsg}</div>}
              
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div className="col-span-2 border-b border-border-subtle pb-4 mb-2">
                  <h4 className="text-md font-medium text-[#E6EDF3]">Business Bank Account</h4>
                </div>
                
                <div className="col-span-2">
                  <label className="block text-xs font-medium text-[#8B949E] mb-2">Bank Name</label>
                  <input type="text" value={settings.bankName} onChange={e => setSettings({...settings, bankName: e.target.value})} className="w-full bg-brand-navy border border-border-subtle rounded-md px-3 py-1.5 text-xs text-[#E6EDF3] outline-none focus:ring-1 focus:ring-brand-teal transition-colors placeholder-[#8B949E]" />
                </div>
                <div className="col-span-2">
                  <label className="block text-xs font-medium text-[#8B949E] mb-2">Account Name</label>
                  <input type="text" value={settings.bankAccountName} onChange={e => setSettings({...settings, bankAccountName: e.target.value})} className="w-full bg-brand-navy border border-border-subtle rounded-md px-3 py-1.5 text-xs text-[#E6EDF3] outline-none focus:ring-1 focus:ring-brand-teal transition-colors placeholder-[#8B949E]" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#8B949E] mb-2">BSB</label>
                  <input type="text" value={settings.bankBsb} onChange={e => setSettings({...settings, bankBsb: e.target.value})} className="w-full bg-brand-navy border border-border-subtle rounded-md px-3 py-1.5 text-xs text-[#E6EDF3] outline-none focus:ring-1 focus:ring-brand-teal transition-colors placeholder-[#8B949E]" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#8B949E] mb-2">Account Number</label>
                  <input type="text" value={settings.bankAcc} onChange={e => setSettings({...settings, bankAcc: e.target.value})} className="w-full bg-brand-navy border border-border-subtle rounded-md px-3 py-1.5 text-xs text-[#E6EDF3] outline-none focus:ring-1 focus:ring-brand-teal transition-colors placeholder-[#8B949E]" />
                </div>
                <div className="col-span-2">
                  <label className="block text-xs font-medium text-[#8B949E] mb-1">NAB APCA / Direct Entry User ID (Optional — for .ABA Bulk Payment Files)</label>
                  <input
                    type="text"
                    maxLength={6}
                    value={settings.nabApcaUserId || ''}
                    onChange={e => setSettings({...settings, nabApcaUserId: e.target.value.replace(/[^0-9]/g, '').slice(0, 6)})}
                    placeholder="000000 (leave blank for standard NAB Internet Banking)"
                    className="w-full bg-brand-navy border border-border-subtle rounded-md px-3 py-1.5 text-xs text-[#E6EDF3] outline-none focus:ring-1 focus:ring-brand-teal transition-colors placeholder-[#8B949E]"
                  />
                </div>
                
                <div className="col-span-2 border-b border-border-subtle pb-4 mt-6 mb-2">
                  <h4 className="text-md font-medium text-[#E6EDF3]">Invoice Prefixes</h4>
                </div>
                
                <div>
                  <label className="block text-xs font-medium text-[#8B949E] mb-2">NDIS Invoice Prefix</label>
                  <input type="text" value={settings.ndisInvoicePrefix} onChange={e => setSettings({...settings, ndisInvoicePrefix: e.target.value})} placeholder="e.g. INV-" className="w-full bg-brand-navy border border-border-subtle rounded-md px-3 py-1.5 text-xs text-[#E6EDF3] outline-none focus:ring-1 focus:ring-brand-teal transition-colors placeholder-[#8B949E]" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#8B949E] mb-2">Home Care Invoice Prefix</label>
                  <input type="text" value={settings.hcInvoicePrefix} onChange={e => setSettings({...settings, hcInvoicePrefix: e.target.value})} placeholder="e.g. HC-" className="w-full bg-brand-navy border border-border-subtle rounded-md px-3 py-1.5 text-xs text-[#E6EDF3] outline-none focus:ring-1 focus:ring-brand-teal transition-colors placeholder-[#8B949E]" />
                </div>

                <div className="col-span-2 border-b border-border-subtle pb-4 mt-6 mb-2">
                  <h4 className="text-md font-medium text-[#E6EDF3]">Billing Cycles</h4>
                </div>
                
                <div>
                  <label className="block text-xs font-medium text-[#8B949E] mb-2">Invoicing Cycle Frequency</label>
                  <select value={settings.invoicingFrequency} onChange={e => setSettings({...settings, invoicingFrequency: e.target.value})} className="w-full bg-brand-navy border border-border-subtle rounded-md px-3 py-1.5 text-xs text-[#E6EDF3] outline-none focus:ring-1 focus:ring-brand-teal transition-colors placeholder-[#8B949E]">
                    <option value="Weekly">Weekly</option>
                    <option value="Fortnightly">Fortnightly</option>
                    <option value="Monthly">Monthly</option>
                  </select>
                </div>

                
                <div>
                  <label className="block text-xs font-medium text-[#8B949E] mb-2">Invoicing Cycle Start Weekday</label>
                  <select value={settings.invoicingStartDay} onChange={e => setSettings({...settings, invoicingStartDay: e.target.value})} className="w-full bg-brand-navy border border-border-subtle rounded-md px-3 py-1.5 text-xs text-[#E6EDF3] outline-none focus:ring-1 focus:ring-brand-teal transition-colors placeholder-[#8B949E]">
                    <option value="Monday">Monday</option>
                    <option value="Tuesday">Tuesday</option>
                    <option value="Wednesday">Wednesday</option>
                    <option value="Thursday">Thursday</option>
                    <option value="Friday">Friday</option>
                    <option value="Saturday">Saturday</option>
                    <option value="Sunday">Sunday</option>
                  </select>
                </div>
                
                <div>
                  <label className="block text-xs font-medium text-[#8B949E] mb-2">Payrun Cycle Frequency</label>
                  <select value={settings.payrunFrequency} onChange={e => setSettings({...settings, payrunFrequency: e.target.value})} className="w-full bg-brand-navy border border-border-subtle rounded-md px-3 py-1.5 text-xs text-[#E6EDF3] outline-none focus:ring-1 focus:ring-brand-teal transition-colors placeholder-[#8B949E]">
                    <option value="Weekly">Weekly</option>
                    <option value="Fortnightly">Fortnightly</option>
                    <option value="Monthly">Monthly</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#8B949E] mb-2">Payrun Cycle Start Weekday</label>
                  <select value={settings.payrunStartDay} onChange={e => setSettings({...settings, payrunStartDay: e.target.value})} className="w-full bg-brand-navy border border-border-subtle rounded-md px-3 py-1.5 text-xs text-[#E6EDF3] outline-none focus:ring-1 focus:ring-brand-teal transition-colors placeholder-[#8B949E]">
                    <option value="Monday">Monday</option>
                    <option value="Tuesday">Tuesday</option>
                    <option value="Wednesday">Wednesday</option>
                    <option value="Thursday">Thursday</option>
                    <option value="Friday">Friday</option>
                    <option value="Saturday">Saturday</option>
                    <option value="Sunday">Sunday</option>
                  </select>
                </div>

                <div className="col-span-2">
                  <label className="block text-xs font-medium text-[#8B949E] mb-2">Payment Due By (Days)</label>
                  <input type="number" min="0" value={settings.paymentDueDays} onChange={e => setSettings({...settings, paymentDueDays: parseInt(e.target.value) || 0})} className="w-full bg-brand-navy border border-border-subtle rounded-md px-3 py-1.5 text-xs text-[#E6EDF3] outline-none focus:ring-1 focus:ring-brand-teal transition-colors placeholder-[#8B949E]" />
                </div>
                
                <div className="col-span-2 border-b border-border-subtle pb-4 mt-6 mb-2">
                  <h4 className="text-md font-bold text-[#E6EDF3]">Invoice Emailing</h4>
                </div>
                <div className="col-span-2">
                  <label className="block text-xs font-medium text-[#8B949E] mb-2">Invoice Email Signature (HTML)</label>
                  <textarea
                    value={settings.invoiceEmailSignature}
                    onChange={e => setSettings({...settings, invoiceEmailSignature: e.target.value})}
                    className="w-full h-48 bg-brand-navy border border-border-subtle rounded-md px-3 py-2 text-xs text-[#E6EDF3] outline-none focus:ring-1 focus:ring-brand-teal transition-colors placeholder-[#8B949E] font-mono"
                    placeholder="Enter HTML signature..."
                  />
                  <p className="text-[10px] text-[#8B949E] mt-1">This signature is appended to the bottom of all invoice emails sent from the system.</p>

                  <div className="mt-4 rounded-lg border border-border-subtle bg-brand-navy overflow-hidden">
                    <div className="flex items-center justify-between px-3 py-2 border-b border-border-subtle bg-[#0d1117]">
                      <div className="flex items-center gap-1.5 text-xs font-medium text-[#E6EDF3]">
                        <Eye className="w-3.5 h-3.5 text-brand-teal" />
                        <span>Live Signature Preview</span>
                      </div>
                      <div className="flex items-center gap-1 bg-brand-navy border border-border-subtle rounded-md p-0.5">
                        <button
                          type="button"
                          onClick={() => setSignaturePreviewTheme('light')}
                          className={`flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium transition-colors ${
                            signaturePreviewTheme === 'light'
                              ? 'bg-brand-teal text-white'
                              : 'text-[#8B949E] hover:text-[#E6EDF3]'
                          }`}
                        >
                          <Sun className="w-3 h-3" />
                          Light
                        </button>
                        <button
                          type="button"
                          onClick={() => setSignaturePreviewTheme('dark')}
                          className={`flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium transition-colors ${
                            signaturePreviewTheme === 'dark'
                              ? 'bg-brand-teal text-white'
                              : 'text-[#8B949E] hover:text-[#E6EDF3]'
                          }`}
                        >
                          <Moon className="w-3 h-3" />
                          Dark
                        </button>
                      </div>
                    </div>
                    <iframe
                      title="Invoice Email Signature Preview"
                      sandbox=""
                      srcDoc={buildSignaturePreviewSrcDoc(settings.invoiceEmailSignature || '', signaturePreviewTheme)}
                      className="w-full h-64 border-0 block"
                    />
                  </div>
                </div>
              </div>

              <div className="pt-6 flex gap-4">
                <button type="submit" disabled={generalLoading || user?.role !== 'ADMIN'} className="flex items-center px-5 py-2.5 bg-gradient-to-r from-brand-teal to-brand-green text-white text-[13px] font-medium rounded-md transition-colors disabled:opacity-50 shadow-sm">
                  <Save className="w-4 h-4 mr-2" />
                  {generalLoading ? 'Saving...' : 'Save Settings'}
                </button>
              </div>
            </form>
          </div>
        )}

        
        {activeTab === 'EMAIL' && (
          <div className="p-4 max-w-4xl">
            <div className="mb-4">
              <h3 className="text-sm font-medium text-[#E6EDF3] mb-2">Email Settings</h3>
              <p className="text-xs text-[#8B949E] mt-0">Configure your SMTP server settings for sending emails (password resets, invoices, compliance alerts).</p>
            </div>
            
            <form onSubmit={handleSaveSettings} className="space-y-4">
              {successMsg && <div className="p-3 bg-brand-green/20 text-brand-green border border-brand-green/50 rounded-md text-sm">{successMsg}</div>}
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-4">
                <div className="col-span-1">
                  <label className="block text-xs font-medium text-[#8B949E] mb-2">SMTP Host</label>
                  <input type="text" value={settings.smtpHost} onChange={e => setSettings({...settings, smtpHost: e.target.value})} className="w-full bg-brand-navy border border-border-subtle rounded-md px-3 py-1.5 text-xs text-[#E6EDF3] outline-none focus:ring-1 focus:ring-brand-teal transition-colors placeholder-[#8B949E]" placeholder="e.g. smtp.gmail.com" />
                </div>
                <div className="col-span-1">
                  <label className="block text-xs font-medium text-[#8B949E] mb-2">SMTP Port</label>
                  <input type="text" value={settings.smtpPort} onChange={e => setSettings({...settings, smtpPort: e.target.value})} className="w-full bg-brand-navy border border-border-subtle rounded-md px-3 py-1.5 text-xs text-[#E6EDF3] outline-none focus:ring-1 focus:ring-brand-teal transition-colors placeholder-[#8B949E]" placeholder="e.g. 587 or 465" />
                </div>
                <div className="col-span-1">
                  <label className="block text-xs font-medium text-[#8B949E] mb-2">SMTP Username</label>
                  <input type="text" value={settings.smtpUser} onChange={e => setSettings({...settings, smtpUser: e.target.value})} className="w-full bg-brand-navy border border-border-subtle rounded-md px-3 py-1.5 text-xs text-[#E6EDF3] outline-none focus:ring-1 focus:ring-brand-teal transition-colors placeholder-[#8B949E]" placeholder="Email address" />
                </div>
                <div className="col-span-1">
                  <label className="block text-xs font-medium text-[#8B949E] mb-2">SMTP Password</label>
                  <input type="password" value={settings.smtpPass} onChange={e => setSettings({...settings, smtpPass: e.target.value})} className="w-full bg-brand-navy border border-border-subtle rounded-md px-3 py-1.5 text-xs text-[#E6EDF3] outline-none focus:ring-1 focus:ring-brand-teal transition-colors placeholder-[#8B949E]" placeholder="Password or App Password" />
                </div>
                <div className="col-span-1">
                  <label className="block text-xs font-medium text-[#8B949E] mb-2">Send From Email (System/Password Reset)</label>
                  <input type="email" value={settings.smtpFrom} onChange={e => setSettings({...settings, smtpFrom: e.target.value})} className="w-full bg-brand-navy border border-border-subtle rounded-md px-3 py-1.5 text-xs text-[#E6EDF3] outline-none focus:ring-1 focus:ring-brand-teal transition-colors placeholder-[#8B949E]" placeholder="e.g. support@yourcompany.com" />
                </div>
                <div className="col-span-1">
                  <label className="block text-xs font-medium text-[#8B949E] mb-2">SMTP Security</label>
                  <select 
                    value={settings.smtpSecurity || (settings.smtpSecure === false ? 'STARTTLS' : 'SSL')} 
                    onChange={e => setSettings({...settings, smtpSecurity: e.target.value})} 
                    className="w-full bg-brand-navy border border-border-subtle rounded-md px-3 py-1.5 text-xs text-[#E6EDF3] outline-none focus:ring-1 focus:ring-brand-teal transition-colors"
                  >
                    <option value="STARTTLS">STARTTLS (Usually Port 587)</option>
                    <option value="NOVERIFY">STARTTLS - No Verify (Allow Self-Signed)</option>
                    <option value="SSL">SSL/TLS (Usually Port 465)</option>
                    <option value="SSL_NOVERIFY">SSL/TLS - No Verify (Allow Self-Signed)</option>
                    <option value="NONE">None (Plain Text)</option>
                  </select>
                </div>
              </div>

              <div className="mt-8 mb-4 pt-8 border-t border-border-subtle">
                <h3 className="text-sm font-medium text-[#E6EDF3] mb-2">Invoice Email Settings</h3>
                <p className="text-xs text-[#8B949E] mt-0">Configure separate SMTP server settings for sending invoices. Leave these blank to fallback to the System Email Settings above.</p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-4">
                <div className="col-span-1">
                  <label className="block text-xs font-medium text-[#8B949E] mb-2">SMTP Host (Invoices)</label>
                  <input type="text" value={settings.smtpHostInvoices || ''} onChange={e => setSettings({...settings, smtpHostInvoices: e.target.value})} className="w-full bg-brand-navy border border-border-subtle rounded-md px-3 py-1.5 text-xs text-[#E6EDF3] outline-none focus:ring-1 focus:ring-brand-teal transition-colors placeholder-[#8B949E]" placeholder="e.g. smtp.gmail.com" />
                </div>
                <div className="col-span-1">
                  <label className="block text-xs font-medium text-[#8B949E] mb-2">SMTP Port (Invoices)</label>
                  <input type="text" value={settings.smtpPortInvoices || ''} onChange={e => setSettings({...settings, smtpPortInvoices: e.target.value})} className="w-full bg-brand-navy border border-border-subtle rounded-md px-3 py-1.5 text-xs text-[#E6EDF3] outline-none focus:ring-1 focus:ring-brand-teal transition-colors placeholder-[#8B949E]" placeholder="e.g. 587 or 465" />
                </div>
                <div className="col-span-1">
                  <label className="block text-xs font-medium text-[#8B949E] mb-2">SMTP Username (Invoices)</label>
                  <input type="text" value={settings.smtpUserInvoices || ''} onChange={e => setSettings({...settings, smtpUserInvoices: e.target.value})} className="w-full bg-brand-navy border border-border-subtle rounded-md px-3 py-1.5 text-xs text-[#E6EDF3] outline-none focus:ring-1 focus:ring-brand-teal transition-colors placeholder-[#8B949E]" placeholder="Email address" />
                </div>
                <div className="col-span-1">
                  <label className="block text-xs font-medium text-[#8B949E] mb-2">SMTP Password (Invoices)</label>
                  <input type="password" value={settings.smtpPassInvoices || ''} onChange={e => setSettings({...settings, smtpPassInvoices: e.target.value})} className="w-full bg-brand-navy border border-border-subtle rounded-md px-3 py-1.5 text-xs text-[#E6EDF3] outline-none focus:ring-1 focus:ring-brand-teal transition-colors placeholder-[#8B949E]" placeholder="Password or App Password" />
                </div>
                <div className="col-span-1">
                  <label className="block text-xs font-medium text-[#8B949E] mb-2">Send From Email (Invoices)</label>
                  <input type="email" value={settings.smtpFromInvoices || ''} onChange={e => setSettings({...settings, smtpFromInvoices: e.target.value})} className="w-full bg-brand-navy border border-border-subtle rounded-md px-3 py-1.5 text-xs text-[#E6EDF3] outline-none focus:ring-1 focus:ring-brand-teal transition-colors placeholder-[#8B949E]" placeholder="e.g. billing@yourcompany.com" />
                </div>
                <div className="col-span-1">
                  <label className="block text-xs font-medium text-[#8B949E] mb-2">SMTP Security (Invoices)</label>
                  <select 
                    value={settings.smtpSecurityInvoices || ''} 
                    onChange={e => setSettings({...settings, smtpSecurityInvoices: e.target.value})} 
                    className="w-full bg-brand-navy border border-border-subtle rounded-md px-3 py-1.5 text-xs text-[#E6EDF3] outline-none focus:ring-1 focus:ring-brand-teal transition-colors"
                  >
                    <option value="">Use System Security</option>
                    <option value="STARTTLS">STARTTLS (Usually Port 587)</option>
                    <option value="NOVERIFY">STARTTLS - No Verify (Allow Self-Signed)</option>
                    <option value="SSL">SSL/TLS (Usually Port 465)</option>
                    <option value="SSL_NOVERIFY">SSL/TLS - No Verify (Allow Self-Signed)</option>
                    <option value="NONE">None (Plain Text)</option>
                  </select>
                </div>
              </div>

              <div className="pt-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <button type="submit" disabled={generalLoading || user?.role !== 'ADMIN'} className="flex items-center px-5 py-2.5 bg-gradient-to-r from-brand-teal to-brand-green text-white text-[13px] font-medium rounded-md transition-colors disabled:opacity-50 shadow-sm">
                  <Save className="w-4 h-4 mr-2" />
                  {generalLoading ? 'Saving...' : 'Save Settings'}
                </button>
                <div className="flex gap-2">
                  <button type="button" onClick={() => handleTestEmail('system')} disabled={testingEmailType !== null || user?.role !== 'ADMIN'} className="flex items-center px-4 py-2.5 bg-brand-navy border border-brand-teal/50 text-brand-teal hover:bg-brand-teal/10 text-[13px] font-medium rounded-md transition-colors disabled:opacity-50 shadow-sm">
                    <svg className="w-4 h-4 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                    </svg>
                    {testingEmailType === 'system' ? 'Testing...' : 'Test System'}
                  </button>
                  <button type="button" onClick={() => handleTestEmail('invoices')} disabled={testingEmailType !== null || user?.role !== 'ADMIN'} className="flex items-center px-4 py-2.5 bg-brand-navy border border-brand-teal/50 text-brand-teal hover:bg-brand-teal/10 text-[13px] font-medium rounded-md transition-colors disabled:opacity-50 shadow-sm">
                    <svg className="w-4 h-4 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                    </svg>
                    {testingEmailType === 'invoices' ? 'Testing...' : 'Test Invoices'}
                  </button>
                </div>
              </div>
              {testEmailResult && (
                <div className={`p-3 rounded-md text-sm ${testEmailResult.success ? 'bg-brand-green/20 text-brand-green border border-brand-green/50' : 'bg-red-500/10 text-red-400 border border-red-500/50'}`}>
                  <div className="font-semibold">{testEmailResult.message}</div>
                  {!testEmailResult.success && testEmailResult.details && (
                    <pre className="mt-2 text-xs bg-red-950/30 p-2 rounded border border-red-500/20 overflow-x-auto whitespace-pre-wrap font-mono">
                      {testEmailResult.details}
                    </pre>
                  )}
                </div>
              )}
            </form>
          </div>
        )}

        {activeTab === 'SMS' && (
          <div className="p-4 max-w-4xl">
            <div className="mb-4">
              <h3 className="text-sm font-medium text-[#E6EDF3] mb-2">SMS Settings (ClickSend)</h3>
              <p className="text-xs text-[#8B949E] mt-0">
                Configure your ClickSend credentials to broadcast available shift offers and notifications via SMS directly to support workers.
              </p>
            </div>

            <form onSubmit={handleSaveSettings} className="space-y-4">
              {successMsg && (
                <div className="p-3 bg-brand-green/20 text-brand-green border border-brand-green/50 rounded-md text-sm">
                  {successMsg}
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-4">
                <div className="col-span-1">
                  <label className="block text-xs font-medium text-[#8B949E] mb-2">
                    ClickSend Username
                  </label>
                  <input
                    type="text"
                    value={settings.clicksend_username || ''}
                    onChange={(e) =>
                      setSettings({ ...settings, clicksend_username: e.target.value })
                    }
                    className="w-full bg-brand-navy border border-border-subtle rounded-md px-3 py-1.5 text-xs text-[#E6EDF3] outline-none focus:ring-1 focus:ring-brand-teal transition-colors placeholder-[#8B949E]"
                    placeholder="e.g. clicksend_user or user@email.com"
                  />
                </div>

                <div className="col-span-1">
                  <label className="block text-xs font-medium text-[#8B949E] mb-2">
                    ClickSend API Key
                  </label>
                  <input
                    type="password"
                    value={settings.clicksend_api_key || ''}
                    onChange={(e) =>
                      setSettings({ ...settings, clicksend_api_key: e.target.value })
                    }
                    className="w-full bg-brand-navy border border-border-subtle rounded-md px-3 py-1.5 text-xs text-[#E6EDF3] outline-none focus:ring-1 focus:ring-brand-teal transition-colors placeholder-[#8B949E]"
                    placeholder="Enter ClickSend API key"
                  />
                </div>
              </div>

              <div className="pt-2 flex items-center justify-end">
                <button
                  type="submit"
                  disabled={generalLoading}
                  className="flex items-center gap-2 px-4 py-2 bg-brand-teal text-[#0D1117] font-medium text-xs rounded-md hover:bg-brand-teal/90 transition-colors disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" />
                  {generalLoading ? 'Saving...' : 'Save Settings'}
                </button>
              </div>
            </form>

            {/* ClickSend Diagnostic & Test Panel */}
            <div className="mt-8 border-t border-border-subtle pt-6 space-y-6">
              <div>
                <h4 className="text-sm font-semibold text-[#E6EDF3] flex items-center gap-2">
                  <Smartphone className="w-4 h-4 text-brand-teal" />
                  ClickSend Diagnostics & Test Dispatch
                </h4>
                <p className="text-xs text-[#8B949E] mt-1">
                  Test SMS gateway connectivity, check remaining account balance, and inspect ClickSend message delivery status.
                </p>
              </div>

              {/* Status / Balance Card */}
              <div className="bg-brand-navy border border-border-subtle rounded-xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <span className="text-xs text-[#8B949E] block">Account Status & Balance</span>
                    {clicksendStatus?.account ? (
                      <span className="text-base font-bold text-white">
                        {clicksendStatus.account.balance !== undefined ? `$${Number(clicksendStatus.account.balance).toFixed(2)} ${clicksendStatus.account.currency || 'AUD'}` : 'Active'}
                      </span>
                    ) : (
                      <span className="text-xs text-zinc-400 italic">Click below to check account balance and recent ClickSend receipts</span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={handleCheckClicksendStatus}
                    disabled={clicksendStatusLoading}
                    className="flex items-center gap-2 px-3 py-1.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 border border-white/[0.08] text-xs font-medium rounded-lg transition-colors disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${clicksendStatusLoading ? 'animate-spin' : ''}`} />
                    {clicksendStatusLoading ? 'Checking...' : 'Check Balance & Status'}
                  </button>
                </div>

                {clicksendStatusError && (
                  <div className="p-3 bg-red-500/10 border border-red-500/20 text-red-300 text-xs rounded-lg flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 text-red-400 mt-0.5" />
                    <span>{clicksendStatusError}</span>
                  </div>
                )}

                {clicksendStatus?.recentMessages && clicksendStatus.recentMessages.length > 0 && (
                  <div className="mt-3 border-t border-white/[0.06] pt-3">
                    <span className="text-[11px] font-semibold text-zinc-400 uppercase tracking-wider block mb-2">
                      Recent ClickSend Dispatch Log (From ClickSend Gateway)
                    </span>
                    <div className="space-y-1.5 overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="text-[#8B949E] border-b border-white/[0.06]">
                            <th className="pb-1">To</th>
                            <th className="pb-1">Status</th>
                            <th className="pb-1">Message ID</th>
                            <th className="pb-1">Date</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/[0.04]">
                          {clicksendStatus.recentMessages.map((m: any, idx: number) => {
                            const isWaitApproval = m.status === 'WaitApproval';
                            const isDelivered = m.status === 'Delivered' || m.status === 'SUCCESS';
                            return (
                              <tr key={m.message_id || idx} className="text-zinc-300">
                                <td className="py-1 font-mono text-[11px]">{m.to}</td>
                                <td className="py-1">
                                  <span className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                                    isWaitApproval ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30' :
                                    isDelivered ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30' :
                                    'bg-zinc-700 text-zinc-300'
                                  }`}>
                                    {m.status || 'UNKNOWN'}
                                  </span>
                                </td>
                                <td className="py-1 font-mono text-[10px] text-zinc-500">{m.message_id}</td>
                                <td className="py-1 text-[11px] text-zinc-400">
                                  {m.date ? new Date(m.date * 1000).toLocaleString() : 'N/A'}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>

              {/* Send Test SMS Form */}
              <div className="bg-brand-navy border border-border-subtle rounded-xl p-4 space-y-4">
                <span className="text-xs font-semibold text-[#E6EDF3] block">
                  Send Test SMS Message
                </span>

                <form onSubmit={handleSendTestSms} className="space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-[#8B949E] mb-1">
                      Recipient Mobile Number (e.g. 0448909774 or +61448909774)
                    </label>
                    <input
                      type="text"
                      value={testSmsMobile}
                      onChange={(e) => setTestSmsMobile(e.target.value)}
                      placeholder="e.g. 0448909774"
                      className="w-full bg-black/40 border border-border-subtle rounded-md px-3 py-1.5 text-xs text-[#E6EDF3] outline-none focus:ring-1 focus:ring-brand-teal"
                    />
                  </div>

                  <div className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      id="testSmsIncludeUrl"
                      checked={testSmsIncludeUrl}
                      onChange={(e) => setTestSmsIncludeUrl(e.target.checked)}
                      className="rounded border-zinc-700 bg-zinc-800 text-brand-teal focus:ring-brand-teal"
                    />
                    <label htmlFor="testSmsIncludeUrl" className="text-xs text-zinc-300 cursor-pointer">
                      Include Portal URL link in test SMS
                    </label>
                  </div>

                  <div className="p-3 bg-purple-500/10 border border-purple-500/20 rounded-lg text-xs text-purple-200/90 flex items-start gap-2">
                    <Info className="w-4 h-4 shrink-0 text-purple-400 mt-0.5" />
                    <span>
                      <strong>Important ClickSend URL Policy:</strong> ClickSend automatically pauses SMS messages containing links/URLs on new or trial accounts for fraud protection (status shows as <code>WaitApproval</code> in ClickSend). Testing with the box unchecked sends plain text to confirm direct handset delivery.
                    </span>
                  </div>

                  <button
                    type="submit"
                    disabled={testSmsLoading || !testSmsMobile}
                    className="flex items-center gap-2 px-4 py-2 bg-brand-teal text-[#0D1117] font-medium text-xs rounded-md hover:bg-brand-teal/90 transition-colors disabled:opacity-50"
                  >
                    <Send className="w-3.5 h-3.5" />
                    {testSmsLoading ? 'Dispatching Test SMS...' : 'Send Test SMS'}
                  </button>
                </form>

                {testSmsResult && (
                  <div className={`p-4 rounded-xl text-xs border space-y-2 ${
                    testSmsResult.success ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200' : 'bg-red-500/10 border-red-500/30 text-red-200'
                  }`}>
                    <div className="flex items-center gap-2 font-semibold">
                      {testSmsResult.success ? <CheckCircle2 className="w-4 h-4 text-emerald-400" /> : <AlertCircle className="w-4 h-4 text-red-400" />}
                      <span>{testSmsResult.success ? 'ClickSend Gateway Accepted Message' : 'Dispatch Failed'}</span>
                    </div>
                    {testSmsResult.messageId && (
                      <p className="font-mono text-[11px] text-zinc-300">Message ID: {testSmsResult.messageId} | Status: {testSmsResult.messageStatus}</p>
                    )}
                    {testSmsResult.account?.balance !== undefined && (
                      <p className="text-zinc-300">Remaining Balance: ${Number(testSmsResult.account.balance).toFixed(2)} {testSmsResult.account.currency || 'AUD'}</p>
                    )}
                    {testSmsResult.note && (
                      <p className="text-zinc-400 italic pt-1 border-t border-white/[0.08]">{testSmsResult.note}</p>
                    )}
                    {testSmsResult.error && (
                      <p className="text-red-300 font-medium">{testSmsResult.error}</p>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'EMAIL_WIDGET' && (
          <div className="p-4 max-w-4xl">
            <EmailWidgetSettings />
          </div>
        )}

{activeTab === 'BRANDING' && (
          <div className="p-4 max-w-4xl">
            <div className="mb-4">
              <h3 className="text-sm font-medium text-[#E6EDF3] mb-2">Branding</h3>
              <p className="text-xs text-[#8B949E] mt-0">Upload your logos for the application interface and generated invoices.</p>
            </div>
            
            <form onSubmit={handleSaveSettings} className="space-y-4">
              {successMsg && <div className="p-3 bg-brand-green/20 text-brand-green border border-brand-green/50 rounded-md text-sm">{successMsg}</div>}
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {/* Website Logo */}
                <div className="bg-brand-navy border-t border-border-subtle rounded-xl p-4 shadow-sm relative overflow-hidden ring-1 ring-border-subtle/50">
                  <div className="mb-4">
                    <h4 className="text-md font-medium text-[#E6EDF3]">Website Logo</h4>
                    <p className="text-xs text-[#8B949E] mt-1">Used in the sidebar navigation and login screen. (Recommended size: 200px x 60px)</p>
                  </div>
                  
                  <div className="flex flex-col items-center justify-center p-4 border-2 border-dashed border-border-subtle rounded-lg bg-brand-bg hover:bg-brand-navy transition-colors relative group">
                    {settings.websiteLogo ? (
                      <div className="relative w-full h-24 flex items-center justify-center">
                        <img src={settings.websiteLogo} alt="Website Logo" className="max-h-full max-w-full object-contain" />
                        <button type="button" onClick={() => setSettings({...settings, websiteLogo: ''})} className="p-2 text-[#8B949E] hover:text-[#E6EDF3] transition-colors rounded-md hover:bg-white/[0.04]">
                          <X className="w-3 h-3" strokeWidth={3} />
                        </button>
                      </div>
                    ) : (
                      <div className="text-center">
                        <Upload className="w-8 h-8 text-[#8B949E] mx-auto mb-2" />
                        <p className="text-xs text-[#8B949E]">Click to upload image</p>
                      </div>
                    )}
                    <input 
                      type="file" 
                      accept="image/*" 
                      onChange={(e) => handleImageUpload(e, 'websiteLogo')} 
                      className="absolute inset-0 w-full h-full opacity-0 cursor-pointer" 
                    />
                  </div>
                </div>

                {/* Letterhead Logo */}
                <div className="bg-brand-navy border-t border-border-subtle rounded-xl p-4 shadow-sm relative overflow-hidden ring-1 ring-border-subtle/50">
                  <div className="mb-4">
                    <h4 className="text-md font-medium text-[#E6EDF3]">Invoice Letterhead</h4>
                    <p className="text-xs text-[#8B949E] mt-1">Used at the top of PDF invoices. (Recommended size: 600px x 150px)</p>
                  </div>
                  
                  <div className="flex flex-col items-center justify-center p-4 border-2 border-dashed border-border-subtle rounded-lg bg-brand-bg hover:bg-brand-navy transition-colors relative group">
                    {settings.letterheadLogo ? (
                      <div className="relative w-full h-24 flex items-center justify-center">
                        <img src={settings.letterheadLogo} alt="Letterhead Logo" className="max-h-full max-w-full object-contain" />
                        <button type="button" onClick={() => setSettings({...settings, letterheadLogo: ''})} className="p-2 text-[#8B949E] hover:text-[#E6EDF3] transition-colors rounded-md hover:bg-white/[0.04]">
                          <X className="w-3 h-3" strokeWidth={3} />
                        </button>
                      </div>
                    ) : (
                      <div className="text-center">
                        <Upload className="w-8 h-8 text-[#8B949E] mx-auto mb-2" />
                        <p className="text-xs text-[#8B949E]">Click to upload image</p>
                      </div>
                    )}
                    <input 
                      type="file" 
                      accept="image/*" 
                      onChange={(e) => handleImageUpload(e, 'letterheadLogo')} 
                      className="absolute inset-0 w-full h-full opacity-0 cursor-pointer" 
                    />
                  </div>
                </div>
                {/* PWA Icon 192 */}
                <div className="bg-brand-navy border-t border-border-subtle rounded-xl p-4 shadow-sm relative overflow-hidden ring-1 ring-border-subtle/50">
                  <div className="mb-4">
                    <h4 className="text-md font-medium text-[#E6EDF3]">App Icon (192x192)</h4>
                    <p className="text-xs text-[#8B949E] mt-1">Used for iPhone / Android home screen icons. (Must be square, ideally 192x192 PNG)</p>
                  </div>
                  
                  <div className="flex flex-col items-center justify-center p-4 border-2 border-dashed border-border-subtle rounded-lg bg-brand-bg hover:bg-brand-navy transition-colors relative group">
                    {settings.pwaIcon192 ? (
                      <div className="relative w-full h-24 flex items-center justify-center">
                        <img src={settings.pwaIcon192} alt="App Icon 192" className="max-h-full max-w-full object-contain" />
                        <button type="button" onClick={() => setSettings({...settings, pwaIcon192: ''})} className="p-2 text-[#8B949E] hover:text-[#E6EDF3] transition-colors rounded-md hover:bg-white/[0.04]">
                          <X className="w-3 h-3" strokeWidth={3} />
                        </button>
                      </div>
                    ) : (
                      <div className="text-center">
                        <Upload className="w-8 h-8 text-[#8B949E] mx-auto mb-2" />
                        <p className="text-xs text-[#8B949E]">Click to upload image</p>
                      </div>
                    )}
                    <input 
                      type="file" 
                      accept="image/png,image/jpeg" 
                      onChange={(e) => handleImageUpload(e, 'pwaIcon192')} 
                      className="absolute inset-0 w-full h-full opacity-0 cursor-pointer" 
                    />
                  </div>
                </div>

                {/* PWA Icon 512 */}
                <div className="bg-brand-navy border-t border-border-subtle rounded-xl p-4 shadow-sm relative overflow-hidden ring-1 ring-border-subtle/50">
                  <div className="mb-4">
                    <h4 className="text-md font-medium text-[#E6EDF3]">App Icon (High-Res 512x512)</h4>
                    <p className="text-xs text-[#8B949E] mt-1">Used for high resolution screens and splash screens. (Must be square, ideally 512x512 PNG)</p>
                  </div>
                  
                  <div className="flex flex-col items-center justify-center p-4 border-2 border-dashed border-border-subtle rounded-lg bg-brand-bg hover:bg-brand-navy transition-colors relative group">
                    {settings.pwaIcon512 ? (
                      <div className="relative w-full h-24 flex items-center justify-center">
                        <img src={settings.pwaIcon512} alt="App Icon 512" className="max-h-full max-w-full object-contain" />
                        <button type="button" onClick={() => setSettings({...settings, pwaIcon512: ''})} className="p-2 text-[#8B949E] hover:text-[#E6EDF3] transition-colors rounded-md hover:bg-white/[0.04]">
                          <X className="w-3 h-3" strokeWidth={3} />
                        </button>
                      </div>
                    ) : (
                      <div className="text-center">
                        <Upload className="w-8 h-8 text-[#8B949E] mx-auto mb-2" />
                        <p className="text-xs text-[#8B949E]">Click to upload image</p>
                      </div>
                    )}
                    <input 
                      type="file" 
                      accept="image/png,image/jpeg" 
                      onChange={(e) => handleImageUpload(e, 'pwaIcon512')} 
                      className="absolute inset-0 w-full h-full opacity-0 cursor-pointer" 
                    />
                  </div>
                </div>
              </div>

              <div className="pt-6 border-t border-border-subtle">
                <button type="submit" disabled={generalLoading || user?.role !== 'ADMIN'} className="flex items-center px-5 py-2.5 bg-gradient-to-r from-brand-teal to-brand-green text-white text-[13px] font-medium rounded-md transition-colors disabled:opacity-50 shadow-sm">
                  <Save className="w-4 h-4 mr-2" />
                  {generalLoading ? 'Saving...' : 'Save Settings'}
                </button>
              </div>
            </form>
          </div>
        )}

        {activeTab === 'CHAT' && (
          <div className="p-4 max-w-4xl">
            <div className="mb-4">
              <h3 className="text-sm font-medium text-[#E6EDF3] mb-2">Chat Settings</h3>
              <p className="text-xs text-[#8B949E] mt-0">Configure settings for the chat application, including API keys for external services like Giphy.</p>
            </div>

            <form onSubmit={handleSaveSettings} className="space-y-6 max-w-2xl bg-brand-bg rounded-lg border border-border-subtle p-6">
              {successMsg && (
                <div className="p-3 bg-brand-teal/10 border border-brand-teal/30 text-brand-teal rounded-md text-xs mb-4 flex items-start">
                  <CheckSquare className="w-4 h-4 mr-2 flex-shrink-0 mt-0.5" />
                  {successMsg}
                </div>
              )}
              
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-[#E6EDF3] mb-1">Giphy API Key</label>
                  <p className="text-[10px] text-[#8B949E] mb-2">Required to enable the GIF picker in the chat.</p>
                  <input
                    type="password"
                    value={settings.giphyApiKey || ''}
                    onChange={(e) => setSettings({ ...settings, giphyApiKey: e.target.value })}
                    className="w-full bg-brand-navy border border-border-subtle rounded-md px-3 py-2 text-sm text-[#E6EDF3] focus:border-brand-teal focus:ring-1 focus:ring-brand-teal outline-none transition-colors"
                    placeholder="Enter Giphy API Key"
                  />
                </div>

                <div className="pt-4 border-t border-border-subtle">
                  <h4 className="text-md font-medium text-[#E6EDF3] mb-4">Chat Appearance</h4>
                  
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                    <div>
                      <label className="block text-xs font-medium text-[#E6EDF3] mb-1">Background Tint Color</label>
                      <input
                        type="color"
                        value={settings.chatBackgroundTint || '#000000'}
                        onChange={(e) => setSettings({ ...settings, chatBackgroundTint: e.target.value })}
                        className="w-full h-10 bg-brand-navy border border-border-subtle rounded-md px-2 py-1 cursor-pointer"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#E6EDF3] mb-1">Background Image Opacity ({settings.chatBackgroundOpacity || '100'}%)</label>
                      <input
                        type="range"
                        min="0"
                        max="100"
                        value={settings.chatBackgroundOpacity || '100'}
                        onChange={(e) => setSettings({ ...settings, chatBackgroundOpacity: e.target.value })}
                        className="w-full h-10 accent-brand-teal"
                      />
                    </div>
                  </div>

                  <div className="bg-brand-navy border border-border-subtle rounded-xl p-4 shadow-sm relative overflow-hidden">
                    <div className="mb-4">
                      <h4 className="text-sm font-medium text-[#E6EDF3]">Chat Background Media Gallery</h4>
                      <p className="text-[10px] text-[#8B949E] mt-1">Upload images or videos to your gallery and select one to use as the chat background. These files are stored in the File Manager under Settings/Chat.</p>
                    </div>
                    
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-4">
                      {chatMediaFiles.map(f => {
                        const fileUrl = `/api/files/download/${f.id}`;
                        const renderUrl = `${fileUrl}?token=${token}`;
                        const isSelected = settings.chatBackgroundImage === fileUrl;
                        const isVideo = f.system_name?.match(/\.(mp4|webm|mov)$/i);
                        return (
                          <div key={f.id} className={`relative group border-2 rounded-lg overflow-hidden ${isSelected ? 'border-brand-teal' : 'border-transparent'} bg-black`}>
                            <div className="aspect-video flex items-center justify-center cursor-pointer" onClick={() => setSettings({...settings, chatBackgroundImage: fileUrl})}>
                              {isVideo ? (
                                <video src={renderUrl} className="max-h-full max-w-full object-contain" muted playsInline />
                              ) : (
                                <img src={renderUrl} alt={f.original_name} className="max-h-full max-w-full object-contain" />
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => handleDeleteChatMedia(f.id)}
                              className="absolute top-1 right-1 p-1 bg-red-500/80 text-white rounded opacity-0 group-hover:opacity-100 transition-opacity hover:bg-red-600"
                            >
                              <X className="w-3 h-3" strokeWidth={3} />
                            </button>
                            {isSelected && (
                              <div className="absolute bottom-0 inset-x-0 bg-brand-teal/90 text-white text-[10px] py-1 text-center font-medium">
                                Active Background
                              </div>
                            )}
                          </div>
                        );
                      })}
                      
                      {/* Upload Button */}
                      <div className="aspect-video flex flex-col items-center justify-center border-2 border-dashed border-border-subtle rounded-lg bg-brand-bg hover:bg-brand-navy transition-colors relative cursor-pointer">
                        <Upload className="w-6 h-6 text-[#8B949E] mb-1" />
                        <span className="text-[10px] text-[#8B949E]">Upload Media</span>
                        <input 
                          type="file" 
                          accept="image/*,video/*" 
                          onChange={handleChatMediaUpload} 
                          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer" 
                        />
                      </div>
                    </div>
                    {settings.chatBackgroundImage && (
                      <div className="mt-2 flex justify-end">
                        <button 
                          type="button" 
                          onClick={() => setSettings({...settings, chatBackgroundImage: ''})}
                          className="text-xs text-brand-teal hover:text-brand-green transition-colors"
                        >
                          Clear Active Background
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-border-subtle flex justify-end">
                <button type="submit" disabled={generalLoading || user?.role !== 'ADMIN'} className="flex items-center px-5 py-2.5 bg-gradient-to-r from-brand-teal to-brand-green text-white text-[13px] font-medium rounded-md transition-colors disabled:opacity-50 shadow-sm">
                  <Save className="w-4 h-4 mr-2" />
                  {generalLoading ? 'Saving...' : 'Save Settings'}
                </button>
              </div>
            </form>
          </div>
        )}

        {activeTab === 'NDIS' && (
          <div className="flex flex-col h-full bg-brand-navy">
            <div className="p-3 border-b border-border-subtle bg-brand-bg relative shrink-0">
              <div className="flex justify-between items-center mb-4">
                <div>
                  <h3 className="text-sm font-medium text-[#E6EDF3] mb-0.5 font-sans">NDIS Price Lists</h3>
                  <p className="text-xs text-[#8B949E]">Manage multiple price schedules and set the active Master Price List.</p>
                </div>
                <div className="flex space-x-2 items-center">
                  <button 
                    onClick={() => setShowPriceListModal(true)}
                    className="flex items-center px-3 py-1.5 bg-gradient-to-r from-brand-teal to-brand-green text-white text-[13px] font-medium rounded-md transition-colors shadow-sm"
                    disabled={loading || user?.role !== 'ADMIN'}
                  >
                    <Upload className="w-4 h-4 mr-2" />
                    Import Price List
                  </button>
                </div>
              </div>
              
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-brand-bg/50 border-y border-border-subtle text-xs uppercase tracking-wider text-[#8B949E]">
                      <th className="px-3 py-2 font-semibold">Name</th>
                      <th className="px-3 py-2 font-semibold">Created Date</th>
                      <th className="px-3 py-2 font-semibold">Effective Date</th>
                      <th className="px-3 py-2 font-semibold">Status</th>
                      <th className="px-3 py-2 font-semibold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle text-sm">
                    {priceLists.length === 0 && (
                      <tr><td colSpan={5} className="px-3 py-4 text-center text-[#8B949E]">No price lists found.</td></tr>
                    )}
                    {priceLists.map((pl: any) => {
                      let statusEl = null;
                      if (pl.is_master) {
                        statusEl = (
                          <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-brand-green/20 text-brand-green border border-brand-green/30">
                            Active Master
                          </span>
                        );
                      } else if (pl.effective_date && new Date(pl.effective_date) > new Date()) {
                        statusEl = (
                          <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-brand-teal/20 text-brand-teal border border-brand-teal/30">
                            Pending
                          </span>
                        );
                      } else {
                        statusEl = (
                          <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-zinc-800 text-zinc-400 border border-zinc-700">
                            Archived
                          </span>
                        );
                      }
                      return (
                      <tr key={pl.id} className="hover:bg-brand-bg/50 transition-colors">
                        <td className="px-3 py-2 font-medium text-[#E6EDF3]">{pl.name}</td>
                        <td className="px-3 py-2 text-[#8B949E]">{new Date(pl.created_at).toLocaleDateString()}</td>
                        <td className="px-3 py-2 text-[#8B949E]">{pl.effective_date ? new Date(pl.effective_date).toLocaleDateString() : '-'}</td>
                        <td className="px-3 py-2">
                          {statusEl}
                        </td>
                        <td className="px-3 py-2 text-right space-x-3">
                          {pl.file_id && (
                            <a
                              href={`/api/files/download/${pl.file_id}?token=${token}`}
                              className="text-xs text-brand-teal hover:text-brand-teal/80 font-medium"
                              download={pl.original_name}
                            >
                              Download
                            </a>
                          )}
                          <button
                            onClick={() => handleEditPriceList(pl)}
                            className="text-xs text-brand-teal hover:text-brand-teal/80 font-medium"
                          >
                            Edit
                          </button>
                              <button
                                onClick={() => handleDeletePriceList(pl.id)}
                                className="text-xs text-red-400 hover:text-red-300 font-medium"
                              >
                                Delete
                              </button>
                        </td>
                      </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="p-3 border-b border-border-subtle flex justify-between items-center bg-brand-bg relative shrink-0">
              <div>
                <h3 className="text-sm font-medium text-[#E6EDF3] mb-0.5 font-sans">Current Master NDIS Items</h3>
                <p className="text-xs text-[#8B949E]">These are the active NDIS rates used across the system.</p>
              </div>
              <div className="flex space-x-2 items-center">
                <input
                  type="text"
                  placeholder="Search..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="bg-brand-navy border border-border-subtle rounded-md px-3 py-1.5 text-xs text-[#E6EDF3] outline-none focus:ring-1 focus:ring-brand-teal transition-colors placeholder:text-[#8B949E]"
                />
                <select
                  value={region}
                  onChange={(e) => handleRegionChange(e.target.value)}
                  className="w-full bg-brand-navy border border-border-subtle rounded-md px-3 py-1.5 text-xs text-[#E6EDF3] outline-none focus:ring-1 focus:ring-brand-teal transition-colors"
                >
                  {REGIONS.map(r => <option key={r} value={r}>{r}</option>)}
                </select>
                <input 
                  type="file" 
                  accept=".xlsx, .xls, .csv" 
                  className="hidden" 
                  ref={fileInputRef}
                  onChange={handleFileUpload}
                />
                <button
                  onClick={handleExportNdisPricing}
                  className="flex items-center px-3 py-1.5 bg-zinc-800 border border-zinc-700 hover:bg-zinc-700 text-zinc-200 text-[13px] font-medium rounded-md transition-colors w-full justify-center md:w-auto shadow-sm whitespace-nowrap shrink-0 animate-fade-in"
                  disabled={loading || user?.role !== 'ADMIN'}
                >
                  <Download className="w-4 h-4 mr-1.5" />
                  Export Pricing
                </button>
              </div>
            </div>
            
            <div className="flex-1 overflow-auto">
              {loading ? (
                <div className="p-4 text-center text-[#8B949E]">Loading services...</div>
              ) : (
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-brand-bg border-b border-border-subtle text-xs uppercase tracking-wider text-[#8B949E] sticky top-0 z-10">
                      <th className="px-2 py-1.5 font-semibold text-xs uppercase">NDIS Code</th>
                      <th className="px-2 py-1.5 font-semibold text-xs uppercase">Service Name</th>
                      <th className="px-2 py-1.5 font-semibold text-xs uppercase">Reg. Grp Num</th>
                      <th className="px-2 py-1.5 font-semibold text-xs uppercase">Reg. Grp Name</th>
                      <th className="px-2 py-1.5 font-semibold text-xs uppercase">Unit</th>
                      <th className="px-2 py-1.5 font-semibold text-right">Rate ($)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle text-sm">
                    {filteredNdisServices.map(s => (
                      <tr key={s.id} className="hover:bg-brand-bg/50 transition-colors">
                        <td className="px-2 py-1.5 font-mono text-xs text-[#E6EDF3]">{s.code}</td>
                        <td className="px-2 py-1.5 text-[#E6EDF3]">
                          <div>{s.name}</div>
                          {s.description && <div className="text-xs text-[#8B949E] mt-1">{s.description}</div>}
                        </td>
                        <td className="px-2 py-1.5 text-[#8B949E]">{s.reg_group_number || '-'}</td>
                        <td className="px-2 py-1.5 text-[#8B949E]">{s.reg_group_name || '-'}</td>
                        <td className="px-2 py-1.5 text-[#8B949E]">{s.unit || '-'}</td>
                        <td className="px-2 py-1.5 text-right font-medium text-[#E6EDF3]">
                          {(() => {
                            let displayRate = Number(s.rate);
                            if (s.rates_json) {
                              try {
                                const rates = JSON.parse(s.rates_json);
                                if (rates[region] !== undefined) {
                                  displayRate = Number(rates[region]);
                                }
                              } catch(e) {}
                            }
                            return `$${displayRate.toFixed(2)}`;
                          })()}
                        </td>
                      </tr>
                    ))}
                    {filteredNdisServices.length === 0 && (
                      <tr>
                        <td colSpan={6} className="px-4 py-12 text-center">
                          <div className="flex flex-col items-center justify-center space-y-3">
                            <div className="p-3 bg-brand-bg rounded-full border border-border-subtle">
                              <FileDown className="w-6 h-6 text-[#8B949E]" />
                            </div>
                            <div className="text-[#8B949E]">No services found</div>
                            <div className="text-xs text-zinc-500">Import an XLSX file containing 'code', 'name', and 'rate' columns.</div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        )}

        {activeTab === 'HOME_CARE' && (
          <div className="flex flex-col h-full bg-brand-navy">
            {/* Sub-tab selection */}
            <div className="flex border-b border-border-subtle bg-brand-bg px-4 sticky top-0 z-20 shrink-0">
              <button
                className={`px-4 py-2 text-sm font-medium transition-all duration-200 border-b-2 -mb-[1px] ${
                  homeCareSubTab === 'PRICING' 
                    ? 'border-brand-teal text-[#E6EDF3] font-semibold' 
                    : 'border-transparent text-[#8B949E] hover:text-[#E6EDF3]'
                }`}
                onClick={() => {
                  setHomeCareSubTab('PRICING');
                  fetchServices('HOME_CARE');
                }}
              >
                Home Care Pricing
              </button>
              <button
                className={`px-4 py-2 text-sm font-medium transition-all duration-200 border-b-2 -mb-[1px] ${
                  homeCareSubTab === 'FUNDING' 
                    ? 'border-brand-teal text-[#E6EDF3] font-semibold' 
                    : 'border-transparent text-[#8B949E] hover:text-[#E6EDF3]'
                }`}
                onClick={() => setHomeCareSubTab('FUNDING')}
              >
                Home Care Funding
              </button>
            </div>

            <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
              {homeCareSubTab === 'FUNDING' && (
                <div className="flex-1 overflow-auto min-h-0">
                  <FundingTypesSettings />
                </div>
              )}

              {homeCareSubTab === 'PRICING' && (
                <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
                  <div className="p-3 border-b border-border-subtle flex flex-wrap justify-between items-center gap-2 bg-brand-bg relative shrink-0">
                    <div>
                      <h3 className="text-sm font-medium text-[#E6EDF3] mb-0.5 font-sans">Home Care Line Items</h3>
                      <p className="text-xs text-[#8B949E]">Create, configure, and organise Home Care services by category.</p>
                    </div>
                    <div className="flex flex-wrap gap-2 items-center">
                      <input
                        type="text"
                        placeholder="Search services or category..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="bg-brand-navy border border-border-subtle rounded-md px-3 py-1.5 text-xs text-[#E6EDF3] outline-none focus:ring-1 focus:ring-brand-teal transition-colors placeholder:text-[#8B949E] w-48"
                      />
                      <button
                        onClick={() => setShowManageGroupsModal(true)}
                        className="flex items-center px-3 py-1.5 bg-zinc-800 border border-zinc-700 hover:bg-zinc-700 text-zinc-200 text-[13px] font-medium rounded-md transition-colors shadow-sm whitespace-nowrap shrink-0"
                        disabled={loading || user?.role !== 'ADMIN'}
                      >
                        <FolderPlus className="w-4 h-4 mr-1.5 text-brand-teal" />
                        Manage Categories
                      </button>
                      <button 
                        onClick={() => handleOpenAddServiceModal()}
                        className="flex items-center px-3 py-1.5 bg-zinc-800 border border-zinc-700 hover:bg-zinc-700 text-white text-[13px] font-medium rounded-md transition-colors shadow-sm whitespace-nowrap shrink-0"
                        disabled={loading || user?.role !== 'ADMIN'}
                      >
                        <Plus className="w-4 h-4 mr-1.5" />
                        Add Custom Service
                      </button>
                      <button
                        onClick={handleExportPricing}
                        className="flex items-center px-3 py-1.5 bg-zinc-800 border border-zinc-700 hover:bg-zinc-700 text-zinc-200 text-[13px] font-medium rounded-md transition-colors shadow-sm whitespace-nowrap shrink-0"
                        disabled={loading || user?.role !== 'ADMIN'}
                      >
                        <Download className="w-4 h-4 mr-1.5" />
                        Export Pricing
                      </button>
                    </div>
                  </div>
                  
                  <div className="flex-1 overflow-auto">
                    {loading ? (
                      <div className="p-4 text-center text-[#8B949E]">Loading services...</div>
                    ) : (
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="bg-brand-bg border-b border-border-subtle text-xs uppercase tracking-wider text-[#8B949E] sticky top-0 z-10">
                            <th className="px-2 py-1.5 font-semibold text-xs uppercase">Serv. ID</th>
                            <th className="px-2 py-1.5 font-semibold text-xs uppercase">Service Name</th>
                            <th className="px-2 py-1.5 font-semibold w-44">Category</th>
                            <th className="px-2 py-1.5 font-semibold w-52">Funding Stream</th>
                            <th className="px-2 py-1.5 font-semibold text-xs uppercase">Unit</th>
                            <th className="px-2 py-1.5 font-semibold text-right">Weekday</th>
                            <th className="px-2 py-1.5 font-semibold text-right">Non-Standard</th>
                            <th className="px-2 py-1.5 font-semibold text-right">Saturday</th>
                            <th className="px-2 py-1.5 font-semibold text-right">Sunday</th>
                            <th className="px-2 py-1.5 font-semibold text-right">Pub. Holiday</th>
                            <th className="px-2 py-1.5 font-semibold text-right w-20">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border-subtle text-sm">
                          {groupedHomeCareServices.map((section) => (
                            <React.Fragment key={section.groupName}>
                              <tr className="bg-[#151b26] border-y border-border-subtle">
                                <td colSpan={11} className="px-3 py-2">
                                  <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-2">
                                      <span className="w-1.5 h-4 rounded-full bg-brand-teal inline-block" />
                                      <span className="font-semibold text-xs uppercase tracking-wider text-brand-teal">
                                        {section.groupName}
                                      </span>
                                      <span className="text-[11px] px-2 py-0.5 rounded-full bg-brand-navy text-[#8B949E] border border-border-subtle font-medium">
                                        {section.items.length} {section.items.length === 1 ? 'service' : 'services'}
                                      </span>
                                    </div>
                                    {user?.role === 'ADMIN' && (
                                      <button
                                        type="button"
                                        onClick={() => handleOpenAddServiceModal(section.groupName)}
                                        className="text-[11px] text-[#8B949E] hover:text-brand-teal flex items-center gap-1 transition-colors font-medium"
                                      >
                                        <Plus className="w-3.5 h-3.5" />
                                        Add to {section.groupName}
                                      </button>
                                    )}
                                  </div>
                                </td>
                              </tr>
                              {section.items.length === 0 ? (
                                <tr>
                                  <td colSpan={11} className="px-4 py-3 text-xs text-[#8B949E] italic bg-brand-navy/30">
                                    No services in this category yet. Click &ldquo;Add to {section.groupName}&rdquo; to add one.
                                  </td>
                                </tr>
                              ) : (
                                section.items.map(s => {
                                  let isVariable = false;
                                  try {
                                    if (s.rates_json) {
                                      const rates = typeof s.rates_json === 'string' ? JSON.parse(s.rates_json) : s.rates_json;
                                      const wk = rates['Weekday'] !== undefined ? parseFloat(rates['Weekday']) : 0;
                                      const wkn = rates['Weekday (Non-Standard)'] !== undefined ? parseFloat(rates['Weekday (Non-Standard)']) : 0;
                                      const sat = rates['Saturday'] !== undefined ? parseFloat(rates['Saturday']) : 0;
                                      const sun = rates['Sunday'] !== undefined ? parseFloat(rates['Sunday']) : 0;
                                      const pub = rates['Public Holiday'] !== undefined ? parseFloat(rates['Public Holiday']) : 0;
                                      isVariable = (wk === 0 && wkn === 0 && sat === 0 && sun === 0 && pub === 0);
                                    } else if (!s.rate || parseFloat(s.rate) === 0) {
                                      isVariable = true;
                                    }
                                  } catch (e) {
                                    isVariable = false;
                                  }
                                  const effectiveFundingStream =
                                    s.funding_stream ||
                                    getDefaultFundingStreamForGroup(s.service_group || section.groupName, s.name);
                                  const selectedStreamCodes = parseFundingStreamCodes(effectiveFundingStream);
                                  const isDropdownOpen = openFundingStreamDropdownId === s.id;
                                  return (
                                    <tr key={s.id} className={`hover:bg-brand-bg/50 transition-colors ${savedCategoryIds.has(s.id) ? 'bg-brand-green/5' : ''}`}>
                                      <td className={`px-2 py-1.5 font-mono text-xs text-[#E6EDF3] border-l-2 ${savedCategoryIds.has(s.id) ? 'border-brand-green' : 'border-transparent'} transition-colors duration-300`}>{s.code}</td>
                                      <td className="px-2 py-1.5 text-[#E6EDF3]">
                                        <div>{s.name}</div>
                                        {s.description && <div className="text-xs text-[#8B949E] mt-1">{s.description}</div>}
                                      </td>
                                      <td className="px-2 py-1.5">
                                        <select
                                          value={s.service_category || ''}
                                          onChange={(e) => handleCategoryChange(s.id, e.target.value)}
                                          className="w-full bg-brand-navy text-[#E6EDF3] border border-border-subtle rounded px-2 py-1 flex items-center h-8 text-xs focus:border-brand-primary focus:ring-1 focus:ring-brand-primary/20 outline-none transition-colors"
                                          disabled={savingCategoryIds.has(s.id)}
                                        >
                                          <option value="">Select Category</option>
                                          <option value="Clinical">Clinical</option>
                                          <option value="Independence">Independence</option>
                                          <option value="Everyday Living">Everyday Living</option>
                                        </select>
                                      </td>
                                      <td className="px-2 py-1.5 relative">
                                        <button
                                          type="button"
                                          onClick={() => setOpenFundingStreamDropdownId(isDropdownOpen ? null : s.id)}
                                          disabled={savingCategoryIds.has(s.id)}
                                          className={`w-full bg-brand-navy border rounded px-2 py-1 flex items-center justify-between gap-1.5 min-h-[32px] text-xs focus:border-brand-primary outline-none transition-colors ${
                                            selectedStreamCodes.includes('AT')
                                              ? 'border-amber-500/35 text-[#E6EDF3]'
                                              : selectedStreamCodes.includes('HM')
                                              ? 'border-purple-500/35 text-[#E6EDF3]'
                                              : selectedStreamCodes.includes('ON')
                                              ? 'border-brand-teal/35 text-[#E6EDF3]'
                                              : selectedStreamCodes.length > 0
                                              ? 'border-border-subtle text-[#E6EDF3]'
                                              : 'border-border-subtle text-[#8B949E]'
                                          }`}
                                        >
                                          <div className="flex items-center flex-wrap gap-1 overflow-hidden">
                                            {selectedStreamCodes.length > 0 ? (
                                              selectedStreamCodes.map(code => (
                                                <span
                                                  key={code}
                                                  className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-mono font-bold border ${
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
                                              ))
                                            ) : (
                                              <span className="text-[#8B949E] truncate">Select Funding Stream</span>
                                            )}
                                          </div>
                                          <ChevronDown className="w-3.5 h-3.5 text-[#8B949E] shrink-0" />
                                        </button>

                                        {isDropdownOpen && (
                                          <>
                                            <div
                                              className="fixed inset-0 z-40"
                                              onClick={() => setOpenFundingStreamDropdownId(null)}
                                            />
                                            <div className="absolute left-2 top-full mt-1 z-50 w-64 bg-[#161b22] border border-border-subtle rounded-lg shadow-2xl p-2 space-y-1.5">
                                              <div className="flex items-center flex-wrap justify-between gap-1 pb-1.5 border-b border-border-subtle/70">
                                                <button
                                                  type="button"
                                                  onClick={() => handleFundingStreamChange(s.id, 'ON,HC')}
                                                  className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-brand-teal/15 text-brand-teal border border-brand-teal/30 hover:bg-brand-teal/25 transition-colors"
                                                >
                                                  ON + HC
                                                </button>
                                                <button
                                                  type="button"
                                                  onClick={() => handleFundingStreamChange(s.id, 'HC,AT')}
                                                  className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-500/15 text-amber-300 border border-amber-500/30 hover:bg-amber-500/25 transition-colors"
                                                >
                                                  HC + AT
                                                </button>
                                                <button
                                                  type="button"
                                                  onClick={() => handleFundingStreamChange(s.id, 'HC,HM')}
                                                  className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-purple-500/15 text-purple-300 border border-purple-500/30 hover:bg-purple-500/25 transition-colors"
                                                >
                                                  HC + HM
                                                </button>
                                                <button
                                                  type="button"
                                                  onClick={() => handleFundingStreamChange(s.id, '')}
                                                  className="px-1.5 py-0.5 rounded text-[10px] font-medium text-[#8B949E] hover:text-red-400 transition-colors"
                                                >
                                                  Clear
                                                </button>
                                              </div>
                                              <div className="max-h-52 overflow-y-auto space-y-0.5 pr-0.5">
                                                {homeCareFundingStreams.map(fs => {
                                                  const isChecked = selectedStreamCodes.includes(fs.code.toUpperCase());
                                                  return (
                                                    <label
                                                      key={fs.code}
                                                      className={`flex items-center gap-2 px-2 py-1.5 rounded cursor-pointer text-xs transition-colors ${
                                                        isChecked
                                                          ? 'bg-brand-primary/15 text-[#E6EDF3] font-medium'
                                                          : 'text-[#8B949E] hover:bg-white/[0.04] hover:text-[#E6EDF3]'
                                                      }`}
                                                    >
                                                      <input
                                                        type="checkbox"
                                                        checked={isChecked}
                                                        onChange={() => {
                                                          const nextVal = toggleServiceFundingStreamCode(effectiveFundingStream, fs.code);
                                                          handleFundingStreamChange(s.id, nextVal);
                                                        }}
                                                        className="rounded border-border-subtle bg-brand-navy text-brand-teal focus:ring-0"
                                                      />
                                                      <span
                                                        className={`font-mono text-[10px] font-bold px-1.5 py-0.2 rounded border ${
                                                          fs.code === 'ON'
                                                            ? 'bg-brand-teal/15 text-brand-teal border-brand-teal/30'
                                                            : fs.code === 'HC'
                                                            ? 'bg-sky-500/15 text-sky-300 border-sky-500/30'
                                                            : fs.code === 'AT' || fs.code === 'AS'
                                                            ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                                                            : fs.code === 'HM'
                                                            ? 'bg-purple-500/15 text-purple-300 border-purple-500/30'
                                                            : 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30'
                                                        }`}
                                                      >
                                                        {fs.code}
                                                      </span>
                                                      <span className="truncate">{fs.name.replace(new RegExp(`^${fs.code}\\s+`, 'i'), '')}</span>
                                                    </label>
                                                  );
                                                })}
                                              </div>
                                            </div>
                                          </>
                                        )}
                                      </td>
                                      <td className="px-2 py-1.5 text-[#8B949E]">{s.unit || '-'}</td>
                                      {isVariable ? (
                                        <td colSpan={5} className="px-2 py-1.5 text-center">
                                          <span className="inline-flex items-center px-2.5 py-0.5 rounded text-xs font-medium bg-[#1e293b] text-[#94a3b8] border border-slate-700">
                                            Variable Rate (Entered on Invoice Entry)
                                          </span>
                                        </td>
                                      ) : (
                                        <>
                                          <td className="px-2 py-1.5 text-right text-[#E6EDF3]">
                                            {(() => {
                                              try {
                                                const rates = typeof s.rates_json === 'string' ? JSON.parse(s.rates_json) : s.rates_json;
                                                return rates['Weekday'] !== undefined ? `$${Number(rates['Weekday']).toFixed(2)}` : '-';
                                              } catch(e) { return '-'; }
                                            })()}
                                          </td>
                                          <td className="px-2 py-1.5 text-right text-[#E6EDF3]">
                                            {(() => {
                                              try {
                                                const rates = typeof s.rates_json === 'string' ? JSON.parse(s.rates_json) : s.rates_json;
                                                return rates['Weekday (Non-Standard)'] !== undefined ? `$${Number(rates['Weekday (Non-Standard)']).toFixed(2)}` : '-';
                                              } catch(e) { return '-'; }
                                            })()}
                                          </td>
                                          <td className="px-2 py-1.5 text-right text-[#E6EDF3]">
                                            {(() => {
                                              try {
                                                const rates = typeof s.rates_json === 'string' ? JSON.parse(s.rates_json) : s.rates_json;
                                                return rates['Saturday'] !== undefined ? `$${Number(rates['Saturday']).toFixed(2)}` : '-';
                                              } catch(e) { return '-'; }
                                            })()}
                                          </td>
                                          <td className="px-2 py-1.5 text-right text-[#E6EDF3]">
                                            {(() => {
                                              try {
                                                const rates = typeof s.rates_json === 'string' ? JSON.parse(s.rates_json) : s.rates_json;
                                                return rates['Sunday'] !== undefined ? `$${Number(rates['Sunday']).toFixed(2)}` : '-';
                                              } catch(e) { return '-'; }
                                            })()}
                                          </td>
                                          <td className="px-2 py-1.5 text-right text-[#E6EDF3]">
                                            {(() => {
                                              try {
                                                const rates = typeof s.rates_json === 'string' ? JSON.parse(s.rates_json) : s.rates_json;
                                                return rates['Public Holiday'] !== undefined ? `$${Number(rates['Public Holiday']).toFixed(2)}` : '-';
                                              } catch(e) { return '-'; }
                                            })()}
                                          </td>
                                        </>
                                      )}
                                      <td className="px-2 py-1.5 text-right">
                                        {user?.role === 'ADMIN' && (
                                          <div className="inline-flex items-center justify-end gap-1">
                                            <button
                                              type="button"
                                              onClick={() => handleOpenEditServiceModal(s)}
                                              title="Configure / Edit Service"
                                              className="p-1.5 text-[#8B949E] hover:text-brand-teal hover:bg-brand-bg rounded transition-colors"
                                            >
                                              <Pencil className="w-3.5 h-3.5" />
                                            </button>
                                            <button
                                              type="button"
                                              onClick={() => handleDeleteService(s)}
                                              title="Remove Service"
                                              className="p-1.5 text-[#8B949E] hover:text-red-400 hover:bg-brand-bg rounded transition-colors"
                                            >
                                              <Trash2 className="w-3.5 h-3.5" />
                                            </button>
                                          </div>
                                        )}
                                      </td>
                                    </tr>
                                  );
                                })
                              )}
                            </React.Fragment>
                          ))}
                          {filteredHomeCareServices.length === 0 && (
                            <tr>
                              <td colSpan={11} className="px-4 py-12 text-center">
                                <div className="flex flex-col items-center justify-center space-y-3">
                                  <div className="p-3 bg-brand-bg rounded-full border border-border-subtle">
                                    <FileDown className="w-6 h-6 text-[#8B949E]" />
                                  </div>
                                  <div className="text-[#8B949E]">No services found</div>
                                  <div className="text-xs text-zinc-500">Click Add Custom Service to create a new Home Care service.</div>
                                </div>
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {showAddServiceModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
          <div className="bg-brand-navy border border-border-subtle rounded-xl w-full max-w-lg shadow-2xl flex flex-col max-h-[90vh]">
            <div className="flex justify-between items-center p-3 border-b border-border-subtle">
              <h2 className="text-xl font-semibold text-[#E6EDF3]">
                {editingServiceId !== null ? 'Configure Home Care Service' : 'Add Custom Service'}
              </h2>
              <button 
                onClick={() => {
                  setShowAddServiceModal(false);
                  setEditingServiceId(null);
                  setIsAddingInlineGroup(false);
                }}
                className="text-[#8B949E] hover:text-[#E6EDF3] transition-colors p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            
            <form onSubmit={handleAddCustomService} className="flex flex-col flex-1 overflow-hidden">
              <div className="p-4 overflow-y-auto space-y-4">
                <div>
                  <label className="block text-xs font-medium text-[#8B949E] mb-1.5">Service Name *</label>
                  <input
                    type="text"
                    required
                    value={newServiceForm.name}
                    onChange={(e) => setNewServiceForm(prev => ({ ...prev, name: e.target.value }))}
                    className="w-full bg-brand-bg text-[#E6EDF3] border border-border-subtle rounded-md px-3 py-1.5 text-xs focus:border-brand-primary focus:ring-1 focus:ring-brand-primary/20 outline-none transition-colors"
                    placeholder="e.g. Mobility products"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-medium text-[#8B949E]">Service Category (List Grouping) *</label>
                    <button
                      type="button"
                      onClick={() => {
                        setIsAddingInlineGroup(!isAddingInlineGroup);
                        setInlineNewGroupName('');
                      }}
                      className="text-[11px] text-brand-teal hover:underline font-medium"
                    >
                      {isAddingInlineGroup ? 'Select Existing Category' : '+ Create Custom Category'}
                    </button>
                  </div>
                  {isAddingInlineGroup ? (
                    <input
                      type="text"
                      required
                      value={inlineNewGroupName}
                      onChange={(e) => setInlineNewGroupName(e.target.value)}
                      className="w-full bg-brand-bg text-[#E6EDF3] border border-brand-teal rounded-md px-3 py-1.5 text-xs focus:ring-1 focus:ring-brand-teal outline-none transition-colors"
                      placeholder="Enter new custom category name..."
                    />
                  ) : (
                    <select
                      required
                      value={newServiceForm.service_group}
                      onChange={(e) => {
                        const nextGroup = e.target.value;
                        setNewServiceForm(prev => ({
                          ...prev,
                          service_group: nextGroup,
                          funding_stream:
                            editingServiceId === null
                              ? getDefaultFundingStreamForGroup(nextGroup, prev.name)
                              : prev.funding_stream
                        }));
                      }}
                      className="w-full bg-brand-bg text-[#E6EDF3] border border-border-subtle rounded-md px-3 py-1.5 text-xs focus:border-brand-primary focus:ring-1 focus:ring-brand-primary/20 outline-none transition-colors"
                    >
                      {homeCareGroups.map(grp => (
                        <option key={grp} value={grp}>{grp}</option>
                      ))}
                      {newServiceForm.service_group && !homeCareGroups.includes(newServiceForm.service_group) && (
                        <option value={newServiceForm.service_group}>{newServiceForm.service_group}</option>
                      )}
                    </select>
                  )}
                </div>
                
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-medium text-[#8B949E] mb-1.5">Co-Contribution Category *</label>
                    <select
                      required
                      value={newServiceForm.service_category}
                      onChange={(e) => setNewServiceForm(prev => ({ ...prev, service_category: e.target.value }))}
                      className="w-full bg-brand-bg text-[#E6EDF3] border border-border-subtle rounded-md px-3 py-1.5 text-xs focus:border-brand-primary focus:ring-1 focus:ring-brand-primary/20 outline-none transition-colors"
                    >
                      <option value="">Select Category</option>
                      <option value="Clinical">Clinical</option>
                      <option value="Independence">Independence</option>
                      <option value="Everyday Living">Everyday Living</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#8B949E] mb-1.5">Unit</label>
                    <select
                      value={newServiceForm.unit}
                      onChange={(e) => setNewServiceForm(prev => ({ ...prev, unit: e.target.value }))}
                      className="w-full bg-brand-bg text-[#E6EDF3] border border-border-subtle rounded-md px-3 py-1.5 text-xs focus:border-brand-primary focus:ring-1 focus:ring-brand-primary/20 outline-none transition-colors"
                    >
                      <option value="Hour">Hour</option>
                      <option value="Each">Each</option>
                      <option value="Day">Day</option>
                      <option value="Week">Week</option>
                      <option value="Month">Month</option>
                      <option value="Year">Year</option>
                    </select>
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-medium text-[#8B949E]">Funding Streams (Multi-Select)</label>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setNewServiceForm(prev => ({ ...prev, funding_stream: 'ON,HC' }))}
                        className="text-[10px] px-1.5 py-0.5 rounded bg-brand-teal/15 text-brand-teal border border-brand-teal/30 hover:bg-brand-teal/25 font-semibold transition-colors"
                      >
                        ON + HC
                      </button>
                      <button
                        type="button"
                        onClick={() => setNewServiceForm(prev => ({ ...prev, funding_stream: 'HC,AT' }))}
                        className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30 hover:bg-amber-500/25 font-semibold transition-colors"
                      >
                        HC + AT
                      </button>
                      <button
                        type="button"
                        onClick={() => setNewServiceForm(prev => ({ ...prev, funding_stream: 'HC,HM' }))}
                        className="text-[10px] px-1.5 py-0.5 rounded bg-purple-500/15 text-purple-300 border border-purple-500/30 hover:bg-purple-500/25 font-semibold transition-colors"
                      >
                        HC + HM
                      </button>
                      <button
                        type="button"
                        onClick={() => setNewServiceForm(prev => ({ ...prev, funding_stream: '' }))}
                        className="text-[10px] px-1.5 py-0.5 rounded text-[#8B949E] hover:text-red-400 transition-colors"
                      >
                        Clear
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 bg-brand-bg border border-border-subtle rounded-md p-2 max-h-40 overflow-y-auto">
                    {homeCareFundingStreams.map(fs => {
                      const selectedCodes = parseFundingStreamCodes(newServiceForm.funding_stream);
                      const isChecked = selectedCodes.includes(fs.code.toUpperCase());
                      return (
                        <label
                          key={fs.code}
                          className={`flex items-center gap-2 px-2 py-1 rounded cursor-pointer text-xs border transition-colors ${
                            isChecked
                              ? 'bg-brand-primary/15 border-brand-primary/40 text-[#E6EDF3] font-medium'
                              : 'border-transparent text-[#8B949E] hover:bg-white/[0.04]'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() =>
                              setNewServiceForm(prev => ({
                                ...prev,
                                funding_stream: toggleServiceFundingStreamCode(prev.funding_stream, fs.code)
                              }))
                            }
                            className="rounded border-border-subtle bg-brand-navy text-brand-teal focus:ring-0"
                          />
                          <span className="font-mono text-[10px] font-bold text-brand-teal">{fs.code}</span>
                          <span className="truncate">{fs.name.replace(new RegExp(`^${fs.code}\\s+`, 'i'), '')}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>

                <div className="pt-2">
                  <div className="flex items-center justify-between mb-3 border-b border-border-subtle pb-2">
                    <h4 className="text-sm font-medium text-[#E6EDF3]">Rates</h4>
                    <button
                      type="button"
                      onClick={() => setNewServiceForm(prev => ({
                        ...prev,
                        rates_json: {
                          'Weekday': 0,
                          'Weekday (Non-Standard)': 0,
                          'Saturday': 0,
                          'Sunday': 0,
                          'Public Holiday': 0
                        }
                      }))}
                      className="text-[11px] px-2 py-0.5 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-300 border border-zinc-700 transition-colors"
                    >
                      Set as Variable Rate ($0.00)
                    </button>
                  </div>
                  <div className="space-y-3">
                    {['Weekday', 'Weekday (Non-Standard)', 'Saturday', 'Sunday', 'Public Holiday'].map(rateKey => (
                      <div key={rateKey} className="flex items-center justify-between">
                        <label className="text-xs text-[#8B949E]">{rateKey}</label>
                        <div className="relative w-32">
                          <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                            <span className="text-[#8B949E] text-sm">$</span>
                          </div>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            required
                            value={newServiceForm.rates_json[rateKey as keyof typeof newServiceForm.rates_json]}
                            onChange={(e) => {
                              const nextRateVal = parseFloat(e.target.value) || 0;
                              setNewServiceForm(prev => {
                                const nextRates = { ...prev.rates_json, [rateKey]: nextRateVal };
                                const hasAnyPositive = Object.values(nextRates).some(v => Number(v) > 0);
                                return {
                                  ...prev,
                                  funding_stream: prev.funding_stream || (hasAnyPositive ? 'ON,HC' : ''),
                                  rates_json: nextRates
                                };
                              });
                            }}
                            className="w-full bg-brand-bg text-[#E6EDF3] border border-border-subtle rounded-md pl-7 pr-3 py-1.5 text-sm focus:border-brand-primary focus:ring-1 focus:ring-brand-primary/20 outline-none transition-colors text-right"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                  <p className="text-[11px] text-[#8B949E] mt-3 leading-relaxed bg-[#1b212c] p-2.5 rounded border border-border-subtle/40">
                    For services or products without fixed default rates (e.g., Equipment and Products, Home Adjustments, or variable third-party items), leave all fields at 0.00. Rates will then be set when the service is added to Shifts or Invoices.
                  </p>
                </div>
              </div>
              
              <div className="p-4 border-t border-border-subtle flex justify-end gap-3 bg-brand-navy">
                <button
                  type="button"
                  onClick={() => {
                    setShowAddServiceModal(false);
                    setEditingServiceId(null);
                    setIsAddingInlineGroup(false);
                  }}
                  className="px-3 py-1.5 text-xs font-medium text-[#8B949E] hover:text-[#E6EDF3] transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creatingService}
                  className="px-3 py-1.5 bg-brand-teal hover:bg-brand-teal/90 text-white text-sm font-medium rounded-md transition-colors flex items-center min-w-[100px] justify-center"
                >
                  {creatingService ? (
                    <div className="w-4 h-4 border-2 border-white/20 border-t-white rounded-full animate-spin" />
                  ) : (
                    editingServiceId !== null ? 'Update Service' : 'Save Service'
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showManageGroupsModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
          <div className="bg-brand-navy border border-border-subtle rounded-xl w-full max-w-lg shadow-2xl flex flex-col max-h-[85vh]">
            <div className="flex justify-between items-center p-3 border-b border-border-subtle">
              <div>
                <h2 className="text-lg font-semibold text-[#E6EDF3]">Manage Service Categories</h2>
                <p className="text-xs text-[#8B949E]">Create custom categories, rename, or reorder how Home Care services are grouped in the list.</p>
              </div>
              <button
                onClick={() => {
                  setShowManageGroupsModal(false);
                  setEditingGroupIndex(null);
                }}
                className="text-[#8B949E] hover:text-[#E6EDF3] transition-colors p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 border-b border-border-subtle bg-brand-bg/50">
              <form onSubmit={handleAddNewGroup} className="flex gap-2">
                <input
                  type="text"
                  value={newGroupNameInput}
                  onChange={(e) => setNewGroupNameInput(e.target.value)}
                  placeholder="New custom category name..."
                  className="flex-1 bg-brand-navy text-[#E6EDF3] border border-border-subtle rounded-md px-3 py-1.5 text-xs focus:border-brand-teal outline-none"
                />
                <button
                  type="submit"
                  disabled={!newGroupNameInput.trim() || savingGroups}
                  className="px-3 py-1.5 bg-brand-teal hover:bg-brand-teal/90 disabled:opacity-50 text-white text-xs font-medium rounded-md transition-colors flex items-center gap-1.5 shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Category
                </button>
              </form>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-1.5">
              {homeCareGroups.map((grp, idx) => {
                const count = filteredHomeCareServices.filter(s => (s.service_group || '') === grp).length;
                const isEditingThis = editingGroupIndex === idx;
                return (
                  <div
                    key={`${grp}-${idx}`}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-brand-bg border border-border-subtle"
                  >
                    {isEditingThis ? (
                      <div className="flex items-center gap-2 flex-1">
                        <input
                          type="text"
                          value={editingGroupText}
                          onChange={(e) => setEditingGroupText(e.target.value)}
                          className="flex-1 bg-brand-navy text-[#E6EDF3] border border-brand-teal rounded px-2 py-1 text-xs outline-none"
                          autoFocus
                        />
                        <button
                          type="button"
                          onClick={() => handleConfirmRenameGroup(idx)}
                          className="p-1 text-brand-green hover:bg-brand-navy rounded"
                          title="Save Name"
                        >
                          <Check className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingGroupIndex(null)}
                          className="p-1 text-[#8B949E] hover:bg-brand-navy rounded"
                          title="Cancel"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    ) : (
                      <>
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-xs font-medium text-[#E6EDF3] truncate">{grp}</span>
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-brand-navy text-[#8B949E] border border-border-subtle shrink-0">
                            {count}
                          </span>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleMoveGroup(idx, -1)}
                            disabled={idx === 0 || savingGroups}
                            className="p-1 text-[#8B949E] hover:text-[#E6EDF3] disabled:opacity-30 rounded hover:bg-brand-navy"
                            title="Move Up"
                          >
                            <ChevronUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleMoveGroup(idx, 1)}
                            disabled={idx === homeCareGroups.length - 1 || savingGroups}
                            className="p-1 text-[#8B949E] hover:text-[#E6EDF3] disabled:opacity-30 rounded hover:bg-brand-navy"
                            title="Move Down"
                          >
                            <ChevronDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingGroupIndex(idx);
                              setEditingGroupText(grp);
                            }}
                            className="p-1 text-[#8B949E] hover:text-brand-teal rounded hover:bg-brand-navy"
                            title="Rename Category"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteGroup(grp)}
                            className="p-1 text-[#8B949E] hover:text-red-400 rounded hover:bg-brand-navy"
                            title="Remove Category"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="p-3 border-t border-border-subtle flex justify-end bg-brand-navy">
              <button
                type="button"
                onClick={() => {
                  setShowManageGroupsModal(false);
                  setEditingGroupIndex(null);
                }}
                className="px-4 py-1.5 bg-zinc-800 hover:bg-zinc-700 text-[#E6EDF3] text-xs font-medium rounded-md border border-zinc-700 transition-colors"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {showEditPriceListModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
          <div className="bg-brand-navy border border-border-subtle rounded-xl w-full max-w-lg shadow-2xl flex flex-col">
            <div className="flex justify-between items-center p-3 border-b border-border-subtle">
              <h2 className="text-xl font-semibold text-[#E6EDF3]">Edit NDIS Price List</h2>
              <button 
                onClick={() => {
                  setShowEditPriceListModal(false);
                  setEditingPriceList(null);
                  setPriceListForm({ name: '', isMaster: false, effectiveDate: '', createdDate: '' });
                }}
                className="text-[#8B949E] hover:text-[#E6EDF3] transition-colors p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            
            <form onSubmit={handleUpdatePriceList} className="flex flex-col flex-1 overflow-hidden">
              <div className="p-4 space-y-5">
                <div>
                  <label className="block text-xs font-medium text-[#8B949E] mb-1.5">Price List Name *</label>
                  <input
                    type="text"
                    required
                    value={priceListForm.name}
                    onChange={(e) => setPriceListForm(prev => ({ ...prev, name: e.target.value }))}
                    className="w-full bg-brand-bg text-[#E6EDF3] border border-border-subtle rounded-md px-3 py-1.5 text-xs focus:border-brand-primary focus:ring-1 focus:ring-brand-primary/20 outline-none transition-colors"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#8B949E] mb-1.5">Created Date</label>
                  <input
                    type="date"
                    value={priceListForm.createdDate}
                    onChange={(e) => setPriceListForm(prev => ({ ...prev, createdDate: e.target.value }))}
                    className="w-full bg-brand-bg text-[#E6EDF3] border border-border-subtle rounded-md px-3 py-1.5 text-xs focus:border-brand-primary focus:ring-1 focus:ring-brand-primary/20 outline-none transition-colors disabled:opacity-50"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#8B949E] mb-1.5">Effective Date</label>
                  <input
                    type="date"
                    value={priceListForm.effectiveDate}
                    onChange={(e) => setPriceListForm(prev => ({ ...prev, effectiveDate: e.target.value }))}
                    className="w-full bg-brand-bg text-[#E6EDF3] border border-border-subtle rounded-md px-3 py-1.5 text-xs focus:border-brand-primary focus:ring-1 focus:ring-brand-primary/20 outline-none transition-colors disabled:opacity-50"
                  />
                </div>
              </div>
              
              <div className="p-4 border-t border-border-subtle flex justify-end gap-3 bg-brand-navy">
                <button
                  type="button"
                  onClick={() => {
                    setShowEditPriceListModal(false);
                    setEditingPriceList(null);
                    setPriceListForm({ name: '', isMaster: false, effectiveDate: '', createdDate: '' });
                  }}
                  className="px-3 py-1.5 text-xs font-medium text-[#8B949E] hover:text-[#E6EDF3] transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading || !priceListForm.name.trim()}
                  className="px-3 py-1.5 bg-brand-teal hover:bg-brand-teal/90 text-white text-sm font-medium rounded-md transition-colors flex items-center min-w-[100px] justify-center disabled:opacity-50"
                >
                  {loading ? (
                    <div className="w-4 h-4 border-2 border-white/20 border-t-white rounded-full animate-spin" />
                  ) : (
                    'Save Changes'
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showPriceListModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
          <div className="bg-brand-navy border border-border-subtle rounded-xl w-full max-w-lg shadow-2xl flex flex-col">
            <div className="flex justify-between items-center p-3 border-b border-border-subtle">
              <h2 className="text-xl font-semibold text-[#E6EDF3]">Import NDIS Price List</h2>
              <button 
                onClick={() => setShowPriceListModal(false)}
                className="text-[#8B949E] hover:text-[#E6EDF3] transition-colors p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            
            <form onSubmit={handlePriceListUpload} className="flex flex-col flex-1 overflow-hidden">
              <div className="p-4 space-y-5">
                <div>
                  <label className="block text-xs font-medium text-[#8B949E] mb-1.5">Price List Name *</label>
                  <input
                    type="text"
                    required
                    value={priceListForm.name}
                    onChange={(e) => setPriceListForm(prev => ({ ...prev, name: e.target.value }))}
                    className="w-full bg-brand-bg text-[#E6EDF3] border border-border-subtle rounded-md px-3 py-1.5 text-xs focus:border-brand-primary focus:ring-1 focus:ring-brand-primary/20 outline-none transition-colors"
                    placeholder="e.g. 2026-27 NDIS Pricing"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#8B949E] mb-1.5">Upload XLSX File *</label>
                  <input
                    type="file"
                    accept=".xlsx, .xls, .csv"
                    required
                    onChange={(e) => setPriceListFile(e.target.files?.[0] || null)}
                    className="w-full text-xs text-[#8B949E] file:mr-4 file:py-2 file:px-4 file:rounded-md file:border-0 file:text-sm file:font-medium file:bg-zinc-800 file:text-zinc-200 hover:file:bg-zinc-700 transition-colors"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#8B949E] mb-1.5">
                    Effective Date (Optional) <span className="font-normal opacity-80 ml-1">(Format: dd/mm/yyyy)</span>
                  </label>
                  <input
                    type="date"
                    value={priceListForm.effectiveDate}
                    onChange={(e) => setPriceListForm(prev => ({ ...prev, effectiveDate: e.target.value }))}
                    className="w-full bg-brand-bg text-[#E6EDF3] border border-border-subtle rounded-md px-3 py-1.5 text-xs focus:border-brand-primary focus:ring-1 focus:ring-brand-primary/20 outline-none transition-colors disabled:opacity-50"
                  />
                  <p className="text-xs text-[#8B949E] mt-1">
                    If set in the future, this price list will automatically become Master at midnight on this date.
                  </p>
                </div>

                <div className="flex items-center space-x-2 pt-2">
                  <input
                    type="checkbox"
                    id="isMaster"
                    checked={priceListForm.isMaster}
                    onChange={(e) => setPriceListForm(prev => ({ ...prev, isMaster: e.target.checked }))}
                    className="w-4 h-4 text-brand-teal bg-brand-bg border-border-subtle rounded focus:ring-brand-teal focus:ring-offset-brand-navy"
                  />
                  <label htmlFor="isMaster" className="text-sm font-medium text-[#E6EDF3]">
                    Set as Master Price List immediately
                  </label>
                </div>
                <p className="text-xs text-[#8B949E]">
                  If checked, this will automatically update all existing NDIS items with the new rates from this file.
                </p>
              </div>
              
              <div className="p-4 border-t border-border-subtle flex justify-end gap-3 bg-brand-navy">
                <button
                  type="button"
                  onClick={() => setShowPriceListModal(false)}
                  className="px-3 py-1.5 text-xs font-medium text-[#8B949E] hover:text-[#E6EDF3] transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading || !priceListFile || !priceListForm.name.trim()}
                  className="px-3 py-1.5 bg-brand-teal hover:bg-brand-teal/90 text-white text-sm font-medium rounded-md transition-colors flex items-center min-w-[100px] justify-center disabled:opacity-50"
                >
                  {loading ? (
                    <div className="w-4 h-4 border-2 border-white/20 border-t-white rounded-full animate-spin" />
                  ) : (
                    'Import List'
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
