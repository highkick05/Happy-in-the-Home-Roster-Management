import React, { useState, useEffect } from 'react';
import { X, Landmark, Mail, Building2, AlertCircle } from 'lucide-react';

interface ContractorModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: () => void;
  token: string;
  contractor: any;
}

export default function ContractorModal({ isOpen, onClose, onSave, token, contractor }: ContractorModalProps) {
  const [formData, setFormData] = useState({
    companyName: '',
    contactName: '',
    email: '',
    phone: '',
    address: '',
    serviceType: 'Other',
    abn: '',
    bankName: '',
    bankAccountName: '',
    bankBsb: '',
    bankAcc: '',
    defaultExpenseAccountCode: '320',
    autoSendRemittance: false,
  });
  const [xeroExpenseAccounts, setXeroExpenseAccounts] = useState<Array<{ code: string; name: string }>>([]);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg('');
    if (contractor) {
      setFormData({
        companyName: contractor.company_name || '',
        contactName: contractor.contact_name || '',
        email: contractor.email || '',
        phone: contractor.phone || '',
        address: contractor.address || '',
        serviceType: contractor.contractor_type || 'Other',
        abn: contractor.abn || '',
        bankName: contractor.bank_name || '',
        bankAccountName: contractor.bank_account_name || '',
        bankBsb: contractor.bank_bsb || '',
        bankAcc: contractor.bank_acc || '',
        defaultExpenseAccountCode: contractor.default_expense_account_code || '320',
        autoSendRemittance: Boolean(contractor.auto_send_remittance),
      });
    } else {
      setFormData({
        companyName: '',
        contactName: '',
        email: '',
        phone: '',
        address: '',
        serviceType: 'Other',
        abn: '',
        bankName: '',
        bankAccountName: '',
        bankBsb: '',
        bankAcc: '',
        defaultExpenseAccountCode: '320',
        autoSendRemittance: false,
      });
    }

    if (token) {
      fetch('/api/xero/accounts', { headers: { Authorization: `Bearer ${token}` } })
        .then(r => (r.ok ? r.json() : null))
        .then(data => {
          if (data?.success && Array.isArray(data.expenseAccounts)) {
            setXeroExpenseAccounts(data.expenseAccounts.map((a: any) => ({ code: a.code, name: a.name })));
          }
        })
        .catch(() => {});
    }
  }, [contractor, isOpen, token]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFormData(prev => {
      const next = { ...prev, [name]: value };
      if (name === 'email' && !value.trim()) {
        next.autoSendRemittance = false;
      }
      return next;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (formData.autoSendRemittance && !formData.email.trim()) {
      setErrorMsg('Please enter a valid email address before enabling Auto-Send Remittance.');
      return;
    }

    setSaving(true);
    try {
      const url = contractor ? `/api/suppliers/${contractor.id}` : '/api/suppliers';
      const method = contractor ? 'PUT' : 'POST';

      const payload = {
        company_name: formData.companyName,
        contact_name: formData.contactName,
        email: formData.email,
        phone: formData.phone,
        address: formData.address,
        contractor_type: formData.serviceType,
        abn: formData.abn,
        bank_name: formData.bankName,
        bank_account_name: formData.bankAccountName,
        bank_bsb: formData.bankBsb,
        bank_acc: formData.bankAcc,
        default_expense_account_code: formData.defaultExpenseAccountCode,
        auto_send_remittance: formData.autoSendRemittance,
      };

      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to save supplier');
      onSave();
    } catch (err: any) {
      console.error('Error saving supplier:', err);
      setErrorMsg(err.message || 'Failed to save supplier');
    } finally {
      setSaving(false);
    }
  };

  if (!isOpen) return null;

  const hasValidEmail = Boolean(formData.email.trim() && formData.email.includes('@'));

  return (
    <div className="fixed inset-0 bg-black/65 backdrop-blur-sm flex items-center justify-center z-50 p-4 overflow-y-auto">
      <div className="bg-[#1a1b1e] rounded-xl border border-white/[0.08] w-full max-w-2xl shadow-2xl my-auto max-h-[92vh] flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/[0.06] shrink-0">
          <div>
            <h2 className="text-lg font-semibold text-[#E6EDF3]">
              {contractor ? 'Edit Supplier' : 'Add New Supplier'}
            </h2>
            {contractor?.xero_contact_id && (
              <span className="inline-flex items-center gap-1 text-[11px] text-sky-400 mt-0.5">
                <Building2 className="w-3 h-3" /> Linked to Xero Contact
              </span>
            )}
          </div>
          <button onClick={onClose} className="p-2 text-zinc-400 hover:text-white transition-colors rounded-lg hover:bg-white/[0.05]">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5 overflow-y-auto custom-scrollbar">
          {errorMsg && (
            <div className="p-3 bg-rose-500/10 border border-rose-500/30 rounded-lg text-xs text-rose-300 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Core Details */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-[12px] font-medium text-zinc-400 mb-1.5">Supplier / Company Name *</label>
              <input required name="companyName" value={formData.companyName} onChange={handleChange} className="w-full bg-black/40 border border-white/[0.08] rounded-md px-3 py-2 text-[13px] text-white outline-none focus:border-brand-teal transition-colors placeholder-zinc-600" />
            </div>
            <div>
              <label className="block text-[12px] font-medium text-zinc-400 mb-1.5">Supplier Category</label>
              <select name="serviceType" value={formData.serviceType} onChange={handleChange} className="w-full bg-black/40 border border-white/[0.08] rounded-md px-3 py-2 text-[13px] text-white outline-none focus:border-brand-teal transition-colors">
                <option value="Supplier">General Supplier</option>
                <option value="Cleaning">Cleaning</option>
                <option value="Dietitian">Dietitian</option>
                <option value="Electrical">Electrical</option>
                <option value="Equipment & Supplies">Equipment &amp; Supplies</option>
                <option value="Gardening">Gardening</option>
                <option value="Home Maintenance">Home Maintenance</option>
                <option value="Occupational Therapy">Occupational Therapy</option>
                <option value="Physiotherapy">Physiotherapy</option>
                <option value="Plumbing">Plumbing</option>
                <option value="Podiatry">Podiatry</option>
                <option value="Remedial Massage">Remedial Massage</option>
                <option value="Speech Pathology">Speech Pathology</option>
                <option value="Utilities & Software">Utilities &amp; Software</option>
                <option value="Other">Other</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-[12px] font-medium text-zinc-400 mb-1.5">Contact Name</label>
              <input name="contactName" value={formData.contactName} onChange={handleChange} className="w-full bg-black/40 border border-white/[0.08] rounded-md px-3 py-2 text-[13px] text-white outline-none focus:border-brand-teal transition-colors" />
            </div>
            <div>
              <label className="block text-[12px] font-medium text-zinc-400 mb-1.5">Phone</label>
              <input name="phone" value={formData.phone} onChange={handleChange} className="w-full bg-black/40 border border-white/[0.08] rounded-md px-3 py-2 text-[13px] text-white outline-none focus:border-brand-teal transition-colors" />
            </div>
            <div>
              <label className="block text-[12px] font-medium text-zinc-400 mb-1.5">ABN</label>
              <input name="abn" value={formData.abn} onChange={handleChange} placeholder="e.g. 12 345 678 901" className="w-full bg-black/40 border border-white/[0.08] rounded-md px-3 py-2 text-[13px] text-white font-mono outline-none focus:border-brand-teal transition-colors placeholder-zinc-600" />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-[12px] font-medium text-zinc-400 mb-1.5">Accounts / Remittance Email</label>
              <input type="email" name="email" value={formData.email} onChange={handleChange} placeholder="accounts@supplier.com.au" className="w-full bg-black/40 border border-white/[0.08] rounded-md px-3 py-2 text-[13px] text-white outline-none focus:border-brand-teal transition-colors placeholder-zinc-600" />
            </div>
            <div>
              <label className="block text-[12px] font-medium text-zinc-400 mb-1.5">Address</label>
              <input name="address" value={formData.address} onChange={handleChange} className="w-full bg-black/40 border border-white/[0.08] rounded-md px-3 py-2 text-[13px] text-white outline-none focus:border-brand-teal transition-colors" />
            </div>
          </div>

          {/* Remittance Auto-Send Toggle Card */}
          <div className="p-4 bg-black/30 border border-white/[0.08] rounded-xl flex items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-lg bg-brand-teal/15 text-brand-teal shrink-0 mt-0.5">
                <Mail className="w-4 h-4" />
              </div>
              <div>
                <div className="text-[13px] font-semibold text-white">
                  Auto-Send Remittance Advice PDF when Paid in Xero
                </div>
                <p className="text-[11px] text-zinc-400 mt-0.5 leading-relaxed">
                  {hasValidEmail
                    ? `When enabled, paid bills for this supplier will automatically email the Remittance Advice PDF to ${formData.email.trim()}. Leave OFF to review and send manually from Remittances.`
                    : 'Enter and verify a valid email address above to enable automatic remittance emailing.'}
                </p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={formData.autoSendRemittance}
              disabled={!hasValidEmail}
              onClick={() => setFormData(prev => ({ ...prev, autoSendRemittance: !prev.autoSendRemittance }))}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                formData.autoSendRemittance ? 'bg-brand-teal' : 'bg-zinc-700'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                  formData.autoSendRemittance ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          {/* Bank & Xero Payment Details */}
          <div className="pt-3 border-t border-white/[0.06] space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-zinc-300 uppercase tracking-wider">
              <Landmark className="w-3.5 h-3.5 text-brand-teal" />
              <span>Bank &amp; Xero Bill Payment Details (Synced to Xero &amp; NAB .ABA)</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-[12px] font-medium text-zinc-400 mb-1.5">Bank Account Name</label>
                <input name="bankAccountName" value={formData.bankAccountName} onChange={handleChange} placeholder="e.g. ABC Plumbing Pty Ltd" className="w-full bg-black/40 border border-white/[0.08] rounded-md px-3 py-2 text-[13px] text-white outline-none focus:border-brand-teal transition-colors placeholder-zinc-600" />
              </div>
              <div>
                <label className="block text-[12px] font-medium text-zinc-400 mb-1.5">Bank Name (Optional)</label>
                <input name="bankName" value={formData.bankName} onChange={handleChange} placeholder="e.g. NAB, CommBank, ANZ" className="w-full bg-black/40 border border-white/[0.08] rounded-md px-3 py-2 text-[13px] text-white outline-none focus:border-brand-teal transition-colors placeholder-zinc-600" />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-[12px] font-medium text-zinc-400 mb-1.5">BSB</label>
                <input name="bankBsb" value={formData.bankBsb} onChange={handleChange} placeholder="000-000" className="w-full bg-black/40 border border-white/[0.08] rounded-md px-3 py-2 text-[13px] text-white font-mono outline-none focus:border-brand-teal transition-colors placeholder-zinc-600" />
              </div>
              <div>
                <label className="block text-[12px] font-medium text-zinc-400 mb-1.5">Account Number</label>
                <input name="bankAcc" value={formData.bankAcc} onChange={handleChange} placeholder="123456789" className="w-full bg-black/40 border border-white/[0.08] rounded-md px-3 py-2 text-[13px] text-white font-mono outline-none focus:border-brand-teal transition-colors placeholder-zinc-600" />
              </div>
              <div>
                <label className="block text-[12px] font-medium text-zinc-400 mb-1.5">Default Xero Expense Code</label>
                {xeroExpenseAccounts.length > 0 ? (
                  <select name="defaultExpenseAccountCode" value={formData.defaultExpenseAccountCode || '320'} onChange={handleChange} className="w-full bg-black/40 border border-white/[0.08] rounded-md px-3 py-2 text-[13px] text-white outline-none focus:border-brand-teal transition-colors">
                    {!xeroExpenseAccounts.some(acc => acc.code === (formData.defaultExpenseAccountCode || '320')) && (
                      <option value={formData.defaultExpenseAccountCode || '320'}>
                        {(formData.defaultExpenseAccountCode || '320') === '320'
                          ? '320 — Direct Client Costs'
                          : `${formData.defaultExpenseAccountCode} (Custom)`}
                      </option>
                    )}
                    {xeroExpenseAccounts.map(acc => (
                      <option key={acc.code} value={acc.code}>
                        {acc.code} — {acc.name}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input name="defaultExpenseAccountCode" value={formData.defaultExpenseAccountCode} onChange={handleChange} placeholder="320 — Direct Client Costs" className="w-full bg-black/40 border border-white/[0.08] rounded-md px-3 py-2 text-[13px] text-white font-mono outline-none focus:border-brand-teal transition-colors placeholder-zinc-600" />
                )}
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-3 mt-4 pt-4 border-t border-white/[0.06]">
            <button type="button" onClick={onClose} className="px-4 py-2 text-sm font-medium text-zinc-400 hover:text-white transition-colors">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="px-6 py-2 bg-gradient-to-r from-brand-teal to-brand-green text-white text-sm font-medium rounded-lg hover:opacity-95 transition-opacity shadow-lg disabled:opacity-50">
              {saving ? 'Saving...' : contractor ? 'Save Supplier' : 'Add Supplier'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
