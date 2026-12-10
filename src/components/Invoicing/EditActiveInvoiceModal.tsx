import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle, CheckCircle, FileText, Plus, RefreshCw, Trash2, X } from 'lucide-react';

export interface EditableInvoiceLineItem {
  serviceId: string;
  isCustom: boolean;
  customName: string;
  customCode: string;
  customUnit: string;
  customRate: string;
  qtyOverride: string;
  rateOverride: string;
  gstType: string;
  date: string;
  time: string;
  omitTime: boolean;
  staffName: string;
  sourceShiftId: number | null;
}

interface LinkedShiftSummary {
  shiftId: number;
  date: string;
  time: string;
  staffName: string;
}

interface InvoiceEditMeta {
  id: number;
  invoiceNumber: string;
  clientId: number;
  clientName: string;
  fundingType: string;
  status: string;
  isMerged: boolean;
  currentAmount: number;
}

interface EditActiveInvoiceModalProps {
  invoiceId: number;
  token: string | null;
  onClose: () => void;
  onSaved: (message: string) => void;
}

function parseDisplayDateDayOfWeek(dateStr: string): number {
  if (!dateStr) return -1;
  const trimmed = dateStr.trim();
  const ddmmyyyy = /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/.exec(trimmed);
  if (ddmmyyyy) {
    const day = Number(ddmmyyyy[1]);
    const month = Number(ddmmyyyy[2]) - 1;
    const year = Number(ddmmyyyy[3]);
    const d = new Date(year, month, day);
    return isNaN(d.getTime()) ? -1 : d.getDay();
  }
  const parsed = new Date(trimmed);
  return isNaN(parsed.getTime()) ? -1 : parsed.getDay();
}

