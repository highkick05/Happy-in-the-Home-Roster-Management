import React, { useState, useEffect, useMemo } from 'react';
import { useAuth } from '../../context/AuthContext';
import {
  Search,
  RefreshCw,
  Download,
  Send,
  CheckCircle2,
  ExternalLink,
  Trash2,
  Paperclip,
  Plus,
  AlertCircle,
  ArrowRight,
  Building2,
  Landmark,
  X,
  Mail,
} from 'lucide-react';

interface BillsToPayViewProps {
  onOpenPayBill: () => void;
  onGoToRemittances: () => void;
  refreshTrigger?: number;
}

export default function BillsToPayView({
  onOpenPayBill,
  onGoToRemittances,
  refreshTrigger = 0,
}: BillsToPayViewProps) {
  const { token } = useAuth();
  const [bills, setBills] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedIds, setSelectedIds] = useState<number[]>([]);

  const [syncingXero, setSyncingXero] = useState(false);
  const [sendingBillId, setSendingBillId] = useState<number | null>(null);
  const [markingPaidId, setMarkingPaidId] = useState<number | null>(null);
  const [deletingBill, setDeletingBill] = useState<any | null>(null);

  const [statusBanner, setStatusBanner] = useState<{
    type: 'success' | 'info' | 'error';
    text: string;
    showRemittancesLink?: boolean;
  } | null>(null);

  // NAB .ABA Export Modal State
  const [showAbaModal, setShowAbaModal] = useState(false);
  const [recordXeroBatch, setRecordXeroBatch] = useState(false);
  const [xeroBankAccounts, setXeroBankAccounts] = useState<Array<{ accountId: string; code: string; name: string }>>([]);
  const [selectedBankAccountId, setSelectedBankAccountId] = useState('');
  const [exportingAba, setExportingAba] = useState(false);

  const fetchBills = async (silentSync = false) => {
    if (!token) return;
    setLoading(true);
    try {
      const res = await fetch('/api/bills', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        const list = Array.isArray(data) ? data : [];
        setBills(list);
        setSelectedIds(prev => prev.filter(id => list.some((b: any) => b.id === id)));

        // Auto-check Xero silently if there are open bills waiting to be paid in Xero
        if (silentSync && list.some((b: any) => b.xero_bill_id && (b.status === 'SENT_TO_XERO' || b.status === 'ABA_EXPORTED'))) {
          runXeroPaidSync(true);
        }
      }
    } catch (e) {
      console.error('Failed to fetch bills:', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBills(true);
  }, [token, refreshTrigger]);

  const runXeroPaidSync = async (isBackground = false) => {
    if (!token) return;
    setSyncingXero(true);
    if (!isBackground) setStatusBanner(null);
    try {
      const res = await fetch('/api/bills/sync-xero-paid', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (!isBackground) {
          setStatusBanner({ type: 'error', text: data.error || 'Could not check Xero for paid bills.' });
        }
        return;
      }

      if (data.newlyPaid > 0) {
        const emailNote =
          data.autoEmailed > 0 && data.readyToSend > 0
            ? `${data.autoEmailed} auto-emailed & ${data.readyToSend} ready to send manually`
            : data.autoEmailed > 0
              ? `${data.autoEmailed} Remittance PDF(s) emailed automatically`
              : `${data.readyToSend} ready to send manually in Remittances`;

        setStatusBanner({
          type: 'success',
          text: `${data.newlyPaid} bill(s) confirmed Paid in Xero and moved to Remittances (${emailNote}).`,
          showRemittancesLink: true,
        });
        await fetchBills(false);
      } else if (!isBackground) {
        setStatusBanner({
          type: 'info',
          text: data.checked > 0
            ? `Checked ${data.checked} awaiting-payment bill(s) in Xero — none marked Paid yet.`
            : 'No open Xero bills to check right now.',
        });
      }
    } catch (e: any) {
      if (!isBackground) {
        setStatusBanner({ type: 'error', text: e.message || 'Network error checking Xero.' });
      }
    } finally {
      setSyncingXero(false);
    }
  };

  const handleSendToXero = async (billId: number) => {
    if (!token) return;
    setSendingBillId(billId);
    setStatusBanner(null);
    try {
      const res = await fetch(`/api/bills/${billId}/send-xero`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to send bill to Xero.');
      setStatusBanner({
        type: 'success',
        text: 'Bill pushed to Xero (Awaiting Payment). Once paid in Xero, it will automatically move to Remittances.',
      });
      await fetchBills(false);
    } catch (e: any) {
      setStatusBanner({ type: 'error', text: e.message || 'Failed to send bill to Xero.' });
    } finally {
      setSendingBillId(null);
    }
  };

  const handleMarkPaid = async (bill: any) => {
    if (!token) return;
    setMarkingPaidId(bill.id);
    setStatusBanner(null);
    try {
      const res = await fetch(`/api/bills/${bill.id}/mark-paid`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ payment_reference: bill.reference || 'NAB EFT' }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to mark bill as paid.');

      const emailText = data.autoEmailed
        ? `Remittance ${data.remittanceNumber} emailed to ${data.emailedTo}.`
        : `Remittance ${data.remittanceNumber} is ready to send manually in Remittances.`;
      setStatusBanner({
        type: 'success',
        text: `Bill ${bill.bill_number} marked Paid and moved to Remittances! ${emailText}`,
        showRemittancesLink: true,
      });
      await fetchBills(false);
    } catch (e: any) {
      setStatusBanner({ type: 'error', text: e.message || 'Failed to mark bill paid.' });
    } finally {
      setMarkingPaidId(null);
    }
  };

  const confirmDeleteBill = async () => {
    if (!deletingBill || !token) return;
    try {
      const res = await fetch(`/api/bills/${deletingBill.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to delete bill.');
      setDeletingBill(null);
      await fetchBills(false);
    } catch (e: any) {
      setStatusBanner({ type: 'error', text: e.message || 'Failed to delete bill.' });
      setDeletingBill(null);
    }
  };

  const openAbaExportModal = async () => {
    setShowAbaModal(true);
    setRecordXeroBatch(false);
    if (token && xeroBankAccounts.length === 0) {
      try {
        const res = await fetch('/api/xero/accounts', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
          const data = await res.json();
          if (data?.success && Array.isArray(data.bankAccounts)) {
            setXeroBankAccounts(data.bankAccounts);
            if (data.bankAccounts.length > 0) {
              setSelectedBankAccountId(data.bankAccounts[0].accountId);
            }
          }
        }
      } catch {}
    }
  };

  const handleExportAba = async () => {
    if (!token || selectedIds.length === 0) return;
    setExportingAba(true);
    setStatusBanner(null);
    try {
      const res = await fetch('/api/bills/export-aba', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          billIds: selectedIds,
          recordXeroBatch,
          xeroBankAccountId: recordXeroBatch ? selectedBankAccountId : undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to generate NAB .ABA file.');

      // Trigger file download
      const blob = new Blob([data.content], { type: 'text/plain;charset=ascii' });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = data.filename || 'NAB-Supplier-Payments.aba';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);

      setShowAbaModal(false);
      setSelectedIds([]);
      setStatusBanner({
        type: 'success',
        text: recordXeroBatch
          ? `Downloaded ${data.filename} ($${Number(data.totalAmount || 0).toFixed(2)}) and moved ${data.movedToRemittancesCount} bill(s) to Remittances (${data.autoEmailedCount} auto-emailed).`
          : `Downloaded ${data.filename} for ${data.recordCount} bill(s) totaling $${Number(data.totalAmount || 0).toFixed(2)} AUD. Upload this file in NAB Business Internet Banking.`,
        showRemittancesLink: recordXeroBatch,
      });
      await fetchBills(false);
    } catch (e: any) {
      setStatusBanner({ type: 'error', text: e.message || 'Failed to export NAB .ABA file.' });
      setShowAbaModal(false);
    } finally {
      setExportingAba(false);
    }
  };

  const filteredBills = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return bills;
    return bills.filter(b => {
      return (
        String(b.bill_number || '').toLowerCase().includes(q) ||
        String(b.supplier_name || '').toLowerCase().includes(q) ||
        String(b.reference || '').toLowerCase().includes(q) ||
        String(b.client_reference || '').toLowerCase().includes(q) ||
        String(b.total_amount ?? '').includes(q)
      );
    });
  }, [bills, searchTerm]);

  const selectedBills = useMemo(
    () => bills.filter(b => selectedIds.includes(b.id)),
    [bills, selectedIds]
  );

  const selectedTotal = useMemo(
    () => selectedBills.reduce((sum, b) => sum + Number(b.total_amount || 0), 0),
    [selectedBills]
  );

  const toggleAll = () => {
    if (selectedIds.length === filteredBills.length && filteredBills.length > 0) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filteredBills.map(b => b.id));
    }
  };

  const toggleOne = (id: number) => {
    setSelectedIds(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));
  };

  const formatDateAu = (dStr?: string) => {
    if (!dStr) return '—';
    const clean = String(dStr).split('T')[0].split(' ')[0];
    const parts = clean.split('-');
    return parts.length === 3 ? `${parts[2]}-${parts[1]}-${parts[0]}` : clean;
  };

  const viewAttachment = async (billId: number) => {
    if (!token) return;
    try {
      const res = await fetch(`/api/bills/${billId}/attachment`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return;
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.click();
    } catch {}
  };

  return (
    <div className="flex-1 flex flex-col space-y-3">
      {/* Status Feedback Banner */}
      {statusBanner && (
        <div
          className={`p-3 rounded-lg border text-xs flex flex-wrap items-center justify-between gap-2 ${
            statusBanner.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
              : statusBanner.type === 'error'
                ? 'bg-rose-500/10 border-rose-500/30 text-rose-300'
                : 'bg-sky-500/10 border-sky-500/30 text-sky-300'
          }`}
        >
          <div className="flex items-center gap-2">
            {statusBanner.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{statusBanner.text}</span>
          </div>
          <div className="flex items-center gap-2">
            {statusBanner.showRemittancesLink && (
              <button
                type="button"
                onClick={onGoToRemittances}
                className="px-2.5 py-1 bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 rounded text-[11px] font-semibold text-emerald-200 flex items-center gap-1 transition-colors"
              >
                <span>Open Remittances</span>
                <ArrowRight className="w-3 h-3" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setStatusBanner(null)}
              className="text-current opacity-70 hover:opacity-100"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Toolbar */}
      <div className="flex flex-col md:flex-row md:justify-between md:items-center gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <input
              type="text"
              placeholder="Search unpaid bills..."
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              className="pl-7 pr-7 py-1 bg-brand-navy border border-border-subtle rounded-md text-xs text-[#E6EDF3] focus:outline-none focus:ring-1 focus:ring-brand-teal w-56 h-7"
            />
            <Search className="w-3.5 h-3.5 absolute left-2 top-1.5 text-[#8B949E]" />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                className="absolute right-2 top-1.5 text-[#8B949E] hover:text-white"
              >
                &times;
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => runXeroPaidSync(false)}
            disabled={syncingXero}
            className="flex items-center gap-1.5 px-2.5 py-1 bg-sky-500/15 hover:bg-sky-500/25 text-sky-300 border border-sky-500/30 rounded-md text-xs font-medium h-7 transition-colors disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncingXero ? 'animate-spin' : ''}`} />
            <span>{syncingXero ? 'Checking Xero...' : 'Sync Paid from Xero'}</span>
          </button>

          {selectedIds.length > 0 && (
            <button
              type="button"
              onClick={openAbaExportModal}
              className="flex items-center gap-1.5 px-2.5 py-1 bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 rounded-md text-xs font-semibold h-7 transition-colors"
            >
              <Landmark className="w-3.5 h-3.5" />
              <span>
                Download NAB .ABA ({selectedIds.length} • ${selectedTotal.toFixed(2)})
              </span>
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={onOpenPayBill}
          className="flex items-center justify-center gap-1.5 px-3 py-1 bg-gradient-to-r from-brand-teal to-brand-green text-white text-xs font-semibold rounded-md shadow-sm h-7 hover:opacity-95 transition-opacity"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Pay Bill</span>
        </button>
      </div>

      {/* Table */}
      <div className="flex-1 bg-brand-navy border border-border-subtle rounded-xl overflow-x-auto flex flex-col shadow-sm">
        <div className="flex-1 overflow-auto">
          {loading ? (
            <div className="p-8 text-center text-xs text-[#8B949E]">Loading unpaid supplier bills...</div>
          ) : (
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-brand-bg border-b border-border-subtle text-[10px] uppercase tracking-wider text-[#8B949E] sticky top-0 z-10">
                  <th className="px-3 py-2 w-10">
                    <input
                      type="checkbox"
                      checked={filteredBills.length > 0 && selectedIds.length === filteredBills.length}
                      onChange={toggleAll}
                      className="rounded border-border-subtle bg-brand-navy text-brand-teal focus:ring-brand-teal"
                    />
                  </th>
                  <th className="px-3 py-2 font-semibold">Bill / Due Date</th>
                  <th className="px-3 py-2 font-semibold">Bill #</th>
                  <th className="px-3 py-2 font-semibold">Supplier</th>
                  <th className="px-3 py-2 font-semibold">Reference / Note</th>
                  <th className="px-3 py-2 font-semibold text-right">Amount</th>
                  <th className="px-3 py-2 font-semibold">Status</th>
                  <th className="px-3 py-2 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {filteredBills.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="p-10 text-center text-[#8B949E]">
                      <div className="space-y-2">
                        <p className="text-sm text-zinc-300 font-medium">No unpaid supplier bills</p>
                        <p className="text-xs text-[#8B949E]">
                          Click <strong>Pay Bill</strong> to enter a supplier invoice and push it to Xero. Once paid in Xero, it moves automatically to the <strong>Remittances</strong> tab.
                        </p>
                      </div>
                    </td>
                  </tr>
                ) : (
                  filteredBills.map(bill => {
                    const hasBank = Boolean(bill.supplier_bank_bsb && bill.supplier_bank_acc);
                    return (
                      <tr key={bill.id} className="hover:bg-brand-bg/50 transition-colors">
                        <td className="px-3 py-2">
                          <input
                            type="checkbox"
                            checked={selectedIds.includes(bill.id)}
                            onChange={() => toggleOne(bill.id)}
                            className="rounded border-border-subtle bg-brand-navy text-brand-teal focus:ring-brand-teal"
                          />
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap">
                          <div className="text-[#E6EDF3] font-mono">{formatDateAu(bill.issue_date)}</div>
                          {bill.due_date && (
                            <div className="text-[10px] text-[#8B949E]">Due {formatDateAu(bill.due_date)}</div>
                          )}
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap font-mono font-semibold text-[#E6EDF3]">
                          {bill.bill_number}
                        </td>
                        <td className="px-3 py-2">
                          <div className="font-medium text-[#E6EDF3]">{bill.supplier_name || 'Supplier'}</div>
                          <div className="flex flex-wrap items-center gap-2 mt-0.5 text-[10px]">
                            <span className="text-[#8B949E] flex items-center gap-1">
                              <Mail className="w-2.5 h-2.5" />
                              {bill.supplier_email || 'No email'}
                            </span>
                            <span
                              className={`px-1.5 py-0.2 rounded border ${
                                bill.supplier_auto_send_remittance
                                  ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                                  : 'bg-zinc-800 text-zinc-400 border-zinc-700'
                              }`}
                            >
                              {bill.supplier_auto_send_remittance ? 'Auto-Email ON' : 'Manual Email'}
                            </span>
                            {hasBank && (
                              <span className="text-zinc-400 font-mono">
                                {bill.supplier_bank_bsb}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-3 py-2 text-zinc-300 max-w-[220px]">
                          {bill.reference && <div className="truncate">{bill.reference}</div>}
                          {bill.client_reference && (
                            <div className="text-[10px] text-[#8B949E] truncate" title="Display reference only — not linked to Client Budget">
                              Ref: {bill.client_reference}
                            </div>
                          )}
                          {!bill.reference && !bill.client_reference && <span className="text-zinc-500">—</span>}
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap text-right font-mono font-semibold text-[#E6EDF3]">
                          <div>${Number(bill.total_amount || 0).toFixed(2)}</div>
                          {Number(bill.gst_amount || 0) > 0 && (
                            <div className="text-[10px] text-amber-400/90 font-normal">
                              incl. ${Number(bill.gst_amount).toFixed(2)} GST
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap">
                          {bill.status === 'SENT_TO_XERO' ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-sky-500/15 text-sky-300 border border-sky-500/30">
                              <Building2 className="w-3 h-3" /> Awaiting Payment (Xero)
                            </span>
                          ) : bill.status === 'ABA_EXPORTED' ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-amber-500/15 text-amber-300 border border-amber-500/30">
                              <Landmark className="w-3 h-3" /> .ABA Exported
                            </span>
                          ) : (
                            <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold bg-zinc-800 text-zinc-300 border border-zinc-700">
                              Draft
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap text-right">
                          <div className="flex items-center justify-end gap-1">
                            {!bill.xero_bill_id && (
                              <button
                                type="button"
                                onClick={() => handleSendToXero(bill.id)}
                                disabled={sendingBillId === bill.id}
                                title="Send Bill to Xero (Awaiting Payment)"
                                className="px-2 py-1 bg-sky-500/15 hover:bg-sky-500/25 text-sky-300 border border-sky-500/30 rounded text-[11px] font-medium flex items-center gap-1 transition-colors disabled:opacity-50"
                              >
                                <Send className="w-3 h-3" />
                                <span>{sendingBillId === bill.id ? 'Sending...' : 'Send to Xero'}</span>
                              </button>
                            )}
                            {bill.xero_bill_id && (
                              <a
                                href={`https://go.xero.com/AccountsPayable/View.aspx?InvoiceID=${bill.xero_bill_id}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                title="Open Bill in Xero to Pay"
                                className="px-2 py-1 bg-brand-bg hover:bg-zinc-800 text-sky-300 border border-border-subtle rounded text-[11px] font-medium flex items-center gap-1 transition-colors"
                              >
                                <span>Open in Xero</span>
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            )}
                            <button
                              type="button"
                              onClick={() => handleMarkPaid(bill)}
                              disabled={markingPaidId === bill.id}
                              title="Mark as Paid & Move to Remittances"
                              className="px-2 py-1 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 rounded text-[11px] font-medium flex items-center gap-1 transition-colors disabled:opacity-50"
                            >
                              <CheckCircle2 className="w-3 h-3" />
                              <span>{markingPaidId === bill.id ? 'Moving...' : 'Mark Paid'}</span>
                            </button>
                            {bill.attachment_path && (
                              <button
                                type="button"
                                onClick={() => viewAttachment(bill.id)}
                                title={bill.attachment_name || 'View Supplier Invoice Attachment'}
                                className="p-1.5 text-zinc-400 hover:text-brand-teal hover:bg-brand-teal/10 rounded transition-colors"
                              >
                                <Paperclip className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setDeletingBill(bill)}
                              title="Delete Bill"
                              className="p-1.5 text-zinc-400 hover:text-rose-400 hover:bg-rose-500/10 rounded transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* NAB .ABA Export Modal */}
      {showAbaModal && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-[9999] flex items-center justify-center p-4">
          <div className="bg-brand-navy border border-border-subtle rounded-xl shadow-2xl w-full max-w-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-border-subtle bg-brand-bg flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Landmark className="w-5 h-5 text-amber-400" />
                <h3 className="text-sm font-semibold text-white">Download NAB .ABA Bulk Payment File</h3>
              </div>
              <button onClick={() => setShowAbaModal(false)} className="text-zinc-400 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4 text-xs">
              <div className="p-3 bg-brand-bg border border-border-subtle rounded-lg space-y-1">
                <div className="flex justify-between text-[#8B949E]">
                  <span>Selected Bills:</span>
                  <span className="font-semibold text-white">{selectedBills.length}</span>
                </div>
                <div className="flex justify-between text-[#8B949E]">
                  <span>Total Batch Amount:</span>
                  <span className="font-mono font-bold text-brand-teal">${selectedTotal.toFixed(2)} AUD</span>
                </div>
              </div>

              <label className="flex items-start gap-2.5 p-3 bg-brand-bg border border-border-subtle rounded-lg cursor-pointer">
                <input
                  type="checkbox"
                  checked={recordXeroBatch}
                  onChange={e => setRecordXeroBatch(e.target.checked)}
                  className="mt-0.5 rounded border-border-subtle bg-brand-navy text-brand-teal focus:ring-brand-teal"
                />
                <div>
                  <div className="font-semibold text-[#E6EDF3]">
                    Also mark bills Paid in Xero (Batch Payment) &amp; move to Remittances
                  </div>
                  <p className="text-[11px] text-[#8B949E] mt-0.5">
                    Creates a single lump-sum Xero Batch Payment matching your NAB bank feed debit, moves these bills to Remittances, and emails PDFs for suppliers with Auto-Send ON.
                  </p>
                </div>
              </label>

              {recordXeroBatch && (
                <div>
                  <label className="block text-[11px] font-semibold text-[#8B949E] uppercase tracking-wider mb-1.5">
                    Xero Bank Account (for Batch Payment)
                  </label>
                  {xeroBankAccounts.length > 0 ? (
                    <select
                      value={selectedBankAccountId}
                      onChange={e => setSelectedBankAccountId(e.target.value)}
                      className="w-full bg-brand-bg border border-border-subtle rounded-lg px-3 py-2 text-xs text-[#E6EDF3] outline-none focus:border-brand-teal"
                    >
                      {xeroBankAccounts.map(acc => (
                        <option key={acc.accountId} value={acc.accountId}>
                          {acc.name}{acc.code ? ` (${acc.code})` : ''}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="text"
                      value={selectedBankAccountId}
                      onChange={e => setSelectedBankAccountId(e.target.value)}
                      placeholder="Enter Xero Bank Account Code (e.g. 090)"
                      className="w-full bg-brand-bg border border-border-subtle rounded-lg px-3 py-2 text-xs text-[#E6EDF3] outline-none focus:border-brand-teal"
                    />
                  )}
                </div>
              )}
            </div>
            <div className="px-5 py-3.5 border-t border-border-subtle bg-brand-bg flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAbaModal(false)}
                className="px-3.5 py-1.5 text-xs font-medium text-[#8B949E] hover:text-white"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleExportAba}
                disabled={exportingAba}
                className="px-4 py-1.5 bg-amber-500 hover:bg-amber-600 text-black font-semibold rounded-lg text-xs flex items-center gap-1.5 disabled:opacity-50"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{exportingAba ? 'Generating .ABA...' : 'Download .ABA File'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deletingBill && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-[9999] flex items-center justify-center p-4">
          <div className="bg-brand-navy border border-border-subtle rounded-xl shadow-2xl w-full max-w-md p-5 space-y-4">
            <h3 className="text-sm font-semibold text-white">Delete Unpaid Bill?</h3>
            <p className="text-xs text-[#8B949E]">
              Are you sure you want to remove bill <strong className="text-white">{deletingBill.bill_number}</strong> for{' '}
              <strong className="text-white">{deletingBill.supplier_name}</strong>? (This only deletes it in the portal; if already sent to Xero, void it in Xero if needed.)
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeletingBill(null)}
                className="px-3.5 py-1.5 text-xs text-[#8B949E] hover:text-white"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDeleteBill}
                className="px-4 py-1.5 bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold rounded-lg"
              >
                Delete Bill
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
