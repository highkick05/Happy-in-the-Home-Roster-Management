import { useDropzone } from 'react-dropzone';
import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { Download, X, Upload, Copy, ChevronUp, ChevronDown, CheckCircle, Search, Trash2, Eye, Edit2, FileText, Plus, RefreshCw, Mail, Send, AlertCircle } from 'lucide-react';
import CustomDatePicker from '../ui/CustomDatePicker';
import CustomTimePicker from '../ui/CustomTimePicker';
import RemittancePreviewModal from "./RemittancePreviewModal";
import { useLocalStorage } from '../../hooks/useLocalStorage';

function GenerateRemittanceForm({ token, onGenerated, onClose, editData }: { token: string | null, onGenerated: () => void, onClose: () => void, editData?: any }) {
  const { settings } = useAuth();
  const initialServices = React.useMemo(() => {
    if (editData && editData.services_json) {
      try {
        const parsed = typeof editData.services_json === 'string'
          ? JSON.parse(editData.services_json)
          : editData.services_json;
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed.map((s: any) => ({
            ...s,
            serviceId: s.serviceId || (s.isCustom ? `custom-${Date.now()}-${Math.random()}` : ''),
            qtyOverride: s.qtyOverride !== undefined ? String(s.qtyOverride) : (s.qty !== undefined ? String(s.qty) : '1'),
            rateOverride: s.rateOverride !== undefined ? String(s.rateOverride) : (s.rate !== undefined ? String(s.rate) : ''),
            customRate: s.customRate !== undefined ? String(s.customRate) : (s.rateOverride !== undefined ? String(s.rateOverride) : (s.rate !== undefined ? String(s.rate) : '0.00')),
            gstType: s.gstType || 'GST Free'
          }));
        }
      } catch (e) {}
    }
    return [{ serviceId: '', qtyOverride: '', rateOverride: '', gstType: 'GST Free' }];
  }, [editData]);

  const initialTopGstType = React.useMemo(() => {
    const types = initialServices.map((s: any) => s.gstType || 'GST Free');
    const first = types[0] || 'GST Free';
    return types.every((t: string) => t === first) ? first : 'Mixed';
  }, [initialServices]);

  const [formData, setFormData] = useState({
    clientId: editData
      ? editData.custom_business_name && !editData.client_id
        ? 'business'
        : String(editData.client_id || '')
      : '',
    customBusinessName: editData ? (editData.custom_business_name || '') : '',
    staffId: editData
      ? editData.staff_id
        ? String(editData.staff_id)
        : editData.custom_payee_name
          ? 'custom'
          : ''
      : '',
    customStaffName: editData ? (editData.custom_payee_name || '') : '',
    date: editData ? (editData.created_at ? editData.created_at.split(' ')[0] : new Date().toISOString().split('T')[0]) : new Date().toISOString().split('T')[0],
    startTime: '09:00',
    endTime: '10:00',
    gstType: initialTopGstType,
    invoiceReference: editData ? (editData.invoice_reference || '') : '',
    transactionReference: editData ? (editData.transaction_reference || '') : ''
  });
  
  const [selectedServices, setSelectedServices] = useState<{ 
    serviceId: string; 
    qtyOverride: string; 
    rateOverride: string;
    isCustom?: boolean;
    customName?: string;
    customUnit?: string;
    customRate?: string;
    gstType?: string;
  }[]>(initialServices);
  
  const [options, setOptions] = useState<{
    clients: any[];
    staff: any[];
    services: any[];
    savedBusinesses?: string[];
    savedCustomStaff?: string[];
  }>({ clients: [], staff: [], services: [], savedBusinesses: [], savedCustomStaff: [] });
  const [attachments, setAttachments] = useState<File[]>([]);
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const selectedClient = React.useMemo(() => {
    return options.clients.find(c => String(c.id) === formData.clientId);
  }, [formData.clientId, options.clients]);

  const clientPersonalisedServices = React.useMemo(() => {
    if (!selectedClient || !selectedClient.service_ids || selectedClient.service_ids.length === 0) {
      return options.services;
    }
    const selectedServiceIds = selectedServices.map(s => Number(s.serviceId)).filter(id => !isNaN(id));
    return options.services.filter(s => selectedClient.service_ids.includes(s.id) || selectedServiceIds.includes(s.id));
  }, [selectedClient, options.services, selectedServices]);

  useEffect(() => {
    fetchOptions();
  }, []);

  const fetchOptions = async () => {
    try {
      const res = await fetch('/api/invoices/form-data', {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) setOptions(await res.json());
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const defaultNewItemGst = () => {
    if (formData.gstType === '10%' || formData.gstType === '10% Incl') {
      return formData.gstType;
    }
    return 'GST Free';
  };

  const handleTopGstChange = (newGst: string) => {
    setFormData(prev => ({ ...prev, gstType: newGst }));
    if (newGst === 'GST Free' || newGst === '10%' || newGst === '10% Incl') {
      setSelectedServices(prev => prev.map(s => ({ ...s, gstType: newGst })));
    }
  };

  const addService = () => {
    setSelectedServices([
      ...selectedServices,
      { serviceId: '', qtyOverride: '', rateOverride: '', gstType: defaultNewItemGst() }
    ]);
  };

  const addCustomService = () => {
    const customId = `custom-${Date.now()}`;
    setSelectedServices([
      ...selectedServices,
      {
        serviceId: customId,
        qtyOverride: '1',
        rateOverride: '0.00',
        isCustom: true,
        customName: '',
        customUnit: 'Hour',
        customRate: '0.00',
        gstType: defaultNewItemGst()
      }
    ]);
  };

  const getServiceDetails = (serviceId: string) => {
    if (serviceId === 'orientation') {
      return { rate: 0, unit: 'Hour', name: 'Orientation' };
    }
    if (serviceId && String(serviceId).startsWith('custom-')) {
      const match = selectedServices.find(s => s.serviceId === serviceId);
      if (match) {
        return {
          rate: Number(match.customRate || 0),
          unit: match.customUnit || 'Hour',
          name: match.customName || 'Custom Service'
        };
      }
    }
    const service = options.services.find(x => String(x.id) === serviceId);
    if (!service) return { rate: 0, unit: 'Hour', name: '' };
    
    // 1. Check custom rate for this client first
    if (selectedClient && selectedClient.custom_rates && selectedClient.custom_rates[service.id] !== undefined) {
      return {
        rate: Number(selectedClient.custom_rates[service.id]),
        unit: service.unit,
        name: service.name
      };
    }

    let baseRate = Number(service.rate || 0);
    let dayOfWeek = -1;
    if (formData.date) {
      dayOfWeek = new Date(formData.date).getDay();
    }

    // 2. Resolve Weekend / Weekday rates from rates_json
    if (service.rates_json) {
      try {
        const rates = JSON.parse(service.rates_json || '{}');
        if (dayOfWeek === 0 && rates['Sunday']) {
          baseRate = Number(rates['Sunday']);
        } else if (dayOfWeek === 6 && rates['Saturday']) {
          baseRate = Number(rates['Saturday']);
        } else if (rates['Weekday']) {
          baseRate = Number(rates['Weekday']);
        } else if (rates['Hourly Rate']) {
          baseRate = Number(rates['Hourly Rate']);
        } else if (rates['Standard']) {
          baseRate = Number(rates['Standard']);
        }
      } catch (e) {
        // Fall back to baseRate
      }
    } else if (service.type === 'HOME_CARE' && service.rate) {
      try {
        const rates = JSON.parse(service.rate || '{}');
        if (dayOfWeek === 0 && rates['Sunday']) {
          baseRate = Number(rates['Sunday']);
        } else if (dayOfWeek === 6 && rates['Saturday']) {
          baseRate = Number(rates['Saturday']);
        } else {
          baseRate = Number(rates['Weekday'] || rates['Hourly Rate'] || rates['Standard'] || 0);
        }
      } catch (e) {
         // keep baseRate if parsing fails
      }
    }
    
    return {
      rate: baseRate,
      unit: service.unit,
      name: service.name
    };
  };

  const shiftHours = React.useMemo(() => {
    if (!formData.startTime || !formData.endTime) return 0;
    const start = new Date(`2000-01-01T${formData.startTime}`);
    const end = new Date(`2000-01-01T${formData.endTime}`);
    if (end < start) end.setDate(end.getDate() + 1);
    const diff = end.getTime() - start.getTime();
    return Math.max(0, diff / (1000 * 60 * 60));
  }, [formData.startTime, formData.endTime]);

  const syncTopGstFromServices = (servicesList: typeof selectedServices) => {
    const types = servicesList.map(s => s.gstType || 'GST Free');
    const first = types[0] || 'GST Free';
    if (types.every(t => t === first)) {
      setFormData(prev => ({ ...prev, gstType: first }));
    } else {
      setFormData(prev => ({ ...prev, gstType: 'Mixed' }));
    }
  };

  const removeService = (index: number) => {
    if (selectedServices.length === 1) return;
    const fresh = selectedServices.filter((_, i) => i !== index);
    setSelectedServices(fresh);
    syncTopGstFromServices(fresh);
  };

  const updateService = (index: number, field: string, value: string) => {
    const fresh = [...selectedServices];
    (fresh[index] as any)[field] = value;
    setSelectedServices(fresh);

    if (field === 'gstType') {
      syncTopGstFromServices(fresh);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    const validServices = selectedServices.filter(s => s.serviceId).map(s => ({
      ...s,
      gstType: s.gstType || defaultNewItemGst()
    }));
    if (validServices.length === 0) {
      alert("Please select or create at least one service item.");
      return;
    }

    const invalidCustom = validServices.find(s => s.isCustom && !s.customName?.trim());
    if (invalidCustom) {
      alert("Please specify a service name for each custom service item.");
      return;
    }

    if (formData.clientId === 'business' && !formData.customBusinessName.trim()) {
      alert("Please enter a business name.");
      return;
    }

    if (formData.staffId === 'custom' && !formData.customStaffName.trim()) {
      alert("Please enter a custom staff member name.");
      return;
    }

    setSubmitting(true);
    
    try {
      
      const submitData = new FormData();
      Object.entries(formData).forEach(([key, val]) => {
        submitData.append(key, val);
      });
      if (editData?.id) {
        submitData.append('remittanceId', String(editData.id));
        if (editData.remittance_number) {
          submitData.append('remittanceNumber', String(editData.remittance_number));
        }
      }
      const enrichedValidServices = validServices.map(s => {
        const details = getServiceDetails(s.serviceId);
        const resolvedName = s.customName || details.name || (s.serviceId === 'orientation' ? 'Orientation' : 'Service Item');
        return {
          ...s,
          name: resolvedName,
          serviceName: resolvedName,
          gstType: s.gstType || defaultNewItemGst()
        };
      });
      submitData.append('services', JSON.stringify(enrichedValidServices));
      attachments.forEach(file => {
        submitData.append('attachments', file);
      });

      const res = await fetch('/api/remittances/manual?folderPath=Invoices/Attachments', {
        method: 'POST',
        headers: { 
          Authorization: `Bearer ${token}` 
        },
        body: submitData
      });
  
      
      const data = await res.json();
      if (res.ok) {
        onGenerated();
        onClose();
      } else {
        alert(data.error || 'Failed to generate');
      }
    } catch (e) {
      console.error(e);
      alert('Network error');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <div className="text-center py-12 text-zinc-500">Loading form options...</div>;

  return (
    <form onSubmit={handleSubmit} className="p-5 space-y-3">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-zinc-400 uppercase tracking-wider">Client / Business</label>
          <select
            required
            className="w-full bg-[#121214] border border-white/[0.08] rounded-md py-2 px-3 text-white focus:ring-1 focus:ring-brand-teal outline-none"
            value={
              formData.clientId === 'business' &&
              formData.customBusinessName &&
              (options.savedBusinesses || []).includes(formData.customBusinessName)
                ? `saved-biz:${formData.customBusinessName}`
                : formData.clientId
            }
            onChange={e => {
              const nextVal = e.target.value;
              if (nextVal.startsWith('saved-biz:')) {
                const chosenBiz = nextVal.slice('saved-biz:'.length);
                setFormData({
                  ...formData,
                  clientId: 'business',
                  customBusinessName: chosenBiz
                });
              } else {
                setFormData({
                  ...formData,
                  clientId: nextVal,
                  customBusinessName: nextVal === 'business' ? '' : ''
                });
              }
              setSelectedServices([{ serviceId: '', qtyOverride: '', rateOverride: '', gstType: defaultNewItemGst() }]);
            }}
          >
            <option value="">Select Client or Business</option>
            <option value="business">-- Custom Business / Organization --</option>
            {(options.savedBusinesses || []).length > 0 && (
              <optgroup label="Saved Businesses / Organizations">
                {(options.savedBusinesses || []).map(biz => (
                  <option key={`saved-biz-${biz}`} value={`saved-biz:${biz}`}>
                    {biz} (Business)
                  </option>
                ))}
              </optgroup>
            )}
            <optgroup label="Clients">
              {options.clients.map(c => (
                <option key={c.id} value={c.id}>{c.first_name} {c.last_name}</option>
              ))}
            </optgroup>
          </select>
          {formData.clientId === 'business' && (
            <div className="space-y-1.5 mt-1.5">
              <input
                type="text"
                required
                list="saved-remittance-businesses-list"
                placeholder="Enter Business Name (e.g. Trilogy Care / Allied Health Pty Ltd)"
                className="w-full bg-[#121214] border border-white/[0.08] rounded-md py-1.5 px-3 text-white text-xs focus:ring-1 focus:ring-brand-teal outline-none"
                value={formData.customBusinessName}
                onChange={e => setFormData({ ...formData, customBusinessName: e.target.value })}
              />
              <datalist id="saved-remittance-businesses-list">
                {(options.savedBusinesses || []).map(biz => (
                  <option key={biz} value={biz} />
                ))}
              </datalist>
              {(options.savedBusinesses || []).length > 0 && (
                <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                  <span className="text-[10px] text-zinc-500 uppercase tracking-wider font-medium">Saved:</span>
                  {(options.savedBusinesses || []).map(biz => (
                    <button
                      key={biz}
                      type="button"
                      onClick={() => setFormData({ ...formData, clientId: 'business', customBusinessName: biz })}
                      className={`px-2 py-0.5 rounded text-[11px] border transition-colors cursor-pointer ${
                        formData.customBusinessName === biz
                          ? 'bg-brand-teal/20 text-brand-teal border-brand-teal/40 font-medium'
                          : 'bg-white/[0.04] text-zinc-300 border-white/[0.08] hover:border-brand-teal/30 hover:text-white'
                      }`}
                    >
                      {biz}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
        
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-zinc-400 uppercase tracking-wider">
            {formData.clientId === 'business' ? 'Staff Member (Optional)' : 'Staff Member'}
          </label>
          <select
            required={formData.clientId !== 'business'}
            className="w-full bg-[#121214] border border-white/[0.08] rounded-md py-2 px-3 text-white focus:ring-1 focus:ring-brand-teal outline-none"
            value={
              formData.staffId === 'custom' &&
              formData.customStaffName &&
              (options.savedCustomStaff || []).includes(formData.customStaffName)
                ? `saved-staff:${formData.customStaffName}`
                : formData.staffId
            }
            onChange={e => {
              const nextVal = e.target.value;
              if (nextVal.startsWith('saved-staff:')) {
                const chosenStaff = nextVal.slice('saved-staff:'.length);
                setFormData({
                  ...formData,
                  staffId: 'custom',
                  customStaffName: chosenStaff
                });
              } else {
                setFormData({
                  ...formData,
                  staffId: nextVal,
                  customStaffName: nextVal === 'custom' ? '' : ''
                });
              }
            }}
          >
            <option value="">
              {formData.clientId === 'business' ? 'No Staff Member (Business Only)' : 'Select Staff'}
            </option>
            <option value="custom">-- Custom Staff Member Name --</option>
            {(options.savedCustomStaff || []).length > 0 && (
              <optgroup label="Saved Custom Staff">
                {(options.savedCustomStaff || []).map(staffName => (
                  <option key={`saved-staff-${staffName}`} value={`saved-staff:${staffName}`}>
                    {staffName} (Custom)
                  </option>
                ))}
              </optgroup>
            )}
            <optgroup label="Staff Directory">
              {options.staff.map(s => (
                <option key={s.id} value={s.id}>{s.first_name} {s.last_name}</option>
              ))}
            </optgroup>
          </select>
          {formData.staffId === 'custom' && (
            <div className="space-y-1.5 mt-1.5">
              <input
                type="text"
                required
                list="saved-remittance-staff-list"
                placeholder="Enter Custom Staff Name (e.g. John Doe)"
                className="w-full bg-[#121214] border border-white/[0.08] rounded-md py-1.5 px-3 text-white text-xs focus:ring-1 focus:ring-brand-teal outline-none"
                value={formData.customStaffName}
                onChange={e => setFormData({ ...formData, customStaffName: e.target.value })}
              />
              <datalist id="saved-remittance-staff-list">
                {(options.savedCustomStaff || []).map(staffName => (
                  <option key={staffName} value={staffName} />
                ))}
              </datalist>
              {(options.savedCustomStaff || []).length > 0 && (
                <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                  <span className="text-[10px] text-zinc-500 uppercase tracking-wider font-medium">Saved:</span>
                  {(options.savedCustomStaff || []).map(staffName => (
                    <button
                      key={staffName}
                      type="button"
                      onClick={() => setFormData({ ...formData, staffId: 'custom', customStaffName: staffName })}
                      className={`px-2 py-0.5 rounded text-[11px] border transition-colors cursor-pointer ${
                        formData.customStaffName === staffName
                          ? 'bg-brand-teal/20 text-brand-teal border-brand-teal/40 font-medium'
                          : 'bg-white/[0.04] text-zinc-300 border-white/[0.08] hover:border-brand-teal/30 hover:text-white'
                      }`}
                    >
                      {staffName}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-zinc-400 uppercase tracking-wider">Date</label>
          <CustomDatePicker
            position="bottom"
            required
            className="w-full bg-[#121214] border border-white/[0.08] rounded-md py-2 px-3 text-white focus:ring-1 focus:ring-brand-teal outline-none font-mono text-sm"
            value={formData.date}
            onChange={e => setFormData({ ...formData, date: e.target.value })}
          />
        </div>
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-zinc-400 uppercase tracking-wider">Start Time (Optional)</label>
          <CustomTimePicker
            className="w-full bg-[#121214] border border-white/[0.08] rounded-md py-2 px-3 text-white focus:ring-1 focus:ring-brand-teal outline-none font-mono text-sm"
            value={formData.startTime}
            onChange={e => setFormData({ ...formData, startTime: e.target.value })}
          />
        </div>
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-zinc-400 uppercase tracking-wider">End Time (Optional)</label>
          <CustomTimePicker
            className="w-full bg-[#121214] border border-white/[0.08] rounded-md py-2 px-3 text-white focus:ring-1 focus:ring-brand-teal outline-none font-mono text-sm"
            value={formData.endTime}
            onChange={e => setFormData({ ...formData, endTime: e.target.value })}
          />
        </div>
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-zinc-400 uppercase tracking-wider">GST Configuration</label>
          <select
            className="w-full bg-[#121214] border border-white/[0.08] rounded-md py-2 px-3 text-white focus:ring-1 focus:ring-brand-teal outline-none font-mono text-sm"
            value={formData.gstType}
            onChange={e => handleTopGstChange(e.target.value)}
          >
            <option value="GST Free">GST Free</option>
            <option value="10% Incl">10% GST (Incl.)</option>
            <option value="10%">+10% GST (Excl.)</option>
            {formData.gstType === 'Mixed' && (
              <option value="Mixed">Mixed (Per-Item GST)</option>
            )}
          </select>
        </div>
        
        <div className="space-y-1.5 col-span-1 sm:col-span-2">
          <label className="text-xs font-semibold text-zinc-400 uppercase tracking-wider">Invoice Number (Optional)</label>
          <input
            type="text"
            className="w-full bg-[#121214] border border-white/[0.08] rounded-md py-2 px-3 text-white focus:ring-1 focus:ring-brand-teal outline-none font-mono text-sm"
            value={formData.invoiceReference}
            onChange={e => setFormData({ ...formData, invoiceReference: e.target.value })}
            placeholder="e.g. INV-2026"
          />
        </div>
        
        <div className="space-y-1.5 col-span-1 sm:col-span-2">
          <label className="text-xs font-semibold text-zinc-400 uppercase tracking-wider">Transaction Reference (Optional)</label>
          <input
            type="text"
            className="w-full bg-[#121214] border border-white/[0.08] rounded-md py-2 px-3 text-white focus:ring-1 focus:ring-brand-teal outline-none font-mono text-sm"
            value={formData.transactionReference}
            onChange={e => setFormData({ ...formData, transactionReference: e.target.value })}
            placeholder="e.g. Receipt No. or EFT Ref"
          />
        </div>
      </div>

      <div className="space-y-2">
        <div className="flex justify-between items-center flex-row">
          <div className="flex items-center space-x-2">
            <label className="text-xs font-semibold text-zinc-400 uppercase tracking-wider">Services / Items</label>
            {formData.clientId && options.clients.find(c => c.id === Number(formData.clientId))?.service_ids?.length === 0 && (
              <span className="text-[10px] text-amber-500/80 bg-amber-500/10 px-1.5 py-0.5 rounded border border-amber-500/20">All services shown (no personalised ones set)</span>
            )}
          </div>
          <div className="flex space-x-2">
            <button 
              type="button" 
              onClick={addService}
              className="text-[10px] text-brand-teal hover:text-brand-teal font-bold uppercase tracking-widest flex items-center bg-brand-teal/5 hover:bg-brand-teal/10 px-2 py-1 rounded border border-brand-teal/10 transition-all"
            >
              <span className="text-base mr-1">+</span> Add Service item
            </button>
            <button 
              type="button" 
              onClick={addCustomService}
              className="text-[10px] text-brand-teal hover:text-brand-teal font-bold uppercase tracking-widest flex items-center bg-brand-teal/5 hover:bg-brand-teal/10 px-2 py-1 rounded border border-brand-teal/10 transition-all"
            >
              <span className="text-base mr-1">+</span> Create Service item
            </button>
          </div>
        </div>
        
        <div className="space-y-2 pb-2">
          {selectedServices.map((row, idx) => {
            let { rate, unit, name } = getServiceDetails(row.serviceId);
            if (row.rateOverride !== undefined && row.rateOverride !== null && row.rateOverride !== '') {
               rate = Number(row.rateOverride);
            }
            
            const isProviderTravel = name?.toLowerCase().includes('provider travel') || false;
            const isABT = name?.toLowerCase().includes('activity based transport') || false;
            const isTravelOrTransport = isProviderTravel || isABT;
            
            let effectiveQty = 0;
            if (row.qtyOverride !== undefined && row.qtyOverride !== '') {
              effectiveQty = Number(row.qtyOverride);
            } else {
              effectiveQty = isTravelOrTransport ? 0 : (unit === 'Hour' ? shiftHours : 1);
            }
            const rawLineAmount = Math.round(effectiveQty * rate * 100) / 100;
            const itemGstType = row.gstType || defaultNewItemGst();
            const itemGst =
              itemGstType === '10% Incl'
                ? Math.round((rawLineAmount / 11) * 100) / 100
                : itemGstType === '10%'
                  ? Math.round(rawLineAmount * 0.1 * 100) / 100
                  : 0;
            const subtotal =
              itemGstType === '10% Incl'
                ? Math.round((rawLineAmount - itemGst) * 100) / 100
                : rawLineAmount;

            const isCustom = row.isCustom;
            return (
              <div key={idx} className="relative w-full bg-black/40 border border-white/[0.08] rounded-md px-3 py-1.5 text-xs text-white outline-none focus:border-brand-blue transition-colors placeholder-zinc-600">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[10px] font-bold text-brand-teal uppercase tracking-widest">
                    {isCustom ? "🔧 Custom (One-Off) Service item" : "📋 Catalog Service selection"}
                  </span>
                  <button 
                    type="button"
                    onClick={() => removeService(idx)}
                    className="p-1 px-2.5 rounded bg-red-950/20 hover:bg-red-900/40 text-red-400 border border-red-500/10 hover:border-red-500/30 text-[11px] font-medium transition-colors"
                    title="Remove Item"
                  >
                    Remove
                  </button>
                </div>

                {isCustom ? (
                  <div className="space-y-3">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <span className="text-[11px] text-zinc-500 font-medium">Service Name</span>
                        <input
                          type="text"
                          required
                          placeholder="e.g. Occupational Therapy sessions"
                          value={row.customName || ''}
                          onChange={e => updateService(idx, 'customName', e.target.value)}
                          className="w-full bg-[#09090b] border border-white/[0.08] rounded py-1 px-2 text-white text-xs focus:ring-1 focus:ring-brand-teal outline-none"
                        />
                      </div>
                      <div className="grid grid-cols-4 gap-2">
                        <div className="space-y-1">
                          <span className="text-[11px] text-zinc-500 font-medium font-sans">Unit</span>
                          <select
                            required
                            value={row.customUnit || 'Hour'}
                            onChange={e => {
                              updateService(idx, 'customUnit', e.target.value);
                            }}
                            className="w-full bg-[#09090b] border border-white/[0.08] rounded py-1 px-2 text-white text-xs focus:ring-1 focus:ring-brand-teal outline-none"
                          >
                            <option value="Hour">Hour</option>
                            <option value="Kilometre">Kilometre</option>
                            <option value="Standard">Standard</option>
                            <option value="Each">Each</option>
                          </select>
                        </div>
                        <div className="space-y-1">
                          <span className="text-[11px] text-zinc-500 font-medium">Rate $</span>
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            required
                            placeholder="0.00"
                            value={row.customRate || ''}
                            onChange={e => {
                              updateService(idx, 'customRate', e.target.value);
                              updateService(idx, 'rateOverride', e.target.value);
                            }}
                            className="w-full bg-[#09090b] border border-white/[0.08] rounded py-1 px-2 text-white text-xs focus:ring-1 focus:ring-brand-teal outline-none font-mono"
                          />
                        </div>
                        <div className="space-y-1">
                          <span className="text-[11px] text-zinc-500 font-medium">Qty</span>
                          <input
                            type="number"
                            min="0.01"
                            step="0.01"
                            required
                            placeholder="1"
                            value={row.qtyOverride || ''}
                            onChange={e => updateService(idx, 'qtyOverride', e.target.value)}
                            className="w-full bg-[#09090b] border border-white/[0.08] rounded py-1 px-2 text-white text-xs focus:ring-1 focus:ring-brand-teal outline-none font-mono"
                          />
                        </div>
                        <div className="space-y-1">
                          <span className="text-[11px] text-zinc-500 font-medium">GST</span>
                          <select
                            value={itemGstType}
                            onChange={e => updateService(idx, 'gstType', e.target.value)}
                            className="w-full bg-[#09090b] border border-white/[0.08] rounded py-1 px-1.5 text-white text-xs focus:ring-1 focus:ring-brand-teal outline-none font-sans"
                          >
                            <option value="GST Free">GST Free</option>
                            <option value="10% Incl">10% GST (Incl.)</option>
                            <option value="10%">+10% GST (Excl.)</option>
                          </select>
                        </div>
                      </div>
                    </div>
                    
                    <div className="flex justify-end pt-1">
                      <div className="text-right flex items-center bg-brand-teal/5 px-2 py-1 rounded border border-brand-teal/20 text-xs text-zinc-300 gap-2">
                        <span className="text-zinc-500 text-[10px] font-medium mr-1">SUBTOTAL</span>
                        <span className="text-brand-teal font-bold font-mono">
                          ${subtotal.toFixed(2)}
                        </span>
                        {itemGstType === '10%' && (
                          <span className="text-[10px] font-semibold text-amber-400 bg-amber-500/10 px-1.5 py-0.5 rounded border border-amber-500/20 font-mono">
                            + ${itemGst.toFixed(2)} GST
                          </span>
                        )}
                        {itemGstType === '10% Incl' && (
                          <span className="text-[10px] font-semibold text-amber-400 bg-amber-500/10 px-1.5 py-0.5 rounded border border-amber-500/20 font-mono">
                            + ${itemGst.toFixed(2)} GST (Incl. ${rawLineAmount.toFixed(2)})
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div>
                    <div className="flex items-center space-x-2 mb-1.5">
                      <div className="flex-1 min-w-0">
                        <select
                          required
                          className="w-full bg-[#09090b] border border-white/[0.08] rounded py-1 px-2 text-white text-xs focus:ring-1 focus:ring-brand-teal outline-none truncate"
                          value={row.serviceId}
                          onChange={e => updateService(idx, 'serviceId', e.target.value)}
                        >
                          <option value="">Select Service</option>
                          <option value="orientation">-- Orientation --</option>
                          {clientPersonalisedServices.map(s => (
                            <option key={s.id} value={s.id}>{s.name} ({s.code || 'No Code'})</option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {row.serviceId && (
                      <div className="flex md:items-center justify-between text-[11px] bg-[#09090b]/50 p-1.5 rounded border border-white/[0.08]/50 mt-1 flex-wrap gap-2">
                        <div className="flex items-center space-x-4 flex-wrap gap-y-1">
                          <div>
                            <span className="text-zinc-500 font-medium mr-1.5">Unit</span>
                            <span className="text-zinc-300">{unit}</span>
                          </div>
                          <div className="flex items-center">
                            <span className="text-zinc-500 font-medium mr-1.5">Rate $</span>
                            <input 
                              type="number"
                              min="0"
                              step="0.01"
                              value={row.rateOverride || ''}
                              onChange={(e) => updateService(idx, 'rateOverride', e.target.value)}
                              placeholder={rate.toFixed(2)}
                              disabled={row.serviceId === 'orientation'}
                              className="w-20 bg-[#09090b] border border-white/[0.12] rounded px-1 py-0.5 text-zinc-300 focus:border-brand-teal outline-none"
                            />
                          </div>
                          <div className="flex items-center">
                            <span className="text-zinc-500 font-medium mr-1.5">Qty</span>
                            {unit === 'Hour' && !isTravelOrTransport ? (
                              <span className="text-zinc-300">{effectiveQty.toFixed(2)}</span>
                            ) : (
                              <input 
                                type="number"
                                min="0"
                                step="0.01"
                                value={row.qtyOverride}
                                onChange={(e) => updateService(idx, 'qtyOverride', e.target.value)}
                                placeholder={String(effectiveQty)}
                                className="w-14 bg-[#09090b] border border-white/[0.12] rounded px-1.5 py-0.5 text-zinc-300 focus:border-brand-teal outline-none"
                              />
                            )}
                          </div>
                          <div className="flex items-center">
                            <span className="text-zinc-500 font-medium mr-1.5">GST</span>
                            <select
                              value={itemGstType}
                              onChange={e => updateService(idx, 'gstType', e.target.value)}
                              className="bg-[#09090b] border border-white/[0.12] rounded px-1.5 py-0.5 text-zinc-300 focus:border-brand-teal outline-none font-sans text-[11px]"
                            >
                              <option value="GST Free">GST Free</option>
                              <option value="10% Incl">10% GST (Incl.)</option>
                              <option value="10%">+10% GST (Excl.)</option>
                            </select>
                          </div>
                        </div>
                        
                        <div className="text-right flex items-center bg-indigo-500/10 px-2 py-0.5 rounded border border-brand-teal/20 gap-2">
                          <span className="text-zinc-400 font-medium">SUBTOTAL</span>
                          <span className="text-brand-teal font-bold">${subtotal.toFixed(2)}</span>
                          {itemGstType === '10%' && (
                            <span className="text-[10px] font-semibold text-amber-400 bg-amber-500/10 px-1 py-0.2 rounded border border-amber-500/20 font-mono">
                              + ${itemGst.toFixed(2)} GST
                            </span>
                          )}
                          {itemGstType === '10% Incl' && (
                            <span className="text-[10px] font-semibold text-amber-400 bg-amber-500/10 px-1 py-0.2 rounded border border-amber-500/20 font-mono">
                              + ${itemGst.toFixed(2)} GST (Incl. ${rawLineAmount.toFixed(2)})
                            </span>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div className="pt-4 border-t border-white/[0.08] flex flex-col md:flex-row md:items-end justify-between gap-4 mt-4">
        {(() => {
          let computedSubtotal = 0;
          let computedGst = 0;

          selectedServices.forEach(s => {
            let { rate, unit, name } = getServiceDetails(s.serviceId);
            if (s.rateOverride !== undefined && s.rateOverride !== null && s.rateOverride !== '') {
              rate = Number(s.rateOverride);
            }
            const isProviderTravel = name?.toLowerCase().includes('provider travel') || false;
            const isABT = name?.toLowerCase().includes('activity based transport') || false;
            const isTravelOrTransport = isProviderTravel || isABT;
            let effectiveQty = 0;
            if (s.qtyOverride !== undefined && s.qtyOverride !== '') {
              effectiveQty = Number(s.qtyOverride);
            } else {
              effectiveQty = isTravelOrTransport ? 0 : (unit === 'Hour' ? shiftHours : 1);
            }
            const rawAmt = Math.round(effectiveQty * rate * 100) / 100;
            const itemGstSetting = s.gstType || defaultNewItemGst();

            if (itemGstSetting === '10% Incl') {
              const itemGstVal = Math.round((rawAmt / 11) * 100) / 100;
              const itemNetVal = Math.round((rawAmt - itemGstVal) * 100) / 100;
              computedSubtotal += itemNetVal;
              computedGst += itemGstVal;
            } else if (itemGstSetting === '10%' || itemGstSetting === 'GST 10%') {
              const itemGstVal = Math.round(rawAmt * 0.1 * 100) / 100;
              computedSubtotal += rawAmt;
              computedGst += itemGstVal;
            } else {
              computedSubtotal += rawAmt;
            }
          });

          computedSubtotal = Math.round(computedSubtotal * 100) / 100;
          computedGst = Math.round(computedGst * 100) / 100;
          const computedTotal = Math.round((computedSubtotal + computedGst) * 100) / 100;

          return (
            <div className="flex flex-col text-white text-sm font-medium shrink-0">
              <div className="flex items-center justify-between text-xs text-zinc-400 mb-1 w-48">
                <span>Subtotal:</span>
                <span className="font-mono">${computedSubtotal.toFixed(2)}</span>
              </div>
              <div className="flex items-center justify-between text-xs text-zinc-400 mb-1 w-48">
                <span>GST:</span>
                <span className={`font-mono ${computedGst > 0 ? 'text-amber-400 font-semibold' : ''}`}>
                  ${computedGst.toFixed(2)}
                </span>
              </div>
              <div className="flex items-center justify-between w-48 pt-1 border-t border-white/[0.08]">
                <span>Total:</span>
                <span className="text-brand-teal font-mono font-bold">${computedTotal.toFixed(2)}</span>
              </div>
            </div>
          );
        })()}

        <div className="pt-2 flex-1 min-w-0 w-full max-w-full md:max-w-md">
          <label className="text-xs font-semibold text-zinc-400 uppercase tracking-wider block mb-1.5">Additional Evidence (Attachments)</label>
          <div 
            className="border-2 border-dashed border-white/10 rounded-md p-4 text-center hover:bg-white/[0.02] transition-colors cursor-pointer"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
                setAttachments(prev => [...prev, ...Array.from(e.dataTransfer.files!)]);
              }
            }}
            onClick={() => fileInputRef.current?.click()}
          >
            <input 
              type="file" 
              multiple 
              className="hidden" 
              ref={fileInputRef}
              onChange={(e) => {
                if (e.target.files && e.target.files.length > 0) {
                  setAttachments(prev => [...prev, ...Array.from(e.target.files!)]);
                }
              }}
            />
            <p className="text-xs text-zinc-500">Drag & drop files here, or click to select files</p>
            {attachments.length > 0 && (
              <div className="mt-2 text-left flex flex-col gap-1">
                {attachments.map((f, i) => (
                  <div key={i} className="flex justify-between items-center bg-white/5 px-2 py-1 rounded text-xs overflow-hidden w-full">
                    <span className="text-zinc-300 truncate min-w-0 flex-1 mr-2">{f.name}</span>
                    <button 
                      type="button" 
                      className="text-red-400 hover:text-red-300 ml-2"
                      onClick={(e) => {
                        e.stopPropagation();
                        setAttachments(prev => prev.filter((_, idx) => idx !== i));
                      }}
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="flex space-x-2 shrink-0 w-full md:w-auto justify-end mt-2 md:mt-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-zinc-400 hover:text-white transition-colors"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="px-4 py-2 bg-brand-blue hover:bg-brand-teal disabled:opacity-50 text-white text-sm font-bold rounded-md transition-all shadow-lg flex items-center"
          >
            {submitting ? (
              <>
                <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
                Generating...
              </>
            ) : (
              <>
                <FileText className="w-4 h-4 mr-2" />
                Generate Remittance
              </>
            )}
          </button>
        </div>
      </div>
    </form>
  );
}
function HistoricalDropzone({ uploadFile, setUploadFile }: { uploadFile: File | null, setUploadFile: (f: File | null) => void }) {
  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    accept: { 'application/pdf': ['.pdf'] },
    maxFiles: 1,
    onDrop: acceptedFiles => {
      if (acceptedFiles.length > 0) {
        setUploadFile(acceptedFiles[0]);
      }
    }
  });

  return (
    <div 
      {...getRootProps()}
      className={`w-full bg-black/40 border-2 border-dashed ${isDragActive ? 'border-brand-teal bg-brand-teal/10' : 'border-white/[0.08] hover:border-white/20'} rounded-lg p-12 flex flex-col items-center justify-center transition-colors cursor-pointer`}
    >
      <input {...getInputProps()} required={!uploadFile} />
      <div className="flex flex-col items-center space-y-3 pointer-events-none">
        {uploadFile ? (
          <span className="text-[14px] text-brand-teal font-medium text-center">{uploadFile.name}</span>
        ) : (
          <span className="text-[14px] text-zinc-400 font-medium text-center">Drag & drop PDF here, or click to select</span>
        )}
      </div>
    </div>
  );
}

export default function RemittancesView() {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useLocalStorage<number>('remittances_page_size', 100);
  const [sortField, setSortField] = useState<string>('date');
  const [sortDir, setSortDir] = useState<'asc'|'desc'>('desc');
  const [copiedText, setCopiedText] = useState<string | null>(null);

  useEffect(() => {
    if (![100, 250, 500, 1000].includes(pageSize)) {
      setPageSize(100);
    }
  }, [pageSize, setPageSize]);

  const handleCopy = (text: string) => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    setCopiedText(text);
    setTimeout(() => setCopiedText(null), 2000);
  };

  const { token } = useAuth();
  const [remittances, setRemittances] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [showGenerateModal, setShowGenerateModal] = useState(false);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [editingRemittance, setEditingRemittance] = useState<any | null>(null);
  const [previewRemittance, setPreviewRemittance] = useState<{id: number, number: string} | null>(null);
  const [emailModalRemittance, setEmailModalRemittance] = useState<any | null>(null);
  const [emailRecipient, setEmailRecipient] = useState('');
  const [sendingEmail, setSendingEmail] = useState(false);
  const [emailFeedback, setEmailFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const openEmailModal = (rem: any) => {
    setEmailModalRemittance(rem);
    setEmailRecipient(rem.payee_email || rem.supplier_email || '');
  };

  const handleSendRemittanceEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!emailModalRemittance || !emailRecipient.trim()) return;
    setSendingEmail(true);
    setEmailFeedback(null);
    try {
      const res = await fetch(`/api/remittances/${emailModalRemittance.id}/email`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ email: emailRecipient.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to send remittance email.');
      setEmailFeedback({
        type: 'success',
        text: `Remittance ${emailModalRemittance.remittance_number} emailed to ${data.sentTo || emailRecipient.trim()}.`,
      });
      setEmailModalRemittance(null);
      fetchRemittances();
    } catch (err: any) {
      setEmailFeedback({
        type: 'error',
        text: err.message || 'Failed to send remittance email.',
      });
    } finally {
      setSendingEmail(false);
    }
  };

  useEffect(() => {
    fetchRemittances();
  }, []);

  
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [uploadClientId, setUploadClientId] = useState('');
  const [uploadBusinessName, setUploadBusinessName] = useState('');
  const [uploadDate, setUploadDate] = useState('');
  const [uploadActivity, setUploadActivity] = useState('');
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [allDbClients, setAllDbClients] = useState<any[]>([]);
  const [savedDbBusinesses, setSavedDbBusinesses] = useState<string[]>([]);

  const fetchClientsAndSaved = async () => {
    try {
      const res = await fetch('/api/invoices/form-data', {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setAllDbClients(data.clients || []);
        setSavedDbBusinesses(data.savedBusinesses || []);
      }
    } catch (e) {
      console.error('Failed to fetch clients:', e);
    }
  };

  useEffect(() => {
    if (token) {
      fetchClientsAndSaved();
    }
  }, [token]);

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uploadClientId || (uploadClientId === 'business' && !uploadBusinessName.trim()) || !uploadDate || !uploadFile) {
      alert("Please fill all fields and select a file.");
      return;
    }

    setIsUploading(true);
    const formData = new FormData();
    formData.append('clientId', uploadClientId);
    if (uploadClientId === 'business') {
      formData.append('customBusinessName', uploadBusinessName.trim());
    }
    formData.append('date', uploadDate);
    formData.append('attachments', uploadFile);
    if (uploadActivity) formData.append('activity', uploadActivity);

    try {
      const res = await fetch('/api/remittances/historical', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`
        },
        body: formData
      });
      if (!res.ok) throw new Error('Failed to upload historical remittance');
      setShowUploadModal(false);
      setUploadClientId('');
      setUploadBusinessName('');
      setUploadDate('');
      setUploadActivity('');
      setUploadFile(null);
      fetchRemittances();
      fetchClientsAndSaved();
    } catch (err) {
      console.error(err);
      alert(String(err));
    } finally {
      setIsUploading(false);
    }
  };

  const fetchRemittances = async () => {
    setLoading(true);
    setSelectedIds([]);
    try {
      const res = await fetch('/api/remittances', { headers: { Authorization: `Bearer ${token}` } });
      
      const data = await res.json();
      setRemittances(Array.isArray(data) ? data : []);

    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const getRemittanceDescription = (q: any) => {
    if (q.activity_name && q.activity_name !== 'N/A' && q.activity_name !== 'Service Item') {
      return q.activity_name;
    }
    if (q.services_json) {
      try {
        const parsed = typeof q.services_json === 'string' ? JSON.parse(q.services_json) : q.services_json;
        if (Array.isArray(parsed)) {
          const names = parsed.map((s: any) => {
            if (s.name && s.name !== 'Service Item') return s.name;
            if (s.serviceName && s.serviceName !== 'Unknown Service') return s.serviceName;
            if (s.customName) return s.customName;
            if (s.serviceId === 'orientation' || String(s.serviceId).toLowerCase() === 'orientation') return 'Orientation';
            return s.name || s.serviceName || s.customName || null;
          }).filter(Boolean);
          if (names.length > 0) return names.join(', ');
        }
      } catch (e) {}
    }
    if (q.activity_name && q.activity_name !== 'N/A') return q.activity_name;
    return 'N/A';
  };

  const filteredRemittances = (remittances || []).filter(q => {
    const s = searchTerm.trim().toLowerCase();
    if (!s) return true;
    const cleanAmount = s.replace(/[\$,]/g, '');

    const nameStr = `${q.supplier_company_name || ''} ${q.custom_business_name || ''} ${q.client_first_name || ''} ${q.client_last_name || ''} ${q.client_reference || ''}`.trim().toLowerCase();
    const idStr = (q.remittance_number || '').toLowerCase();
    const invRefStr = (q.invoice_reference || '').toLowerCase();
    const emailStr = `${q.payee_email || ''} ${q.supplier_email || ''}`.toLowerCase();
    const staffStr = `${q.staff_first_name || ''} ${q.staff_last_name || ''} ${q.custom_payee_name || ''}`.trim().toLowerCase();
    const activityStr = getRemittanceDescription(q).toLowerCase();
    const amountStr = String(q.amount ?? '');
    const amountFormatted = Number(q.amount || 0).toFixed(2);

    return nameStr.includes(s) || 
           idStr.includes(s) || 
           invRefStr.includes(s) || 
           emailStr.includes(s) ||
           staffStr.includes(s) || 
           activityStr.includes(s) || 
           amountStr.includes(s) || 
           amountFormatted.includes(s) || 
           (cleanAmount && (amountStr.includes(cleanAmount) || amountFormatted.includes(cleanAmount)));
  });
  const sortedRemittances = [...filteredRemittances].sort((a, b) => {
    let valA: any = '';
    let valB: any = '';

    if (sortField === 'date') {
      valA = new Date(a.activity_date || a.created_at).getTime();
      valB = new Date(b.activity_date || b.created_at).getTime();
    } else if (sortField === 'client') {
      valA = (a.custom_business_name || `${a.client_first_name || ''} ${a.client_last_name || ''}`).trim().toLowerCase();
      valB = (b.custom_business_name || `${b.client_first_name || ''} ${b.client_last_name || ''}`).trim().toLowerCase();
    } else if (sortField === 'id') {
      valA = (a.remittance_number || '').toLowerCase();
      valB = (b.remittance_number || '').toLowerCase();
    } else if (sortField === 'activity') {
      valA = getRemittanceDescription(a).toLowerCase();
      valB = getRemittanceDescription(b).toLowerCase();
    } else if (sortField === 'amount') {
      valA = Number(a.amount || 0);
      valB = Number(b.amount || 0);
    } else if (sortField === 'status') {
      valA = (a.status || '').toLowerCase();
      valB = (b.status || '').toLowerCase();
    }

    if (valA < valB) return sortDir === 'asc' ? -1 : 1;
    if (valA > valB) return sortDir === 'asc' ? 1 : -1;
    return 0;
  });

  const totalPages = Math.ceil(sortedRemittances.length / pageSize);
  const paginatedRemittances = sortedRemittances.slice((page - 1) * pageSize, page * pageSize);

  useEffect(() => {
    setPage(1);
  }, [searchTerm, pageSize, sortField, sortDir]);

  const toggleSelection = (id: number) => {
    setSelectedIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  };
  const toggleAll = () => {
    if (selectedIds.length === filteredRemittances.length && paginatedRemittances.length > 0) setSelectedIds([]);
    else setSelectedIds(filteredRemittances.map(q => q.id));
  };

  const handleDeleteBulk = async () => {
    if (selectedIds.length === 0) return;
    if (!confirm(`Are you sure you want to delete ${selectedIds.length} remittances?`)) return;
    try {
      const res = await fetch('/api/remittances/bulk-delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ remittanceIds: selectedIds })
      });
      if (res.ok) fetchRemittances();
    } catch (e) { console.error(e); }
  };

  const handleDeleteSingle = async (id: number) => {
    if (!confirm('Are you sure you want to delete this remittance?')) return;
    try {
      const res = await fetch(`/api/remittances/${id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } });
      if (res.ok) fetchRemittances();
    } catch (e) { console.error(e); }
  };

  const downloadPDF = async (id: number, numberStr: string) => {
    try {
      const res = await fetch(`/api/remittances/${id}/download`, { headers: { Authorization: `Bearer ${token}` } });
      if (!res.ok) throw new Error('Download failed');
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${numberStr}.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
    } catch (e) {
      console.error(e);
      alert('Failed to download PDF');
    }
  };


  const renderSortableHeader = (field: string, label: string) => (
    <th 
      className="px-3 py-1.5 font-semibold text-[10px] cursor-pointer select-none hover:bg-brand-bg/50 transition-colors"
      onClick={() => {
        if (sortField === field) {
          setSortDir(sortDir === 'asc' ? 'desc' : 'asc');
        } else {
          setSortField(field);
          setSortDir('asc');
        }
      }}
    >
      <div className="flex items-center space-x-1">
        <span>{label}</span>
        <div className="flex flex-col text-[#8B949E]">
          <ChevronUp className={`w-3 h-3 -mb-1 ${sortField === field && sortDir === 'asc' ? 'text-brand-teal' : 'opacity-30'}`} />
          <ChevronDown className={`w-3 h-3 ${sortField === field && sortDir === 'desc' ? 'text-brand-teal' : 'opacity-30'}`} />
        </div>
      </div>
    </th>
  );
  return (
    <div className="flex-1 flex flex-col space-y-3">
      {showUploadModal && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-[9999] flex items-center justify-center p-4">
          <div className="bg-[#121214] border border-white/[0.08] rounded-xl shadow-2xl max-w-3xl w-full flex flex-col">
            <div className="p-5 border-b border-white/[0.08] flex justify-between items-center bg-[#18181b] rounded-t-xl shrink-0">
              <h2 className="text-base font-sans font-semibold text-[#E6EDF3] tracking-tight mb-0">Upload Historical Remittance</h2>
              <button onClick={() => setShowUploadModal(false)} className="text-zinc-500 hover:text-white transition-colors">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleUploadSubmit} className="p-5 space-y-3 bg-[#09090b]">
              <div>
                <label className="block text-[11px] font-medium text-zinc-400 mb-1.5">Client / Business</label>
                <select
                  required
                  value={
                    uploadClientId === 'business' &&
                    uploadBusinessName &&
                    savedDbBusinesses.includes(uploadBusinessName)
                      ? `saved-biz:${uploadBusinessName}`
                      : uploadClientId
                  }
                  onChange={e => {
                    const nextVal = e.target.value;
                    if (nextVal.startsWith('saved-biz:')) {
                      setUploadClientId('business');
                      setUploadBusinessName(nextVal.slice('saved-biz:'.length));
                    } else {
                      setUploadClientId(nextVal);
                      if (nextVal !== 'business') setUploadBusinessName('');
                    }
                  }}
                  className="w-full bg-black/40 border border-white/[0.08] rounded-md px-3 py-1.5 text-xs text-white outline-none focus:border-brand-blue transition-colors"
                >
                  <option value="">Select Client or Business</option>
                  <option value="business">-- Custom Business / Organization --</option>
                  {savedDbBusinesses.length > 0 && (
                    <optgroup label="Saved Businesses / Organizations">
                      {savedDbBusinesses.map(biz => (
                        <option key={`hist-biz-${biz}`} value={`saved-biz:${biz}`}>
                          {biz} (Business)
                        </option>
                      ))}
                    </optgroup>
                  )}
                  <optgroup label="Clients">
                    {allDbClients.map(c => (
                      <option key={c.id} value={c.id}>{c.first_name || c.firstName} {c.last_name || c.lastName}</option>
                    ))}
                  </optgroup>
                </select>
                {uploadClientId === 'business' && (
                  <div className="space-y-1.5 mt-1.5">
                    <input
                      type="text"
                      required
                      placeholder="Enter Business Name"
                      value={uploadBusinessName}
                      onChange={e => setUploadBusinessName(e.target.value)}
                      className="w-full bg-black/40 border border-white/[0.08] rounded-md px-3 py-1.5 text-xs text-white outline-none focus:border-brand-blue transition-colors"
                    />
                    {savedDbBusinesses.length > 0 && (
                      <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                        <span className="text-[10px] text-zinc-500 uppercase tracking-wider font-medium">Saved:</span>
                        {savedDbBusinesses.map(biz => (
                          <button
                            key={biz}
                            type="button"
                            onClick={() => {
                              setUploadClientId('business');
                              setUploadBusinessName(biz);
                            }}
                            className={`px-2 py-0.5 rounded text-[11px] border transition-colors cursor-pointer ${
                              uploadBusinessName === biz
                                ? 'bg-brand-teal/20 text-brand-teal border-brand-teal/40 font-medium'
                                : 'bg-white/[0.04] text-zinc-300 border-white/[0.08] hover:border-brand-teal/30 hover:text-white'
                            }`}
                          >
                            {biz}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
              <div>
                <label className="block text-[11px] font-medium text-zinc-400 mb-1.5">Historical Date</label>
                <input
                  type="date"
                  required
                  value={uploadDate}
                  onChange={e => setUploadDate(e.target.value)}
                  className="w-full bg-black/40 border border-white/[0.08] rounded-md px-3 py-1.5 text-xs text-white outline-none focus:border-brand-blue transition-colors [color-scheme:dark]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-zinc-400 mb-1.5">Description / Activity (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Registered nurse clinical care, Assistance with Self-Care"
                  value={uploadActivity}
                  onChange={e => setUploadActivity(e.target.value)}
                  className="w-full bg-black/40 border border-white/[0.08] rounded-md px-3 py-1.5 text-xs text-white outline-none focus:border-brand-blue transition-colors placeholder:text-zinc-600"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-zinc-400 mb-1.5">Remittance PDF</label>
                <HistoricalDropzone uploadFile={uploadFile} setUploadFile={setUploadFile} />
              </div>
              <div className="pt-4 border-t border-white/[0.08] flex justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setShowUploadModal(false)}
                  className="px-4 py-2 text-xs font-medium text-zinc-400 hover:text-white transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isUploading}
                  className="px-3 py-1.5 bg-amber-500/20 text-amber-500 border border-amber-500/30 hover:bg-amber-500/30 text-xs font-medium rounded-md h-7 transition-colors disabled:opacity-50"
                >
                  {isUploading ? 'Uploading...' : 'Upload'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {previewRemittance && (
        <RemittancePreviewModal
          remittanceId={previewRemittance.id}
          remittanceNumber={previewRemittance.number}
          onClose={() => setPreviewRemittance(null)}
        />
      )}

      {showGenerateModal && (
        <div className="fixed inset-0 z-[60] flex justify-center p-4 bg-black/60 backdrop-blur-sm overflow-y-auto custom-scrollbar">
          <div className="bg-brand-navy border border-border-subtle rounded-xl shadow-2xl w-full max-w-[1400px] flex flex-col h-fit my-auto" onClick={(e) => e.stopPropagation()}>
            <div className="p-4 border-b border-border-subtle flex justify-between items-center bg-brand-bg shrink-0">
              <div>
                <h3 className="text-sm font-medium text-[#E6EDF3] mb-2">{editingRemittance ? 'Edit Service Remittance' : 'Manual Remittance Generation'}</h3>
                <p className="text-xs text-[#8B949E] mt-0">Configure service and timing details for a standalone remittance advice.</p>
              </div>
              <button onClick={() => { setShowGenerateModal(false); setEditingRemittance(null); }} className="w-10 h-10 flex items-center justify-center bg-brand-navy border border-border-subtle hover:border-brand-blue rounded-md text-[#E6EDF3] transition-colors">
                ×
              </button>
            </div>
            
            <div className="overflow-visible flex-1">
              <GenerateRemittanceForm token={token} editData={editingRemittance} onGenerated={() => { fetchRemittances(); fetchClientsAndSaved(); }} onClose={() => { setShowGenerateModal(false); setEditingRemittance(null); }} />
            </div>
          </div>
        </div>
      )}

      {emailModalRemittance && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-[9999] flex items-center justify-center p-4">
          <div className="bg-brand-navy border border-border-subtle rounded-xl shadow-2xl w-full max-w-md overflow-hidden">
            <div className="px-5 py-4 border-b border-border-subtle bg-brand-bg flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Mail className="w-4 h-4 text-brand-teal" />
                <h3 className="text-sm font-semibold text-white">
                  {emailModalRemittance.status === 'EMAILED' ? 'Resend Remittance Advice' : 'Send Remittance Advice'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEmailModalRemittance(null)}
                className="text-zinc-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSendRemittanceEmail} className="p-5 space-y-4 text-xs">
              <div className="p-3 bg-brand-bg border border-border-subtle rounded-lg space-y-1">
                <div className="flex justify-between">
                  <span className="text-[#8B949E]">Remittance:</span>
                  <span className="font-mono font-semibold text-white">{emailModalRemittance.remittance_number}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#8B949E]">Payee:</span>
                  <span className="font-medium text-white">
                    {emailModalRemittance.supplier_company_name || emailModalRemittance.custom_business_name || emailModalRemittance.custom_payee_name || 'Supplier'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#8B949E]">Amount Paid:</span>
                  <span className="font-mono font-bold text-brand-teal">${Number(emailModalRemittance.amount || 0).toFixed(2)} AUD</span>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#8B949E] uppercase tracking-wider mb-1.5">
                  Recipient Email Address *
                </label>
                <input
                  type="email"
                  required
                  value={emailRecipient}
                  onChange={e => setEmailRecipient(e.target.value)}
                  placeholder="accounts@supplier.com.au"
                  className="w-full bg-brand-bg border border-border-subtle rounded-lg px-3 py-2 text-xs text-white outline-none focus:border-brand-teal"
                />
                <p className="text-[10px] text-[#8B949E] mt-1">
                  The branded Remittance Advice PDF will be attached and sent from your configured Invoices email address.
                </p>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-border-subtle">
                <button
                  type="button"
                  onClick={() => setEmailModalRemittance(null)}
                  className="px-3.5 py-1.5 text-xs text-[#8B949E] hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={sendingEmail || !emailRecipient.trim()}
                  className="px-4 py-1.5 bg-gradient-to-r from-brand-teal to-brand-green text-white text-xs font-semibold rounded-lg flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{sendingEmail ? 'Sending PDF...' : 'Send Remittance PDF'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {emailFeedback && (
        <div
          className={`p-2.5 rounded-lg border text-xs flex items-center justify-between gap-2 ${
            emailFeedback.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
              : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
          }`}
        >
          <div className="flex items-center gap-2">
            {emailFeedback.type === 'success' ? (
              <CheckCircle className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{emailFeedback.text}</span>
          </div>
          <button type="button" onClick={() => setEmailFeedback(null)} className="text-current opacity-70 hover:opacity-100">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

            <div className="flex flex-col md:flex-row md:justify-between md:items-center gap-2">
        <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
          {selectedIds.length > 0 && (
            <button
              onClick={handleDeleteBulk}
              className="bg-red-600/20 hover:bg-red-600/40 text-red-400 border border-red-500/30 px-3 py-1.5 rounded-md text-xs font-medium transition-colors flex items-center shadow-sm h-7"
            >
              <Trash2 className="w-3.5 h-3.5 mr-1.5" />
              Delete ({selectedIds.length})
            </button>
          )}
          <div className="relative">
            <input
              type="text"
              placeholder="Search remittances..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-7 pr-7 py-1 bg-brand-navy border border-border-subtle rounded-md text-xs text-[#E6EDF3] focus:outline-none focus:ring-1 focus:ring-brand-teal w-56 transition-colors h-7"
            />
            <Search className="w-3.5 h-3.5 absolute left-2 top-1.5 text-[#8B949E]" />
            {searchTerm && <button onClick={() => setSearchTerm('')} className="absolute right-2 top-1.5 text-[#8B949E] hover:text-[#E6EDF3] transition-colors">&times;</button>}
          </div>
          <button
            onClick={() => setShowUploadModal(true)}
            className="flex items-center px-2.5 py-1 bg-gradient-to-r from-brand-teal to-brand-green text-white border-0 text-xs font-medium rounded-md transition-colors shadow-sm w-full sm:w-auto h-7 whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5 mr-1.5" />
            Upload Historical
          </button>
          <button
            onClick={() => { setShowGenerateModal(true); }}
            className="flex items-center px-2.5 py-1 bg-gradient-to-r from-brand-teal to-brand-green text-white border-0 text-xs font-medium rounded-md transition-colors shadow-sm w-full sm:w-auto h-7"
          >
            Generate Remittance
          </button>
        </div>
      </div>
<div className="flex-1 bg-brand-navy border border-border-subtle rounded-xl overflow-x-auto flex flex-col shadow-sm">
        <div className="flex-1 overflow-auto">
          {loading ? (
            <div className="p-8 text-center text-[#8B949E]">Loading remittances...</div>
          ) : (
            <table className="w-full text-left border-collapse text-xs">
                            <thead>
                <tr className="bg-brand-bg border-b border-border-subtle text-xs uppercase tracking-wider text-[#8B949E] sticky top-0 z-10 transition-colors">
                  <th className="px-3 py-1.5 font-semibold text-[10px] w-12">
                    <input type="checkbox" className="rounded border-border-subtle bg-brand-navy text-brand-teal focus:ring-brand-teal focus:ring-offset-brand-navy" checked={selectedIds.length === paginatedRemittances.length && paginatedRemittances.length > 0} onChange={toggleAll} />
                  </th>
                  {renderSortableHeader('date', 'Date')}
                  {renderSortableHeader('id', 'Remittance ID')}
                  {renderSortableHeader('client', 'Client / Business')}
                  {renderSortableHeader('activity', 'Activity')}
                  {renderSortableHeader('amount', 'Amount')}
                  {renderSortableHeader('status', 'Status')}
                  <th className="px-3 py-1.5 font-semibold text-[10px] text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {paginatedRemittances.length === 0 ? (
                  <tr><td colSpan={8} className="p-8 text-center text-[#8B949E]">No remittances found.</td></tr>
                ) : paginatedRemittances.map(q => {
                  const recipientDisplayName = q.supplier_company_name
                    ? q.supplier_company_name
                    : q.custom_business_name
                      ? q.custom_business_name
                      : `${q.client_first_name || ''} ${q.client_last_name || ''}`.trim();
                  return (
                  <tr key={q.id} className="hover:bg-brand-bg/50 transition-colors group">
                    <td className="px-3 py-1.5 whitespace-nowrap">
                      <input type="checkbox" className="rounded border-border-subtle bg-brand-navy text-brand-teal focus:ring-brand-teal focus:ring-offset-brand-navy" checked={selectedIds.includes(q.id)} onChange={() => toggleSelection(q.id)} />
                    </td>
                    <td className="px-3 py-1.5 whitespace-nowrap text-[#E6EDF3]">
                      {(() => {
                        const d = new Date(q.activity_date || q.created_at);
                        const day = String(d.getDate()).padStart(2, '0');
                        const month = String(d.getMonth() + 1).padStart(2, '0');
                        const year = d.getFullYear();
                        return `${day}-${month}-${year}`;
                      })()}
                    </td>
                    <td className="px-3 py-1.5 whitespace-nowrap font-medium text-[#E6EDF3]">
                      <div className="flex items-center space-x-2 group/copy">
                        <span>{q.remittance_number}</span>
                        <button onClick={(e) => { e.stopPropagation(); handleCopy(q.remittance_number); }} className="opacity-0 group-hover/copy:opacity-100 text-[#8B949E] hover:text-[#E6EDF3] transition-all">
                          {copiedText === q.remittance_number ? <CheckCircle className="w-3.5 h-3.5 text-brand-green" /> : <Copy className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                      {q.invoice_reference && (
                        <div className="text-[10px] text-[#8B949E] font-mono">Bill: {q.invoice_reference}</div>
                      )}
                    </td>
                    <td className="px-3 py-1.5 text-[#E6EDF3]">
                      <div className="flex items-center space-x-2 group/copy">
                        <span>{recipientDisplayName}</span>
                        {recipientDisplayName && (
                          <button onClick={(e) => { e.stopPropagation(); handleCopy(recipientDisplayName); }} className="opacity-0 group-hover/copy:opacity-100 text-[#8B949E] hover:text-[#E6EDF3] transition-all">
                            {copiedText === recipientDisplayName ? <CheckCircle className="w-3.5 h-3.5 text-brand-green" /> : <Copy className="w-3.5 h-3.5" />}
                          </button>
                        )}
                      </div>
                      {(q.payee_email || q.supplier_email) && (
                        <div className="text-[10px] text-[#8B949E]">{q.payee_email || q.supplier_email}</div>
                      )}
                    </td>
                    <td className="px-3 py-1.5 text-[#E6EDF3]">
                      <div className="flex items-center space-x-2 group/copy">
                        <span className="truncate max-w-[280px]" title={getRemittanceDescription(q)}>
                          {getRemittanceDescription(q)}
                        </span>
                        {getRemittanceDescription(q) !== 'N/A' && (
                          <button onClick={(e) => { e.stopPropagation(); handleCopy(getRemittanceDescription(q)); }} className="opacity-0 group-hover/copy:opacity-100 text-[#8B949E] hover:text-[#E6EDF3] transition-all">
                            {copiedText === getRemittanceDescription(q) ? <CheckCircle className="w-3.5 h-3.5 text-brand-green" /> : <Copy className="w-3.5 h-3.5" />}
                          </button>
                        )}
                      </div>
                      {q.client_reference && (
                        <div className="text-[10px] text-[#8B949E] truncate max-w-[280px]">Ref: {q.client_reference}</div>
                      )}
                    </td>
                    <td className="px-3 py-1.5 font-medium text-[#E6EDF3]">
                      <div className="flex items-center space-x-2 group/copy">
                        <span>${Number(q.amount).toFixed(2)}</span>
                        <button onClick={(e) => { e.stopPropagation(); handleCopy(`$${Number(q.amount).toFixed(2)}`); }} className="opacity-0 group-hover/copy:opacity-100 text-[#8B949E] hover:text-[#E6EDF3] transition-all">
                          {copiedText === `$${Number(q.amount).toFixed(2)}` ? <CheckCircle className="w-3.5 h-3.5 text-brand-green" /> : <Copy className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </td>
                    <td className="px-3 py-1.5 whitespace-nowrap">
                      {q.status === 'EMAILED' ? (
                        <span
                          title={q.emailed_at ? `Emailed to ${q.payee_email || q.supplier_email || ''} on ${q.emailed_at}` : 'Emailed'}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                        >
                          <CheckCircle className="w-3 h-3" /> Paid &amp; Emailed
                        </span>
                      ) : q.status === 'READY_TO_SEND' ? (
                        <span
                          title={q.email_error ? `Last email attempt failed: ${q.email_error}` : 'Paid — click Send Remittance to email PDF'}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-amber-500/15 text-amber-300 border border-amber-500/30"
                        >
                          <Mail className="w-3 h-3" /> Ready to Send
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-medium bg-brand-bg text-[#8B949E] border border-border-subtle">{q.status}</span>
                      )}
                    </td>
                    <td className="px-3 py-1.5 text-right flex items-center justify-end space-x-1">
                      {q.status === 'READY_TO_SEND' ? (
                        <button
                          type="button"
                          title="Send Remittance PDF via Email"
                          onClick={() => openEmailModal(q)}
                          className="px-2 py-1 bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/30 rounded text-[11px] font-semibold flex items-center gap-1 transition-colors"
                        >
                          <Send className="w-3 h-3" />
                          <span>Send</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          title={q.status === 'EMAILED' ? 'Resend Remittance PDF via Email' : 'Email Remittance PDF'}
                          onClick={() => openEmailModal(q)}
                          className="p-1.5 text-zinc-400 hover:text-brand-teal hover:bg-brand-teal/10 rounded-md transition-colors"
                        >
                          <Mail className="w-4 h-4" />
                        </button>
                      )}
                      <button title="Preview PDF" onClick={() => setPreviewRemittance({ id: q.id, number: q.remittance_number })} className="p-1.5 text-zinc-400 hover:text-white hover:bg-white/10 rounded-md transition-colors"><Eye className="w-4 h-4" /></button>
                      <button title="Edit Remittance" onClick={() => { setEditingRemittance(q); setShowGenerateModal(true); }} className="p-1.5 text-zinc-400 hover:text-white hover:bg-white/10 rounded-md transition-colors"><Edit2 className="w-4 h-4" /></button>
                      <button title="Download PDF" onClick={() => downloadPDF(q.id, q.remittance_number)} className="p-1.5 text-zinc-400 hover:text-brand-teal hover:bg-brand-teal/10 rounded-md transition-colors"><Download className="w-4 h-4" /></button>
                      <button title="Delete Remittance" onClick={() => handleDeleteSingle(q.id)} className="p-1.5 text-zinc-400 hover:text-red-400 hover:bg-red-400/10 rounded-md transition-colors"><Trash2 className="w-4 h-4" /></button>
                    </td>
                  </tr>
                  );
                })}

              </tbody>
            </table>
          )}
        </div>
        
        {/* Pagination Controls */}
        {!loading && sortedRemittances.length > 0 && (
          <div className="flex items-center justify-between px-3 py-1.5 border-t border-border-subtle bg-brand-bg">
            <div className="flex items-center space-x-2 text-sm text-[#8B949E]">
              <span>Rows per page:</span>
              <select 
                value={pageSize} 
                onChange={(e) => setPageSize(Number(e.target.value))}
                className="bg-brand-navy border border-border-subtle rounded text-[#E6EDF3] text-sm py-1 px-2 focus:outline-none focus:border-brand-teal"
              >
                <option value={100}>100</option>
                <option value={250}>250</option>
                <option value={500}>500</option>
                <option value={1000}>1000</option>
              </select>
            </div>
            <div className="flex items-center space-x-4 text-sm text-[#8B949E]">
              <span>
                {((page - 1) * pageSize) + 1}-{Math.min(page * pageSize, sortedRemittances.length)} of {sortedRemittances.length}
              </span>
              <div className="flex items-center space-x-1">
                <button 
                  onClick={() => setPage(p => Math.max(1, p - 1))}
                  disabled={page === 1}
                  className="p-1 rounded hover:bg-brand-navy disabled:opacity-50 transition-colors"
                >
                  Prev
                </button>
                <button 
                  onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                  disabled={page === totalPages}
                  className="p-1 rounded hover:bg-brand-navy disabled:opacity-50 transition-colors"
                >
                  Next
                </button>
              </div>
            </div>
          </div>
        )}

      </div>
    </div>
  );
}
