import React, { useState, useEffect } from 'react';
import { X, FileText, Download, Printer, Tag, Eye, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

interface Props {
  remittanceId: number;
  remittanceNumber?: string;
  onClose: () => void;
}

export default function RemittancePreviewModal({ remittanceId, remittanceNumber, onClose }: Props) {
  const { token } = useAuth();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<'document' | 'pdf'>('document');
  const [pdfBlobUrl, setPdfBlobUrl] = useState<string | null>(null);
  const [loadingPdf, setLoadingPdf] = useState(false);

  useEffect(() => {
    fetchData();
  }, [remittanceId]);

  useEffect(() => {
    return () => {
      if (pdfBlobUrl) {
        window.URL.revokeObjectURL(pdfBlobUrl);
      }
    };
  }, [pdfBlobUrl]);

  const fetchData = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/remittances/${remittanceId}/preview`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const contentType = res.headers.get('content-type') || '';
        if (contentType.includes('application/pdf')) {
          const blob = await res.blob();
          const blobUrl = window.URL.createObjectURL(blob);
          setPdfBlobUrl(blobUrl);
          setViewMode('pdf');
          setData({ isHistoricalPdf: true });
        } else {
          const json = await res.json();
          setData(json.data);
        }
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const getDownloadUrl = () => `/api/remittances/${remittanceId}/download`;

  const loadPdfView = async () => {
    if (pdfBlobUrl) {
      setViewMode('pdf');
      return;
    }
    setLoadingPdf(true);
    try {
      const res = await fetch(getDownloadUrl(), {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (!res.ok) throw new Error('Failed to load PDF');
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      setPdfBlobUrl(url);
      setViewMode('pdf');
    } catch (e) {
      console.error(e);
    } finally {
      setLoadingPdf(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadPdf = async () => {
    try {
      const remNum = data?.invoiceNum || remittanceNumber || `REM-${remittanceId}`;
      const res = await fetch(getDownloadUrl(), {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (!res.ok) throw new Error('Download failed');
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${remNum}.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
    } catch (e) {
      console.error(e);
    }
  };

  if (loading) {
    return (
      <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
        <div className="absolute inset-0" onClick={onClose} />
        <div className="bg-[#121216] border border-white/10 rounded-2xl shadow-2xl p-8 flex flex-col items-center justify-center relative z-10 text-center max-w-sm">
          <div className="w-10 h-10 rounded-xl bg-brand-teal/15 flex items-center justify-center text-brand-teal mb-3 animate-pulse border border-brand-teal/30">
            <FileText className="w-5 h-5" />
          </div>
          <p className="text-white font-medium text-sm">Loading Remittance Preview</p>
          <span className="text-zinc-500 text-xs mt-1">Retrieving remittance details...</span>
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
        <div className="absolute inset-0" onClick={onClose} />
        <div className="bg-[#121216] border border-white/10 rounded-2xl shadow-2xl w-full max-w-md p-8 text-center flex flex-col items-center justify-center gap-4 relative z-10">
          <p className="text-zinc-300 font-semibold text-base">Failed to load remittance preview</p>
          <p className="text-zinc-500 text-xs">The remittance record could not be retrieved from the server.</p>
          <button
            onClick={onClose}
            className="px-5 py-2 bg-brand-teal/20 hover:bg-brand-teal/30 text-brand-teal border border-brand-teal/40 font-medium text-xs rounded-lg transition-colors cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    );
  }

  if (data.isHistoricalPdf && pdfBlobUrl) {
    return (
      <div className="fixed inset-0 z-[9999] flex flex-col items-center justify-center bg-black/80 backdrop-blur-sm p-2 sm:p-4 md:p-6 overflow-hidden">
        <div className="absolute inset-0" onClick={onClose} />
        <div className="relative z-10 w-full max-w-5xl flex flex-col h-[92vh] bg-[#121216] rounded-xl shadow-2xl overflow-hidden border border-white/10">
          <div className="flex-none bg-[#161820] border-b border-white/[0.08] px-5 py-3 flex items-center justify-between gap-4">
            <div className="flex items-center space-x-3">
              <div className="w-8 h-8 rounded-lg bg-teal-500/10 flex items-center justify-center text-teal-400 border border-teal-500/25">
                <FileText className="w-4 h-4" />
              </div>
              <span className="text-sm font-semibold text-white">{remittanceNumber || 'Historical Remittance PDF'}</span>
            </div>
            <div className="flex items-center space-x-2">
              <button
                type="button"
                onClick={handleDownloadPdf}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-teal-600 hover:bg-teal-500 text-white text-xs font-medium rounded-lg transition-colors shadow-sm cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download PDF</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 text-zinc-400 hover:text-white hover:bg-white/10 rounded-lg transition-colors cursor-pointer"
                title="Close Preview"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>
          <div className="flex-1 bg-black/60 relative overflow-hidden flex items-center justify-center">
            <iframe src={`${pdfBlobUrl}#view=FitH`} className="w-full h-full border-0" title="PDF Preview" />
          </div>
        </div>
      </div>
    );
  }

  const {
    shift,
    settingsMap = {},
    invoiceNum,
    invoiceDate,
    lineItems = [],
    subtotal = 0,
    totalAmount = 0,
    gstAmount = 0,
    remittanceStatus,
    contractor,
    client,
    customBusinessName,
    clientReference,
    isSupplierBill,
    invoiceReference,
    transactionReference
  } = data;

  const fundingType = shift?.funding_type || client?.funding_type || 'NDIS';
  const isHomeCare = fundingType === 'HCP' || fundingType === 'Home Care' || fundingType === 'HOME_CARE';
  const clientName = client
    ? `${client.first_name || ''} ${client.last_name || ''}`.trim()
    : `${shift?.c_fn || ''} ${shift?.c_ln || ''}`.trim();
  const businessNameRef = String(customBusinessName || '').trim();
  const clientRefLabel = String(clientReference || '').trim();
  const payeeName = contractor?.first_name
    ? `${contractor.first_name} ${contractor.last_name || ''}`.trim()
    : (contractor?.custom_payee_name || businessNameRef || 'Supplier');
  const showBusinessRegarding = Boolean(businessNameRef && businessNameRef.toLowerCase() !== payeeName.toLowerCase());
  const payeeEmail = contractor?.email || '';
  const payeePhone = contractor?.mobile || contractor?.phone || '';

  const ndisLabel = isHomeCare ? 'Home Care ID:' : 'NDIS No:';
  const ndisVal = client?.aged_care_id || client?.my_aged_care_id || client?.ndis_number || shift?.my_aged_care_id || shift?.ndis_number;
  const statusLabel = remittanceStatus === 'EMAILED' ? 'PAID & EMAILED' : remittanceStatus === 'READY_TO_SEND' ? 'READY TO SEND' : (remittanceStatus || 'GENERATED');

  return (
    <div className="fixed inset-0 z-[9999] flex flex-col items-center justify-center bg-black/80 backdrop-blur-sm p-2 sm:p-4 md:p-6 overflow-hidden">
      {/* Background Overlay */}
      <div className="absolute inset-0" onClick={onClose} />

      {/* Modal Dialog */}
      <div className="relative z-10 w-full max-w-5xl flex flex-col h-[92vh] bg-[#121216] rounded-xl shadow-2xl overflow-hidden border border-white/10">

        {/* Top Header & Toolbar */}
        <div className="flex-none bg-[#161820] border-b border-white/[0.08] px-5 py-3 flex items-center justify-between gap-4 print:hidden">
          <div className="flex items-center space-x-3">
            <div className="w-8 h-8 rounded-lg bg-teal-500/10 flex items-center justify-center text-teal-400 border border-teal-500/25">
              <FileText className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold text-white">{invoiceNum}</span>
                <span className="text-[10px] uppercase font-semibold px-2 py-0.5 rounded-full border bg-emerald-500/10 text-emerald-300 border-emerald-500/30">
                  {statusLabel}
                </span>
              </div>
              <p className="text-[11px] text-zinc-400 mt-0.5">
                {payeeName}{clientName ? ` • Client: ${clientName}` : showBusinessRegarding ? ` • Business: ${businessNameRef}` : ''} • Issued {invoiceDate}
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-2">
            {/* View Mode Toggle */}
            <div className="bg-[#0e0f14] border border-white/10 p-0.5 rounded-lg flex items-center text-xs">
              <button
                type="button"
                onClick={() => setViewMode('document')}
                className={`px-3 py-1 rounded-md font-medium transition-all cursor-pointer ${
                  viewMode === 'document'
                    ? 'bg-teal-600 text-white shadow-sm'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                Document
              </button>
              <button
                type="button"
                onClick={loadPdfView}
                disabled={loadingPdf}
                className={`px-3 py-1 rounded-md font-medium transition-all flex items-center gap-1 cursor-pointer ${
                  viewMode === 'pdf'
                    ? 'bg-teal-600 text-white shadow-sm'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Eye className="w-3 h-3" />
                <span>{loadingPdf ? 'Loading...' : 'PDF'}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={handlePrint}
              className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-zinc-200 text-xs font-medium rounded-lg transition-colors cursor-pointer"
              title="Print Remittance"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadPdf}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-teal-600 hover:bg-teal-500 text-white text-xs font-medium rounded-lg transition-colors shadow-sm cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-zinc-400 hover:text-white hover:bg-white/10 rounded-lg transition-colors cursor-pointer"
              title="Close Preview"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Modal Body */}
        {viewMode === 'pdf' && pdfBlobUrl ? (
          <div className="flex-1 bg-black/60 relative overflow-hidden flex items-center justify-center">
            <iframe
              src={`${pdfBlobUrl}#view=FitH`}
              className="w-full h-full border-0"
              title="PDF Preview"
            />
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 md:p-8 flex flex-col items-center gap-8 bg-[#0d0e12] custom-scrollbar">

            {/* Clean White Paper Remittance Sheet */}
            <div className="bg-white w-full max-w-4xl shrink-0 shadow-xl rounded-xl p-8 sm:p-12 text-zinc-900 font-sans flex flex-col relative overflow-hidden isolate border border-zinc-200/90 print:shadow-none print:border-none print:m-0 print:p-0">
              {/* Subtle Faded Houses & Colour-Accent Swooshes Background */}
              <div className="pointer-events-none select-none absolute inset-0 overflow-hidden -z-10" aria-hidden="true">
                <img
                  src="/hith houses for folder.png"
                  alt=""
                  className="absolute -top-6 inset-x-0 w-full h-[360px] object-cover opacity-[0.26] [mask-image:radial-gradient(ellipse_95%_75%_at_85%_25%,black_15%,rgba(0,0,0,0.6)_45%,rgba(0,0,0,0.2)_72%,transparent_96%)] [-webkit-mask-image:radial-gradient(ellipse_95%_75%_at_85%_25%,black_15%,rgba(0,0,0,0.6)_45%,rgba(0,0,0,0.2)_72%,transparent_96%)]"
                />
                <img
                  src="/hith houses for folder.png"
                  alt=""
                  className="absolute top-[28%] inset-x-0 w-full h-[360px] object-cover opacity-[0.22] [mask-image:radial-gradient(ellipse_95%_70%_at_15%_50%,black_15%,rgba(0,0,0,0.55)_45%,rgba(0,0,0,0.18)_72%,transparent_96%)] [-webkit-mask-image:radial-gradient(ellipse_95%_70%_at_15%_50%,black_15%,rgba(0,0,0,0.55)_45%,rgba(0,0,0,0.18)_72%,transparent_96%)]"
                />
                <img
                  src="/hith houses for folder.png"
                  alt=""
                  className="absolute -bottom-8 inset-x-0 w-full h-[360px] object-cover opacity-[0.26] [mask-image:radial-gradient(ellipse_95%_75%_at_85%_75%,black_15%,rgba(0,0,0,0.6)_45%,rgba(0,0,0,0.2)_72%,transparent_96%)] [-webkit-mask-image:radial-gradient(ellipse_95%_75%_at_85%_75%,black_15%,rgba(0,0,0,0.6)_45%,rgba(0,0,0,0.2)_72%,transparent_96%)]"
                />
                <svg className="absolute inset-0 w-full h-full" viewBox="0 0 612 792" preserveAspectRatio="none" fill="none">
                  {/* Top-Right Swooshes */}
                  <path d="M250 0 C360 75, 495 25, 612 155 L612 95 C505 5, 395 45, 310 0 Z" fill="#0D8A99" fillOpacity="0.055" />
                  <path d="M330 0 C430 55, 530 35, 612 120 L612 75 C540 15, 450 25, 385 0 Z" fill="#52B788" fillOpacity="0.05" />
                  <path d="M220 0 C355 92, 495 40, 612 175" stroke="#38BDF8" strokeOpacity="0.14" strokeWidth="1.5" />
                  {/* Mid-Left Swooshes */}
                  <path d="M0 220 C95 290, 125 420, 0 520 L0 470 C85 395, 65 300, 0 255 Z" fill="#52B788" fillOpacity="0.045" />
                  <path d="M0 265 C120 335, 90 455, 0 545 L0 505 C65 435, 85 345, 0 295 Z" fill="#0D8A99" fillOpacity="0.04" />
                  <path d="M0 240 C115 315, 110 435, 0 535" stroke="#0D9488" strokeOpacity="0.12" strokeWidth="1.2" />
                  {/* Bottom-Right Swooshes */}
                  <path d="M190 792 C335 685, 485 735, 612 575 L612 635 C495 760, 355 720, 250 792 Z" fill="#0D8A99" fillOpacity="0.055" />
                  <path d="M275 792 C400 710, 515 745, 612 620 L612 665 C525 765, 420 735, 330 792 Z" fill="#38BDF8" fillOpacity="0.045" />
                  <path d="M165 792 C325 670, 480 725, 612 555" stroke="#52B788" strokeOpacity="0.14" strokeWidth="1.5" />
                </svg>
              </div>

              {/* Header */}
              <div className="flex flex-col sm:flex-row justify-between items-start gap-6 pb-6 border-b border-zinc-200">
                {/* Provider Logo */}
                <div className="flex flex-col max-w-sm">
                  {settingsMap.letterheadLogo ? (
                    <img src={settingsMap.letterheadLogo} alt="Logo" className="h-36 sm:h-44 max-w-[340px] sm:max-w-[420px] w-auto object-contain mix-blend-multiply" />
                  ) : (
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-teal-600 flex items-center justify-center text-white font-bold text-base shadow-sm">
                        H
                      </div>
                      <h1 className="text-xl font-bold uppercase text-zinc-900 tracking-tight">
                        {settingsMap.businessName || 'HAPPY IN THE HOME'}
                      </h1>
                    </div>
                  )}
                </div>

                {/* Remittance Meta */}
                <div className="sm:text-right flex flex-col sm:items-end">
                  <div className="text-2xl font-light text-zinc-800 tracking-wide mb-1">
                    REMITTANCE ADVICE
                  </div>
                  <div className="text-sm font-semibold font-mono text-teal-700 mb-2">
                    {invoiceNum}
                  </div>
                  <div className="text-xs text-zinc-600 space-y-0.5">
                    <div><span className="font-medium text-zinc-500">Date Issued:</span> {invoiceDate}</div>
                    <div><span className="font-medium text-zinc-500">Page:</span> Page 1 of 1</div>
                  </div>
                </div>
              </div>

              {/* Service Provider / To (Payee) Two-Column Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 my-6 pt-2">
                {/* Service Provider Card */}
                <div className="border-t-2 border-teal-600 pt-3 text-xs space-y-1">
                  <div className="font-bold text-[10px] uppercase tracking-wider text-teal-700 mb-1">
                    Service Provider
                  </div>
                  <div className="font-bold text-sm text-zinc-900">
                    {settingsMap.businessName || 'Happy in the Home'}
                  </div>
                  <div className="text-zinc-600 space-y-0.5 leading-relaxed">
                    <p>NDIS & Home Care Registered Provider</p>
                    {settingsMap.abn && <p>ABN: {settingsMap.abn}</p>}
                    {settingsMap.businessAddress && <p>{settingsMap.businessAddress}</p>}
                    {(settingsMap.contactEmail || settingsMap.businessEmail) && (
                      <p>{settingsMap.contactEmail || settingsMap.businessEmail}</p>
                    )}
                    {settingsMap.contactPhone && <p>Tel: {settingsMap.contactPhone}</p>}
                  </div>
                </div>

                {/* To (Payee) Card */}
                <div className="border-t-2 border-teal-600 pt-3 text-xs space-y-1">
                  <div className="font-bold text-[10px] uppercase tracking-wider text-teal-700 mb-1">
                    To (Payee)
                  </div>
                  <div className="font-bold text-sm text-zinc-900">
                    {payeeName}
                  </div>
                  <div className="text-zinc-600 space-y-0.5 leading-relaxed">
                    {payeeEmail && <p>{payeeEmail}</p>}
                    {payeePhone && <p>Tel: {payeePhone}</p>}
                  </div>

                  {(clientName || clientRefLabel || showBusinessRegarding || invoiceReference || transactionReference) && (
                    <div className="mt-3 pt-2.5 border-t border-zinc-200/70 space-y-1">
                      {clientName ? (
                        <div>
                          <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                            Regarding Client
                          </div>
                          <div className="font-semibold text-zinc-800">{clientName}</div>
                          {ndisVal && (
                            <div className={`text-[11px] font-medium ${isHomeCare ? 'text-purple-800' : 'text-teal-800'}`}>
                              {ndisLabel} {ndisVal}
                            </div>
                          )}
                        </div>
                      ) : clientRefLabel ? (
                        <div>
                          <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                            Reference
                          </div>
                          <div className="font-semibold text-zinc-800">{clientRefLabel}</div>
                        </div>
                      ) : showBusinessRegarding ? (
                        <div>
                          <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                            Regarding Business
                          </div>
                          <div className="font-semibold text-zinc-800">{businessNameRef}</div>
                        </div>
                      ) : null}
                      {(invoiceReference || transactionReference) && (
                        <div className="flex flex-wrap gap-x-6 gap-y-1 pt-1 text-[11px] text-zinc-600">
                          {invoiceReference && (
                            <div>
                              <span className="text-zinc-400 font-medium">Invoice Ref: </span>
                              <span className="font-semibold text-zinc-800 font-mono">{invoiceReference}</span>
                            </div>
                          )}
                          {transactionReference && (
                            <div>
                              <span className="text-zinc-400 font-medium">Transaction Ref: </span>
                              <span className="font-semibold text-zinc-800 font-mono">{transactionReference}</span>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Line Items Table */}
              <div className="overflow-x-auto my-2">
                <table className="w-full text-xs text-left align-top border-collapse">
                  <thead>
                    <tr className="border-b-2 border-zinc-900 text-[11px] uppercase tracking-wider font-semibold text-zinc-900">
                      <th className="py-2.5 px-2 w-[15%]">Date</th>
                      <th className="py-2.5 px-2 w-[40%]">Description</th>
                      <th className="py-2.5 px-2 text-right w-[8%]">Qty</th>
                      <th className="py-2.5 px-2 text-left w-[9%]">Unit</th>
                      <th className="py-2.5 px-2 text-right w-[10%]">Rate</th>
                      <th className="py-2.5 px-2 text-right w-[8%]">GST</th>
                      <th className="py-2.5 px-2 text-right w-[10%]">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-200">
                    {lineItems.map((item: any, i: number) => {
                      const itemGst = item.gst !== undefined
                        ? Number(item.gst)
                        : (gstAmount > 0 ? Math.round(Number(item.amount || 0) * 0.1 * 100) / 100 : 0);
                      return (
                        <tr key={i} className="hover:bg-zinc-50/70 transition-colors">
                          {/* Date */}
                          <td className="py-3 px-2 text-zinc-900 align-top whitespace-nowrap font-medium">
                            {item.date || invoiceDate || '—'}
                          </td>

                          {/* Description */}
                          <td className="py-3 px-2 align-top">
                            <div className="font-semibold text-zinc-900 leading-snug mb-1">
                              {item.serviceName || item.name || 'Service Item'}
                            </div>
                            <div className="flex items-center gap-1.5 flex-wrap">
                              {item.code && item.code !== 'N/A' && (
                                <span className="inline-flex items-center gap-1 font-mono text-[10px] bg-teal-50 text-teal-800 border border-teal-200 px-1.5 py-0.2 rounded">
                                  <Tag className="w-2.5 h-2.5" />
                                  {item.code}
                                </span>
                              )}
                              <span className="inline-flex items-center px-1.5 py-0.2 rounded text-[9px] font-semibold tracking-wide uppercase border bg-zinc-100 text-zinc-600 border-zinc-200">
                                {isSupplierBill ? 'Supplier Bill' : isHomeCare ? 'Home Care' : 'NDIS'}
                              </span>
                              {itemGst > 0 && (
                                <span className="inline-flex items-center text-[10px] font-semibold text-amber-700 bg-amber-50 border border-amber-200 px-1.5 py-0.2 rounded font-sans">
                                  {item.gstType === '10% Incl' ? '10% GST (Incl.)' : '10% GST'}
                                </span>
                              )}
                            </div>
                          </td>

                          {/* Qty */}
                          <td className="py-3 px-2 text-right font-medium text-zinc-900 align-top">
                            {item.qty}
                          </td>

                          {/* Unit */}
                          <td className="py-3 px-2 text-left text-zinc-500 text-[11px] align-top">
                            {/^(km|kilometre|kilometres|kilometer|kilometers)$/i.test(String(item.unit || '').trim()) ? 'KM' : (item.unit || 'Hour')}
                          </td>

                          {/* Rate */}
                          <td className="py-3 px-2 text-right font-mono text-zinc-700 align-top whitespace-nowrap">
                            ${Number(item.rate || 0).toFixed(2)}
                          </td>

                          {/* GST */}
                          <td className="py-3 px-2 text-right font-mono text-zinc-700 align-top whitespace-nowrap">
                            ${itemGst.toFixed(2)}
                          </td>

                          {/* Amount */}
                          <td className="py-3 px-2 text-right font-semibold font-mono text-zinc-900 align-top whitespace-nowrap">
                            ${Number(item.amount || 0).toFixed(2)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Bottom Section: Payment Confirmation + TOTAL PAID Summary Card */}
              <div className="flex flex-col sm:flex-row justify-between items-stretch sm:items-start gap-6 mt-6 pt-5 border-t-2 border-zinc-900">
                {/* Left: Payment Confirmation Card + PAID Stamp */}
                <div className="w-full sm:max-w-xs flex flex-col gap-4">
                  <div className="bg-zinc-50 p-4 rounded-lg border border-zinc-200 text-xs">
                    <div className="font-bold uppercase tracking-wider text-[11px] text-zinc-900 mb-2.5 border-b border-zinc-200 pb-1.5">
                      Payment Confirmation
                    </div>
                    <div className="space-y-1.5">
                      <div className="grid grid-cols-[95px_1fr]"><span className="text-zinc-500">Method:</span><span className="font-semibold text-zinc-900">Bank Transfer</span></div>
                      <div className="grid grid-cols-[95px_1fr]"><span className="text-zinc-500">Payee:</span><span className="font-semibold text-zinc-900">{payeeName}</span></div>
                      {invoiceReference && (
                        <div className="grid grid-cols-[95px_1fr]"><span className="text-zinc-500">Invoice Ref:</span><span className="font-semibold text-zinc-900 font-mono">{invoiceReference}</span></div>
                      )}
                      {transactionReference && (
                        <div className="grid grid-cols-[95px_1fr]"><span className="text-zinc-500">Trans. Ref:</span><span className="font-semibold text-zinc-900 font-mono">{transactionReference}</span></div>
                      )}
                    </div>
                    <div className="mt-3 pt-2.5 border-t border-zinc-200 grid grid-cols-[95px_1fr] items-center">
                      <span className="font-bold text-zinc-900">Remittance:</span>
                      <span className="font-bold font-mono text-teal-700">{invoiceNum}</span>
                    </div>
                  </div>
                </div>

                {/* Right: Financial Summary Box + PAID Stamp */}
                <div className="w-full sm:max-w-xs md:max-w-sm flex flex-col items-end gap-4">
                  <div className="w-full bg-zinc-50 p-4 rounded-lg border border-zinc-200 space-y-2 text-xs">
                    <div className="flex justify-between text-zinc-600 font-medium">
                      <span>Subtotal:</span>
                      <span className="font-mono text-zinc-900 font-semibold">${Number(subtotal).toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between text-zinc-600 font-medium">
                      <span>{gstAmount > 0 ? 'GST (10%):' : 'GST (GST-Free):'}</span>
                      <span className="font-mono text-zinc-900 font-semibold">${Number(gstAmount || 0).toFixed(2)}</span>
                    </div>
                    <div className="border-t border-zinc-300 pt-2.5 mt-2 flex justify-between items-baseline">
                      <span className="font-bold text-zinc-900 text-sm tracking-tight">TOTAL PAID:</span>
                      <span className="font-extrabold text-teal-700 font-mono text-base">${Number(totalAmount).toFixed(2)}</span>
                    </div>
                    <div className="text-[10px] text-zinc-400 text-right">
                      AUD • Inclusive of applicable GST
                    </div>
                  </div>

                  {/* Rubber PAID Stamp */}
                  <div className="inline-flex items-center gap-2 px-5 py-1.5 border-[3px] border-emerald-600/75 rounded-md text-emerald-600/80 font-extrabold text-xl tracking-widest uppercase select-none -rotate-2 shadow-sm">
                    <CheckCircle2 className="w-5 h-5 stroke-[2.5]" />
                    <span>PAID</span>
                  </div>
                </div>
              </div>

              {/* Remittance Confirmation Note */}
              <div className="mt-8 text-center text-xs text-zinc-500">
                This remittance advice confirms payment for the services listed above.
              </div>

              {/* Footer */}
              <div className="mt-6 pt-4 border-t border-zinc-200 flex flex-col sm:flex-row items-center justify-between text-[11px] text-zinc-400 gap-2">
                <div>{settingsMap.businessName || 'Happy in the Home'} • Generated via Care Management System</div>
                <div className="font-mono">Ref: {invoiceNum}</div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
