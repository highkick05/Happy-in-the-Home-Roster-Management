import React, { useState, useEffect, useMemo } from 'react';
import { X, Plus, Trash2, Upload, FileText, Send, Save, AlertCircle, CheckCircle2, Mail, ShieldCheck, Building2 } from 'lucide-react';
import CustomDatePicker from '../ui/CustomDatePicker';

interface PayBillModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved: (message?: string) => void;
  token: string | null;
}

interface BillLineItem {
  description: string;
  quantity: string;
  unitAmount: string;
  accountCode: string;
  gstType: string;
}

export default function PayBillModal({ isOpen, onClose, onSaved, token }: PayBillModalProps) {
  const todayStr = new Date().toISOString().split('T')[0];
  const defaultDueStr = new Date(Date.now() + 14 * 86400000).toISOString().split('T')[0];

  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [clientNames, setClientNames] = useState<string[]>([]);
  const [xeroExpenseAccounts, setXeroExpenseAccounts] = useState<Array<{ code: string; name: string }>>([]);
  const [loadingOptions, setLoadingOptions] = useState(false);

  const [supplierId, setSupplierId] = useState('');
  const [billNumber, setBillNumber] = useState('');
  const [issueDate, setIssueDate] = useState(todayStr);
  const [dueDate, setDueDate] = useState(defaultDueStr);
  const [gstMode, setGstMode] = useState<'10% Incl' | '10%' | 'GST Free'>('10% Incl');
  const [accountCode, setAccountCode] = useState('320');
  const [reference, setReference] = useState('');
  const [clientReference, setClientReference] = useState('');
  const [notes, setNotes] = useState('');
  const [attachment, setAttachment] = useState<File | null>(null);
  const [lineItems, setLineItems] = useState<BillLineItem[]>([
    { description: '', quantity: '1', unitAmount: '', accountCode: '320', gstType: '10% Incl' },
  ]);

  const [submittingMode, setSubmittingMode] = useState<'draft' | 'xero' | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!isOpen || !token) return;
    setErrorMsg('');
    setLoadingOptions(true);

    Promise.all([
      fetch('/api/suppliers', { headers: { Authorization: `Bearer ${token}` } }).then(r => (r.ok ? r.json() : [])).catch(() => []),
      fetch('/api/xero/accounts', { headers: { Authorization: `Bearer ${token}` } }).then(r => (r.ok ? r.json() : null)).catch(() => null),
      fetch('/api/invoices/form-data', { headers: { Authorization: `Bearer ${token}` } }).then(r => (r.ok ? r.json() : null)).catch(() => null),
    ]).then(([supData, accData, formData]) => {
      if (Array.isArray(supData)) {
        setSuppliers(supData.filter((s: any) => s.status !== 'INACTIVE' && s.status !== 'ARCHIVED'));
      }
      if (accData?.success && Array.isArray(accData.expenseAccounts)) {
        setXeroExpenseAccounts(accData.expenseAccounts.map((a: any) => ({ code: a.code, name: a.name })));
      }
      if (formData && Array.isArray(formData.clients)) {
        const names = formData.clients
          .map((c: any) => `${c.first_name || ''} ${c.last_name || ''}`.trim())
          .filter(Boolean);
        setClientNames(names);
      }
    }).finally(() => setLoadingOptions(false));
  }, [isOpen, token]);

  const selectedSupplier = useMemo(
    () => suppliers.find(s => String(s.id) === String(supplierId)) || null,
    [suppliers, supplierId]
  );

  const handleSupplierChange = (newId: string) => {
    setSupplierId(newId);
    const sup = suppliers.find(s => String(s.id) === newId);
    const nextCode = sup?.default_expense_account_code || '320';
    setAccountCode(nextCode);
    setLineItems(prev => prev.map(item => ({ ...item, accountCode: nextCode })));
  };

  const handleGstModeChange = (nextGst: '10% Incl' | '10%' | 'GST Free') => {
    setGstMode(nextGst);
    setLineItems(prev => prev.map(item => ({ ...item, gstType: nextGst })));
  };

  const handleAccountCodeChange = (nextCode: string) => {
    setAccountCode(nextCode);
    setLineItems(prev => prev.map(item => ({ ...item, accountCode: nextCode })));
  };

  const addLineItem = () => {
    setLineItems(prev => [
      ...prev,
      { description: '', quantity: '1', unitAmount: '', accountCode, gstType: gstMode },
    ]);
  };

  const removeLineItem = (idx: number) => {
    if (lineItems.length <= 1) return;
    setLineItems(prev => prev.filter((_, i) => i !== idx));
  };

  const updateLineItem = (idx: number, field: keyof BillLineItem, val: string) => {
    setLineItems(prev => {
      const next = [...prev];
      next[idx] = { ...next[idx], [field]: val };
      return next;
    });
  };

  const totals = useMemo(() => {
    let subtotal = 0;
    let gst = 0;
    for (const item of lineItems) {
      const qty = Number(item.quantity || 0);
      const unitAmt = Number(item.unitAmount || 0);
      const raw = Math.round(qty * unitAmt * 100) / 100;
      const itemGstType = item.gstType || gstMode;
      if (itemGstType === '10% Incl') {
        const g = Math.round((raw / 11) * 100) / 100;
        subtotal += Math.round((raw - g) * 100) / 100;
        gst += g;
      } else if (itemGstType === '10%') {
        subtotal += raw;
        gst += Math.round(raw * 0.1 * 100) / 100;
      } else {
        subtotal += raw;
      }
    }
    subtotal = Math.round(subtotal * 100) / 100;
    gst = Math.round(gst * 100) / 100;
    return { subtotal, gst, total: Math.round((subtotal + gst) * 100) / 100 };
  }, [lineItems, gstMode]);

  const resetForm = () => {
    setSupplierId('');
    setBillNumber('');
    setIssueDate(todayStr);
    setDueDate(defaultDueStr);
    setGstMode('10% Incl');
    setAccountCode('320');
    setReference('');
    setClientReference('');
    setNotes('');
    setAttachment(null);
    setLineItems([{ description: '', quantity: '1', unitAmount: '', accountCode: '320', gstType: '10% Incl' }]);
    setErrorMsg('');
  };

  const handleSubmit = async (sendToXero: boolean) => {
    setErrorMsg('');
    if (!supplierId) {
      setErrorMsg('Please select a Supplier.');
      return;
    }
    if (!billNumber.trim()) {
      setErrorMsg('Please enter the Supplier Invoice / Bill Number.');
      return;
    }
    const validLines = lineItems.filter(l => l.description.trim() && Number(l.unitAmount) > 0);
    if (validLines.length === 0) {
      setErrorMsg('Please enter at least one line item with a description and amount greater than $0.');
      return;
    }

    setSubmittingMode(sendToXero ? 'xero' : 'draft');
    try {
      const fd = new FormData();
      fd.append('supplier_id', supplierId);
      fd.append('bill_number', billNumber.trim());
      fd.append('issue_date', issueDate);
      fd.append('due_date', dueDate || issueDate);
      fd.append('gst_mode', gstMode);
      fd.append('account_code', accountCode.trim() || '320');
      if (reference.trim()) fd.append('reference', reference.trim());
      if (clientReference.trim()) fd.append('client_reference', clientReference.trim());
      if (notes.trim()) fd.append('notes', notes.trim());
      fd.append('send_to_xero', sendToXero ? 'true' : 'false');
      fd.append(
        'line_items',
        JSON.stringify(
          validLines.map(l => ({
            description: l.description.trim(),
            quantity: Number(l.quantity || 1),
            unitAmount: Number(l.unitAmount || 0),
            accountCode: l.accountCode.trim() || accountCode.trim() || '320',
            gstType: l.gstType || gstMode,
          }))
        )
      );
      if (attachment) {
        fd.append('attachment', attachment);
      }

      const res = await fetch('/api/bills', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: fd,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Failed to save bill.');
      }

      if (sendToXero && data.xero && !data.xero.success) {
        setErrorMsg(`Bill saved as Draft, but Xero returned an error: ${data.xero.error || 'Unknown Xero error'}`);
        onSaved(`Bill ${billNumber.trim()} saved as Draft (Xero sync failed — you can retry from Bills to Pay).`);
        return;
      }

      const msg = sendToXero
        ? `Bill ${billNumber.trim()} sent to Xero (Awaiting Payment)! Once paid in Xero, it will automatically move to Remittances.`
        : `Bill ${billNumber.trim()} saved to Bills to Pay.`;
      resetForm();
      onSaved(msg);
      onClose();
    } catch (e: any) {
      setErrorMsg(e.message || 'Network error while saving bill.');
    } finally {
      setSubmittingMode(null);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-[9999] flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
      <div
        className="bg-brand-navy border border-border-subtle rounded-xl shadow-2xl w-full max-w-4xl my-auto flex flex-col max-h-[92vh]"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-border-subtle bg-brand-bg rounded-t-xl flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-brand-teal/15 border border-brand-teal/30 flex items-center justify-center text-brand-teal">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-[#E6EDF3] leading-tight">Pay Supplier Bill</h2>
              <p className="text-xs text-[#8B949E] mt-0.5">
                Push bill to Xero as Awaiting Payment (or save for NAB .ABA batch). Automatically moves to Remittances once paid.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-[#8B949E] hover:text-white hover:bg-white/[0.06] rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4 custom-scrollbar">
          {errorMsg && (
            <div className="p-3 bg-rose-500/10 border border-rose-500/30 rounded-lg text-xs text-rose-300 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Supplier & Invoice Number */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-[11px] font-semibold text-[#8B949E] uppercase tracking-wider mb-1.5">
                Supplier *
              </label>
              <select
                value={supplierId}
                onChange={e => handleSupplierChange(e.target.value)}
                disabled={loadingOptions}
                className="w-full bg-brand-bg border border-border-subtle rounded-lg px-3 py-2 text-xs text-[#E6EDF3] outline-none focus:border-brand-teal"
              >
                <option value="">{loadingOptions ? 'Loading suppliers...' : 'Select Supplier...'}</option>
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
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold border ${
                        selectedSupplier.auto_send_remittance
                          ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/25'
                          : 'bg-amber-500/10 text-amber-300 border-amber-500/25'
                      }`}
                    >
                      {selectedSupplier.auto_send_remittance ? (
                        <>
                          <CheckCircle2 className="w-3 h-3" /> Auto-Send Remittance ON
                        </>
                      ) : (
                        <>Manual Send Remittance (Auto OFF)</>
                      )}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-[10px] text-[#8B949E]">
                    <span>
                      Bank:{' '}
                      {selectedSupplier.bank_bsb && selectedSupplier.bank_acc ? (
                        <span className="text-zinc-300 font-mono">
                          BSB {selectedSupplier.bank_bsb} • Acc {selectedSupplier.bank_acc}
                        </span>
                      ) : (
                        <span className="text-amber-400/90">Not set (add in Suppliers for NAB .ABA)</span>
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
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-[#8B949E] uppercase tracking-wider mb-1.5">
                  Supplier Invoice / Bill # *
                </label>
                <input
                  type="text"
                  value={billNumber}
                  onChange={e => setBillNumber(e.target.value)}
                  placeholder="e.g. INV-10492"
                  className="w-full bg-brand-bg border border-border-subtle rounded-lg px-3 py-2 text-xs text-[#E6EDF3] font-mono outline-none focus:border-brand-teal"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#8B949E] uppercase tracking-wider mb-1.5">
                  Payment Reference
                </label>
                <input
                  type="text"
                  value={reference}
                  onChange={e => setReference(e.target.value)}
                  placeholder="Optional PO / EFT Ref"
                  className="w-full bg-brand-bg border border-border-subtle rounded-lg px-3 py-2 text-xs text-[#E6EDF3] outline-none focus:border-brand-teal"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#8B949E] uppercase tracking-wider mb-1.5">
                  Bill Date
                </label>
                <CustomDatePicker
                  position="bottom"
                  value={issueDate}
                  onChange={e => setIssueDate(e.target.value)}
                  className="w-full bg-brand-bg border border-border-subtle rounded-lg px-3 py-2 text-xs text-[#E6EDF3] font-mono outline-none focus:border-brand-teal"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#8B949E] uppercase tracking-wider mb-1.5">
                  Due Date
                </label>
                <CustomDatePicker
                  position="bottom"
                  value={dueDate}
                  onChange={e => setDueDate(e.target.value)}
                  className="w-full bg-brand-bg border border-border-subtle rounded-lg px-3 py-2 text-xs text-[#E6EDF3] font-mono outline-none focus:border-brand-teal"
                />
              </div>
            </div>
          </div>

          {/* Account Code, GST & Strictly Isolated Client Reference */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-[11px] font-semibold text-[#8B949E] uppercase tracking-wider mb-1.5">
                Xero Expense Account
              </label>
              {xeroExpenseAccounts.length > 0 ? (
                <select
                  value={accountCode}
                  onChange={e => handleAccountCodeChange(e.target.value)}
                  className="w-full bg-brand-bg border border-border-subtle rounded-lg px-3 py-2 text-xs text-[#E6EDF3] outline-none focus:border-brand-teal"
                >
                  {!xeroExpenseAccounts.some(a => a.code === accountCode) && accountCode && (
                    <option value={accountCode}>
                      {accountCode === '320' ? '320 — Direct Client Costs' : `${accountCode} (Custom)`}
                    </option>
                  )}
                  {xeroExpenseAccounts.map(acc => (
                    <option key={acc.code} value={acc.code}>
                      {acc.code} — {acc.name}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  value={accountCode}
                  onChange={e => handleAccountCodeChange(e.target.value)}
                  placeholder="320 — Direct Client Costs"
                  className="w-full bg-brand-bg border border-border-subtle rounded-lg px-3 py-2 text-xs text-[#E6EDF3] font-mono outline-none focus:border-brand-teal"
                />
              )}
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
                <option value="GST Free">GST Free (Exempt Expenses)</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[#8B949E] uppercase tracking-wider mb-1.5">
                Client / Job Label (Optional)
              </label>
              <input
                type="text"
                list="pay-bill-client-ref-suggestions"
                value={clientReference}
                onChange={e => setClientReference(e.target.value)}
                placeholder="Optional note / client name"
                className="w-full bg-brand-bg border border-border-subtle rounded-lg px-3 py-2 text-xs text-[#E6EDF3] outline-none focus:border-brand-teal"
              />
              <datalist id="pay-bill-client-ref-suggestions">
                {clientNames.map(n => (
                  <option key={n} value={n} />
                ))}
              </datalist>
              <p className="text-[10px] text-emerald-400/90 mt-1 flex items-center gap-1">
                <ShieldCheck className="w-3 h-3 shrink-0" />
                <span>Reference label only — never linked to any client&apos;s budget.</span>
              </p>
            </div>
          </div>

          {/* Line Items */}
          <div className="space-y-2 pt-1">
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-semibold text-[#8B949E] uppercase tracking-wider">
                Bill Line Items
              </label>
              <button
                type="button"
                onClick={addLineItem}
                className="flex items-center gap-1 text-[11px] font-semibold text-brand-teal hover:text-white bg-brand-teal/10 hover:bg-brand-teal/20 border border-brand-teal/25 px-2.5 py-1 rounded-md transition-colors"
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

          {/* Attachment & Totals Row */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-border-subtle items-start">
            <div>
              <label className="block text-[11px] font-semibold text-[#8B949E] uppercase tracking-wider mb-1.5">
                Attach Supplier Invoice PDF (Optional — also uploaded to Xero)
              </label>
              <label className="flex items-center justify-between gap-2 px-3 py-2.5 bg-brand-bg border border-dashed border-white/15 hover:border-brand-teal/50 rounded-lg cursor-pointer transition-colors">
                <div className="flex items-center gap-2 min-w-0">
                  <Upload className="w-4 h-4 text-brand-teal shrink-0" />
                  <span className="text-xs text-zinc-300 truncate">
                    {attachment ? attachment.name : 'Click to choose PDF or image (max 15MB)'}
                  </span>
                </div>
                {attachment && (
                  <button
                    type="button"
                    onClick={e => {
                      e.preventDefault();
                      setAttachment(null);
                    }}
                    className="text-rose-400 hover:text-rose-300 text-xs shrink-0"
                  >
                    Remove
                  </button>
                )}
                <input
                  type="file"
                  accept="application/pdf,image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={e => {
                    if (e.target.files?.[0]) setAttachment(e.target.files[0]);
                  }}
                />
              </label>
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
                <span>Total Bill Payable:</span>
                <span className="font-mono text-brand-teal">${totals.total.toFixed(2)} AUD</span>
              </div>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-3.5 border-t border-border-subtle bg-brand-bg rounded-b-xl flex flex-wrap items-center justify-end gap-2.5 shrink-0">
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
            className="px-4 py-2 bg-brand-navy hover:bg-zinc-800 border border-border-subtle text-[#E6EDF3] text-xs font-semibold rounded-lg flex items-center gap-1.5 transition-colors disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{submittingMode === 'draft' ? 'Saving...' : 'Save Draft'}</span>
          </button>
          <button
            type="button"
            disabled={submittingMode !== null}
            onClick={() => handleSubmit(true)}
            className="px-4 py-2 bg-gradient-to-r from-brand-teal to-brand-green hover:opacity-95 text-white text-xs font-semibold rounded-lg flex items-center gap-1.5 shadow-md transition-opacity disabled:opacity-50"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{submittingMode === 'xero' ? 'Sending to Xero...' : 'Send to Xero (Awaiting Payment)'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
