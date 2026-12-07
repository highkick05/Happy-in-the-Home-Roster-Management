import React, { useState, useMemo, useEffect } from 'react';
import { X, AlertCircle } from 'lucide-react';
import { format } from 'date-fns/format';
import { ShiftEvent } from './types';

interface BulkCancelShiftsModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedShifts: ShiftEvent[];
  cancellationNoticePeriod?: string | number;
  token: string | null;
  onCompleted: () => void;
}

export default function BulkCancelShiftsModal({
  isOpen,
  onClose,
  selectedShifts,
  cancellationNoticePeriod = '24',
  token,
  onCompleted,
}: BulkCancelShiftsModalProps) {
  const [clientGaveNotice, setClientGaveNotice] = useState<boolean>(true);
  const [staffAttended, setStaffAttended] = useState<boolean>(false);
  const [staffPayHours, setStaffPayHours] = useState<string>('1');
  const [reason, setReason] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  useEffect(() => {
    if (isOpen) {
      setClientGaveNotice(true);
      setStaffAttended(false);
      setStaffPayHours('1');
      setReason('');
      setErrorMsg(null);
      setIsSubmitting(false);
    }
  }, [isOpen]);

  const { cancellableShifts, skippedShifts } = useMemo(() => {
    const cancellable: ShiftEvent[] = [];
    const skipped: ShiftEvent[] = [];
    const sorted = [...selectedShifts].sort(
      (a, b) => new Date(a.start).getTime() - new Date(b.start).getTime()
    );
    for (const s of sorted) {
      if (
        s.status === 'CANCELLED' ||
        s.status === 'COMPLETED' ||
        s.invoiceLocked
      ) {
        skipped.push(s);
      } else {
        cancellable.push(s);
      }
    }
    return { cancellableShifts: cancellable, skippedShifts: skipped };
  }, [selectedShifts]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (cancellableShifts.length === 0) {
      setErrorMsg('None of the selected shifts can be cancelled because they are already completed, cancelled, or invoiced.');
      return;
    }

    if (!reason.trim()) {
      setErrorMsg('Please enter a shared reason for cancelling these shifts.');
      return;
    }

    if (
      staffAttended &&
      (!staffPayHours || isNaN(Number(staffPayHours)) || Number(staffPayHours) <= 0)
    ) {
      setErrorMsg('Please enter valid hours to pay the staff member.');
      return;
    }

    if (!token) {
      setErrorMsg('Authentication session expired. Please sign in again.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch('/api/shifts/batch-action', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action: 'cancel',
          shiftIds: cancellableShifts.map((s) => s.id),
          reason: reason.trim(),
          clientGaveNotice,
          staffAttended,
          staffPayHours: staffAttended ? Number(staffPayHours) : 0,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(data.error || 'Failed to cancel selected shifts.');
        setIsSubmitting(false);
        return;
      }

      window.dispatchEvent(new CustomEvent('refresh-notifications'));
      onCompleted();
    } catch (err) {
      console.error('Bulk cancel error:', err);
      setErrorMsg('Network error while cancelling shifts. Please try again.');
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/75 backdrop-blur-xs p-3 sm:p-5"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !isSubmitting) onClose();
      }}
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-2xl max-h-[90vh] flex flex-col bg-[#121214] border border-white/[0.08] rounded-xl text-zinc-100 shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-white/[0.08] shrink-0">
          <div className="min-w-0">
            <h2 className="text-lg font-semibold text-white tracking-tight truncate">
              Cancel Selected Shifts
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5 tabular-nums">
              <span>{cancellableShifts.length} {cancellableShifts.length === 1 ? 'shift' : 'shifts'} ready to cancel</span>
              {skippedShifts.length > 0 && (
                <>
                  <span aria-hidden="true" className="mx-1.5">·</span>
                  <span className="text-amber-300">
                    {skippedShifts.length} skipped (completed, cancelled, or invoiced)
                  </span>
                </>
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Close modal"
            className="p-2 rounded-lg text-zinc-400 hover:text-white hover:bg-white/[0.06] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto custom-scrollbar px-5 py-4 space-y-5">
          {errorMsg && (
            <div className="flex items-start gap-2.5 p-3.5 rounded-lg bg-red-500/10 border border-red-500/25 text-sm text-red-200">
              <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Selected Shifts Preview Table */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-medium text-zinc-400">
                Shifts included in this cancellation
              </span>
              <span className="text-xs text-zinc-500 tabular-nums">
                {cancellableShifts.length} total
              </span>
            </div>

            {cancellableShifts.length === 0 ? (
              <div className="py-6 px-4 text-center text-sm text-zinc-400 border border-white/[0.08] rounded-lg">
                All selected shifts are already completed, cancelled, or locked by a sent/paid invoice.
              </div>
            ) : (
              <div className="max-h-44 overflow-y-auto custom-scrollbar border border-white/[0.08] rounded-lg divide-y divide-white/[0.06] bg-[#0c0d10]">
                {cancellableShifts.map((shift) => {
                  const startDt = new Date(shift.start);
                  const endDt = new Date(shift.end);
                  const dateLabel = format(startDt, 'EEE dd MMM yyyy');
                  const timeLabel = `${format(startDt, 'h:mm a')} – ${format(endDt, 'h:mm a')}`;
                  return (
                    <div
                      key={String(shift.id)}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 px-3.5 py-2.5 text-xs hover:bg-white/[0.02] transition-colors"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-semibold text-zinc-100 truncate">
                          {shift.clientName || 'Client'}
                        </span>
                        <span aria-hidden="true" className="text-zinc-600">·</span>
                        <span className="text-zinc-400 truncate">
                          {shift.staffName || 'Unassigned'}
                        </span>
                      </div>
                      <div className="text-zinc-300 tabular-nums whitespace-nowrap shrink-0">
                        <span>{dateLabel}</span>
                        <span aria-hidden="true" className="mx-1.5 text-zinc-600">·</span>
                        <span className="text-zinc-400">{timeLabel}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Notice & Staff Attendance Controls */}
          <div className="space-y-3 pt-1 border-t border-white/[0.08]">
            <div className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/[0.06]">
              <span className="text-sm font-medium text-zinc-200">
                Did the client give <span className="tabular-nums">{cancellationNoticePeriod || '24'}</span> hours&apos; notice?
              </span>
              <div className="flex items-center gap-2 w-full sm:w-auto shrink-0">
                <button
                  type="button"
                  onClick={() => setClientGaveNotice(true)}
                  className={`flex-1 sm:flex-none py-2 px-5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal ${
                    clientGaveNotice
                      ? 'bg-brand-teal text-zinc-950'
                      : 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700 hover:text-white'
                  }`}
                >
                  Yes
                </button>
                <button
                  type="button"
                  onClick={() => setClientGaveNotice(false)}
                  className={`flex-1 sm:flex-none py-2 px-5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 ${
                    !clientGaveNotice
                      ? 'bg-red-600 text-white'
                      : 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700 hover:text-white'
                  }`}
                >
                  No
                </button>
              </div>
            </div>

            <div className="py-2.5 flex flex-col gap-3 border-b border-white/[0.06]">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <span className="text-sm font-medium text-zinc-200">
                  Did staff member attend the client&apos;s house?
                </span>
                <div className="flex items-center gap-2 w-full sm:w-auto shrink-0">
                  <button
                    type="button"
                    onClick={() => setStaffAttended(true)}
                    className={`flex-1 sm:flex-none py-2 px-5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal ${
                      staffAttended
                        ? 'bg-brand-teal text-zinc-950'
                        : 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700 hover:text-white'
                    }`}
                  >
                    Yes
                  </button>
                  <button
                    type="button"
                    onClick={() => setStaffAttended(false)}
                    className={`flex-1 sm:flex-none py-2 px-5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 ${
                      !staffAttended
                        ? 'bg-red-600 text-white'
                        : 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700 hover:text-white'
                    }`}
                  >
                    No
                  </button>
                </div>
              </div>

              {staffAttended && (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
                  <label htmlFor="bulk-cancel-pay-hours" className="text-xs font-medium text-zinc-300">
                    How many hours to pay staff member per shift?
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      id="bulk-cancel-pay-hours"
                      type="number"
                      min="0.25"
                      step="0.25"
                      value={staffPayHours}
                      onChange={(e) => setStaffPayHours(e.target.value)}
                      className="w-28 bg-[#09090b] border border-white/[0.12] rounded-lg px-3 py-1.5 text-sm font-semibold text-white text-right tabular-nums focus:outline-none focus:border-brand-teal focus:ring-1 focus:ring-brand-teal"
                    />
                    <span className="text-xs font-medium text-zinc-400">hrs</span>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Shared Cancellation Reason */}
          <div>
            <label
              htmlFor="bulk-cancel-reason"
              className="block text-sm font-semibold text-zinc-200 mb-1.5"
            >
              Shared Reason for Cancellation
            </label>
            <p className="text-xs text-zinc-400 mb-2">
              This message will be recorded onto each cancelled shift&apos;s notes and sent to assigned support workers.
            </p>
            <textarea
              id="bulk-cancel-reason"
              rows={3}
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                if (errorMsg) setErrorMsg(null);
              }}
              placeholder="E.g., Client admitted to hospital"
              className="w-full bg-[#09090b] border border-white/[0.12] rounded-lg p-3.5 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-red-500 focus:ring-1 focus:ring-red-500 resize-none"
            />
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-end gap-3 px-5 py-3.5 border-t border-white/[0.08] bg-[#0e0e11] shrink-0">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="px-4 py-2 text-xs font-medium text-zinc-200 bg-zinc-800 hover:bg-zinc-700 border border-white/[0.08] rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            Back
          </button>
          <button
            type="submit"
            disabled={isSubmitting || cancellableShifts.length === 0}
            className="px-4 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-500 rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
          >
            {isSubmitting
              ? 'Cancelling Shifts...'
              : `Cancel ${cancellableShifts.length} ${cancellableShifts.length === 1 ? 'Shift' : 'Shifts'}`}
          </button>
        </div>
      </form>
    </div>
  );
}
