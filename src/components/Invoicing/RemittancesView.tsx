import { useDropzone } from 'react-dropzone';
import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { Download, X, Upload, Copy, ChevronUp, ChevronDown, CheckCircle, Search, Trash2, Eye, Edit2, FileText, Plus, RefreshCw, Mail, Send, AlertCircle, Building2, ShieldCheck, UserPlus, CheckCircle2, Save } from 'lucide-react';
import CustomDatePicker from '../ui/CustomDatePicker';
import RemittancePreviewModal from "./RemittancePreviewModal";
import { useLocalStorage } from '../../hooks/useLocalStorage';

interface RemittanceLineItem {
  description: string;
  quantity: string;
  unitAmount: string;
  gstType: '10% Incl' | '10%' | 'GST Free';
}

function GenerateRemittanceForm({
  token,
  onGenerated,
  onClose,
  editData,
}: {
  token: string | null;
  onGenerated: (result?: { emailed?: boolean; sentTo?: string | null; emailError?: string | null; remittanceNumber?: string; createdSupplierName?: string }) => void;
  onClose: () => void;
  editData?: any;
}) {
  const todayStr = new Date().toISOString().split('T')[0];

  const initialLineItems = React.useMemo<RemittanceLineItem[]>(() => {
    if (editData?.services_json) {
      try {
        const parsed = typeof editData.services_json === 'string' ? JSON.parse(editData.services_json) : editData.services_json;
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed.map((s: any) => {
            const rawGst = s.gstType || (s.hasGst ? '10%' : 'GST Free');
            const normalizedGst: '10% Incl' | '10%' | 'GST Free' =
              rawGst === '10% Incl' ? '10% Incl' : rawGst === '10%' || rawGst === 'GST 10%' ? '10%' : 'GST Free';
            return {
              description: String(s.description || s.serviceName || s.name || s.customName || ''),
              quantity: String(s.quantity ?? s.qty ?? s.qtyOverride ?? '1'),
              unitAmount: String(s.unitAmount ?? s.rate ?? s.rateOverride ?? s.customRate ?? ''),
              gstType: normalizedGst,
            };
          });
        }
      } catch {}
    }
    return [{ description: '', quantity: '1', unitAmount: '', gstType: '10% Incl' }];
  }, [editData]);

  const initialGstMode = React.useMemo<'10% Incl' | '10%' | 'GST Free'>(() => {
    const first = initialLineItems[0]?.gstType;
    return first || '10% Incl';
  }, [initialLineItems]);

  const initialDate = React.useMemo(() => {
    if (editData?.services_json) {
      try {
        const parsed = typeof editData.services_json === 'string' ? JSON.parse(editData.services_json) : editData.services_json;
        if (Array.isArray(parsed) && parsed[0]?.date) return String(parsed[0].date).split('T')[0];
      } catch {}
    }
    if (editData?.activity_date) return String(editData.activity_date).split('T')[0].split(' ')[0];
    if (editData?.created_at) return String(editData.created_at).split('T')[0].split(' ')[0];
    return todayStr;
  }, [editData, todayStr]);

  const legacyCustomName = editData
    ? editData.supplier_id
      ? ''
      : editData.custom_business_name || editData.custom_payee_name || `${editData.client_first_name || ''} ${editData.client_last_name || ''}`.trim()
    : '';

  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [clientNames, setClientNames] = useState<string[]>([]);
  const [loadingOptions, setLoadingOptions] = useState(true);

  const [supplierId, setSupplierId] = useState<string>(
    editData ? (editData.supplier_id ? String(editData.supplier_id) : 'custom') : ''
  );
  const [customSupplierName, setCustomSupplierName] = useState<string>(legacyCustomName);
  const [customSupplierEmail, setCustomSupplierEmail] = useState<string>(editData?.payee_email || '');
  const [customSupplierAbn, setCustomSupplierAbn] = useState<string>(editData?.payee_abn || '');
  const [saveAsSupplier, setSaveAsSupplier] = useState<boolean>(false);

  const [date, setDate] = useState<string>(initialDate);
  const [gstMode, setGstMode] = useState<'10% Incl' | '10%' | 'GST Free'>(initialGstMode);
  const [invoiceReference, setInvoiceReference] = useState<string>(editData?.invoice_reference || '');
  const [transactionReference, setTransactionReference] = useState<string>(editData?.transaction_reference || '');
  const [clientReference, setClientReference] = useState<string>(editData?.client_reference || '');
  const [lineItems, setLineItems] = useState<RemittanceLineItem[]>(initialLineItems);
  const [attachments, setAttachments] = useState<File[]>([]);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const [submittingMode, setSubmittingMode] = useState<'generate' | 'email' | null>(null);
  const [errorMsg, setErrorMsg] = useState<string>('');

  useEffect(() => {
    if (!token) return;
    setLoadingOptions(true);
    Promise.all([
      fetch('/api/suppliers', { headers: { Authorization: `Bearer ${token}` } }).then(r => (r.ok ? r.json() : [])).catch(() => []),
      fetch('/api/invoices/form-data', { headers: { Authorization: `Bearer ${token}` } }).then(r => (r.ok ? r.json() : null)).catch(() => null),
    ])
      .then(([supData, formData]) => {
        if (Array.isArray(supData)) {
          setSuppliers(supData.filter((s: any) => s.status !== 'INACTIVE' && s.status !== 'ARCHIVED'));
        }
        if (formData && Array.isArray(formData.clients)) {
          const names = formData.clients
            .map((c: any) => `${c.first_name || ''} ${c.last_name || ''}`.trim())
            .filter(Boolean);
          setClientNames(names);
        }
      })
      .finally(() => setLoadingOptions(false));
  }, [token]);

  const isCustomSupplier = supplierId === 'custom';
  const selectedSupplier = React.useMemo(
    () => (!isCustomSupplier ? suppliers.find(s => String(s.id) === String(supplierId)) || null : null),
    [suppliers, supplierId, isCustomSupplier]
  );

  const effectiveEmail = isCustomSupplier
    ? customSupplierEmail.trim()
    : String(selectedSupplier?.email || editData?.payee_email || '').trim();
  const hasValidEmail = Boolean(effectiveEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(effectiveEmail));

  const handleGstModeChange = (nextGst: '10% Incl' | '10%' | 'GST Free') => {
    setGstMode(nextGst);
    setLineItems(prev => prev.map(item => ({ ...item, gstType: nextGst })));
  };

  const addLineItem = () => {
    setLineItems(prev => [...prev, { description: '', quantity: '1', unitAmount: '', gstType: gstMode }]);
  };

  const removeLineItem = (idx: number) => {
    if (lineItems.length <= 1) return;
    setLineItems(prev => prev.filter((_, i) => i !== idx));
  };

  const updateLineItem = (idx: number, field: keyof RemittanceLineItem, value: string) => {
    setLineItems(prev => {
      const next = [...prev];
      (next[idx] as any)[field] = value;
      return next;
    });
  };

  const totals = React.useMemo(() => {
    let subtotal = 0;
    let gst = 0;
    for (const line of lineItems) {
      const qty = Math.max(0, Number(line.quantity || 0));
      const unit = Math.max(0, Number(line.unitAmount || 0));
      const raw = Math.round(qty * unit * 100) / 100;
      if (line.gstType === '10% Incl') {
        const g = Math.round((raw / 11) * 100) / 100;
        subtotal += Math.round((raw - g) * 100) / 100;
        gst += g;
      } else if (line.gstType === '10%') {
        const g = Math.round(raw * 0.1 * 100) / 100;
        subtotal += raw;
        gst += g;
      } else {
        subtotal += raw;
      }
    }
    subtotal = Math.round(subtotal * 100) / 100;
    gst = Math.round(gst * 100) / 100;
    return { subtotal, gst, total: Math.round((subtotal + gst) * 100) / 100 };
  }, [lineItems]);

  const handleSubmit = async (sendEmailNow: boolean) => {
    setErrorMsg('');
    if (!supplierId) {
      setErrorMsg('Please select a Supplier or choose Custom Supplier.');
      return;
    }
    if (isCustomSupplier && !customSupplierName.trim()) {
      setErrorMsg('Please enter a Custom Supplier / Payee name.');
      return;
    }
    if (isCustomSupplier && customSupplierEmail.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customSupplierEmail.trim())) {
      setErrorMsg('Please enter a valid email address for the custom supplier.');
      return;
    }
    if (sendEmailNow && !hasValidEmail) {
      setErrorMsg('A valid supplier email address is required to email the remittance right away.');
      return;
    }
    const validLines = lineItems.filter(l => l.description.trim() && Number(l.quantity) > 0 && Number(l.unitAmount) > 0);
    if (validLines.length === 0) {
      setErrorMsg('Please enter at least one line item with a description and amount greater than $0.');
      return;
    }

    setSubmittingMode(sendEmailNow ? 'email' : 'generate');
    try {
      const fd = new FormData();
      fd.append('supplierId', supplierId);
      if (isCustomSupplier) {
        fd.append('customSupplierName', customSupplierName.trim());
        if (customSupplierEmail.trim()) fd.append('customSupplierEmail', customSupplierEmail.trim());
        if (customSupplierAbn.trim()) fd.append('customSupplierAbn', customSupplierAbn.trim());
        fd.append('saveAsSupplier', saveAsSupplier ? 'true' : 'false');
      }
      fd.append('date', date);
      fd.append('gstMode', gstMode);
      if (invoiceReference.trim()) fd.append('invoiceReference', invoiceReference.trim());
      if (transactionReference.trim()) fd.append('transactionReference', transactionReference.trim());
      if (clientReference.trim()) fd.append('clientReference', clientReference.trim());
      fd.append('sendEmailNow', sendEmailNow ? 'true' : 'false');
      if (editData?.id) {
        fd.append('remittanceId', String(editData.id));
        if (editData.remittance_number) {
          fd.append('remittanceNumber', String(editData.remittance_number));
        }
      }
      fd.append(
        'lineItems',
        JSON.stringify(
          validLines.map(l => ({
            description: l.description.trim(),
            quantity: Number(l.quantity || 1),
            unitAmount: Number(l.unitAmount || 0),
            gstType: l.gstType || gstMode,
          }))
        )
      );
      attachments.forEach(file => fd.append('attachments', file));

      const res = await fetch('/api/remittances/manual?folderPath=Invoices/Attachments', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: fd,
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(data.error || 'Failed to generate remittance.');
        return;
      }

      onGenerated({
        emailed: Boolean(data.emailed),
        sentTo: data.sentTo || null,
        emailError: data.emailError || null,
        remittanceNumber: data.remittance?.remittance_number,
        createdSupplierName: data.createdSupplier?.company_name,
      });
      onClose();
    } catch (err) {
      console.error(err);
      setErrorMsg('Network error while generating remittance.');
    } finally {
      setSubmittingMode(null);
    }
  };

  return (
    <div className="flex flex-col max-h-[82vh]">
      <div className="p-5 overflow-y-auto space-y-4 custom-scrollbar">
        {errorMsg && (
          <div className="p-3 bg-rose-500/10 border border-rose-500/30 rounded-lg text-xs text-rose-300 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Row 1: Supplier / Custom Supplier & Payment Metadata */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-[11px] font-semibold text-[#8B949E] uppercase tracking-wider">
                Supplier / Payee *
              </label>
              <button
                type="button"
                onClick={() => {
                  if (isCustomSupplier) {
                    setSupplierId('');
                  } else {
                    setSupplierId('custom');
                  }
                }}
                className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded border transition-colors cursor-pointer ${
                  isCustomSupplier
                    ? 'bg-brand-teal/15 text-brand-teal border-brand-teal/30'
                    : 'bg-brand-bg text-zinc-300 border-border-subtle hover:border-brand-teal/40 hover:text-white'
                }`}
              >
                <UserPlus className="w-3 h-3" />
                <span>{isCustomSupplier ? 'Using Custom Supplier' : '+ Custom Supplier'}</span>
              </button>
            </div>

            <select
              value={supplierId}
              onChange={e => setSupplierId(e.target.value)}
              disabled={loadingOptions}
              className="w-full bg-brand-bg border border-border-subtle rounded-lg px-3 py-2 text-xs text-[#E6EDF3] outline-none focus:border-brand-teal"
            >
              <option value="">{loadingOptions ? 'Loading suppliers...' : 'Select Supplier...'}</option>
              <option value="custom">+ Custom / One-Off Supplier</option>
              {suppliers.map(s => (
                <option key={s.id} value={s.id}>
                  {s.company_name}{s.contractor_type ? ` (${s.contractor_type})` : ''}
                </option>
              ))}
            </select>

            {selectedSupplier && (
              <div className="mt-2 p-2.5 bg-brand-bg/80 border border-border-subtle rounded-lg text-[11px] space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-zinc-300 flex items-center gap-1.5">
                    <Mail className="w-3 h-3 text-zinc-400" />
                    {selectedSupplier.email || <span className="text-amber-400">No email saved</span>}
                  </span>
                  {selectedSupplier.abn && (
                    <span className="text-[10px] text-[#8B949E] font-mono">ABN {selectedSupplier.abn}</span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-3 text-[10px] text-[#8B949E]">
                  <span>
                    Bank:{' '}
                    {selectedSupplier.bank_bsb && selectedSupplier.bank_acc ? (
                      <span className="text-zinc-300 font-mono">
                        BSB {selectedSupplier.bank_bsb} • Acc {selectedSupplier.bank_acc}
                      </span>
                    ) : (
                      <span className="text-zinc-500">Not set</span>
                    )}
                  </span>
                  {selectedSupplier.xero_contact_id && (
                    <span className="text-sky-400 flex items-center gap-1">
                      <Building2 className="w-3 h-3" /> Linked to Xero
                    </span>
                  )}
                </div>
              </div>
            )}

            {isCustomSupplier && (
              <div className="mt-2 p-3 bg-brand-bg/90 border border-brand-teal/25 rounded-lg space-y-2.5">
                <div>
                  <label className="block text-[10px] font-semibold text-[#8B949E] uppercase tracking-wider mb-1">
                    Custom Supplier / Payee Name *
                  </label>
                  <input
                    type="text"
                    value={customSupplierName}
                    onChange={e => setCustomSupplierName(e.target.value)}
                    placeholder="e.g. Geraldton Plumbing Services"
                    className="w-full bg-brand-navy border border-border-subtle rounded-md px-2.5 py-1.5 text-xs text-[#E6EDF3] outline-none focus:border-brand-teal"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[10px] font-semibold text-[#8B949E] uppercase tracking-wider mb-1">
                      Email (Optional)
                    </label>
                    <input
                      type="email"
                      value={customSupplierEmail}
                      onChange={e => setCustomSupplierEmail(e.target.value)}
                      placeholder="accounts@supplier.com.au"
                      className="w-full bg-brand-navy border border-border-subtle rounded-md px-2.5 py-1.5 text-xs text-[#E6EDF3] outline-none focus:border-brand-teal"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-semibold text-[#8B949E] uppercase tracking-wider mb-1">
                      ABN (Optional)
                    </label>
                    <input
                      type="text"
                      value={customSupplierAbn}
                      onChange={e => setCustomSupplierAbn(e.target.value)}
                      placeholder="12 345 678 901"
                      className="w-full bg-brand-navy border border-border-subtle rounded-md px-2.5 py-1.5 text-xs text-[#E6EDF3] font-mono outline-none focus:border-brand-teal"
                    />
                  </div>
                </div>
                <label className="flex items-start gap-2 pt-0.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={saveAsSupplier}
                    onChange={e => setSaveAsSupplier(e.target.checked)}
                    className="mt-0.5 rounded border-border-subtle bg-brand-navy text-brand-teal focus:ring-brand-teal"
                  />
                  <span className="text-[11px] text-zinc-300 leading-snug">
                    Save to <strong className="text-white">Suppliers</strong> directory for future use
                    <span className="block text-[10px] text-[#8B949E]">
                      Defaults to Xero code 320 (Direct Client Costs) with Auto-Send Remittance OFF.
                    </span>
                  </span>
                </label>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 content-start">
            <div>
              <label className="block text-[11px] font-semibold text-[#8B949E] uppercase tracking-wider mb-1.5">
                Supplier Invoice / Bill #
              </label>
              <input
                type="text"
                value={invoiceReference}
                onChange={e => setInvoiceReference(e.target.value)}
                placeholder="e.g. INV-10492 (Optional)"
                className="w-full bg-brand-bg border border-border-subtle rounded-lg px-3 py-2 text-xs text-[#E6EDF3] font-mono outline-none focus:border-brand-teal"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#8B949E] uppercase tracking-wider mb-1.5">
                Payment / EFT Reference
              </label>
              <input
                type="text"
                value={transactionReference}
                onChange={e => setTransactionReference(e.target.value)}
                placeholder="Receipt No. or EFT Ref"
                className="w-full bg-brand-bg border border-border-subtle rounded-lg px-3 py-2 text-xs text-[#E6EDF3] outline-none focus:border-brand-teal"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#8B949E] uppercase tracking-wider mb-1.5">
                Payment Date *
              </label>
              <CustomDatePicker
                position="bottom"
                value={date}
                onChange={e => setDate(e.target.value)}
                className="w-full bg-brand-bg border border-border-subtle rounded-lg px-3 py-2 text-xs text-[#E6EDF3] font-mono outline-none focus:border-brand-teal"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#8B949E] uppercase tracking-wider mb-1.5">
                GST Treatment
              </label>
              <select
                value={gstMode}
                onChange={e => handleGstModeChange(e.target.value as any)}
                className="w-full bg-brand-bg border border-border-subtle rounded-lg px-3 py-2 text-xs text-[#E6EDF3] outline-none focus:border-brand-teal"
              >
                <option value="10% Incl">10% GST (Tax Inclusive)</option>
                <option value="10%">+10% GST (Tax Exclusive)</option>
                <option value="GST Free">GST Free (Exempt)</option>
              </select>
            </div>
          </div>
        </div>

        {/* Row 2: Strictly Isolated Optional Client / Job Label */}
        <div>
          <label className="block text-[11px] font-semibold text-[#8B949E] uppercase tracking-wider mb-1.5">
            Client / Job Label (Optional)
          </label>
          <input
            type="text"
            list="manual-remittance-client-ref-suggestions"
            value={clientReference}
            onChange={e => setClientReference(e.target.value)}
            placeholder="Optional note or client name for your reference"
            className="w-full bg-brand-bg border border-border-subtle rounded-lg px-3 py-2 text-xs text-[#E6EDF3] outline-none focus:border-brand-teal"
          />
          <datalist id="manual-remittance-client-ref-suggestions">
            {clientNames.map(n => (
              <option key={n} value={n} />
            ))}
          </datalist>
          <p className="text-[10px] text-emerald-400/90 mt-1 flex items-center gap-1">
            <ShieldCheck className="w-3 h-3 shrink-0" />
            <span>Reference label only — never linked to any client&apos;s budget.</span>
          </p>
        </div>

        {/* Row 3: Clean Pay-Bill-Style Line Items */}
        <div className="space-y-2 pt-1">
          <div className="flex items-center justify-between">
            <label className="text-[11px] font-semibold text-[#8B949E] uppercase tracking-wider">
              Remittance Line Items
            </label>
            <button
              type="button"
              onClick={addLineItem}
              className="flex items-center gap-1 text-[11px] font-semibold text-brand-teal hover:text-white bg-brand-teal/10 hover:bg-brand-teal/20 border border-brand-teal/25 px-2.5 py-1 rounded-md transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add Line
            </button>
          </div>

          <div className="space-y-2">
            {lineItems.map((item, idx) => (
              <div
                key={idx}
                className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center bg-brand-bg border border-border-subtle rounded-lg p-2.5"
              >
                <div className="sm:col-span-5">
                  <input
                    type="text"
                    placeholder="Item / service description *"
                    value={item.description}
                    onChange={e => updateLineItem(idx, 'description', e.target.value)}
                    className="w-full bg-brand-navy border border-border-subtle rounded px-2.5 py-1.5 text-xs text-[#E6EDF3] outline-none focus:border-brand-teal"
                  />
                </div>
                <div className="sm:col-span-2">
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    placeholder="Qty"
                    value={item.quantity}
                    onChange={e => updateLineItem(idx, 'quantity', e.target.value)}
                    className="w-full bg-brand-navy border border-border-subtle rounded px-2 py-1.5 text-xs text-[#E6EDF3] font-mono outline-none focus:border-brand-teal"
                  />
                </div>
                <div className="sm:col-span-2">
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="Unit $"
                    value={item.unitAmount}
                    onChange={e => updateLineItem(idx, 'unitAmount', e.target.value)}
                    className="w-full bg-brand-navy border border-border-subtle rounded px-2 py-1.5 text-xs text-[#E6EDF3] font-mono outline-none focus:border-brand-teal"
                  />
                </div>
                <div className="sm:col-span-2">
                  <select
                    value={item.gstType}
                    onChange={e => updateLineItem(idx, 'gstType', e.target.value)}
                    className="w-full bg-brand-navy border border-border-subtle rounded px-2 py-1.5 text-[11px] text-[#E6EDF3] outline-none focus:border-brand-teal"
                  >
                    <option value="10% Incl">10% Incl</option>
                    <option value="10%">+10% GST</option>
                    <option value="GST Free">GST Free</option>
                  </select>
                </div>
                <div className="sm:col-span-1 flex justify-end">
                  <button
                    type="button"
                    onClick={() => removeLineItem(idx)}
                    disabled={lineItems.length <= 1}
                    className="p-1.5 text-zinc-500 hover:text-rose-400 disabled:opacity-30 transition-colors"
                    title="Remove line"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Row 4: Supporting Attachments & Live Totals */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-border-subtle items-start">
          <div>
            <label className="block text-[11px] font-semibold text-[#8B949E] uppercase tracking-wider mb-1.5">
              Supporting Attachments (Optional)
            </label>
            <div
              className="px-3 py-3 bg-brand-bg border border-dashed border-white/15 hover:border-brand-teal/50 rounded-lg cursor-pointer transition-colors"
              onDragOver={e => e.preventDefault()}
              onDrop={e => {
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
                onChange={e => {
                  if (e.target.files && e.target.files.length > 0) {
                    setAttachments(prev => [...prev, ...Array.from(e.target.files!)]);
                  }
                }}
              />
              <div className="flex items-center gap-2 text-xs text-zinc-300">
                <Upload className="w-4 h-4 text-brand-teal shrink-0" />
                <span>Drag &amp; drop receipts/invoices here, or click to select</span>
              </div>
              {attachments.length > 0 && (
                <div className="mt-2 flex flex-col gap-1">
                  {attachments.map((f, i) => (
                    <div
                      key={i}
                      className="flex justify-between items-center bg-white/[0.04] px-2 py-1 rounded text-[11px]"
                      onClick={e => e.stopPropagation()}
                    >
                      <span className="text-zinc-300 truncate flex-1 mr-2">{f.name}</span>
                      <button
                        type="button"
                        className="text-rose-400 hover:text-rose-300"
                        onClick={() => setAttachments(prev => prev.filter((_, idx) => idx !== i))}
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="bg-brand-bg border border-border-subtle rounded-lg p-3.5 space-y-1.5 text-xs">
            <div className="flex justify-between text-[#8B949E]">
              <span>Subtotal (Excl. GST):</span>
              <span className="font-mono text-[#E6EDF3]">${totals.subtotal.toFixed(2)}</span>
            </div>
            <div className="flex justify-between text-[#8B949E]">
              <span>GST (10%):</span>
              <span className="font-mono text-amber-400">${totals.gst.toFixed(2)}</span>
            </div>
            <div className="flex justify-between pt-2 border-t border-border-subtle text-sm font-bold text-white">
              <span>Total Remittance Paid:</span>
              <span className="font-mono text-brand-teal">${totals.total.toFixed(2)} AUD</span>
            </div>
          </div>
        </div>
      </div>

      {/* Footer Actions */}
      <div className="px-5 py-3.5 border-t border-border-subtle bg-brand-bg rounded-b-xl flex flex-wrap items-center justify-between gap-2.5 shrink-0">
        <div className="text-[11px] text-[#8B949E]">
          {hasValidEmail ? (
            <span className="inline-flex items-center gap-1.5 text-emerald-400">
              <CheckCircle2 className="w-3.5 h-3.5" /> Ready to email: <span className="font-mono">{effectiveEmail}</span>
            </span>
          ) : (
            <span>No email set — you can still generate the PDF and email it later.</span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onClose}
            disabled={submittingMode !== null}
            className="px-4 py-2 text-xs font-medium text-[#8B949E] hover:text-white transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={submittingMode !== null}
            onClick={() => handleSubmit(false)}
            className="px-4 py-2 bg-brand-navy hover:bg-zinc-800 border border-border-subtle text-[#E6EDF3] text-xs font-semibold rounded-lg flex items-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer"
          >
            {submittingMode === 'generate' ? (
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Save className="w-3.5 h-3.5" />
            )}
            <span>{submittingMode === 'generate' ? 'Generating...' : editData ? 'Save Changes' : 'Generate Remittance'}</span>
          </button>
          <button
            type="button"
            disabled={submittingMode !== null || !hasValidEmail}
            onClick={() => handleSubmit(true)}
            title={hasValidEmail ? `Generate PDF and email immediately to ${effectiveEmail}` : 'Add a valid supplier email address to enable instant sending'}
            className="px-4 py-2 bg-gradient-to-r from-brand-teal to-brand-green hover:opacity-95 text-white text-xs font-semibold rounded-lg flex items-center gap-1.5 shadow-md transition-opacity disabled:opacity-40 cursor-pointer"
          >
            {submittingMode === 'email' ? (
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Send className="w-3.5 h-3.5" />
            )}
            <span>{submittingMode === 'email' ? 'Generating & Emailing...' : 'Generate & Email Remittance'}</span>
          </button>
        </div>
      </div>
    </div>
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
        <div
          className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-5 bg-black/75 backdrop-blur-sm overflow-y-auto"
          onClick={() => { setShowGenerateModal(false); setEditingRemittance(null); }}
        >
          <div
            className="bg-brand-navy border border-border-subtle rounded-xl shadow-2xl w-full max-w-4xl flex flex-col max-h-[92vh] my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-border-subtle bg-brand-bg rounded-t-xl flex items-center justify-between shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-brand-teal/15 border border-brand-teal/30 flex items-center justify-center text-brand-teal">
                  <FileText className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-semibold text-[#E6EDF3] leading-tight">
                    {editingRemittance ? 'Edit Remittance Advice' : 'Generate Remittance Advice'}
                  </h3>
                  <p className="text-xs text-[#8B949E] mt-0.5">
                    Create a branded Remittance PDF for a Supplier or Custom Supplier, with optional instant emailing.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => { setShowGenerateModal(false); setEditingRemittance(null); }}
                className="p-2 text-[#8B949E] hover:text-white hover:bg-white/[0.06] rounded-lg transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            
            <div className="overflow-hidden flex-1">
              <GenerateRemittanceForm
                token={token}
                editData={editingRemittance}
                onGenerated={(result) => {
                  fetchRemittances();
                  fetchClientsAndSaved();
                  if (result?.emailed) {
                    setEmailFeedback({
                      type: 'success',
                      text: `Remittance ${result.remittanceNumber || ''} generated and emailed to ${result.sentTo || 'supplier'}${result.createdSupplierName ? ` (${result.createdSupplierName} also saved to Suppliers)` : ''}.`,
                    });
                  } else if (result?.emailError) {
                    setEmailFeedback({
                      type: 'error',
                      text: `Remittance ${result.remittanceNumber || ''} was generated, but emailing failed: ${result.emailError}`,
                    });
                  } else if (result?.createdSupplierName) {
                    setEmailFeedback({
                      type: 'success',
                      text: `Remittance ${result.remittanceNumber || ''} generated and "${result.createdSupplierName}" was added to Suppliers.`,
                    });
                  }
                }}
                onClose={() => { setShowGenerateModal(false); setEditingRemittance(null); }}
              />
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
