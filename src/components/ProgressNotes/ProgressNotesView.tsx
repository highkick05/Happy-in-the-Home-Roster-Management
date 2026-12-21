import React, { useState, useEffect, useCallback } from 'react';
import { CustomDatePicker } from '../ui/CustomDatePicker';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import ProgressNotesFeed, { ProgressNote } from './ProgressNotesFeed';

const STORAGE_KEY = 'progress_notes_client_id';

function readStoredClientId(): string {
  if (typeof window === 'undefined') return '';
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return '';
    const parsed = JSON.parse(raw);
    return parsed != null ? String(parsed) : '';
  } catch {
    return '';
  }
}

function writeStoredClientId(clientId: string) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(clientId));
  } catch {
    // Ignore storage errors
  }
}

export default function ProgressNotesView() {
  const { token, user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  
  const [clients, setClients] = useState<any[]>([]);
  const urlClientParam = searchParams.get('client');
  const [selectedClientId, setSelectedClientIdState] = useState<string>(() => {
    if (urlClientParam) {
      writeStoredClientId(urlClientParam);
      return urlClientParam;
    }
    return readStoredClientId();
  });
  
  const [notes, setNotes] = useState<ProgressNote[]>([]);
  const [loading, setLoading] = useState(false);
  const [fromDate, setFromDate] = useState<Date | null>(null);
  const [toDate, setToDate] = useState<Date | null>(null);
  const [staffList, setStaffList] = useState<any[]>([]);
  const [downloadingPDF, setDownloadingPDF] = useState(false);

  const [page, setPage] = useState(1);
  const pageSize = 14;

  const updateUrlClient = useCallback((clientId: string) => {
    setSearchParams(
      prev => {
        const next = new URLSearchParams(prev);
        if (clientId) {
          next.set('client', clientId);
        } else {
          next.delete('client');
        }
        return next;
      },
      { replace: true }
    );
  }, [setSearchParams]);

  const handleClientChange = useCallback((nextClientId: string) => {
    setSelectedClientIdState(nextClientId);
    writeStoredClientId(nextClientId);
    updateUrlClient(nextClientId);
  }, [updateUrlClient]);

  // Keep state synced whenever URL ?client= changes (e.g. clicking a notification or Client Dashboard link)
  useEffect(() => {
    if (urlClientParam) {
      writeStoredClientId(urlClientParam);
      setSelectedClientIdState(prev => (prev !== urlClientParam ? urlClientParam : prev));
    } else if (selectedClientId) {
      // Only reflect stored client into URL when no ?client= param was provided
      updateUrlClient(selectedClientId);
    }
  }, [urlClientParam]);

  useEffect(() => {
    setPage(1);
  }, [selectedClientId, fromDate, toDate]);

  const totalPages = Math.ceil(notes.length / pageSize);
  const paginatedNotes = notes.slice((page - 1) * pageSize, page * pageSize);

  useEffect(() => {
    if (user?.role === 'ADMIN') {
      fetch('/api/staff', { headers: { Authorization: `Bearer ${token}` } })
        .then(res => res.json())
        .then(data => setStaffList(data))
        .catch(console.error);
    }
  }, [user, token]);

  useEffect(() => {
    fetchClients(urlClientParam || selectedClientId);
  }, [token]);

  const fetchClients = async (currentSelectedId: string) => {
    try {
      const res = await fetch('/api/progress-notes/clients', { headers: { Authorization: `Bearer ${token}` } });
      if (res.ok) {
        const data = await res.json();
        const sorted = data.sort((a: any, b: any) => a.first_name.localeCompare(b.first_name));
        setClients(sorted);
        if (!currentSelectedId && sorted.length > 0) {
          handleClientChange(sorted[0].id.toString());
        } else if (currentSelectedId && !sorted.some((c: any) => c.id.toString() === currentSelectedId)) {
          handleClientChange(sorted.length > 0 ? sorted[0].id.toString() : '');
        }
      }
    } catch (e) {
      console.error(e);
    }
  };

  const fetchNotes = useCallback(async (clientIdToLoad: string = selectedClientId) => {
    if (!clientIdToLoad) {
      setNotes([]);
      return;
    }
    setLoading(true);
    try {
      const url = `/api/progress-notes/${clientIdToLoad}`;
      const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
      if (res.ok) {
        const data = await res.json();
        setNotes(data);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, [selectedClientId, token]);

  useEffect(() => {
    let active = true;
    if (!selectedClientId) {
      setNotes([]);
      return;
    }
    setLoading(true);
    fetch(`/api/progress-notes/${selectedClientId}`, { headers: { Authorization: `Bearer ${token}` } })
      .then(res => (res.ok ? res.json() : null))
      .then(data => {
        if (active && data) setNotes(data);
      })
      .catch(console.error)
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedClientId, token]);

  const handleSubmitNote = async (content: string, tags: string, clientId: string, authorId?: string, date?: string) => {
    const res = await fetch('/api/progress-notes', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({ clientId, content, tags, authorId, date })
    });
    if (!res.ok) throw new Error('Failed to submit note');
    await fetchNotes();
  };

  const handleDownloadPDF = async () => {
    if (!selectedClientId) return;
    setDownloadingPDF(true);
    try {
      let url = `/api/progress-notes/${selectedClientId}/pdf`;
      const params = new URLSearchParams();
      if (fromDate) params.append('startDate', fromDate.toISOString());
      if (toDate) params.append('endDate', toDate.toISOString());
      const qs = params.toString();
      if (qs) url += `?${qs}`;

      const response = await fetch(url, {
        headers: { Authorization: `Bearer ${token}` }
      });

      if (!response.ok) {
        throw new Error('Failed to generate PDF');
      }

      const blob = await response.blob();
      const downloadUrl = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = downloadUrl;
      const client = clients.find(c => c.id === Number(selectedClientId));
      const clientName = client ? `${client.first_name}_${client.last_name}` : 'Client';
      a.download = `Progress_Notes_${clientName}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(downloadUrl);
    } catch (error) {
      console.error(error);
      alert('Failed to download PDF');
    } finally {
      setDownloadingPDF(false);
    }
  };

  const handleDeleteNote = async (source: 'SHIFT' | 'MANUAL', id: number) => {
    if (!confirm('Are you sure you want to delete this progress note?')) return;
    
    const url = source === 'SHIFT' 
      ? `/api/progress-notes/shifts/${id}` 
      : `/api/progress-notes/${id}`;
      
    const res = await fetch(url, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` }
    });
    if (!res.ok) {
       console.error("Failed to delete");
       alert("Failed to delete note. You might not have permission.");
       return;
    }
    await fetchNotes();
  };

  const handleEditNote = async (source: 'SHIFT' | 'MANUAL', id: number, content: string, tags?: string, date?: string) => {
    const endpoint = source === 'MANUAL' ? `/api/progress-notes/${id}` : `/api/progress-notes/shifts/${id}`;
    const res = await fetch(endpoint, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({ content, tags, date })
    });
    if (!res.ok) throw new Error('Failed to edit note');
    await fetchNotes();
  };

  return (
    <div className="w-full">
       <div className="mb-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
         <div>
           <h1 className="text-base font-semibold text-white mb-0">Progress Notes</h1>
           <p className="text-xs text-zinc-400">View and manage chronological progress notes.</p>
         </div>
         <div className="flex items-center gap-3">
            <div className="flex items-center space-x-2 h-7 bg-brand-navy px-2 rounded-lg border border-white/[0.05]">
              <span className="text-[10px] font-medium text-zinc-500 uppercase tracking-wider">Client</span>
              <select
                value={selectedClientId}
                onChange={(e) => handleClientChange(e.target.value)}
                className="bg-transparent text-[13px] text-white outline-none min-w-[150px] [color-scheme:dark]"
              >
                {clients.length === 0 && <option value="" className="bg-brand-navy text-white">No clients available</option>}
                {clients.map(c => (
                  <option key={c.id} value={c.id} className="bg-brand-navy text-white">{c.first_name || c.firstName} {c.last_name || c.lastName}</option>
                ))}
              </select>
            </div>
            
            <div className="flex items-center space-x-2 h-7 bg-brand-navy px-2 rounded-lg border border-white/[0.05]">
              <span className="text-[10px] font-medium text-zinc-500 uppercase tracking-wider">From</span>
              <div className="w-[90px]">
                <CustomDatePicker selected={fromDate} onDateChange={(d) => setFromDate(d)} position="bottom" className="bg-transparent text-[13px] text-white outline-none w-full border-none p-0 focus:ring-0" />
              </div>
              <span className="text-[10px] font-medium text-zinc-500 uppercase tracking-wider ml-2">To</span>
              <div className="w-[90px]">
                <CustomDatePicker selected={toDate} onDateChange={(d) => setToDate(d)} position="bottom" className="bg-transparent text-[13px] text-white outline-none w-full border-none p-0 focus:ring-0" />
              </div>
            </div>
            
            <button onClick={handleDownloadPDF} disabled={!selectedClientId || downloadingPDF} className="bg-brand-navy border border-white/10 px-3 h-7 rounded-md text-[12px] font-medium hover:bg-white/5 transition-colors flex items-center justify-center disabled:opacity-50 text-white">
              <svg className="w-3.5 h-3.5 mr-1.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
              </svg>
              {downloadingPDF ? 'Generating...' : 'Download PDF'}
            </button>
            {totalPages > 1 && (
              <div className="flex items-center gap-2 bg-brand-navy border border-white/10 px-2 h-7 rounded-md">
                <button 
                  onClick={() => setPage(Math.max(1, page - 1))}
                  disabled={page === 1}
                  className="text-zinc-400 hover:text-white disabled:opacity-30 disabled:hover:text-zinc-400 transition-colors"
                >
                  <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                  </svg>
                </button>
                <span className="text-[11px] text-zinc-300 font-medium whitespace-nowrap">Page {page} of {totalPages}</span>
                <button 
                  onClick={() => setPage(Math.min(totalPages, page + 1))}
                  disabled={page === totalPages}
                  className="text-zinc-400 hover:text-white disabled:opacity-30 disabled:hover:text-zinc-400 transition-colors"
                >
                  <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                  </svg>
                </button>
              </div>
            )}
         </div>
       </div>

       <ProgressNotesFeed
         userRole={user?.role || 'STAFF'}
         staffList={staffList}
         currentUserId={user?.id}
         availableClients={clients}
         selectedClientId={selectedClientId}
         onClientChange={handleClientChange}
         notes={paginatedNotes}
         onSubmitNote={handleSubmitNote}
         onDeleteNote={handleDeleteNote}
         onEditNote={handleEditNote}
         loading={loading}
       />
    </div>
  );
}
