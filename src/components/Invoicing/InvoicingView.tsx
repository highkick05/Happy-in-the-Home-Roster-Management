import { useDropzone } from 'react-dropzone';
import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { FileText, Copy, ChevronUp, ChevronDown, Download, CheckCircle, Eye, Trash2, Undo, Send, DollarSign, AlertCircle, X, Upload, Edit, Bug, Building2, ExternalLink } from 'lucide-react';
import InvoicePreviewModal from './InvoicePreviewModal';
import EditActiveInvoiceModal from './EditActiveInvoiceModal';
import { RefreshCw, Search, Mail } from 'lucide-react';
import { useLocalStorage } from '../../hooks/useLocalStorage';

function ManualInvoiceForm({ token, onGenerated, onClose }: { token: string | null, onGenerated: () => void, onClose: () => void }) {
  const { settings } = useAuth();
  const [formData, setFormData] = useState({
    clientId: '',
    staffId: '',
    customStaffName: '',
    date: new Date().toISOString().split('T')[0],
    startTime: '09:00',
    endTime: '10:00',
    gstType: 'GST Free'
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
  }[]>([
    { serviceId: '', qtyOverride: '', rateOverride: '', gstType: 'GST Free' }
  ]);
  
  const [options, setOptions] = useState<{ clients: any[], staff: any[], services: any[] }>({ clients: [], staff: [], services: [] });
  const [attachments, setAttachments] = useState<File[]>([]);
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const selectedClient = React.useMemo(() => {
    return options.clients.find(c => String(c.id) === formData.clientId);
  }, [formData.clientId, options.clients]);

  const clientPersonalisedServices = React.useMemo(() => {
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

    const selectedServiceIds = selectedServices.map(s => Number(s.serviceId)).filter(id => !isNaN(id));

    if (isHomeCareClient) {
      const hcServices = options.services.filter((s: any) =>
        s.type === 'HOME_CARE' ||
        s.type === 'Home Care' ||
        s.type === 'HCP' ||
        isAtOrHmService(s) ||
        selectedServiceIds.includes(s.id)
      );
      if (!selectedClient?.service_ids || selectedClient.service_ids.length === 0) {
        return hcServices.length > 0 ? hcServices : options.services;
      }
      return hcServices.filter((s: any) =>
        selectedClient.service_ids.includes(s.id) ||
        selectedServiceIds.includes(s.id) ||
        isAtOrHmService(s)
      );
    }

    if (!selectedClient || !selectedClient.service_ids || selectedClient.service_ids.length === 0) {
      return options.services;
    }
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

  const handleTopGstChange = (newGst: string) => {
    setFormData(prev => ({ ...prev, gstType: newGst }));
    if (newGst === 'GST Free' || newGst === '10%') {
      setSelectedServices(prev => prev.map(s => ({ ...s, gstType: newGst })));
    }
  };

  const addService = () => {
    setSelectedServices([
      ...selectedServices, 
      { 
        serviceId: '', 
        qtyOverride: '', 
        rateOverride: '', 
        gstType: formData.gstType === '10%' ? '10%' : 'GST Free' 
      }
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
        gstType: formData.gstType === '10%' ? '10%' : 'GST Free'
      }
    ]);
  };

  const getServiceDetails = (serviceId: string) => {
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

  const removeService = (index: number) => {
    if (selectedServices.length === 1) return;
    setSelectedServices(selectedServices.filter((_, i) => i !== index));
  };

  const updateService = (index: number, field: string, value: string) => {
    const fresh = [...selectedServices];
    (fresh[index] as any)[field] = value;
    setSelectedServices(fresh);

    if (field === 'gstType') {
      const all10 = fresh.every(s => (s.gstType || 'GST Free') === '10%');
      const allFree = fresh.every(s => (s.gstType || 'GST Free') === 'GST Free');
      if (all10) {
        setFormData(prev => ({ ...prev, gstType: '10%' }));
      } else if (allFree) {
        setFormData(prev => ({ ...prev, gstType: 'GST Free' }));
      } else {
        setFormData(prev => ({ ...prev, gstType: 'Mixed' }));
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    const validServices = selectedServices.filter(s => s.serviceId).map(s => ({
      ...s,
      gstType: s.gstType || (formData.gstType === '10%' ? '10%' : 'GST Free')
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
      submitData.append('services', JSON.stringify(validServices));
      attachments.forEach(file => {
        submitData.append('attachments', file);
      });

      const res = await fetch('/api/invoices/manual?folderPath=Invoices/Attachments', {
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
          <label className="text-xs font-semibold text-zinc-400 uppercase tracking-wider">Client</label>
          <select
            required
            className="w-full bg-[#121214] border border-white/[0.08] rounded-md py-2 px-3 text-white focus:ring-1 focus:ring-brand-teal outline-none"
            value={formData.clientId}
            onChange={e => {
              setFormData({ ...formData, clientId: e.target.value });
              setSelectedServices([{ serviceId: '', qtyOverride: '', rateOverride: '' }]);
            }}
          >
            <option value="">Select Client</option>
            {options.clients.map(c => (
              <option key={c.id} value={c.id}>{c.first_name} {c.last_name}</option>
            ))}
          </select>
        </div>
        
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-zinc-400 uppercase tracking-wider">Staff Member</label>
          <select
            required
            className="w-full bg-[#121214] border border-white/[0.08] rounded-md py-2 px-3 text-white focus:ring-1 focus:ring-brand-teal outline-none"
            value={formData.staffId}
            onChange={e => setFormData({ ...formData, staffId: e.target.value })}
          >
            <option value="">Select Staff</option>
            <option value="custom">-- Custom Staff Member Name --</option>
            {options.staff.map(s => (
              <option key={s.id} value={s.id}>{s.first_name} {s.last_name}</option>
            ))}
          </select>
          {formData.staffId === 'custom' && (
            <input
              type="text"
              required
              placeholder="Enter Custom Staff Name (e.g. John Doe)"
              className="mt-1.5 w-full bg-[#121214] border border-white/[0.08] rounded-md py-1.5 px-3 text-white text-xs focus:ring-1 focus:ring-brand-teal outline-none"
              value={formData.customStaffName}
              onChange={e => setFormData({ ...formData, customStaffName: e.target.value })}
            />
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
            <option value="10%">GST (10%)</option>
            {formData.gstType === 'Mixed' && (
              <option value="Mixed">Mixed (Per-Item GST)</option>
            )}
          </select>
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
            const subtotal = effectiveQty * rate;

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
                            value={row.gstType || (formData.gstType === '10%' ? '10%' : 'GST Free')}
                            onChange={e => updateService(idx, 'gstType', e.target.value)}
                            className="w-full bg-[#09090b] border border-white/[0.08] rounded py-1 px-1.5 text-white text-xs focus:ring-1 focus:ring-brand-teal outline-none font-sans"
                          >
                            <option value="GST Free">GST Free</option>
                            <option value="10%">10% GST</option>
                          </select>
                        </div>
                      </div>
                    </div>
                    
                    <div className="flex justify-end pt-1">
                      <div className="text-right flex items-center bg-brand-teal/5 px-2 py-1 rounded border border-brand-teal/20 text-xs text-zinc-300 gap-2">
                        <span className="text-zinc-500 text-[10px] font-medium mr-1">SUBTOTAL</span>
                        <span className="text-brand-teal font-bold font-mono">
                          ${(Number(row.customRate || 0) * Number(row.qtyOverride || 1)).toFixed(2)}
                        </span>
                        {(row.gstType === '10%' || (!row.gstType && formData.gstType === '10%')) && (
                          <span className="text-[10px] font-semibold text-amber-400 bg-amber-500/10 px-1.5 py-0.5 rounded border border-amber-500/20 font-mono">
                            + ${(Math.round(Number(row.customRate || 0) * Number(row.qtyOverride || 1) * 0.1 * 100) / 100).toFixed(2)} GST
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
                              value={row.gstType || (formData.gstType === '10%' ? '10%' : 'GST Free')}
                              onChange={e => updateService(idx, 'gstType', e.target.value)}
                              className="bg-[#09090b] border border-white/[0.12] rounded px-1.5 py-0.5 text-zinc-300 focus:border-brand-teal outline-none font-sans text-[11px]"
                            >
                              <option value="GST Free">GST Free</option>
                              <option value="10%">10% GST</option>
                            </select>
                          </div>
                        </div>
                        
                        <div className="text-right flex items-center bg-indigo-500/10 px-2 py-0.5 rounded border border-brand-teal/20 gap-2">
                          <span className="text-zinc-400 font-medium">SUBTOTAL</span>
                          <span className="text-brand-teal font-bold">${subtotal.toFixed(2)}</span>
                          {(row.gstType === '10%' || (!row.gstType && formData.gstType === '10%')) && (
                            <span className="text-[10px] font-semibold text-amber-400 bg-amber-500/10 px-1 py-0.2 rounded border border-amber-500/20 font-mono">
                              + ${(Math.round(subtotal * 0.1 * 100) / 100).toFixed(2)} GST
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
            const itemAmt = effectiveQty * rate;
            computedSubtotal += itemAmt;

            const itemGstSetting = s.gstType || (formData.gstType === '10%' ? '10%' : 'GST Free');
            const isItemTaxable = itemGstSetting === '10%' || itemGstSetting === 'GST 10%';
            if (isItemTaxable) {
              computedGst += Math.round(itemAmt * 0.1 * 100) / 100;
            }
          });

          computedGst = Math.round(computedGst * 100) / 100;
          const computedTotal = computedSubtotal + computedGst;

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
                Generate Invoice
              </>
            )}
          </button>
        </div>
      </div>
    </form>
  );
}

import QuotesView from './QuotesView';
import RemittancesView from './RemittancesView';
import BillsToPayView from './BillsToPayView';
import PayBillModal from './PayBillModal';
import CustomDatePicker from '../ui/CustomDatePicker';
import CycleSelector from '../ui/CycleSelector';
import { format } from 'date-fns';
import CustomTimePicker from '../ui/CustomTimePicker';


function HistoricalDropzone({ uploadFile, setUploadFile, isEditing }: { uploadFile: File | null, setUploadFile: (f: File | null) => void, isEditing?: boolean }) {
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
      <input {...getInputProps()} required={!uploadFile && !isEditing} />
      <div className="flex flex-col items-center space-y-3 pointer-events-none">
        <FileText className={`w-10 h-10 ${uploadFile ? 'text-brand-teal' : 'text-zinc-500'}`} />
        {uploadFile ? (
          <span className="text-[14px] text-brand-teal font-medium text-center">{uploadFile.name}</span>
        ) : (
          <>
            <span className="text-[14px] text-zinc-300 font-medium">Click or drag PDF here</span>
            <span className="text-[11px] text-zinc-500">Maximum file size 10MB</span>
          </>
        )}
      </div>
    </div>
  );
}

export default function InvoicingView() {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useLocalStorage<number>('invoicing_page_size', 100);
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

  const { token, user, settings } = useAuth();
  const [tab, setTab] = useLocalStorage<'invoices' | 'quotes' | 'bills' | 'remittances'>('invoicing_tab', 'invoices');
  const [showPayBillModal, setShowPayBillModal] = useState(false);
  const [billsRefreshTrigger, setBillsRefreshTrigger] = useState(0);
  const [subTab, setSubTab] = useLocalStorage<'active' | 'sent' | 'paid'>('invoicing_sub_tab', 'active');
  const [invoices, setInvoices] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [previewShiftId, setPreviewShiftId] = useState<number | null>(null);
  const [previewInvoiceId, setPreviewInvoiceId] = useState<number | null>(null);

  const [filterClient, setFilterClient] = useLocalStorage('invoicing_filter_client', '');
  const [filterStaff, setFilterStaff] = useLocalStorage('invoicing_filter_staff', '');
  const [filterStartDate, setFilterStartDate] = useState<Date | null>(null);
  const [filterEndDate, setFilterEndDate] = useState<Date | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [showManualModal, setShowManualModal] = useState(false);
  const [editingActiveInvoiceId, setEditingActiveInvoiceId] = useState<number | null>(null);

  const [showUploadModal, setShowUploadModal] = useState(false);
  const [uploadClientId, setUploadClientId] = useState('');
  const [uploadStaffIds, setUploadStaffIds] = useState<string[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [uploadDate, setUploadDate] = useState('');
  const [uploadAmount, setUploadAmount] = useState('');
  const [editingHistoricalInvoiceId, setEditingHistoricalInvoiceId] = useState<number | null>(null);
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [isUploading, setIsUploading] = useState(false);

  const [selectedInvoiceIds, setSelectedInvoiceIds] = useState<number[]>([]);
  const [isMerging, setIsMerging] = useState(false);
  const [isEmailing, setIsEmailing] = useState<number | null>(null);
  const [isTesting, setIsTesting] = useState<number | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [toastSubtext, setToastSubtext] = useState<string | null>(null);
  const [isToastExpanded, setIsToastExpanded] = useState<boolean>(false);
  const [toastMode, setToastMode] = useState<'live' | 'dryrun'>('live');
  const toastTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const [toastLogs, setToastLogs] = useState<Array<{
    stepId: string;
    title: string;
    detail: string;
    status: 'running' | 'success' | 'error';
    timestamp?: string;
  }>>([]);

  const clearToastTimer = () => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
  };

  const [allDbClients, setAllDbClients] = useState<any[]>([]);
  const [allDbStaff, setAllDbStaff] = useState<any[]>([]);
  const [suspendedClientNames, setSuspendedClientNames] = useState<string[]>([]);
  const [suspendedStaffNames, setSuspendedStaffNames] = useState<string[]>([]);

  useEffect(() => {
    fetchInvoices();
  }, []);

  useEffect(() => {
    const fetchOptions = async () => {
      try {
        const res = await fetch('/api/invoices/form-data', {
          headers: { Authorization: `Bearer ${token}` }
        });
        if (res.ok) {
          const data = await res.json();
          setAllDbClients(data.clients || []);
          setAllDbStaff(data.staff || []);
          setSuspendedClientNames(data.suspendedClientNames || []);
          setSuspendedStaffNames(data.suspendedStaffNames || []);
        }
      } catch (e) {
        console.error('Failed to fetch dropdown options:', e);
      }
    };
    if (token) {
      fetchOptions();
    }
  }, [token]);

  const formatPersonName = (first?: string | null, last?: string | null) =>
    `${(first || '').trim()} ${(last || '').trim()}`.replace(/\s+/g, ' ').trim();

  const normalizePersonKey = (name?: string | null) =>
    String(name || '').replace(/\s+/g, ' ').trim().toLowerCase();

  const clientsList = React.useMemo(() => {
    const suspendedSet = new Set(
      suspendedClientNames.map(n => normalizePersonKey(n)).filter(Boolean)
    );
    const entriesMap = new Map<string, { fullName: string; firstName: string; lastName: string }>();

    for (const c of allDbClients) {
      if ((c.status || 'ACTIVE').toUpperCase() === 'SUSPENDED') continue;
      const firstName = String(c.first_name || c.firstName || '').replace(/\s+/g, ' ').trim();
      const lastName = String(c.last_name || c.lastName || '').replace(/\s+/g, ' ').trim();
      const fullName = formatPersonName(firstName, lastName);
      const key = normalizePersonKey(fullName);
      if (!fullName || suspendedSet.has(key)) continue;
      entriesMap.set(key, {
        fullName,
        firstName,
        lastName: lastName || firstName,
      });
    }

    for (const i of invoices) {
      const firstName = String(i.client_first_name || '').replace(/\s+/g, ' ').trim();
      const lastName = String(i.client_last_name || '').replace(/\s+/g, ' ').trim();
      const fullName = formatPersonName(firstName, lastName);
      const key = normalizePersonKey(fullName);
      if (!fullName || suspendedSet.has(key)) continue;
      if (!entriesMap.has(key)) {
        const parts = fullName.split(/\s+/);
        entriesMap.set(key, {
          fullName,
          firstName: lastName ? firstName : parts.slice(0, -1).join(' '),
          lastName: lastName || parts[parts.length - 1] || fullName,
        });
      }
    }

    return Array.from(entriesMap.values())
      .sort((a, b) => {
        const lastCmp = a.lastName.localeCompare(b.lastName, undefined, { sensitivity: 'base' });
        if (lastCmp !== 0) return lastCmp;
        return a.firstName.localeCompare(b.firstName, undefined, { sensitivity: 'base' });
      })
      .map(item => item.fullName);
  }, [allDbClients, invoices, suspendedClientNames]);

  const staffList = React.useMemo(() => {
    const suspendedSet = new Set(
      suspendedStaffNames.map(n => normalizePersonKey(n)).filter(Boolean)
    );
    const entriesMap = new Map<string, { fullName: string; firstName: string; lastName: string }>();

    for (const s of allDbStaff) {
      if ((s.status || 'ACTIVE').toUpperCase() === 'SUSPENDED') continue;
      const firstName = String(s.first_name || s.firstName || '').replace(/\s+/g, ' ').trim();
      const lastName = String(s.last_name || s.lastName || '').replace(/\s+/g, ' ').trim();
      const fullName = formatPersonName(firstName, lastName);
      const key = normalizePersonKey(fullName);
      if (!fullName || suspendedSet.has(key)) continue;
      entriesMap.set(key, {
        fullName,
        firstName,
        lastName: lastName || firstName,
      });
    }

    // Extract singular custom or other staff names from invoices (splitting any comma-separated lists)
    for (const i of invoices) {
      const rawCombined = formatPersonName(i.staff_first_name, i.staff_last_name);
      if (!rawCombined) continue;
      const individualNames = rawCombined
        .split(',')
        .map((part: string) => part.replace(/\s+/g, ' ').trim())
        .filter(Boolean);

      for (const singleName of individualNames) {
        const key = normalizePersonKey(singleName);
        if (suspendedSet.has(key)) continue;
        if (!entriesMap.has(key)) {
          const parts = singleName.split(/\s+/);
          const inferredLast = parts.length > 1 ? parts[parts.length - 1] : singleName;
          const inferredFirst = parts.length > 1 ? parts.slice(0, -1).join(' ') : singleName;
          entriesMap.set(key, {
            fullName: singleName,
            firstName: inferredFirst,
            lastName: inferredLast,
          });
        }
      }
    }

    return Array.from(entriesMap.values())
      .sort((a, b) => {
        const lastCmp = a.lastName.localeCompare(b.lastName, undefined, { sensitivity: 'base' });
        if (lastCmp !== 0) return lastCmp;
        return a.firstName.localeCompare(b.firstName, undefined, { sensitivity: 'base' });
      })
      .map(item => item.fullName);
  }, [allDbStaff, invoices, suspendedStaffNames]);

  const getFallbackInvoiceNumber = (i: any) => {
    if (i.invoice_number) return i.invoice_number;
    const date = new Date(i.start_time || i.created_at);
    const yyyymmdd = date.getFullYear() + String(date.getMonth() + 1).padStart(2, '0') + String(date.getDate()).padStart(2, '0');
    return `INV-${yyyymmdd}-${String(i.shift_id || i.id).padStart(4, '0')}`;
  };

  useEffect(() => {
    if (!loading && allDbClients.length > 0) {
      if (filterClient && !clientsList.some(c => normalizePersonKey(c) === normalizePersonKey(filterClient))) {
        setFilterClient('');
      }
      if (filterStaff && !staffList.some(s => normalizePersonKey(s) === normalizePersonKey(filterStaff))) {
        setFilterStaff('');
      }
    }
  }, [loading, allDbClients, allDbStaff, filterClient, filterStaff, clientsList, staffList, setFilterClient, setFilterStaff]);

  const selectedClientIds = React.useMemo(() => {
    if (!filterClient) return new Set<number>();
    const targetKey = normalizePersonKey(filterClient);
    const ids = new Set<number>();
    for (const c of allDbClients) {
      const cName = formatPersonName(c.first_name || c.firstName, c.last_name || c.lastName);
      if (normalizePersonKey(cName) === targetKey && c.id !== undefined && c.id !== null) {
        ids.add(Number(c.id));
      }
    }
    return ids;
  }, [filterClient, allDbClients]);

  const currentTabInvoices = invoices.filter(i => {
    if (subTab === 'paid') return i.status === 'PAID';
    if (subTab === 'sent') return i.status === 'SENT';
    return i.status !== 'PAID' && i.status !== 'SENT' && i.status !== 'VOID';
  });

  const filteredInvoices = currentTabInvoices.filter(i => {
    const clientName = formatPersonName(i.client_first_name, i.client_last_name);
    const staffName = formatPersonName(i.staff_first_name, i.staff_last_name);

    if (filterClient) {
      const matchesById = i.client_id !== undefined && i.client_id !== null && selectedClientIds.has(Number(i.client_id));
      const matchesByName = normalizePersonKey(clientName) === normalizePersonKey(filterClient);
      if (!matchesById && !matchesByName) return false;
    }
    if (filterStaff) {
      const targetStaffKey = normalizePersonKey(filterStaff);
      const invoiceStaffList = staffName
        .split(',')
        .map((n: string) => normalizePersonKey(n))
        .filter(Boolean);
      if (!invoiceStaffList.includes(targetStaffKey)) return false;
    }

    if (filterStartDate || filterEndDate) {
      const iDateStr = i.start_time || i.created_at;
      if (iDateStr) {
        const iDate = new Date(iDateStr);
        iDate.setHours(0, 0, 0, 0);

        if (filterStartDate) {
          const start = new Date(filterStartDate);
          start.setHours(0, 0, 0, 0);
          if (iDate < start) return false;
        }

        if (filterEndDate) {
          const end = new Date(filterEndDate);
          end.setHours(23, 59, 59, 999);
          if (iDate > end) return false;
        }
      }
    }

    if (searchTerm.trim()) {
      const s = searchTerm.replace(/\s+/g, ' ').trim().toLowerCase();
      const cleanAmount = s.replace(/[\$,]/g, '');
      const invoiceNumber = getFallbackInvoiceNumber(i).toLowerCase();
      const rawInvoiceNum = (i.invoice_number || '').toLowerCase();
      const clientNameLower = clientName.toLowerCase();
      const staffNameLower = staffName.toLowerCase();
      const amountStr = String(i.amount ?? '');
      const amountFormatted = Number(i.amount || 0).toFixed(2);

      const matches = invoiceNumber.includes(s) ||
        rawInvoiceNum.includes(s) ||
        clientNameLower.includes(s) ||
        staffNameLower.includes(s) ||
        amountStr.includes(s) ||
        amountFormatted.includes(s) ||
        (cleanAmount && (amountStr.includes(cleanAmount) || amountFormatted.includes(cleanAmount)));

      if (!matches) return false;
    }

    return true;
  });

  
  const sortedInvoices = [...filteredInvoices].sort((a, b) => {
    let valA: any = '';
    let valB: any = '';

    if (sortField === 'date') {
      valA = new Date(a.start_time || a.created_at).getTime();
      valB = new Date(b.start_time || b.created_at).getTime();
    } else if (sortField === 'client') {
      valA = normalizePersonKey(formatPersonName(a.client_first_name, a.client_last_name));
      valB = normalizePersonKey(formatPersonName(b.client_first_name, b.client_last_name));
    } else if (sortField === 'id') {
      valA = getFallbackInvoiceNumber(a).toLowerCase();
      valB = getFallbackInvoiceNumber(b).toLowerCase();
    } else if (sortField === 'staff') {
      valA = normalizePersonKey(formatPersonName(a.staff_first_name, a.staff_last_name));
      valB = normalizePersonKey(formatPersonName(b.staff_first_name, b.staff_last_name));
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

  const totalPages = Math.ceil(sortedInvoices.length / pageSize);
  const paginatedInvoices = sortedInvoices.slice((page - 1) * pageSize, page * pageSize);

  useEffect(() => {
    setPage(1);
  }, [searchTerm, subTab, filterClient, filterStaff, pageSize, sortField, sortDir]);

const totalAmount = filteredInvoices.reduce((acc, curr) => acc + Number(curr.amount || 0), 0);
  const averageAmount = filteredInvoices.length > 0 ? totalAmount / filteredInvoices.length : 0;
  const selectedCount = selectedInvoiceIds.length;
  const selectedAmount = invoices
    .filter(i => selectedInvoiceIds.includes(i.id))
    .reduce((acc, curr) => acc + Number(curr.amount || 0), 0);

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uploadClientId || !uploadDate || (!uploadFile && !editingHistoricalInvoiceId) || !uploadAmount) {
      alert("Please fill all fields and select a file.");
      return;
    }

    setIsUploading(true);
    const formData = new FormData();
    formData.append('clientId', uploadClientId);
    if (uploadStaffIds.length > 0) formData.append('staffIds', JSON.stringify(uploadStaffIds));
    formData.append('date', uploadDate);
    formData.append('amount', uploadAmount);
    if (uploadFile) {
      formData.append('file', uploadFile);
    }

    const method = editingHistoricalInvoiceId ? 'PUT' : 'POST';
    const url = editingHistoricalInvoiceId ? `/api/invoices/historical/${editingHistoricalInvoiceId}` : '/api/invoices/historical';

    try {
      const res = await fetch(url, {
        method,
        headers: {
          Authorization: `Bearer ${token}`
        },
        body: formData
      });
      if (!res.ok) throw new Error('Failed to upload historical invoice');
      setShowUploadModal(false);
      setUploadClientId('');
      setUploadStaffIds([]);
      setUploadDate('');
      setUploadAmount('');
      setUploadFile(null);
      setEditingHistoricalInvoiceId(null);
      fetchInvoices();
    } catch (err) {
      console.error(err);
      alert(String(err));
    } finally {
      setIsUploading(false);
    }
  }

  const fetchInvoices = async (silent = false) => {
    if (!silent) {
      setLoading(true);
      setSelectedInvoiceIds([]);
    }
    try {
      const res = await fetch('/api/invoices', {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        setInvoices(await res.json());
      }
    } catch (e) {
      console.error(e);
    } finally {
      if (!silent) {
        setLoading(false);
      }
    }
  };

  const downloadInvoiceById = async (invoiceId: number, filename: string) => {
    try {
      const res = await fetch(`/api/invoices/${invoiceId}/download-by-id`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const blob = await res.blob();
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename || `invoice-${invoiceId}.pdf`;
        a.click();
        window.URL.revokeObjectURL(url);
      } else {
        alert('Could not download invoice.');
      }
    } catch (e) {
      console.error(e);
    }
  };

  const toggleInvoiceSelection = (id: number) => {
    setSelectedInvoiceIds(prev => 
      prev.includes(id) ? prev.filter(invoiceId => invoiceId !== id) : [...prev, id]
    );
  };

  const toggleAllInvoices = () => {
    if (selectedInvoiceIds.length === filteredInvoices.length && filteredInvoices.length > 0) {
      setSelectedInvoiceIds([]);
    } else {
      if (filteredInvoices.length > 0) {
         const firstClient = filteredInvoices[0].client_id;
         const sameClientInvoices = filteredInvoices.filter(i => i.client_id === firstClient);
         setSelectedInvoiceIds(sameClientInvoices.map(i => i.id));
      }
    }
  };

  const handleMergeInvoices = async () => {
    if (selectedInvoiceIds.length < 2) {
      alert("Please select at least two invoices to merge.");
      return;
    }

    if (!confirm(`Are you sure you want to merge these ${selectedInvoiceIds.length} invoices into one? This cannot be undone.`)) {
      return;
    }

    // Check if they are all from the same client
    const firstInvoice = invoices.find(inv => inv.id === selectedInvoiceIds[0]);
    if (firstInvoice) {
      const clientId = firstInvoice.client_id;
      const allSameClient = selectedInvoiceIds.every(id => {
        const inv = invoices.find(i => i.id === id);
        return inv && inv.client_id === clientId;
      });
      if (!allSameClient) {
        alert("Cannot merge invoices from different clients.");
        return;
      }
    }


    setIsMerging(true);
    try {
      const res = await fetch('/api/invoices/merge', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}` 
        },
        body: JSON.stringify({ invoiceIds: selectedInvoiceIds })
      });
      const data = await res.json();
      if (res.ok) {
        setSelectedInvoiceIds([]);
        fetchInvoices();
      } else {
        alert(data.error || 'Failed to merge invoices');
      }
    } catch (e) {
      console.error(e);
      alert('Network error merging invoices');
    } finally {
      setIsMerging(false);
    }
  };

  const handleDeleteBulk = async () => {
    if (selectedInvoiceIds.length === 0) return;
    if (!confirm(`Are you sure you want to delete ${selectedInvoiceIds.length} invoices? Valid shifts will return to pending.`)) return;

    try {
      const res = await fetch('/api/invoices/bulk-delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ invoiceIds: selectedInvoiceIds })
      });
      if (res.ok) {
        setSelectedInvoiceIds([]);
        fetchInvoices();
      } else {
        alert('Failed to delete invoices');
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handleDeleteSingle = async (id: number) => {
    if (!confirm('Are you sure you want to delete this invoice? The shift will return to pending.')) return;
    try {
      const res = await fetch(`/api/invoices/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        setSelectedInvoiceIds(prev => prev.filter(i => i !== id));
        fetchInvoices();
      } else {
        alert('Failed to delete invoice');
      }
    } catch (e) {
      console.error(e);
    }
  };

  
  const handleSubmitInvoice = async (invoiceId: number, submissionMethod: string) => {
    setIsEmailing(invoiceId);
    clearToastTimer();
    setToastLogs([]);

    const inv = invoices.find(i => i.id === invoiceId);
    const invNumber = inv ? getFallbackInvoiceNumber(inv) : `ID #${invoiceId}`;
    const invClient = inv ? `${inv.client_first_name || ''} ${inv.client_last_name || ''}`.trim() : '';
    const invAmount = inv ? `$${Number(inv.amount || 0).toFixed(2)}` : '';
    const invoiceSummary = [invNumber, invClient, invAmount].filter(Boolean).join(' • ');

    if (submissionMethod === 'trilogy_form') {
      setToastMode('live');
      setIsToastExpanded(false);
      setToastMessage('Submitting to Trilogy Care (1/8)...');
      setToastSubtext(invoiceSummary || 'Starting Zoho portal submission...');

      try {
        const response = await fetch(`/api/invoices/${invoiceId}/submit-trilogy?stream=true`, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${localStorage.getItem('token')}`
          }
        });

        const contentType = response.headers.get('content-type') || '';
        if (contentType.includes('application/x-ndjson') && response.body) {
          const reader = response.body.getReader();
          const decoder = new TextDecoder();
          let buffer = '';
          let encounteredError: string | null = null;

          while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split('\n');
            buffer = lines.pop() || '';

            for (const line of lines) {
              if (!line.trim()) continue;
              try {
                const evt = JSON.parse(line);
                if (evt.type === 'step') {
                  setToastLogs(prev => {
                    const idx = prev.findIndex(item => item.stepId === evt.stepId);
                    const updatedEntry = {
                      stepId: evt.stepId,
                      title: evt.title,
                      detail: evt.detail,
                      status: evt.status,
                      timestamp: evt.timestamp
                    };
                    if (idx >= 0) {
                      const copy = [...prev];
                      copy[idx] = updatedEntry;
                      return copy;
                    }
                    return [...prev, updatedEntry];
                  });

                  const stepNum = (evt.stepId || '').replace('step-', '') || '•';
                  const shortTitle = (evt.title || '').replace(/^Step\s+\d+\s*[—-]\s*/i, '');
                  if (evt.status === 'error') {
                    setToastMessage(`Error at Step ${stepNum}: ${shortTitle}`);
                    setToastSubtext(evt.detail || invoiceSummary);
                  } else {
                    setToastMessage(`Submitting to Trilogy Care (${stepNum}/8): ${shortTitle}`);
                    setToastSubtext(evt.detail || invoiceSummary);
                  }
                } else if (evt.type === 'done') {
                  if (Array.isArray(evt.logs)) {
                    setToastLogs(evt.logs);
                  }
                  const doneMsg = 'Submitted to Trilogy Care & marked as SENT';
                  setToastMessage(doneMsg);
                  setToastSubtext(`${invoiceSummary} • Zoho confirmation verified ✓`);
                  fetchInvoices();
                  clearToastTimer();
                  toastTimerRef.current = setTimeout(() => {
                    setIsToastExpanded(expanded => {
                      if (!expanded) {
                        setToastMessage(null);
                        setToastSubtext(null);
                        setToastLogs([]);
                      }
                      return expanded;
                    });
                  }, 6000);
                } else if (evt.type === 'error') {
                  if (Array.isArray(evt.logs)) {
                    setToastLogs(evt.logs);
                  }
                  encounteredError = evt.error || 'Failed to submit invoice to Trilogy Care';
                  setToastMessage(`Error: ${encounteredError}`);
                }
              } catch (parseErr) {
                console.error('Failed to parse NDJSON line:', parseErr);
              }
            }
          }
        } else {
          const data = await response.json();
          if (Array.isArray(data.logs)) {
            setToastLogs(data.logs);
          }
          if (!response.ok) {
            throw new Error(data.error || 'Failed to submit invoice');
          }
          const doneMsg = data.message || 'Submitted to Trilogy Care & marked as SENT';
          setToastMessage(doneMsg);
          setToastSubtext(`${invoiceSummary} • Zoho confirmation verified ✓`);
          fetchInvoices();
          clearToastTimer();
          toastTimerRef.current = setTimeout(() => {
            setIsToastExpanded(expanded => {
              if (!expanded) {
                setToastMessage(null);
                setToastSubtext(null);
                setToastLogs([]);
              }
              return expanded;
            });
          }, 6000);
        }
      } catch (error: any) {
        setToastMessage(`Error: ${error.message || 'Failed to submit invoice'}`);
        setToastSubtext(invoiceSummary || null);
        console.error(error);
      } finally {
        setIsEmailing(null);
      }
      return;
    }

    try {
      const response = await fetch(`/api/invoices/${invoiceId}/email`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('token')}`
        }
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Failed to submit invoice');
      }
      alert(data.message || 'Invoice emailed successfully');
      fetchInvoices();
    } catch (error: any) {
      alert(error.message || 'Failed to submit invoice');
      console.error(error);
    } finally {
      setIsEmailing(null);
    }
  };

  const handleTestTrilogyInvoice = async (invoiceId: number) => {
    setIsTesting(invoiceId);
    clearToastTimer();
    setToastMode('dryrun');
    setIsToastExpanded(true);
    setToastLogs([]);
    setToastSubtext(null);
    setToastMessage('Executing Trilogy Care Zoho Dry Run...');
    
    try {
      const response = await fetch(`/api/invoices/${invoiceId}/submit-trilogy?testMode=true&stream=true`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('token')}`
        }
      });

      const contentType = response.headers.get('content-type') || '';
      if (contentType.includes('application/x-ndjson') && response.body) {
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() || '';

          for (const line of lines) {
            if (!line.trim()) continue;
            try {
              const evt = JSON.parse(line);
              if (evt.type === 'step') {
                setToastLogs(prev => {
                  const idx = prev.findIndex(item => item.stepId === evt.stepId);
                  const updatedEntry = {
                    stepId: evt.stepId,
                    title: evt.title,
                    detail: evt.detail,
                    status: evt.status,
                    timestamp: evt.timestamp
                  };
                  if (idx >= 0) {
                    const copy = [...prev];
                    copy[idx] = updatedEntry;
                    return copy;
                  }
                  return [...prev, updatedEntry];
                });
                if (evt.status === 'running') {
                  setToastMessage(`Executing Dry Run: ${evt.title}...`);
                }
              } else if (evt.type === 'done') {
                if (Array.isArray(evt.logs)) {
                  setToastLogs(evt.logs);
                }
                setToastMessage(evt.message || 'Test run completed — all 8 verification steps passed (Dry Run).');
              } else if (evt.type === 'error') {
                if (Array.isArray(evt.logs)) {
                  setToastLogs(evt.logs);
                }
                setToastMessage(`Error: ${evt.error || 'Failed to submit test run'}`);
              }
            } catch (parseErr) {
              console.error('Failed to parse NDJSON line:', parseErr);
            }
          }
        }
      } else {
        const data = await response.json();
        if (Array.isArray(data.logs)) {
          setToastLogs(data.logs);
        }
        if (!response.ok) {
          throw new Error(data.error || 'Failed to submit test run');
        }
        setToastMessage(data.message || 'Test run completed successfully (Dry Run).');
      }
    } catch (error: any) {
      setToastMessage(`Error: ${error.message || 'Failed to submit test run'}`);
      console.error(error);
    } finally {
      setIsTesting(null);
    }
  };

  const handleUndoMerge = async (id: number) => {
    if (!confirm('Are you sure you want to undo this merge? The original invoices will be restored.')) return;
    try {
      const res = await fetch(`/api/invoices/undo-merge/${id}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        fetchInvoices();
      } else {
        alert('Failed to undo merge');
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handleUpdateStatus = async (id: number, status: 'GENERATED' | 'SENT' | 'PAID' | 'VOID') => {
    try {
      const res = await fetch(`/api/invoices/${id}/status`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ status })
      });
      if (res.ok) {
        fetchInvoices();
      } else {
        alert('Failed to update status');
      }
    } catch (e) {
      console.error(e);
    }
  };

  if (user?.role !== 'ADMIN') {
    return <div className="p-4 text-zinc-400">You do not have permission to view invoices.</div>;
  }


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
    <div className="h-full flex flex-col space-y-3 relative">
      {toastMessage && (
        isToastExpanded && toastLogs.length > 0 ? (
          <div className="fixed bottom-6 right-6 z-50 bg-[#0B0F17] border border-white/[0.14] shadow-2xl rounded-xl w-[560px] max-w-[calc(100vw-2rem)] overflow-hidden animate-in fade-in slide-in-from-bottom-4">
            <div className="px-4 py-3 bg-black/60 border-b border-white/[0.08] flex items-center justify-between gap-3">
              <div className="flex items-center space-x-2.5 min-w-0">
                {toastMessage.includes('Error') ? (
                  <AlertCircle className="w-5 h-5 text-red-500 shrink-0" />
                ) : toastMessage.includes('Executing') || toastMessage.includes('Submitting') ? (
                  <RefreshCw className="w-5 h-5 text-brand-blue animate-spin shrink-0" />
                ) : (
                  <CheckCircle className="w-5 h-5 text-brand-green shrink-0" />
                )}
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-[13px] text-white font-semibold truncate">{toastMessage}</span>
                  </div>
                  <div className="text-[11px] text-zinc-400">
                    {toastMode === 'dryrun'
                      ? 'Trilogy Care Zoho Automation Dry Run'
                      : 'Trilogy Care Zoho Live Submission'} • {toastLogs.filter(l => l.status === 'success').length}/8 steps verified
                  </div>
                </div>
              </div>
              <div className="flex items-center space-x-1.5 shrink-0">
                <button
                  onClick={() => {
                    const text = toastLogs
                      .map(l => `[${l.timestamp || ''}] ${l.status.toUpperCase()} - ${l.title}\n  ${l.detail}`)
                      .join('\n\n');
                    handleCopy(text);
                  }}
                  title="Copy diagnostic log"
                  className="px-2 py-1 text-[11px] font-medium bg-white/[0.06] hover:bg-white/[0.12] text-zinc-300 hover:text-white rounded transition-colors flex items-center gap-1"
                >
                  <Copy className="w-3 h-3" />
                  <span>{copiedText && copiedText.includes('Step 1') ? 'Copied' : 'Copy Log'}</span>
                </button>
                <button
                  onClick={() => setIsToastExpanded(false)}
                  className="p-1 text-zinc-400 hover:text-white transition-colors rounded hover:bg-white/[0.08]"
                  title="Minimize to compact view"
                >
                  <ChevronDown className="w-4 h-4" />
                </button>
                <button
                  onClick={() => {
                    clearToastTimer();
                    setToastMessage(null);
                    setToastSubtext(null);
                    setToastLogs([]);
                    setIsToastExpanded(false);
                  }}
                  className="p-1 text-zinc-400 hover:text-white transition-colors rounded hover:bg-white/[0.08]"
                  title="Close"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="max-h-[420px] overflow-y-auto p-3 space-y-2">
              {toastLogs.map((log) => (
                <div
                  key={log.stepId}
                  className={`rounded-lg border p-2.5 transition-colors ${
                    log.status === 'error'
                      ? 'bg-red-950/25 border-red-500/40'
                      : log.status === 'running'
                      ? 'bg-brand-blue/10 border-brand-blue/30'
                      : 'bg-white/[0.03] border-white/[0.08]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      {log.status === 'error' ? (
                        <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
                      ) : log.status === 'running' ? (
                        <RefreshCw className="w-4 h-4 text-brand-blue animate-spin shrink-0" />
                      ) : (
                        <CheckCircle className="w-4 h-4 text-brand-green shrink-0" />
                      )}
                      <span className="text-[12px] font-semibold text-white truncate">
                        {log.title}
                      </span>
                    </div>
                    {log.timestamp && (
                      <span className="text-[10px] font-mono text-zinc-500 shrink-0">
                        {log.timestamp}
                      </span>
                    )}
                  </div>
                  <div className="mt-1.5 text-[11px] font-mono text-zinc-300 leading-relaxed break-words bg-black/50 border border-white/[0.05] rounded px-2.5 py-1.5">
                    {log.detail}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div
            onClick={() => {
              if (toastLogs.length > 0) {
                clearToastTimer();
                setIsToastExpanded(true);
              }
            }}
            title={toastLogs.length > 0 ? "Click to open full 8-step submission log" : undefined}
            className={`fixed bottom-6 right-6 z-50 bg-[#0B0F17] border border-white/[0.12] shadow-2xl rounded-lg px-4 py-3 flex items-center space-x-3 w-[460px] max-w-[calc(100vw-2rem)] animate-in fade-in slide-in-from-bottom-4 ${
              toastLogs.length > 0 ? 'cursor-pointer hover:border-brand-teal/50 hover:bg-[#111723] transition-all group' : ''
            }`}
          >
            {toastMessage.includes('Error') ? (
              <AlertCircle className="w-5 h-5 text-red-500 shrink-0" />
            ) : toastMessage.includes('Executing') || toastMessage.includes('Submitting') ? (
              <RefreshCw className="w-5 h-5 text-brand-blue animate-spin shrink-0" />
            ) : (
              <CheckCircle className="w-5 h-5 text-brand-green shrink-0" />
            )}
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <div className="text-[13px] text-white font-semibold leading-snug truncate">
                  {toastMessage}
                </div>
                {toastLogs.length > 0 && (
                  <span className="text-[10px] font-medium text-brand-teal/90 group-hover:text-brand-teal shrink-0 flex items-center gap-0.5">
                    <span>View Log</span>
                    <ChevronUp className="w-3 h-3" />
                  </span>
                )}
              </div>
              {toastSubtext && (
                <div className="text-[11px] text-zinc-400 font-mono leading-snug truncate mt-0.5">
                  {toastSubtext}
                </div>
              )}
            </div>
            <button
              onClick={(e) => {
                e.stopPropagation();
                clearToastTimer();
                setToastMessage(null);
                setToastSubtext(null);
                setToastLogs([]);
                setIsToastExpanded(false);
              }}
              className="p-1 text-zinc-500 hover:text-white transition-colors shrink-0"
              title="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )
      )}
      <PayBillModal
        isOpen={showPayBillModal}
        onClose={() => setShowPayBillModal(false)}
        token={token}
        onSaved={(msg) => {
          setBillsRefreshTrigger(n => n + 1);
          setTab('bills');
          if (msg) {
            setToastMessage(msg);
            setToastSubtext(null);
            setToastLogs([]);
          }
        }}
      />
      <div className="flex border-b border-white/[0.08] justify-between items-center flex-wrap gap-2">
        <div className="flex space-x-6">
          <button 
            onClick={() => setTab('invoices')} 
            className={`pb-2 border-b-2 font-medium text-[11px] transition-colors uppercase tracking-wider ${tab === 'invoices' ? 'border-brand-teal text-white' : 'border-transparent text-zinc-500 hover:text-zinc-300'}`}
          >
            Invoices
          </button>
          <button 
            onClick={() => setTab('quotes')} 
            className={`pb-2 border-b-2 font-medium text-[11px] transition-colors uppercase tracking-wider ${tab === 'quotes' ? 'border-brand-teal text-white' : 'border-transparent text-zinc-500 hover:text-zinc-300'}`}
          >
            Quotes
          </button>
          <button 
            onClick={() => setTab('bills')} 
            className={`pb-2 border-b-2 font-medium text-[11px] transition-colors uppercase tracking-wider ${tab === 'bills' ? 'border-brand-teal text-white' : 'border-transparent text-zinc-500 hover:text-zinc-300'}`}
          >
            Bills to Pay
          </button>
          <button 
            onClick={() => setTab('remittances')} 
            className={`pb-2 border-b-2 font-medium text-[11px] transition-colors uppercase tracking-wider ${tab === 'remittances' ? 'border-brand-teal text-white' : 'border-transparent text-zinc-500 hover:text-zinc-300'}`}
          >
            Remittances
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-2 mb-3">
          <button
            type="button"
            onClick={() => setShowPayBillModal(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-gradient-to-r from-brand-teal to-brand-green hover:opacity-95 text-white text-xs font-semibold rounded-lg shadow-sm transition-opacity cursor-pointer"
          >
            <DollarSign className="w-3.5 h-3.5" />
            <span>Pay Bill</span>
          </button>
          <div className="flex text-[10px] md:text-xs font-bold border border-border-subtle bg-brand-navy text-[#8B949E] px-2.5 py-1.5 rounded-lg items-center uppercase tracking-wider select-none">
            <CheckCircle className="w-3.5 h-3.5 mr-1.5 text-brand-teal shrink-0" />
            Auto-gen Active
          </div>
          <div className="flex flex-wrap items-center gap-2 bg-brand-teal/10 border border-brand-teal/25 px-3 py-1.5 rounded-lg select-none">
            <Edit className="w-3.5 h-3.5 text-brand-teal shrink-0" />
            <span className="text-[10px] md:text-xs font-semibold text-[#E6EDF3] tracking-wide">
              Active invoices can be amended directly (auto-syncs Client Budgets)
            </span>
            <span className="text-zinc-500 text-xs" aria-hidden="true">·</span>
            <span className="text-[10px] md:text-xs text-[#8B949E]">
              Staff payroll clock times via Roster &gt; Edit Shift
            </span>
          </div>
        </div>
      </div>

      {tab === 'remittances' ? (
        <RemittancesView />
      ) : tab === 'bills' ? (
        <BillsToPayView
          onOpenPayBill={() => setShowPayBillModal(true)}
          onGoToRemittances={() => setTab('remittances')}
          refreshTrigger={billsRefreshTrigger}
        />
      ) : tab === 'quotes' ? (
        <QuotesView />
      ) : (
        <div className="flex-1 flex flex-col space-y-3">
          
      {showUploadModal && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-[9999] flex items-center justify-center p-4">
          <div className="bg-[#121214] border border-white/[0.08] rounded-xl shadow-2xl max-w-3xl w-full flex flex-col">
            <div className="p-5 border-b border-white/[0.08] flex justify-between items-center bg-[#18181b] rounded-t-xl shrink-0">
              <h2 className="text-base font-sans font-semibold text-[#E6EDF3] tracking-tight mb-0">
                {editingHistoricalInvoiceId ? 'Edit Historical Invoice' : 'Upload Historical Invoice'}
              </h2>
              <button onClick={() => { setShowUploadModal(false); setEditingHistoricalInvoiceId(null); setUploadFile(null); }} className="text-zinc-500 hover:text-white transition-colors">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleUploadSubmit} className="p-5 space-y-3 bg-[#09090b]">
              <div>
                <label className="block text-[11px] font-medium text-zinc-400 mb-1.5">Client</label>
                <select
                  required
                  value={uploadClientId}
                  onChange={e => setUploadClientId(e.target.value)}
                  className="w-full bg-black/40 border border-white/[0.08] rounded-md px-3 py-1.5 text-xs text-white outline-none focus:border-brand-blue transition-colors"
                >
                  <option value="">Select Client</option>
                  {allDbClients.map(c => (
                    <option key={c.id} value={c.id}>{c.first_name || c.firstName} {c.last_name || c.lastName}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-zinc-400 mb-1.5">Staff (Optional, multi-select)</label>
                <select
                  multiple
                  value={uploadStaffIds}
                  onChange={e => {
                    const selected = Array.from(e.target.selectedOptions, option => option.value);
                    setUploadStaffIds(selected);
                  }}
                  className="w-full bg-black/40 border border-white/[0.08] rounded-md px-3 py-1.5 text-xs text-white outline-none focus:border-brand-blue transition-colors custom-scrollbar"
                  style={{ minHeight: '80px' }}
                >
                  {allDbStaff.map(s => (
                    <option key={s.id} value={s.id}>{s.first_name || s.firstName} {s.last_name || s.lastName}</option>
                  ))}
                </select>
                <p className="text-[10px] text-zinc-500 mt-1">Hold Ctrl (Windows) or Cmd (Mac) to select multiple.</p>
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
                <label className="block text-[11px] font-medium text-zinc-400 mb-1.5">Amount ($)</label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500 text-xs">$</span>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={uploadAmount}
                    onChange={e => setUploadAmount(e.target.value)}
                    placeholder="0.00"
                    className="w-full bg-black/40 border border-white/[0.08] rounded-md pl-6 pr-3 py-1.5 text-xs text-white outline-none focus:border-brand-blue transition-colors"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-zinc-400 mb-1.5">Invoice PDF</label>
                <HistoricalDropzone uploadFile={uploadFile} setUploadFile={setUploadFile} isEditing={!!editingHistoricalInvoiceId} />
              </div>
              <div className="pt-4 border-t border-white/[0.08] flex justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => { setShowUploadModal(false); setEditingHistoricalInvoiceId(null); setUploadFile(null); }}
                  className="px-4 py-2 text-xs font-medium text-zinc-400 hover:text-white transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isUploading}
                  className="px-3 py-1.5 bg-amber-500/20 text-amber-500 border border-amber-500/30 hover:bg-amber-500/30 text-xs font-medium rounded-md h-7 transition-colors disabled:opacity-50"
                >
                  {isUploading ? 'Saving...' : editingHistoricalInvoiceId ? 'Save Changes' : 'Upload'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
{showManualModal && (
        <div className="fixed inset-0 z-[60] flex justify-center p-4 bg-black/60 backdrop-blur-sm overflow-y-auto custom-scrollbar" onClick={() => setShowManualModal(false)}>
          <div className="bg-brand-navy border border-border-subtle rounded-xl shadow-2xl w-full max-w-4xl flex flex-col h-fit my-auto" onClick={(e) => e.stopPropagation()}>
            <div className="p-4 border-b border-border-subtle flex justify-between items-center bg-brand-bg shrink-0">
              <div>
                <h3 className="text-sm font-medium text-[#E6EDF3] mb-2">Manual Invoice Generation</h3>
                <p className="text-xs text-[#8B949E] mt-0">Configure service and timing details for a standalone invoice.</p>
              </div>
              <button 
                onClick={() => setShowManualModal(false)}
                className="w-10 h-10 flex items-center justify-center bg-brand-navy border border-border-subtle hover:border-brand-blue rounded-md text-[#E6EDF3] transition-colors"
              >
                ×
              </button>
            </div>
            
            <div className="overflow-visible flex-1">
              <ManualInvoiceForm 
                token={token} 
                onGenerated={() => fetchInvoices()} 
                onClose={() => setShowManualModal(false)} 
              />
            </div>
          </div>
        </div>
      )}

      <div className="flex flex-col md:flex-row md:justify-between md:items-center gap-2">
        <div className="flex flex-col sm:flex-row sm:items-center space-y-2 sm:space-y-0 sm:space-x-3">
          <h2 className="text-base font-sans font-semibold text-[#E6EDF3] tracking-tight mb-2 md:mb-0">Invoices</h2>
          <div className="flex bg-brand-navy rounded border border-border-subtle p-0.5">
            <button
              onClick={() => setSubTab('active')}
              className={`px-3 py-1 rounded-sm text-xs font-medium transition-colors ${subTab === 'active' ? 'bg-brand-bg text-[#E6EDF3] shadow-sm' : 'text-[#8B949E] hover:text-[#E6EDF3]'}`}
            >
              Active
            </button>
            <button
              onClick={() => setSubTab('sent')}
              className={`px-3 py-1 rounded-sm text-xs font-medium transition-colors ${subTab === 'sent' ? 'bg-brand-bg text-[#E6EDF3] shadow-sm' : 'text-[#8B949E] hover:text-[#E6EDF3]'}`}
            >
              Sent
            </button>
            <button
              onClick={() => setSubTab('paid')}
              className={`px-3 py-1 rounded-sm text-xs font-medium transition-colors ${subTab === 'paid' ? 'bg-brand-bg text-[#E6EDF3] shadow-sm' : 'text-[#8B949E] hover:text-[#E6EDF3]'}`}
            >
              Paid
            </button>
          </div>

          <div className="relative">
            <input
              type="text"
              placeholder="Search invoices..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-7 pr-7 py-1 bg-brand-navy border border-border-subtle rounded-md text-xs text-[#E6EDF3] focus:outline-none focus:ring-1 focus:ring-brand-teal w-44 md:w-56 transition-colors h-7"
            />
            <Search className="w-3.5 h-3.5 absolute left-2 top-1.5 text-[#8B949E]" />
            {searchTerm && (
              <button 
                onClick={() => setSearchTerm('')} 
                className="absolute right-2 top-1 text-[#8B949E] hover:text-[#E6EDF3] text-sm leading-none transition-colors"
                title="Clear search"
              >
                &times;
              </button>
            )}
          </div>
        </div>
        
        <div className="flex flex-wrap items-center gap-2">
          {selectedInvoiceIds.length > 0 && (
            <button
              onClick={handleDeleteBulk}
              className="bg-red-600/20 hover:bg-red-600/40 text-red-400 border border-red-500/30 px-2 py-1 rounded-md text-xs font-medium transition-colors flex items-center shadow-sm h-7"
            >
              <Trash2 className="w-3.5 h-3.5 mr-1.5" />
              Delete ({selectedInvoiceIds.length})
            </button>
          )}
          {selectedInvoiceIds.length > 1 && (
            <button
              onClick={handleMergeInvoices}
              disabled={isMerging}
              className="bg-gradient-to-r from-brand-teal to-brand-green text-white px-2.5 py-1 rounded-md text-xs font-medium transition-colors disabled:opacity-50 flex items-center shadow-sm whitespace-nowrap h-7"
            >
              {isMerging ? 'Merging...' : `Merge (${selectedInvoiceIds.length})`}
            </button>
          )}
          
          <CycleSelector 
            type="invoicing" 
            currentStart={filterStartDate ? format(filterStartDate, 'yyyy-MM-dd') : ''} 
            currentEnd={filterEndDate ? format(filterEndDate, 'yyyy-MM-dd') : ''}
            autoSelectCurrent={false}
            onSelect={(s, e) => {
              if (!s || !e) {
                setFilterStartDate(null);
                setFilterEndDate(null);
              } else {
                setFilterStartDate(new Date(s));
                setFilterEndDate(new Date(e));
              }
            }} 
          />
          <div className="w-28 h-7">
            <CustomDatePicker
              selected={filterStartDate}
              onDateChange={(date) => setFilterStartDate(date)}
              placeholderText="Start Date"
              className="w-full h-full bg-brand-navy border border-border-subtle rounded-md px-2 py-1 text-xs text-[#E6EDF3] focus:outline-none focus:ring-1 focus:ring-brand-teal transition-colors"
              position="bottom"
            />
          </div>
          <div className="w-28 h-7">
            <CustomDatePicker
              selected={filterEndDate}
              onDateChange={(date) => setFilterEndDate(date)}
              placeholderText="End Date"
              className="w-full h-full bg-brand-navy border border-border-subtle rounded-md px-2 py-1 text-xs text-[#E6EDF3] focus:outline-none focus:ring-1 focus:ring-brand-teal transition-colors"
              position="bottom"
            />
          </div>

          <select
            value={filterClient}
            onChange={(e) => setFilterClient(e.target.value)}
            className="pl-2 pr-6 py-1 bg-brand-navy border border-border-subtle rounded-md text-xs text-[#E6EDF3] focus:outline-none focus:ring-1 focus:ring-brand-teal w-40 transition-colors h-7"
          >
            <option value="">All Clients</option>
            {clientsList.map((client, idx) => (
              <option key={idx} value={client}>{client}</option>
            ))}
          </select>

          <select
            value={filterStaff}
            onChange={(e) => setFilterStaff(e.target.value)}
            className="pl-2 pr-6 py-1 bg-brand-navy border border-border-subtle rounded-md text-xs text-[#E6EDF3] focus:outline-none focus:ring-1 focus:ring-brand-teal w-40 transition-colors h-7"
          >
            <option value="">All Staff</option>
            {staffList.map((staff, idx) => (
              <option key={idx} value={staff}>{staff}</option>
            ))}
          </select>

          {subTab === 'active' && (
            <button
              onClick={() => setShowManualModal(true)}
              className="flex items-center px-2 py-1 bg-gradient-to-r from-brand-teal to-brand-green text-white shadow-sm text-xs font-medium rounded-md transition-colors h-7 whitespace-nowrap"
            >
              Generate Invoice
            </button>
          )}
          
          {subTab === 'paid' && (
            <button
              onClick={() => setShowUploadModal(true)}
              className="flex items-center px-2 py-1 bg-gradient-to-r from-brand-teal to-brand-green text-white shadow-sm text-xs font-medium rounded-md transition-colors h-7 whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5 mr-1.5" />
              Upload Historical
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 bg-brand-navy border border-border-subtle rounded-xl overflow-x-auto flex flex-col shadow-sm">
        <div className="flex-1 overflow-auto">
          {loading ? (
            <div className="p-8 text-center text-[#8B949E]">Loading invoices...</div>
          ) : (
            <table className="w-full text-left border-collapse text-xs">
                            <thead>
                <tr className="bg-brand-bg border-b border-border-subtle text-xs uppercase tracking-wider text-[#8B949E] sticky top-0 z-10 transition-colors">
                  <th className="px-3 py-1.5 font-semibold text-[10px] w-12">
                    <input type="checkbox" className="rounded border-border-subtle bg-brand-navy text-brand-teal focus:ring-brand-teal focus:ring-offset-brand-navy" checked={selectedInvoiceIds.length === filteredInvoices.length && filteredInvoices.length > 0} onChange={toggleAllInvoices} />
                  </th>
                  {renderSortableHeader('date', 'Date')}
                  {renderSortableHeader('client', 'Client')}
                  {renderSortableHeader('id', 'Invoice ID')}
                  {renderSortableHeader('staff', 'Staff Member')}
                  {renderSortableHeader('amount', 'Amount')}
                  {renderSortableHeader('status', 'Status')}
                  <th className="px-3 py-1.5 font-semibold text-[10px] text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {paginatedInvoices.map(i => {
                  const isChecked = selectedInvoiceIds.includes(i.id);
                  const firstSelected = invoices.find(inv => inv.id === selectedInvoiceIds[0]);
                  const isDisabled = firstSelected && firstSelected.client_id !== i.client_id && !isChecked;
                  
                  return (
                  <tr key={i.id} className={`transition-colors group ${i.status === 'SENT' ? 'bg-sky-500/10 hover:bg-sky-500/20' : i.status === 'PAID' ? 'bg-brand-green/10 hover:bg-brand-green/20' : 'hover:bg-brand-bg/50'} ${isDisabled ? 'opacity-50' : ''}`}>
                    <td className="px-3 py-1.5 whitespace-nowrap">
                      <input
                        type="checkbox"
                        disabled={!!isDisabled}
                        onClick={(e) => e.stopPropagation()}
                        className="rounded border-border-subtle bg-brand-navy text-brand-teal focus:ring-brand-teal focus:ring-offset-brand-navy disabled:opacity-50"
                        checked={isChecked}
                        onChange={() => toggleInvoiceSelection(i.id)}
                      />
                    </td>
                    <td className="px-3 py-1.5 whitespace-nowrap text-[#E6EDF3]">
                      {(() => {
                        const d = new Date(i.start_time || i.created_at);
                        const day = String(d.getDate()).padStart(2, '0');
                        const month = String(d.getMonth() + 1).padStart(2, '0');
                        const year = d.getFullYear();
                        return `${day}-${month}-${year}`;
                      })()}
                    </td>
                    <td className="px-3 py-1.5 text-[#E6EDF3]">
                      <div className="flex items-center space-x-2 group/copy">
                        <span>{formatPersonName(i.client_first_name, i.client_last_name)}</span>
                        <button onClick={(e) => { e.stopPropagation(); handleCopy(formatPersonName(i.client_first_name, i.client_last_name)); }} className="opacity-0 group-hover/copy:opacity-100 text-[#8B949E] hover:text-[#E6EDF3] transition-all">
                          {copiedText === formatPersonName(i.client_first_name, i.client_last_name) ? <CheckCircle className="w-3.5 h-3.5 text-brand-green" /> : <Copy className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </td>
                    <td className="px-3 py-1.5 whitespace-nowrap font-medium text-[#E6EDF3]">
                      <div className="flex items-center space-x-2 group/copy">
                        <span>{getFallbackInvoiceNumber(i)}</span>
                        <button onClick={(e) => { e.stopPropagation(); handleCopy(getFallbackInvoiceNumber(i)); }} className="opacity-0 group-hover/copy:opacity-100 text-[#8B949E] hover:text-[#E6EDF3] transition-all">
                          {copiedText === getFallbackInvoiceNumber(i) ? <CheckCircle className="w-3.5 h-3.5 text-brand-green" /> : <Copy className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </td>
                    <td className="px-3 py-1.5 text-[#E6EDF3]">
                      {i.staff_first_name ? (
                        <div className="flex items-center space-x-2 group/copy">
                          <span>{formatPersonName(i.staff_first_name, i.staff_last_name)}</span>
                          <button onClick={(e) => { e.stopPropagation(); handleCopy(formatPersonName(i.staff_first_name, i.staff_last_name)); }} className="opacity-0 group-hover/copy:opacity-100 text-[#8B949E] hover:text-[#E6EDF3] transition-all">
                            {copiedText === formatPersonName(i.staff_first_name, i.staff_last_name) ? <CheckCircle className="w-3.5 h-3.5 text-brand-green" /> : <Copy className="w-3.5 h-3.5" />}
                          </button>
                        </div>
                      ) : <span className="text-[#8B949E]">N/A</span>}
                    </td>
                    <td className="px-3 py-1.5 font-medium text-[#E6EDF3]">
                      <div className="flex items-center space-x-2 group/copy">
                        <span>${Number(i.amount).toFixed(2)}</span>
                        <button onClick={(e) => { e.stopPropagation(); handleCopy(`$${Number(i.amount).toFixed(2)}`); }} className="opacity-0 group-hover/copy:opacity-100 text-[#8B949E] hover:text-[#E6EDF3] transition-all">
                          {copiedText === `$${Number(i.amount).toFixed(2)}` ? <CheckCircle className="w-3.5 h-3.5 text-brand-green" /> : <Copy className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </td>
                    <td className="px-3 py-1.5 whitespace-nowrap">
                      <span className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-medium ${
                        i.status === 'PAID' ? 'bg-brand-green/20 text-brand-green border border-brand-green/30' : 
                        i.status === 'SENT' ? 'bg-sky-500/20 text-sky-400 border border-sky-500/30' :
                        'bg-brand-bg text-[#8B949E] border border-border-subtle'
                      }`}>
                        {i.status}
                      </span>
                    </td>
                    <td className="px-3 py-1.5 text-right flex items-center justify-end space-x-1">
                       {subTab === 'active' && (
                         <>
                           {!i.respite_booking_id && i.status === 'GENERATED' && (
                             <button
                               title="Amend Active Invoice"
                               onClick={() => setEditingActiveInvoiceId(i.id)}
                               className="p-1.5 text-zinc-400 hover:text-brand-teal hover:bg-brand-teal/10 rounded-md transition-colors"
                             >
                               <Edit className="w-4 h-4" />
                             </button>
                           )}
                           {i.submission_method && i.submission_method !== 'manual' && (
                             <>
                               {i.submission_method === 'trilogy_form' && i.is_test_mode_enabled === 1 && (
                                 <button
                                   title="Test Trilogy Form (Dry Run)"
                                   onClick={() => handleTestTrilogyInvoice(i.id)}
                                   disabled={isTesting === i.id}
                                   className={`p-1.5 rounded-md transition-colors ${isTesting === i.id ? 'text-amber-500 opacity-30 cursor-not-allowed' : 'text-zinc-400 hover:text-amber-500 hover:bg-amber-500/10'}`}
                                 >
                                   {isTesting === i.id ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Bug className="w-4 h-4" />}
                                 </button>
                               )}
                               <button
                                 title={i.submission_method === 'trilogy_form' ? "Submit to Trilogy Care" : "Email Invoice"}
                                 onClick={() => handleSubmitInvoice(i.id, i.submission_method)}
                                 disabled={isEmailing === i.id}
                                 className={`p-1.5 rounded-md transition-colors ${isEmailing === i.id ? 'text-brand-blue opacity-30 cursor-not-allowed' : 'text-zinc-400 hover:text-brand-blue hover:bg-brand-blue/10'}`}
                               >
                                 {isEmailing === i.id ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Mail className="w-4 h-4" />}
                               </button>
                             </>
                           )}
                           <button
                             title="Sent"
                             onClick={() => handleUpdateStatus(i.id, 'SENT')}
                             className="p-1.5 text-zinc-400 hover:text-brand-blue hover:bg-brand-blue/10 rounded-md transition-colors"
                           >
                             <CheckCircle className="w-4 h-4" />
                           </button>
                         </>
                       )}
                       {subTab === 'sent' && (
                         <>
                           <button
                             title="Mark as Paid"
                             onClick={() => handleUpdateStatus(i.id, 'PAID')}
                             className="p-1.5 text-zinc-400 hover:text-brand-green hover:bg-brand-green/10 rounded-md transition-colors"
                           >
                             <DollarSign className="w-4 h-4" />
                           </button>
                           <button
                             title="Mark as Active"
                             onClick={() => handleUpdateStatus(i.id, 'GENERATED')}
                             className="p-1.5 text-zinc-400 hover:text-amber-400 hover:bg-amber-400/10 rounded-md transition-colors"
                           >
                             <Undo className="w-4 h-4" />
                           </button>
                         </>
                       )}
                       {subTab === 'paid' && (
                         <>
                           <button
                             title="Mark as Unpaid"
                             onClick={() => handleUpdateStatus(i.id, 'GENERATED')}
                             className="p-1.5 text-zinc-400 hover:text-amber-400 hover:bg-amber-400/10 rounded-md transition-colors"
                           >
                             <Undo className="w-4 h-4" />
                           </button>
                           <button
                             title="Delete Invoice"
                             onClick={() => handleDeleteSingle(i.id)}
                             className="p-1.5 text-zinc-400 hover:text-red-400 hover:bg-red-400/10 rounded-md transition-colors"
                           >
                             <Trash2 className="w-4 h-4" />
                           </button>
                         </>
                       )}
                       {i.is_merged === 1 && i.status !== 'SENT' && i.status !== 'PAID' && (
                         <button
                           title="Undo Merge"
                           onClick={() => handleUndoMerge(i.id)}
                           className="p-1.5 text-zinc-400 hover:text-amber-400 hover:bg-amber-400/10 rounded-md transition-colors"
                         >
                           <Undo className="w-4 h-4" />
                         </button>
                       )}
                      {(!i.shift_id && !i.services_json && !i.respite_booking_id && i.status === 'PAID') && (
                        <button
                          title="Edit Historical Invoice"
                          onClick={() => {
                            setEditingHistoricalInvoiceId(i.id);
                            setUploadClientId(String(i.client_id));
                            setUploadAmount(String(i.amount));
                            setUploadDate(i.created_at ? i.created_at.split(' ')[0] : '');
                            
                            if (i.custom_staff_name) {
                              const names = i.custom_staff_name.split(',').map((n: string) => n.trim().toLowerCase());
                              const matchedIds = allDbStaff.filter(s => {
                                const fullName = `${s.first_name || ''} ${s.last_name || ''}`.trim().toLowerCase();
                                return names.includes(fullName);
                              }).map(s => String(s.id));
                              setUploadStaffIds(matchedIds);
                            } else if (i.staff_id) {
                              setUploadStaffIds([String(i.staff_id)]);
                            } else {
                              setUploadStaffIds([]);
                            }
                            
                            setUploadFile(null);
                            setShowUploadModal(true);
                          }}
                          className="p-1.5 text-zinc-400 hover:text-brand-blue hover:bg-brand-blue/10 rounded-md transition-colors"
                        >
                          <Edit className="w-4 h-4" />
                        </button>
                      )}
                       {(i.shift_id || i.services_json || i.is_merged || i.respite_booking_id) && (
                         <button
                           title="Preview Invoice"
                           onClick={() => { setPreviewShiftId(i.shift_id || null); setPreviewInvoiceId(i.id); }}
                           className="p-1.5 text-zinc-400 hover:text-white hover:bg-white/10 rounded-md transition-colors"
                         >
                           <Eye className="w-4 h-4" />
                         </button>
                       )}
                      {i.file_path ? (
                        <button 
                          title="Download PDF"
                          onClick={() => downloadInvoiceById(i.id, i.file_path)}
                          className="p-1.5 text-zinc-400 hover:text-brand-teal hover:bg-brand-teal/10 rounded-md transition-colors"
                        >
                          <Download className="w-4 h-4" />
                        </button>
                      ) : (
                        <span className="p-1.5 w-7 text-transparent"><Download className="w-4 h-4" /></span>
                      )}
                      {i.status !== 'SENT' && i.status !== 'PAID' && (
                        <button
                          title="Delete Invoice"
                          onClick={() => handleDeleteSingle(i.id)}
                          className="p-1.5 text-zinc-400 hover:text-red-400 hover:bg-red-400/10 rounded-md transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </td>
                  </tr>
                );
                })}
                {filteredInvoices.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-3 py-10 text-center text-sm">
                      <div className="flex flex-col items-center justify-center space-y-3">
                        <div className="p-3 bg-[#121214] rounded-full border border-white/[0.08]">
                          <FileText className="w-6 h-6 text-zinc-500" />
                        </div>
                        <div className="text-zinc-400">
                          {filterClient || filterStaff ? `No invoices matching filters.` : 'No invoices generated yet.'}
                        </div>
                        {!(filterClient || filterStaff) && <div className="text-xs text-zinc-500">Invoices are automatically created when shifts are marked COMPLETED.</div>}
                      </div>
                    </td>
                  </tr>
                )}

              </tbody>
            </table>
          )}
        </div>
        
        {/* Pagination Controls */}
        {!loading && sortedInvoices.length > 0 && (
          <div className="flex items-center justify-between px-3 py-1.5 border-t border-border-subtle bg-brand-bg">
            <div className="flex items-center space-x-2 text-xs text-[#8B949E]">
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
            <div className="flex items-center space-x-4 text-xs text-[#8B949E]">
              <span>
                {((page - 1) * pageSize) + 1}-{Math.min(page * pageSize, sortedInvoices.length)} of {sortedInvoices.length}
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


        {/* Statistics Footer */}
        <div className="border-t border-[#30363D] bg-brand-navy px-4 py-3 rounded-b-xl flex flex-col sm:flex-row justify-between items-center gap-2 text-xs sm:text-sm">
          {selectedCount > 0 ? (
            <div className="bg-brand-teal/10 border border-brand-teal/30 px-4 py-2 rounded-lg flex items-center space-x-3 text-brand-teal self-start sm:self-center">
              <div className="w-2 h-2 rounded-full bg-brand-teal animate-pulse" />
              <div className="flex flex-col text-xs sm:text-sm">
                <span className="font-semibold">{selectedCount} Selected</span>
                <span className="text-zinc-400 text-xs mt-0.5">Total Value: ${selectedAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
              </div>
            </div>
          ) : (
            <div className="hidden sm:block" />
          )}

          <div className="flex flex-wrap items-center justify-end gap-6 w-full sm:w-auto">
            <div className="flex flex-col items-end">
              <span className="text-[10px] sm:text-[11px] font-medium text-zinc-500 uppercase tracking-widest">Total Invoices</span>
              <span className="text-base sm:text-lg font-semibold text-[#E6EDF3] mt-0.5">{filteredInvoices.length}</span>
            </div>
            <div className="h-8 w-[1px] bg-[#30363D] hidden sm:block" />
            <div className="flex flex-col items-end">
              <span className="text-[10px] sm:text-[11px] font-medium text-zinc-500 uppercase tracking-widest font-sans">Grand Total</span>
              <span className="text-base sm:text-lg font-bold text-brand-green mt-0.5">${totalAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
            </div>
            <div className="h-8 w-[1px] bg-[#30363D] hidden sm:block" />
            <div className="flex flex-col items-end">
              <span className="text-[10px] sm:text-[11px] font-medium text-zinc-500 uppercase tracking-widest">Average Value</span>
              <span className="text-base sm:text-lg font-semibold text-[#E6EDF3] mt-0.5">${averageAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
            </div>
          </div>
        </div>
      </div>
      
      {(previewShiftId || previewInvoiceId) && (
        <InvoicePreviewModal
          shiftId={previewShiftId} invoiceId={previewInvoiceId}
          onClose={() => { setPreviewShiftId(null); setPreviewInvoiceId(null); }}
        />
      )}
      {editingActiveInvoiceId !== null && (
        <EditActiveInvoiceModal
          invoiceId={editingActiveInvoiceId}
          token={token}
          onClose={() => setEditingActiveInvoiceId(null)}
          onSaved={(summaryMsg) => {
            fetchInvoices(true);
            clearToastTimer();
            setIsToastExpanded(false);
            setToastLogs([]);
            setToastMessage('Active Invoice Amended');
            setToastSubtext(summaryMsg);
            toastTimerRef.current = setTimeout(() => {
              setToastMessage(null);
              setToastSubtext(null);
            }, 5000);
          }}
        />
      )}
      </div>
      )}
    </div>
  );
}