export default function EditActiveInvoiceModal({
  invoiceId,
  token,
  onClose,
  onSaved,
}: EditActiveInvoiceModalProps) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [invoiceMeta, setInvoiceMeta] = useState<InvoiceEditMeta | null>(null);
  const [linkedShifts, setLinkedShifts] = useState<LinkedShiftSummary[]>([]);
  const [items, setItems] = useState<EditableInvoiceLineItem[]>([]);
  const [globalGstType, setGlobalGstType] = useState<'GST Free' | '10%' | 'Mixed'>('GST Free');
  const [showAllCatalogServices, setShowAllCatalogServices] = useState(false);

  const [options, setOptions] = useState<{
    clients: any[];
    staff: any[];
    services: any[];
  }>({
    clients: [],
    staff: [],
    services: [],
  });

  useEffect(() => {
    let cancelled = false;

    const loadAll = async () => {
      setLoading(true);
      setError(null);
      try {
        const [editRes, formRes] = await Promise.all([
          fetch(`/api/invoices/${invoiceId}/edit-data`, {
            headers: { Authorization: `Bearer ${token}` },
          }),
          fetch('/api/invoices/form-data', {
            headers: { Authorization: `Bearer ${token}` },
          }),
        ]);

        const editJson = await editRes.json();
        if (!editRes.ok) {
          throw new Error(editJson.error || 'Failed to load invoice details.');
        }

        const formJson = formRes.ok ? await formRes.json() : { clients: [], staff: [], services: [] };
        if (cancelled) return;

        setInvoiceMeta(editJson.invoice);
        setLinkedShifts(Array.isArray(editJson.linkedShifts) ? editJson.linkedShifts : []);

        const loadedItems: EditableInvoiceLineItem[] = Array.isArray(editJson.items)
          ? editJson.items.map((it: any) => ({
              serviceId: String(it.serviceId ?? ''),
              isCustom: Boolean(it.isCustom),
              customName: String(it.customName ?? ''),
              customCode: String(it.customCode ?? 'CUSTOM'),
              customUnit: String(it.customUnit ?? 'Hour'),
              customRate: String(it.customRate ?? it.rateOverride ?? '0.00'),
              qtyOverride: String(it.qtyOverride ?? '1'),
              rateOverride: String(it.rateOverride ?? '0.00'),
              gstType: it.gstType === '10%' ? '10%' : 'GST Free',
              date: String(it.date ?? ''),
              time: String(it.time ?? ''),
              omitTime: Boolean(it.omitTime),
              staffName: String(it.staffName ?? ''),
              sourceShiftId:
                it.sourceShiftId !== undefined && it.sourceShiftId !== null
                  ? Number(it.sourceShiftId)
                  : null,
            }))
          : [];

        setItems(loadedItems);
        setOptions({
          clients: formJson.clients || [],
          staff: formJson.staff || [],
          services: formJson.services || [],
        });

        if (loadedItems.length > 0) {
          const all10 = loadedItems.every((i) => i.gstType === '10%');
          const allFree = loadedItems.every((i) => i.gstType === 'GST Free');
          setGlobalGstType(all10 ? '10%' : allFree ? 'GST Free' : 'Mixed');
        } else {
          const isHc =
            editJson.invoice?.fundingType === 'HOME_CARE' ||
            editJson.invoice?.fundingType === 'Home Care' ||
            editJson.invoice?.fundingType === 'HCP';
          setGlobalGstType(isHc ? '10%' : 'GST Free');
        }
      } catch (e: any) {
        if (!cancelled) {
          setError(e.message || 'Unable to load invoice for editing.');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    loadAll();
    return () => {
      cancelled = true;
    };
  }, [invoiceId, token]);

  const selectedClient = useMemo(() => {
    if (!invoiceMeta) return null;
    return options.clients.find((c) => Number(c.id) === Number(invoiceMeta.clientId)) || null;
  }, [invoiceMeta, options.clients]);

  const availableCatalogServices = useMemo(() => {
    const currentlyUsedIds = new Set(
      items
        .filter((it) => !it.isCustom && it.serviceId && it.serviceId !== 'orientation')
        .map((it) => Number(it.serviceId))
        .filter((n) => !isNaN(n)),
    );

    if (showAllCatalogServices) {
      return options.services;
    }

    const fundingType = selectedClient?.funding_type || invoiceMeta?.fundingType || 'NDIS';
    const isHomeCareClient =
      fundingType === 'HOME_CARE' ||
      fundingType === 'Home Care' ||
      fundingType === 'HCP';

    const isAtOrHmService = (s: any) => {
      const streamCodes = String(s?.funding_stream || '')
        .toUpperCase()
        .split(',')
        .map((c: string) => c.trim())
        .filter(Boolean);
      if (streamCodes.includes('AT') || streamCodes.includes('HM') || streamCodes.includes('AS')) {
        return true;
      }
      const grp = String(s?.service_group || '').trim().toLowerCase();
      return grp === 'equipment and products' || grp === 'home adjustments';
    };

    if (isHomeCareClient) {
      const hcServices = options.services.filter(
        (s: any) =>
          s.type === 'HOME_CARE' ||
          s.type === 'Home Care' ||
          s.type === 'HCP' ||
          isAtOrHmService(s) ||
          currentlyUsedIds.has(Number(s.id)),
      );
      if (!selectedClient?.service_ids || selectedClient.service_ids.length === 0) {
        return hcServices.length > 0 ? hcServices : options.services;
      }
      const filtered = hcServices.filter(
        (s: any) =>
          selectedClient.service_ids.includes(s.id) ||
          currentlyUsedIds.has(Number(s.id)) ||
          isAtOrHmService(s),
      );
      return filtered.length > 0 ? filtered : hcServices;
    }

    const ndisServices = options.services.filter(
      (s: any) =>
        s.type === 'NDIS' ||
        !s.type ||
        currentlyUsedIds.has(Number(s.id)),
    );

    if (!selectedClient?.service_ids || selectedClient.service_ids.length === 0) {
      return ndisServices.length > 0 ? ndisServices : options.services;
    }
    const filtered = ndisServices.filter(
      (s: any) =>
        selectedClient.service_ids.includes(s.id) || currentlyUsedIds.has(Number(s.id)),
    );
    return filtered.length > 0 ? filtered : ndisServices;
  }, [showAllCatalogServices, options.services, selectedClient, invoiceMeta, items]);

  const staffSuggestions = useMemo(() => {
    const names = new Set<string>();
    linkedShifts.forEach((ls) => {
      if (ls.staffName) names.add(ls.staffName);
    });
    options.staff.forEach((s: any) => {
      const full = `${s.first_name || s.firstName || ''} ${s.last_name || s.lastName || ''}`
        .replace(/\s+/g, ' ')
        .trim();
      if (full) names.add(full);
    });
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [linkedShifts, options.staff]);

  const resolveCatalogServiceDefaults = (serviceId: string, itemDate: string) => {
    if (serviceId === 'orientation') {
      return { rate: 0, unit: 'Hour', name: 'Orientation', code: 'ORIENTATION' };
    }
    const srv = options.services.find((s) => String(s.id) === String(serviceId));
    if (!srv) {
      return { rate: 0, unit: 'Hour', name: '', code: '' };
    }

    if (
      selectedClient?.custom_rates &&
      selectedClient.custom_rates[srv.id] !== undefined &&
      selectedClient.custom_rates[srv.id] !== null
    ) {
      return {
        rate: Number(selectedClient.custom_rates[srv.id]),
        unit: srv.unit || 'Hour',
        name: srv.name || '',
        code: srv.code || '',
      };
    }

    let resolvedRate = Number(srv.rate || 0);
    const dayOfWeek = parseDisplayDateDayOfWeek(itemDate);

    if (srv.rates_json) {
      try {
        const rates = JSON.parse(srv.rates_json || '{}');
        if (dayOfWeek === 0 && rates['Sunday']) {
          resolvedRate = Number(rates['Sunday']);
        } else if (dayOfWeek === 6 && rates['Saturday']) {
          resolvedRate = Number(rates['Saturday']);
        } else if (rates['Weekday']) {
          resolvedRate = Number(rates['Weekday']);
        } else if (rates['Hourly Rate']) {
          resolvedRate = Number(rates['Hourly Rate']);
        } else if (rates['Standard']) {
          resolvedRate = Number(rates['Standard']);
        }
      } catch {
        // Fallback to srv.rate
      }
    }

    return {
      rate: resolvedRate,
      unit: srv.unit || 'Hour',
      name: srv.name || '',
      code: srv.code || '',
    };
  };

  const syncGlobalGstHeader = (updatedItems: EditableInvoiceLineItem[]) => {
    if (updatedItems.length === 0) return;
    const all10 = updatedItems.every((i) => i.gstType === '10%');
    const allFree = updatedItems.every((i) => i.gstType === 'GST Free');
    setGlobalGstType(all10 ? '10%' : allFree ? 'GST Free' : 'Mixed');
  };

  const handleGlobalGstChange = (nextGst: 'GST Free' | '10%' | 'Mixed') => {
    setGlobalGstType(nextGst);
    if (nextGst === 'GST Free' || nextGst === '10%') {
      setItems((prev) => prev.map((it) => ({ ...it, gstType: nextGst })));
    }
  };

  const defaultShiftTemplate = linkedShifts[0] || {
    shiftId: null,
    date: items[0]?.date || '',
    time: items[0]?.time || '',
    staffName: items[0]?.staffName || '',
  };

  const addCatalogItem = () => {
    const defaultGst = globalGstType === '10%' ? '10%' : 'GST Free';
    setItems((prev) => [
      ...prev,
      {
        serviceId: '',
        isCustom: false,
        customName: '',
        customCode: '',
        customUnit: 'Hour',
        customRate: '',
        qtyOverride: '1',
        rateOverride: '0.00',
        gstType: defaultGst,
        date: defaultShiftTemplate.date,
        time: defaultShiftTemplate.time,
        omitTime: false,
        staffName: defaultShiftTemplate.staffName,
        sourceShiftId: defaultShiftTemplate.shiftId,
      },
    ]);
  };

  const addCustomItem = () => {
    const defaultGst = globalGstType === '10%' ? '10%' : 'GST Free';
    setItems((prev) => [
      ...prev,
      {
        serviceId: `custom-${Date.now()}`,
        isCustom: true,
        customName: '',
        customCode: 'CUSTOM',
        customUnit: 'Hour',
        customRate: '0.00',
        qtyOverride: '1',
        rateOverride: '0.00',
        gstType: defaultGst,
        date: defaultShiftTemplate.date,
        time: defaultShiftTemplate.time,
        omitTime: false,
        staffName: defaultShiftTemplate.staffName,
        sourceShiftId: defaultShiftTemplate.shiftId,
      },
    ]);
  };

  const removeItem = (idx: number) => {
    if (items.length <= 1) {
      setError('An invoice must contain at least one billable line item.');
      return;
    }
    setError(null);
    const updated = items.filter((_, i) => i !== idx);
    setItems(updated);
    syncGlobalGstHeader(updated);
  };

  const updateItem = (idx: number, patch: Partial<EditableInvoiceLineItem>) => {
    setError(null);
    setItems((prev) => {
      const next = [...prev];
      next[idx] = { ...next[idx], ...patch };
      if (patch.gstType !== undefined) {
        syncGlobalGstHeader(next);
      }
      return next;
    });
  };

  const handleCatalogServiceSelect = (idx: number, newServiceId: string) => {
    const current = items[idx];
    if (!newServiceId) {
      updateItem(idx, { serviceId: '', rateOverride: '0.00' });
      return;
    }
    const defaults = resolveCatalogServiceDefaults(newServiceId, current.date);
    updateItem(idx, {
      serviceId: newServiceId,
      isCustom: false,
      customUnit: defaults.unit,
      rateOverride: defaults.rate.toFixed(2),
      qtyOverride: current.qtyOverride && Number(current.qtyOverride) > 0 ? current.qtyOverride : '1',
    });
  };

  const handleLinkedShiftChange = (idx: number, newShiftIdStr: string) => {
    const parsedId = newShiftIdStr ? Number(newShiftIdStr) : null;
    const matchedShift = linkedShifts.find((ls) => ls.shiftId === parsedId);
    if (matchedShift) {
      updateItem(idx, {
        sourceShiftId: matchedShift.shiftId,
        date: matchedShift.date,
        time: items[idx].omitTime ? '' : matchedShift.time,
        staffName: matchedShift.staffName,
      });
    } else {
      updateItem(idx, { sourceShiftId: parsedId });
    }
  };

  const totals = useMemo(() => {
    let subtotal = 0;
    let gst = 0;

    items.forEach((row) => {
      const qty = Number(row.qtyOverride || 0);
      const rate =
        row.serviceId === 'orientation'
          ? 0
          : row.isCustom
            ? Number(row.customRate || row.rateOverride || 0)
            : Number(row.rateOverride || 0);
      if (!Number.isFinite(qty) || qty <= 0 || !Number.isFinite(rate) || rate < 0) return;

      const lineSub = qty * rate;
      subtotal += lineSub;
      if (row.gstType === '10%') {
        gst += Math.round(lineSub * 0.1 * 100) / 100;
      }
    });

    gst = Math.round(gst * 100) / 100;
    const total = Math.round((subtotal + gst) * 100) / 100;
    return { subtotal, gst, total };
  }, [items]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (items.length === 0) {
      setError('Please include at least one billable service item.');
      return;
    }

    for (let i = 0; i < items.length; i++) {
      const row = items[i];
      if (!row.isCustom && !row.serviceId) {
        setError(`Please select a catalog service on line item #${i + 1}.`);
        return;
      }
      if (row.isCustom && !row.customName.trim()) {
        setError(`Please enter a service name on custom line item #${i + 1}.`);
        return;
      }
      const qty = Number(row.qtyOverride);
      if (!Number.isFinite(qty) || qty <= 0) {
        setError(`Line item #${i + 1} requires a quantity greater than 0.`);
        return;
      }
      const rate = row.isCustom
        ? Number(row.customRate || row.rateOverride || 0)
        : Number(row.rateOverride || 0);
      if (!Number.isFinite(rate) || rate < 0) {
        setError(`Line item #${i + 1} has an invalid dollar rate.`);
        return;
      }
    }

    setSaving(true);
    try {
      const res = await fetch(`/api/invoices/${invoiceId}/edit`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ items }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to save invoice amendments.');
      }

      const invLabel = invoiceMeta?.invoiceNumber || `Invoice #${invoiceId}`;
      const syncNote =
        data.syncedShiftsCount > 1
          ? `Synced across ${data.syncedShiftsCount} linked shifts & Client Budget`
          : 'Synced with linked shift & Client Budget';
      onSaved(`${invLabel} updated to $${Number(data.amount ?? totals.total).toFixed(2)} • ${syncNote}`);
      onClose();
    } catch (err: any) {
      setError(err.message || 'Network error while saving invoice.');
    } finally {
      setSaving(false);
    }
  };

  const previousAmount = Number(invoiceMeta?.currentAmount ?? 0);
  const deltaAmount = Math.round((totals.total - previousAmount) * 100) / 100;

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="bg-[#121214] border border-white/[0.08] rounded-xl shadow-2xl w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-white/[0.08] bg-[#18181b] flex items-start justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#8B949E] mb-1">
              <span className="font-mono text-brand-teal font-semibold">
                {invoiceMeta?.invoiceNumber || `Invoice #${invoiceId}`}
              </span>
              {invoiceMeta && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-[#E6EDF3] font-medium">{invoiceMeta.clientName}</span>
                  <span aria-hidden="true">·</span>
                  <span>{invoiceMeta.fundingType}</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {invoiceMeta.isMerged
                      ? `Merged Invoice (${linkedShifts.length || 1} linked ${
                          linkedShifts.length === 1 ? 'shift' : 'shifts'
                        })`
                      : 'Single-Shift Active Invoice'}
                  </span>
                </>
              )}
            </div>
            <h2 className="text-base font-semibold text-[#E6EDF3] tracking-tight">
              Amend Active Invoice
            </h2>
            <p className="text-xs text-[#8B949E] mt-0.5">
              Updates the Invoice PDF, Xero/Trilogy payload, and Client Budget drawdown automatically while keeping staff payroll clock times intact.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 flex items-center justify-center rounded-md bg-[#121214] border border-white/[0.08] text-zinc-400 hover:text-white hover:border-white/20 transition-colors shrink-0"
            title="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {loading ? (
          <div className="p-10 flex flex-col items-center justify-center space-y-3 text-[#8B949E]">
            <RefreshCw className="w-5 h-5 animate-spin text-brand-teal" />
            <span className="text-xs">Loading billable line items...</span>
          </div>
        ) : (
          <form onSubmit={handleSave} className="flex-1 flex flex-col min-h-0">
            <datalist id="edit-invoice-staff-suggestions">
              {staffSuggestions.map((name) => (
                <option key={name} value={name} />
              ))}
            </datalist>

            {/* Controls Bar */}
            <div className="px-5 py-3 bg-[#09090b] border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-3 shrink-0">
              <div className="flex flex-wrap items-center gap-4">
                <div className="flex items-center gap-2">
                  <label className="text-xs font-medium text-zinc-400 whitespace-nowrap">
                    Invoice GST:
                  </label>
                  <select
                    value={globalGstType}
                    onChange={(e) =>
                      handleGlobalGstChange(e.target.value as 'GST Free' | '10%' | 'Mixed')
                    }
                    className="bg-[#121214] border border-white/[0.08] rounded-md px-2.5 py-1 text-xs text-white focus:border-brand-teal outline-none"
                  >
                    <option value="GST Free">GST Free</option>
                    <option value="10%">10% GST (All Items)</option>
                    {globalGstType === 'Mixed' && (
                      <option value="Mixed">Mixed (Per-Item GST)</option>
                    )}
                  </select>
                </div>

                <label className="flex items-center gap-1.5 text-xs text-zinc-400 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={showAllCatalogServices}
                    onChange={(e) => setShowAllCatalogServices(e.target.checked)}
                    className="rounded border-white/20 bg-[#121214] text-brand-teal focus:ring-brand-teal"
                  />
                  <span>Show all catalog services</span>
                </label>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={addCatalogItem}
                  className="px-3 py-1.5 rounded-md bg-brand-teal/10 hover:bg-brand-teal/20 border border-brand-teal/25 text-brand-teal text-xs font-medium transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Catalog Item</span>
                </button>
                <button
                  type="button"
                  onClick={addCustomItem}
                  className="px-3 py-1.5 rounded-md bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.1] text-[#E6EDF3] text-xs font-medium transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Custom Item</span>
                </button>
              </div>
            </div>

            {/* Scrollable Line Items Body */}
            <div className="flex-1 overflow-y-auto p-5 space-y-3 bg-[#09090b] custom-scrollbar">
              {error && (
                <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/25 flex items-center gap-2.5 text-xs text-red-300">
                  <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {items.map((row, idx) => {
                const catalogDetails = !row.isCustom
                  ? resolveCatalogServiceDefaults(row.serviceId, row.date)
                  : null;
                const unitLabel = row.isCustom
                  ? row.customUnit || 'Hour'
                  : catalogDetails?.unit || row.customUnit || 'Hour';
                const qtyNum = Number(row.qtyOverride || 0);
                const rateNum =
                  row.serviceId === 'orientation'
                    ? 0
                    : row.isCustom
                      ? Number(row.customRate || row.rateOverride || 0)
                      : Number(row.rateOverride || 0);
                const lineSubtotal =
                  Number.isFinite(qtyNum) && qtyNum > 0 && Number.isFinite(rateNum) && rateNum >= 0
                    ? qtyNum * rateNum
                    : 0;
                const lineGst =
                  row.gstType === '10%'
                    ? Math.round(lineSubtotal * 0.1 * 100) / 100
                    : 0;

                return (
                  <div
                    key={idx}
                    className="bg-[#121214] border border-white/[0.08] rounded-lg p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs text-[#8B949E]">
                        <span className="font-mono text-[#E6EDF3] font-semibold">
                          #{idx + 1}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {row.isCustom ? 'Custom One-Off Item' : 'Catalog Support Item'}
                        </span>
                        {!row.isCustom && catalogDetails?.code && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono text-zinc-400">{catalogDetails.code}</span>
                          </>
                        )}
                      </div>

                      <div className="flex items-center gap-3">
                        <div className="text-xs font-mono tabular-nums text-[#E6EDF3]">
                          <span className="text-zinc-500 mr-1.5">Line Subtotal:</span>
                          <span className="text-brand-teal font-semibold">
                            ${lineSubtotal.toFixed(2)}
                          </span>
                          {lineGst > 0 && (
                            <span className="text-amber-400 ml-1.5">
                              (+${lineGst.toFixed(2)} GST)
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => removeItem(idx)}
                          disabled={items.length <= 1}
                          className="px-2.5 py-1 rounded bg-red-950/30 hover:bg-red-900/40 text-red-400 border border-red-500/20 text-xs font-medium transition-colors disabled:opacity-30 disabled:cursor-not-allowed flex items-center gap-1 whitespace-nowrap shrink-0"
                          title="Remove line item"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Remove</span>
                        </button>
                      </div>
                    </div>

                    {/* Row 1: Service Selection or Custom Name/Code/Unit */}
                    {row.isCustom ? (
                      <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                        <div className="md:col-span-6 space-y-1">
                          <label className="block text-[11px] font-medium text-zinc-400">
                            Custom Service Name
                          </label>
                          <input
                            type="text"
                            required
                            placeholder="e.g. Community Access Adjustment"
                            value={row.customName}
                            onChange={(e) => updateItem(idx, { customName: e.target.value })}
                            className="w-full bg-[#09090b] border border-white/[0.1] rounded-md px-3 py-1.5 text-xs text-white focus:border-brand-teal outline-none"
                          />
                        </div>
                        <div className="md:col-span-3 space-y-1">
                          <label className="block text-[11px] font-medium text-zinc-400">
                            Item Code
                          </label>
                          <input
                            type="text"
                            placeholder="CUSTOM"
                            value={row.customCode}
                            onChange={(e) => updateItem(idx, { customCode: e.target.value })}
                            className="w-full bg-[#09090b] border border-white/[0.1] rounded-md px-3 py-1.5 text-xs text-white font-mono focus:border-brand-teal outline-none"
                          />
                        </div>
                        <div className="md:col-span-3 space-y-1">
                          <label className="block text-[11px] font-medium text-zinc-400">
                            Unit
                          </label>
                          <select
                            value={row.customUnit || 'Hour'}
                            onChange={(e) => updateItem(idx, { customUnit: e.target.value })}
                            className="w-full bg-[#09090b] border border-white/[0.1] rounded-md px-3 py-1.5 text-xs text-white focus:border-brand-teal outline-none"
                          >
                            <option value="Hour">Hour</option>
                            <option value="Kilometre">Kilometre</option>
                            <option value="Standard">Standard</option>
                            <option value="Each">Each</option>
                          </select>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-1">
                        <label className="block text-[11px] font-medium text-zinc-400">
                          Service / Support Item
                        </label>
                        <select
                          required
                          value={row.serviceId}
                          onChange={(e) => handleCatalogServiceSelect(idx, e.target.value)}
                          className="w-full bg-[#09090b] border border-white/[0.1] rounded-md px-3 py-1.5 text-xs text-white focus:border-brand-teal outline-none"
                        >
                          <option value="">Select Catalog Service...</option>
                          <option value="orientation">-- Orientation ($0.00) --</option>
                          {availableCatalogServices.map((s: any) => (
                            <option key={s.id} value={String(s.id)}>
                              {s.name} ({s.code || 'No Code'})
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    {/* Row 2: Qty, Rate, GST, Date, Time, Staff, Budget Shift Link */}
                    <div className="grid grid-cols-2 sm:grid-cols-6 lg:grid-cols-12 gap-3 pt-1">
                      <div className="col-span-1 sm:col-span-2 lg:col-span-2 space-y-1">
                        <label className="block text-[11px] font-medium text-zinc-400">
                          Qty ({unitLabel === 'Kilometre' ? 'KM' : unitLabel})
                        </label>
                        <input
                          type="number"
                          min="0.01"
                          step="0.01"
                          required
                          value={row.qtyOverride}
                          onChange={(e) => updateItem(idx, { qtyOverride: e.target.value })}
                          className="w-full bg-[#09090b] border border-white/[0.1] rounded-md px-2.5 py-1.5 text-xs text-white font-mono tabular-nums focus:border-brand-teal outline-none"
                        />
                      </div>

                      <div className="col-span-1 sm:col-span-2 lg:col-span-2 space-y-1">
                        <label className="block text-[11px] font-medium text-zinc-400">
                          Rate ($)
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          required
                          disabled={row.serviceId === 'orientation'}
                          value={row.isCustom ? row.customRate : row.rateOverride}
                          onChange={(e) =>
                            row.isCustom
                              ? updateItem(idx, {
                                  customRate: e.target.value,
                                  rateOverride: e.target.value,
                                })
                              : updateItem(idx, { rateOverride: e.target.value })
                          }
                          className="w-full bg-[#09090b] border border-white/[0.1] rounded-md px-2.5 py-1.5 text-xs text-white font-mono tabular-nums focus:border-brand-teal outline-none disabled:opacity-50"
                        />
                      </div>

                      <div className="col-span-2 sm:col-span-2 lg:col-span-2 space-y-1">
                        <label className="block text-[11px] font-medium text-zinc-400">
                          GST
                        </label>
                        <select
                          value={row.gstType}
                          onChange={(e) => updateItem(idx, { gstType: e.target.value })}
                          className="w-full bg-[#09090b] border border-white/[0.1] rounded-md px-2.5 py-1.5 text-xs text-white focus:border-brand-teal outline-none"
                        >
                          <option value="GST Free">GST Free</option>
                          <option value="10%">10% GST</option>
                        </select>
                      </div>

                      <div className="col-span-1 sm:col-span-2 lg:col-span-2 space-y-1">
                        <label className="block text-[11px] font-medium text-zinc-400">
                          Service Date
                        </label>
                        <input
                          type="text"
                          placeholder="DD-MM-YYYY"
                          value={row.date}
                          onChange={(e) => updateItem(idx, { date: e.target.value })}
                          className="w-full bg-[#09090b] border border-white/[0.1] rounded-md px-2.5 py-1.5 text-xs text-white font-mono tabular-nums focus:border-brand-teal outline-none"
                        />
                      </div>

                      <div className="col-span-1 sm:col-span-2 lg:col-span-2 space-y-1">
                        <div className="flex items-center justify-between">
                          <label className="block text-[11px] font-medium text-zinc-400">
                            Time Label
                          </label>
                          <label className="flex items-center gap-1 text-[10px] text-zinc-500 cursor-pointer select-none">
                            <input
                              type="checkbox"
                              checked={row.omitTime}
                              onChange={(e) =>
                                updateItem(idx, {
                                  omitTime: e.target.checked,
                                  time: e.target.checked ? '' : row.time || defaultShiftTemplate.time,
                                })
                              }
                              className="rounded border-white/20 bg-[#09090b] text-brand-teal"
                            />
                            <span>Omit</span>
                          </label>
                        </div>
                        <input
                          type="text"
                          disabled={row.omitTime}
                          placeholder={row.omitTime ? 'Omitted on PDF' : '09:00 AM - 01:00 PM'}
                          value={row.omitTime ? '' : row.time}
                          onChange={(e) => updateItem(idx, { time: e.target.value })}
                          className="w-full bg-[#09090b] border border-white/[0.1] rounded-md px-2.5 py-1.5 text-xs text-white font-mono focus:border-brand-teal outline-none disabled:opacity-40"
                        />
                      </div>

                      <div className="col-span-2 sm:col-span-2 lg:col-span-2 space-y-1">
                        <label className="block text-[11px] font-medium text-zinc-400">
                          Provided By (Staff)
                        </label>
                        <input
                          type="text"
                          list="edit-invoice-staff-suggestions"
                          placeholder="Staff Name"
                          value={row.staffName}
                          onChange={(e) => updateItem(idx, { staffName: e.target.value })}
                          className="w-full bg-[#09090b] border border-white/[0.1] rounded-md px-2.5 py-1.5 text-xs text-white focus:border-brand-teal outline-none"
                        />
                      </div>
                    </div>

                    {/* Linked Shift Budget Sync selector when Merged Invoice has 2+ linked shifts */}
                    {invoiceMeta?.isMerged && linkedShifts.length > 1 && (
                      <div className="pt-2 border-t border-white/[0.06] flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <span className="text-zinc-400">
                          Client Budget Shift Link (Option A Auto-Sync):
                        </span>
                        <select
                          value={row.sourceShiftId ? String(row.sourceShiftId) : ''}
                          onChange={(e) => handleLinkedShiftChange(idx, e.target.value)}
                          className="bg-[#09090b] border border-white/[0.1] rounded px-2.5 py-1 text-xs text-zinc-200 focus:border-brand-teal outline-none"
                        >
                          {linkedShifts.map((ls) => (
                            <option key={ls.shiftId} value={String(ls.shiftId)}>
                              Shift #{ls.shiftId} · {ls.date} · {ls.staffName || 'Unassigned'} ({ls.time})
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Footer Totals & Save */}
            <div className="px-5 py-4 border-t border-white/[0.08] bg-[#18181b] flex flex-col sm:flex-row sm:items-center justify-between gap-4 shrink-0">
              <div className="flex flex-wrap items-center gap-6 text-xs font-mono tabular-nums">
                <div>
                  <span className="text-zinc-500 block font-sans text-[11px]">Previous Total</span>
                  <span className="text-zinc-300 text-sm">${previousAmount.toFixed(2)}</span>
                </div>
                <div>
                  <span className="text-zinc-500 block font-sans text-[11px]">Subtotal</span>
                  <span className="text-[#E6EDF3] text-sm">${totals.subtotal.toFixed(2)}</span>
                </div>
                <div>
                  <span className="text-zinc-500 block font-sans text-[11px]">GST</span>
                  <span className={`text-sm ${totals.gst > 0 ? 'text-amber-400' : 'text-zinc-400'}`}>
                    ${totals.gst.toFixed(2)}
                  </span>
                </div>
                <div>
                  <span className="text-zinc-500 block font-sans text-[11px]">Amended Total</span>
                  <div className="flex items-baseline gap-2">
                    <span className="text-brand-teal font-bold text-base">
                      ${totals.total.toFixed(2)}
                    </span>
                    {Math.abs(deltaAmount) >= 0.01 && (
                      <span
                        className={`text-[11px] ${
                          deltaAmount > 0 ? 'text-amber-400' : 'text-emerald-400'
                        }`}
                      >
                        ({deltaAmount > 0 ? '+' : ''}
                        {deltaAmount.toFixed(2)})
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 shrink-0">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-xs font-medium text-zinc-400 hover:text-white transition-colors whitespace-nowrap"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-md bg-gradient-to-r from-brand-teal to-brand-green text-white text-xs font-semibold shadow-sm hover:opacity-95 transition-opacity disabled:opacity-50 flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  {saving ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Saving & Syncing...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle className="w-3.5 h-3.5" />
                      <span>Save Amendments</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
