import React, { useState, useEffect } from 'react';
import { Upload, CheckCircle2, ChevronDown, ChevronUp, Link as LinkIcon, Download, Trash2, File as FileIcon, Info, Copy, Check, Users, Briefcase } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import CustomDatePicker from '../ui/CustomDatePicker';
import EditorJSWrapper from '../ProgressNotes/EditorJSWrapper';
import HardwareVideo from '../ui/HardwareVideo';

type StepType = 'upload' | 'confirm';

interface Step {
  id: string;
  title: string;
  description: string;
  type: StepType;
  links: { text: string; url: string }[];
  media_url?: string;
  optional?: boolean;
  requires_expiry?: number;
  expiry_years?: number;
  is_all_staff?: boolean;
  position_id?: number | null;
  position_name?: string | null;
  is_primary?: boolean;
  requirement_type_id?: number | null;
  requirement_type_name?: string | null;
}



export default function OnboardingView({
  targetUserId,
  embedded = false,
  onProgressChange
}: {
  targetUserId?: number;
  embedded?: boolean;
  onProgressChange?: () => void;
}) {
  const { token, user } = useAuth();
  
  // Choose the context user
  const contextUserId = targetUserId || user?.id;
  
  const [expandedStep, setExpandedStep] = useState<string | null>(null);
  const [progressData, setProgressData] = useState<Record<string, { status: 'completed' | 'pending'; fileId?: number | null; files?: { id: number; name: string, date_expires?: string, date_issued?: string }[] }>>({});
  const [loading, setLoading] = useState(true);
  const [formDates, setFormDates] = useState<Record<string, { issued: string, expires: string, idNumber?: string }>>({});
  const [uploadError, setUploadError] = useState<Record<string, string>>({});
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [isDraggingStep, setIsDraggingStep] = useState<Record<string, boolean>>({});
  const [sessionUploadedFiles, setSessionUploadedFiles] = useState<Record<string, boolean>>({});
  const [pendingFiles, setPendingFiles] = useState<Record<string, File | null>>({});
  const [uploadingStep, setUploadingStep] = useState<Record<string, boolean>>({});
  const [dynamicSteps, setDynamicSteps] = useState<Step[]>([]);
  const fileInputRefs = React.useRef<Record<string, HTMLInputElement | null>>({});
  

  

  const handleCopy = (text: string, fieldId: string) => {
    navigator.clipboard.writeText(text);
    setCopiedField(fieldId);
    setTimeout(() => setCopiedField(null), 2000);
  };

  const getTrafficLight = (expires?: string | null) => {
    if (!expires) return null;
    const expDate = new Date(expires);
    const today = new Date();
    const diffTime = expDate.getTime() - today.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    
    if (diffDays < 0) return { color: 'bg-red-500', text: 'Expired' };
    if (diffDays <= 14) return { color: 'bg-orange-500', text: `Expires in ${diffDays} d` };
    if (diffDays <= 30) return { color: 'bg-yellow-500', text: `Expires in ${diffDays} d` };
    return { color: 'bg-brand-green', text: 'Valid' };
  };

  const fetchProgress = async () => {
    try {
      const dynRes = await fetch(`/api/users/onboarding/dynamic-steps${contextUserId ? `?userId=${contextUserId}` : ''}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const dynData = await dynRes.json();
      if (Array.isArray(dynData)) {
        const mapped: Step[] = dynData.map((d: any) => ({
          id: `dynamic_${d.id}`,
          title: d.title,
          description: d.description || '',
          type: (d.upload_required === 0 || d.upload_required === false || d.upload_required === '0') ? 'confirm' : 'upload',
          requires_expiry: d.requires_expiry,
          expiry_years: d.expiry_years || 1,
          optional: d.is_mandatory ? false : true,
          links: [],
          media_url: d.media_url,
          is_all_staff: d.is_all_staff === 1 || (!d.position_id && d.is_all_staff !== 0),
          position_id: d.position_id || null,
          position_name: d.position_name || null,
          is_primary: Boolean(d.is_primary),
          requirement_type_id: d.requirement_type_id || null,
          requirement_type_name: d.requirement_type_name || null
        }));
        setDynamicSteps(mapped);
      }
    } catch(e) { console.error(e); }

    try {
      const url = contextUserId ? `/api/users/onboarding?userId=${contextUserId}` : '/api/users/onboarding';
      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setProgressData(data || {});
        
        // Pre-populate formDates with existing dates and id numbers
        const initialFormDates: Record<string, { issued: string, expires: string, idNumber?: string }> = {};
        if (data) {
          Object.entries(data).forEach(([stepId, stepVal]: [string, any]) => {
            if (stepVal.files && stepVal.files.length > 0) {
              const file = stepVal.files[0];
              initialFormDates[stepId] = {
                issued: file.date_issued || '',
                expires: file.date_expires || '',
                idNumber: file.id_number || ''
              };
            }
          });
          setFormDates(prev => ({ ...initialFormDates, ...prev }));
        }
      }
    } catch (err) {
      console.error('Failed to load onboarding progress', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProgress();
  }, [token, contextUserId]);

  const updateProgress = async (stepId: string, status: 'completed' | 'pending', fileAction?: { type: 'add' | 'remove'; file: { id: number; name: string } }) => {
    let currentStepData = progressData[stepId] || { status: 'pending', files: [] };
    let newFiles = [...(currentStepData.files || [])];
    
    // Convert legacy single file
    if (currentStepData.fileId && newFiles.length === 0) {
      newFiles.push({ id: currentStepData.fileId, name: 'Uploaded File' });
    }

    if (fileAction?.type === 'add') {
      const existingIdx = newFiles.findIndex(f => f.id === fileAction.file.id);
      if (existingIdx >= 0) {
        newFiles[existingIdx] = fileAction.file;
      } else {
        newFiles.push(fileAction.file);
      }
    } else if (fileAction?.type === 'remove') {
      newFiles = newFiles.filter(f => f.id !== fileAction.file.id);
    }

    // Auto-complete if there is at least one file, auto-pending if empty (for upload type)
    let finalStatus = status;
    const stepDef = dynamicSteps.find(s => s.id === stepId);
    if (stepDef?.type === 'upload') {
      finalStatus = newFiles.length > 0 ? 'completed' : 'pending';
    } else if (fileAction?.type === 'add') {
      finalStatus = 'completed';
    }

    const newData = { 
      ...progressData, 
      [stepId]: { status: finalStatus, files: newFiles, fileId: newFiles.length > 0 ? newFiles[0].id : null } 
    };
    
    setProgressData(newData);
    
    try {
      await fetch('/api/users/onboarding', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ data: newData, targetUserId: contextUserId })
      });
      
      onProgressChange?.();
      
      const activeList = dynamicSteps;

      const currentIndex = activeList.findIndex(s => s.id === stepId);
      if (!fileAction && currentIndex !== -1 && currentIndex < activeList.length - 1 && finalStatus === 'completed') {
        const nextStep = activeList[currentIndex + 1];
        setExpandedStep(nextStep.id);
      }
    } catch (err) {
      console.error('Failed to save progress', err);
    }
  };

  const uploadFileAndSave = async (file: File, stepId: string, overrideDates?: { issued?: string; expires?: string }) => {
    // Reset error
    setUploadError(prev => ({ ...prev, [stepId]: '' }));

    let issued = (overrideDates?.issued !== undefined ? overrideDates.issued : formDates[stepId]?.issued) || '';
    let expires = (overrideDates?.expires !== undefined ? overrideDates.expires : formDates[stepId]?.expires) || '';
    
    const currentStep = dynamicSteps.find(s => s.id === stepId);
    
    // VALIDATIONS & CALCULATIONS
    const today = new Date();

    if (currentStep?.requires_expiry === 1 && !issued && !expires) {
      setExpandedStep(stepId);
      setPendingFiles(prev => ({ ...prev, [stepId]: file }));
      setUploadError(prev => ({ ...prev, [stepId]: 'File selected! Please enter either an Issue Date or an Expiry Date above to complete the upload.' }));
      return;
    }
    
    if (!expires && currentStep?.requires_expiry === 1 && issued) {
        const years = currentStep.expiry_years || 1;
        const d = new Date(issued);
        d.setFullYear(d.getFullYear() + years);
        expires = d.toISOString().split('T')[0];
    }
    
    if (stepId === 'ndis_screening') {
      if (!issued) {
        setExpandedStep(stepId);
        setPendingFiles(prev => ({ ...prev, [stepId]: file }));
        setUploadError(prev => ({ ...prev, [stepId]: 'File selected! Date issued is required above to complete the upload.' }));
        return;
      }
      if (!expires) {
        const issueDate = new Date(issued);
        issueDate.setFullYear(issueDate.getFullYear() + 5);
        expires = issueDate.toISOString().split('T')[0];
      }
    }
    
    if (stepId === 'wwcc') {
      if (!expires) {
        setExpandedStep(stepId);
        setPendingFiles(prev => ({ ...prev, [stepId]: file }));
        setUploadError(prev => ({ ...prev, [stepId]: 'File selected! Expiry date is required above to complete the upload.' }));
        return;
      }
    }

    if (stepId === 'ahpra') {
      if (!expires) {
        // Auto-calculate to next May 31st
        const currentYear = today.getFullYear();
        const may31ThisYear = new Date(currentYear, 4, 31); // May is 4 (0-indexed)
        if (today > may31ThisYear) {
          expires = new Date(currentYear + 1, 4, 31).toISOString().split('T')[0];
        } else {
          expires = may31ThisYear.toISOString().split('T')[0];
        }
      }
    }

    if (stepId === 'driver_license' || stepId === 'car_insurance') {
      if (!expires) {
        setExpandedStep(stepId);
        setPendingFiles(prev => ({ ...prev, [stepId]: file }));
        setUploadError(prev => ({ ...prev, [stepId]: 'File selected! Date expires is required above to complete the upload.' }));
        return;
      }
    }

    if (stepId === 'cpr' || stepId === 'manual_handling' || stepId === 'flu_shot') {
      if (!issued && !expires) {
        setExpandedStep(stepId);
        setPendingFiles(prev => ({ ...prev, [stepId]: file }));
        setUploadError(prev => ({ ...prev, [stepId]: 'File selected! Date issued or expires is required above to complete the upload.' }));
        return;
      }
      if (issued && !expires) {
        const issueDate = new Date(issued);
        issueDate.setFullYear(issueDate.getFullYear() + 1);
        expires = issueDate.toISOString().split('T')[0];
      }
    }

    if (stepId === 'police_check' || stepId === 'first_aid') {
      if (!issued && !expires) {
        setExpandedStep(stepId);
        setPendingFiles(prev => ({ ...prev, [stepId]: file }));
        setUploadError(prev => ({ ...prev, [stepId]: 'File selected! Date issued or expires is required above to complete the upload.' }));
        return;
      }
      if (issued && !expires) {
        const issueDate = new Date(issued);
        issueDate.setFullYear(issueDate.getFullYear() + 3);
        expires = issueDate.toISOString().split('T')[0];
      }
    }

    const formData = new FormData();
    formData.append('file', file);
    formData.append('context', 'STAFF_ONBOARDING');
    if (issued) formData.append('date_issued', issued);
    if (expires) formData.append('date_expires', expires);
    if (contextUserId) formData.append('targetUserId', contextUserId.toString());

    const stepDef = dynamicSteps.find(s => s.id === stepId);
    const existingFilesCount = (progressData[stepId]?.files || []).length;
    const nameWithIndex = stepDef
      ? (existingFilesCount > 0 ? `${stepDef.title} (${existingFilesCount + 1})` : stepDef.title)
      : stepId;
    const customNameStr = encodeURIComponent(nameWithIndex);
    
    setUploadingStep(prev => ({ ...prev, [stepId]: true }));
    try {
      const res = await fetch(`/api/files?context=STAFF_ONBOARDING&targetUserId=${contextUserId || ''}&customName=${customNameStr}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: formData
      });
      const data = await res.json();
      if (res.ok && data.id) {
        const effectiveStaffId = contextUserId || user?.id;
        if (effectiveStaffId) {
          fetch(`/api/staff/${effectiveStaffId}/sharepoint/mirror-local-file`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`
            },
            body: JSON.stringify({ fileId: data.id, subfolder: 'Onboarding' })
          }).catch(err => console.warn('[SharePoint Onboarding Mirror] Background sync warning:', err));
        }
        setPendingFiles(prev => ({ ...prev, [stepId]: null }));
        setUploadError(prev => ({ ...prev, [stepId]: '' }));
        await updateProgress(stepId, 'completed', { type: 'add', file: { id: data.id, name: data.name || file.name } });
        setSessionUploadedFiles(prev => ({ ...prev, [stepId]: true }));
      } else {
        setUploadError(prev => ({ ...prev, [stepId]: 'Upload failed: ' + (data.error || 'Unknown error') }));
      }
    } catch (err) {
      setUploadError(prev => ({ ...prev, [stepId]: 'Upload failed due to network error' }));
    } finally {
      setUploadingStep(prev => ({ ...prev, [stepId]: false }));
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>, stepId: string) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await uploadFileAndSave(file, stepId);
    if (e.target) {
      e.target.value = '';
    }
  };

  const handleDragOver = (e: React.DragEvent, stepId: string) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handleDragEnter = (e: React.DragEvent, stepId: string) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingStep(prev => ({ ...prev, [stepId]: true }));
    setExpandedStep(stepId);
  };

  const handleDragLeave = (e: React.DragEvent, stepId: string) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingStep(prev => ({ ...prev, [stepId]: false }));
  };

  const handleDrop = async (e: React.DragEvent, stepId: string) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingStep(prev => ({ ...prev, [stepId]: false }));

    const files = e.dataTransfer.files;
    if (files && files.length > 0) {
      await uploadFileAndSave(files[0], stepId);
    }
  };

  const handleDateUpdate = async (stepId: string, fileId: number) => {
    let issued = formDates[stepId]?.issued || '';
    let expires = formDates[stepId]?.expires || '';
    
    const currentStep = dynamicSteps.find(s => s.id === stepId);
    if (currentStep?.requires_expiry === 1 && !issued && !expires) {
      alert('Please provide either an Issue Date or an Expiry Date.');
      return;
    }
    
    if (!expires && currentStep?.requires_expiry === 1 && issued) {
        const years = currentStep.expiry_years || 1;
        const d = new Date(issued);
        d.setFullYear(d.getFullYear() + years);
        expires = d.toISOString().split('T')[0];
    }
    
    if (stepId === 'wwcc' && !expires) {
      alert('Expiry date is required for Working with Children Check (WWCC).');
      return;
    }

    // Check if user is staff (not admin) and trying to change dates without newly uploading
    const isUserAdmin = user?.role === 'ADMIN';
    
    if (!isUserAdmin && !sessionUploadedFiles[stepId]) {
      const errorMsg = 'To update your document or change its dates, you must upload the new document/certificate first. Please drag & drop or browse a new file in the upload section.';
      setUploadError(prev => ({ ...prev, [stepId]: errorMsg }));
      alert(errorMsg);
      return;
    }

    // We get the existing ID number placeholder logic here
    const idNumber = formDates[stepId]?.idNumber; // even though we don't save it directly to the file record yet

    try {
      const res = await fetch(`/api/files/${fileId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ date_issued: issued, date_expires: expires, id_number: idNumber })
      });
      if (res.ok) {
        alert('Dates updated successfully.');
        fetchProgress();
      } else {
        alert('Failed to update dates.');
      }
    } catch (e) {
      alert('Error updating dates.');
    }
  };

  const handleDeleteFile = async (stepId: string, file: { id: number; name: string }) => {
    try {
      await fetch(`/api/files/${file.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });
      await updateProgress(stepId, 'pending', { type: 'remove', file });
    } catch (err) {
      console.error('Failed to delete file', err);
      alert('File deletion failed');
    }
  };

  const downloadFile = async (id: number, filename: string) => {
    try {
      const res = await fetch(`/api/files/download/${id}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const blob = await res.blob();
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        a.click();
        window.URL.revokeObjectURL(url);
      } else {
        alert('Could not download file.');
      }
    } catch (e) {
      console.error(e);
    }
  };

  if (loading) {
    return <div className="p-8 text-center text-zinc-400">Loading...</div>;
  }

  

  const visibleSteps = dynamicSteps;

  const mandatoryVisibleSteps = visibleSteps.filter(s => !s.optional);
  const completedVisibleCount = mandatoryVisibleSteps.filter(s => progressData[s.id]?.status === 'completed').length;
  const progressPercent = mandatoryVisibleSteps.length > 0 ? Math.round((completedVisibleCount / mandatoryVisibleSteps.length) * 100) : 0;

  const getPreviewText = (desc: string) => {
    try {
      if (desc && desc.trim().startsWith('{')) {
        const data = JSON.parse(desc);
        if (data.blocks) {
          return data.blocks.map((b: any) => b.data?.text || '').join(' ').replace(/<[^>]*>?/gm, '');
        }
      }
    } catch(e) {}
    return desc;
  };

  const renderStepCard = (step: Step, stepNum: number) => {
    const isExpanded = expandedStep === step.id;
    const isCompleted = progressData[step.id]?.status === 'completed';

    return (
      <div 
        key={step.id} 
        className={`border rounded-lg relative overflow-visible transition-all duration-200 ${
          isDraggingStep[step.id]
            ? 'border-brand-teal bg-[#132224]/80 scale-[1.01] shadow-[0_0_20px_rgba(20,184,166,0.2)] z-50'
            : isExpanded 
              ? 'border-brand-teal/50 bg-[#121214]/50 z-50' 
              : 'border-white/[0.08] bg-[#121214]/30 z-0 hover:border-white/15'
        }`}
        onDragOver={(e) => handleDragOver(e, step.id)}
        onDragEnter={(e) => handleDragEnter(e, step.id)}
        onDragLeave={(e) => handleDragLeave(e, step.id)}
        onDrop={(e) => handleDrop(e, step.id)}
      >
        {/* Drag and Drop visual shield overlay */}
        {isDraggingStep[step.id] && (
          <div className="absolute inset-0 bg-brand-teal/10 backdrop-blur-[2px] z-[100] flex flex-col items-center justify-center gap-3 transition-all duration-200 pointer-events-none">
            <div className="p-4 bg-zinc-900 border-2 border-brand-teal rounded-full shadow-[0_0_15px_rgba(20,184,166,0.3)] text-brand-teal animate-bounce">
              <Upload className="w-8 h-8" />
            </div>
            <div className="text-center">
              <p className="text-white font-semibold text-lg">Drop to upload to this section</p>
              <p className="text-brand-teal/85 text-xs font-mono">{step.title}</p>
            </div>
          </div>
        )}
        <div 
          className="px-3 py-2.5 flex items-center justify-between cursor-pointer select-none"
          onClick={() => setExpandedStep(isExpanded ? null : step.id)}
        >
          <div className="flex items-center gap-3 text-white">
            <div className={`w-8 h-8 rounded text-sm flex items-center justify-center shrink-0 border ${
              isCompleted 
                ? 'bg-brand-green/10 border-brand-green/20 text-brand-green' 
                : isExpanded 
                  ? 'bg-indigo-500/10 border-brand-teal/25 text-brand-teal'
                  : 'bg-zinc-800 border-white/[0.12] text-zinc-500'
            }`}>
              {isCompleted ? (
                <CheckCircle2 className="w-5 h-5" />
              ) : step.type === 'confirm' ? (
                <CheckCircle2 className="w-5 h-5" />
              ) : (
                <Upload className="w-5 h-5" />
              )}
            </div>
            <div>
              <h3 className={`font-medium flex items-center gap-2 ${isCompleted ? 'text-zinc-300' : 'text-white'}`}>
                <span>{stepNum}. {step.title}</span>
                {step.optional && (
                  <span className="px-2 py-0.5 border border-white/[0.08] bg-white/[0.03] text-zinc-400 text-[10px] font-bold rounded uppercase tracking-wider select-none shrink-0">
                    Optional
                  </span>
                )}
              </h3>
              {!isExpanded && (
                <div className="text-sm text-zinc-500 line-clamp-1">{getPreviewText(step.description)}</div>
              )}
            </div>
          </div>
          <div className="flex items-center gap-4 text-zinc-500 shrink-0">
            {isCompleted ? (
              <span className="px-3 py-1 bg-brand-green/10 text-brand-green text-xs font-semibold rounded uppercase">Completed</span>
            ) : (
              <div className="hidden md:flex">
                {step.type === 'upload' ? (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setExpandedStep(step.id);
                      setTimeout(() => {
                        fileInputRefs.current[step.id]?.click();
                      }, 50);
                    }}
                    className="flex items-center gap-1.5 px-3 py-1 bg-zinc-800 hover:bg-brand-teal hover:text-zinc-950 text-zinc-200 text-xs font-semibold rounded uppercase transition-colors cursor-pointer"
                    title="Expand and choose file to upload"
                  >
                    <Upload className="w-3 h-3" /> UPLOAD
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setExpandedStep(step.id);
                    }}
                    className="flex items-center gap-1.5 px-3 py-1 bg-zinc-800 hover:bg-brand-teal hover:text-zinc-950 text-zinc-200 text-xs font-semibold rounded uppercase transition-colors cursor-pointer"
                    title="Expand to review and confirm"
                  >
                    <CheckCircle2 className="w-3 h-3" /> CONFIRM
                  </button>
                )}
              </div>
            )}
            {isExpanded ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
          </div>
        </div>

        {isExpanded && (
          <div className="p-5 pt-0 mt-2 border-t border-white/[0.08]/50">
            <div className="mb-6 mt-4">
              <div className="text-sm text-zinc-400 mb-4 [&_.editorjs-wrapper]:!bg-transparent [&_.editorjs-wrapper]:!px-0 [&_.editorjs-wrapper]:!py-0">
                {step.description && <EditorJSWrapper initialData={step.description} readOnly={true} />}
              </div>
              
              {step.id === 'ndis_screening' && (
                <div className="mb-6 pb-2">
                  <h4 className="flex items-center gap-2 text-brand-teal font-medium mb-3 text-sm">
                    <Info className="w-4 h-4" />
                    Employer Details for Application:
                  </h4>
                  <div className="p-4 border border-white/[0.08] rounded-lg bg-[#121214]/55 space-y-3 text-sm">
                    <div className="grid grid-cols-1 md:grid-cols-4 gap-1 md:gap-4">
                      <span className="text-zinc-500 font-medium uppercase text-xs md:col-span-1">Employer ID:</span>
                      <span className="text-white font-medium md:col-span-3">4-LUAIRCB</span>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-4 gap-1 md:gap-4">
                      <span className="text-zinc-500 font-medium uppercase text-xs md:col-span-1">Legal Name:</span>
                      <span className="text-white md:col-span-3">Happy in the Home Pty Ltd</span>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-4 gap-1 md:gap-4">
                      <span className="text-zinc-500 font-medium uppercase text-xs md:col-span-1">Business Name:</span>
                      <span className="text-white md:col-span-3 uppercase">HAPPY IN THE HOME</span>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-4 gap-1 md:gap-4">
                      <span className="text-zinc-500 font-medium uppercase text-xs md:col-span-1">Sector:</span>
                      <span className="text-white md:col-span-3">Disability</span>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-4 gap-1 md:gap-4">
                      <span className="text-zinc-500 font-medium uppercase text-xs md:col-span-1">Address:</span>
                      <span className="text-white md:col-span-3">24 Pollett Street, SPALDING, 6530, Australia</span>
                    </div>
                  </div>
                </div>
              )}

              {step.id === 'tfn_super' && (
                <div className="mb-6 space-y-6">
                  <div className="p-4 border border-amber-500/20 rounded-lg bg-amber-500/5 text-amber-200 text-xs space-y-3.5 shadow-sm">
                    <div className="flex flex-col sm:flex-row sm:items-start md:items-center justify-between gap-4">
                      <div className="space-y-1">
                        <p className="font-bold text-amber-400 text-[11px] tracking-wider uppercase flex items-center gap-1.5">
                          ⭐ MOST IMPORTANT STEP BEFORE STARTING WORK
                        </p>
                        <p className="text-zinc-400 text-xs leading-normal">
                          Log in to myGov below, complete the TFN &amp; Super declaration forms, and upload your screenshots or PDF confirmation receipts below.
                        </p>
                      </div>
                      <a 
                        href="https://my.gov.au/"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-amber-500 hover:bg-amber-600 text-zinc-950 text-xs font-bold rounded transition-colors w-full sm:w-fit justify-center shadow-md select-none whitespace-nowrap shrink-0"
                      >
                        <LinkIcon className="w-3.5 h-3.5" />
                        Go to myGov Login
                      </a>
                    </div>
                  </div>

                  <div>
                    <h4 className="flex items-center gap-2 text-brand-teal font-medium mb-3 text-sm">
                      <Info className="w-4 h-4" />
                      Business Details for the form:
                    </h4>
                    <div className="p-4 border border-white/[0.08] rounded-lg bg-[#121214]/55 space-y-3 text-sm">
                      <div className="grid grid-cols-1 md:grid-cols-4 gap-1 md:gap-4 items-center group">
                        <span className="text-zinc-500 font-medium uppercase text-xs md:col-span-1">Business Name:</span>
                        <div className="text-white md:col-span-3 flex items-center gap-2">
                          <span className="uppercase">HAPPY IN THE HOME</span>
                          <button onClick={() => handleCopy('HAPPY IN THE HOME', 'businessName')} className="text-zinc-500 hover:text-white transition-colors p-1" title="Copy Business Name">
                            {copiedField === 'businessName' ? <Check className="w-3.5 h-3.5 text-brand-green" /> : <Copy className="w-3.5 h-3.5" />}
                          </button>
                        </div>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-4 gap-1 md:gap-4 items-center group">
                        <span className="text-zinc-500 font-medium uppercase text-xs md:col-span-1">ABN:</span>
                        <div className="text-white font-medium md:col-span-3 flex items-center gap-2">
                          <span>69695033115</span>
                          <button onClick={() => handleCopy('69695033115', 'abn')} className="text-zinc-500 hover:text-white transition-colors p-1" title="Copy ABN">
                            {copiedField === 'abn' ? <Check className="w-3.5 h-3.5 text-brand-green" /> : <Copy className="w-3.5 h-3.5" />}
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                  
                  <div>
                    <h4 className="text-xs uppercase text-zinc-500 font-semibold mb-2">Tutorial Video:</h4>
                    <div className="rounded-lg border border-white/[0.08] overflow-hidden bg-black">
                      <HardwareVideo
                        src="/tax_super_tutorial.mp4"
                        controls
                        active
                        loop={false}
                        muted
                        className="w-full aspect-video"
                        controlsList="nodownload"
                      />
                    </div>
                  </div>
                </div>
              )}

              {step.id === 'ahpra' && (
                <div className="mb-6 space-y-4">
                  <div className="p-4 border border-brand-teal/20 rounded-lg bg-brand-teal/5 text-zinc-300 text-sm space-y-2.5 shadow-[0_0_15px_rgba(20,184,166,0.03)]">
                    <p className="font-semibold flex items-center gap-1.5 text-brand-teal">
                      <Info className="w-4 h-4 text-brand-teal" /> AHPRA PORTAL REQUIREMENTS:
                    </p>
                    <p className="text-zinc-300 text-xs leading-relaxed">
                      For clinical nursing personnel, please log in to the AHPRA portal, renew your annual registration, and upload your physical or digital certificate/receipt here. Ensure the expiry date corresponds to your next renewal.
                    </p>
                    <div className="pt-2 border-t border-brand-teal/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <span className="text-xs text-brand-teal/80 font-semibold uppercase tracking-wider">
                        ⚕ Required for nursing & clinical staff only
                      </span>
                      <a 
                        href="https://www.ahpra.gov.au/Registration/Online-Services.aspx"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-brand-teal hover:bg-[#119e8e] text-zinc-950 text-xs font-bold rounded-md transition-colors w-fit shadow-md select-none font-sans"
                      >
                        <LinkIcon className="w-3.5 h-3.5" />
                        Go to AHPRA Login Portal
                      </a>
                    </div>
                  </div>
                </div>
              )}
              
              
              {/* Media Renderer */}
              {step.media_url && (
                <div className="mb-6 rounded-lg overflow-hidden border border-white/10 bg-black/40">
                  {(() => {
                    let url = step.media_url;
                    
                    // Auto-append token for internal protected files so img/video tags can load them
                    if (url.startsWith('/api/files/download/')) {
                       const separator = url.includes('?') ? '&' : '?';
                       url = `${url}${separator}token=${token}&preview=true`;
                    }

                    const isExpanded = expandedStep === step.id;
                    
                    const urlWithoutQuery = url.split('?')[0];
                    
                    if (url.includes('youtube.com/watch?v=') || url.includes('youtu.be/')) {
                      let videoId = '';
                      if (url.includes('youtube.com/watch?v=')) {
                        try {
                           videoId = new URL(url).searchParams.get('v') || '';
                        } catch(e) {}
                      } else {
                        videoId = url.split('youtu.be/')[1]?.split('?')[0] || '';
                      }
                      if (videoId) {
                        return (
                          <div className="relative w-full aspect-video">
                            {isExpanded && (
                              <iframe
                                src={`https://www.youtube.com/embed/${videoId}?autoplay=1&mute=1`}
                                className="absolute inset-0 w-full h-full"
                                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                                allowFullScreen
                              />
                            )}
                          </div>
                        );
                      }
                    } else if (urlWithoutQuery.match(/\.(mp4|webm|ogg|mov)$/i)) {
                      return (
                        <HardwareVideo
                          src={url}
                          controls
                          active={isExpanded}
                          loop={false}
                          muted
                          className="w-full max-h-[400px] object-contain bg-black"
                        />
                      );
                    } else if (urlWithoutQuery.match(/\.(jpeg|jpg|gif|png|webp|svg)$/i)) {
                      return (
                        <div className="flex justify-center items-center p-4 bg-black/40 min-h-[100px]">
                          <img 
                            src={url} 
                            alt="Attached Media" 
                            loading="lazy"
                            decoding="async"
                            className="max-w-full max-h-[380px] w-auto h-auto object-contain rounded-md gpu-media-layer" 
                          />
                        </div>
                      );
                    }
                    
                    // Fallback link if not recognized media
                    return (
                      <div className="p-4">
                        <a href={url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 text-brand-teal hover:text-brand-teal transition-colors text-sm font-medium w-fit">
                          <LinkIcon className="w-4 h-4" />
                          View Attached Media
                        </a>
                      </div>
                    );
                  })()}
                </div>
              )}

              {step.links.length > 0 && (
                <div className="space-y-2 mb-6">
                  <h4 className="text-xs uppercase text-zinc-500 font-semibold mb-2">Helpful Links:</h4>
                  {step.links.map((link, idx) => (
                    <a 
                      key={idx}
                      href={link.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-2 text-brand-teal hover:text-brand-teal transition-colors text-sm font-medium w-fit"
                    >
                      <LinkIcon className="w-3 h-3" />
                      {link.text}
                    </a>
                  ))}
                </div>
              )}

              {step.type === 'upload' ? (
                <div className="space-y-2">
                  {/* ID & DATE PICKERS */}
                  <div className="flex flex-col gap-3 max-w-sm mb-4">
                    {(['ndis_screening', 'wwcc', 'cpr', 'first_aid', 'manual_handling', 'vevo', 'ahpra', 'driver_license', 'car_insurance', 'flu_shot', 'immunisation', 'covid_vaccine'].includes(step.id) || (step.id.startsWith('dynamic_') && step.requires_expiry === 1)) && (
                      <div>
                        <label className="block text-xs text-zinc-400 mb-1">ID Number / License Reference (Optional)</label>
                        <input 
                          type="text"
                          className="w-full bg-[#1A1A1A] border border-white/[0.1] rounded px-2.5 py-1.5 text-zinc-200 text-xs"
                          placeholder="Enter identifier..."
                          value={formDates[step.id]?.idNumber || ''}
                          onChange={(e: any) => setFormDates(prev => ({ ...prev, [step.id]: { ...prev[step.id], idNumber: e.target.value } }))}
                        />
                        <p className="text-[10px] text-zinc-600 mt-1">Saved identifiers are automatically masked as [ID Number Redacted] for privacy.</p>
                      </div>
                    )}
                    {(['ndis_screening', 'cpr', 'first_aid', 'manual_handling', 'flu_shot', 'immunisation', 'covid_vaccine', 'police_check'].includes(step.id) || (step.id.startsWith('dynamic_') && step.requires_expiry === 1)) && (
                      <div className="mb-2">
                        <div className="flex items-center justify-between mb-1">
                          <label className="block text-xs text-zinc-400">
                            Issue Date <span className="text-[10px] text-zinc-500">(Provide Issue or Expiry Date)</span>
                          </label>
                          {progressData[step.id]?.files?.[0]?.date_expires && (
                            <span className="text-[10px] text-brand-teal font-medium">
                              Current expires: {progressData[step.id].files![0].date_expires}
                            </span>
                          )}
                        </div>
                        <CustomDatePicker 
                          className="w-full bg-[#1A1A1A] border border-white/[0.1] rounded px-2.5 py-1.5 text-zinc-200 text-xs"
                          value={formDates[step.id]?.issued || ''}
                          onChange={(e: any) => {
                            const newIssued = e.target.value;
                            const currExpires = formDates[step.id]?.expires || '';
                            setFormDates(prev => ({ ...prev, [step.id]: { ...prev[step.id], issued: newIssued } }));
                            if (newIssued && pendingFiles[step.id]) {
                              uploadFileAndSave(pendingFiles[step.id]!, step.id, { issued: newIssued, expires: currExpires });
                            }
                          }}
                        />
                      </div>
                    )}
                    {(['wwcc', 'ahpra', 'driver_license', 'first_aid', 'cpr', 'manual_handling', 'car_insurance', 'flu_shot', 'police_check'].includes(step.id) || (step.id.startsWith('dynamic_') && step.requires_expiry === 1)) && (
                      <div className="mb-2">
                        <div className="flex items-center justify-between mb-1">
                          <label className="block text-xs text-zinc-400">
                            Expiry Date <span className="text-[10px] text-zinc-500">(Provide Issue or Expiry Date)</span>
                          </label>
                          {!['ndis_screening', 'cpr', 'first_aid', 'manual_handling', 'flu_shot', 'immunisation', 'covid_vaccine', 'police_check'].includes(step.id) && progressData[step.id]?.files?.[0]?.date_expires && (
                            <span className="text-[10px] text-brand-teal font-medium">
                              Current expires: {progressData[step.id].files![0].date_expires}
                            </span>
                          )}
                        </div>
                        <CustomDatePicker 
                          className="w-full bg-[#1A1A1A] border border-white/[0.1] rounded px-2.5 py-1.5 text-zinc-200 text-xs"
                          value={formDates[step.id]?.expires || ''}
                          onChange={(e: any) => {
                            const newExpires = e.target.value;
                            const currIssued = formDates[step.id]?.issued || '';
                            setFormDates(prev => ({ ...prev, [step.id]: { ...prev[step.id], expires: newExpires } }));
                            if (newExpires && pendingFiles[step.id]) {
                              uploadFileAndSave(pendingFiles[step.id]!, step.id, { issued: currIssued, expires: newExpires });
                            }
                          }}
                        />
                      </div>
                    )}
                    {uploadError[step.id] && (
                      <p className={`text-xs mt-1 font-medium ${pendingFiles[step.id] ? 'text-amber-400' : 'text-red-500'}`}>
                        {uploadError[step.id]}
                      </p>
                    )}
                  </div>

                  {pendingFiles[step.id] && (
                    <div className="mb-3 p-3 rounded-lg border border-amber-500/30 bg-amber-500/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <FileIcon className="w-4 h-4 text-amber-400 shrink-0" />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-white truncate">
                            Selected File: {pendingFiles[step.id]!.name}
                          </p>
                          <p className="text-[11px] text-amber-300/90">
                            Select an Issue Date or Expiry Date above — or click Upload Now once entered.
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={uploadingStep[step.id]}
                          onClick={() => uploadFileAndSave(pendingFiles[step.id]!, step.id)}
                          className="px-3 py-1.5 bg-brand-teal hover:bg-[#119e8e] text-zinc-950 text-xs font-bold rounded-md transition-colors cursor-pointer"
                        >
                          {uploadingStep[step.id] ? 'Uploading...' : 'Upload Now'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setPendingFiles(prev => ({ ...prev, [step.id]: null }));
                            setUploadError(prev => ({ ...prev, [step.id]: '' }));
                          }}
                          className="px-2.5 py-1.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-xs rounded-md transition-colors cursor-pointer"
                        >
                          Clear
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="space-y-3">
                    <label 
                      className={`flex flex-col items-center justify-center gap-2 p-4 border border-dashed rounded-lg transition-all text-center cursor-pointer ${
                        isDraggingStep[step.id]
                          ? 'border-brand-teal bg-brand-teal/5 text-white'
                          : 'border-white/[0.12] bg-[#1A1A1C] hover:border-brand-teal/50 hover:bg-zinc-800/80 text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      <div className="p-3 bg-zinc-800/80 rounded-full border border-white/[0.08] text-brand-teal flex items-center justify-center animate-pulse animate-duration-3000">
                        <Upload className="w-5 h-5 font-bold" />
                      </div>
                      <div className="space-y-1">
                        <p className="font-medium text-xs text-zinc-300">
                          {uploadingStep[step.id] ? (
                            <span className="text-brand-teal font-semibold">Uploading document...</span>
                          ) : (
                            <>Drag & drop document here, or <span className="text-brand-teal font-semibold hover:underline">browse files</span></>
                          )}
                        </p>
                        <p className="text-[10px] text-zinc-500">Supports standard document & image formats (you can upload multiple files if needed)</p>
                      </div>
                      <input 
                        ref={(el) => { fileInputRefs.current[step.id] = el; }}
                        type="file" 
                        className="hidden" 
                        onChange={(e) => handleFileUpload(e, step.id)}
                      />
                    </label>
                    
                    {progressData[step.id]?.files && progressData[step.id].files!.length > 0 && (
                      <button
                        onClick={() => handleDateUpdate(step.id, progressData[step.id].files![0].id)}
                        className="px-4 py-2.5 bg-brand-teal hover:bg-[#119e8e] hover:scale-[1.005] active:scale-[0.995] text-zinc-950 font-bold rounded-lg shadow-[0_4px_12px_rgba(20,184,166,0.25)] transition-all text-[14px] w-full flex items-center justify-center gap-2 border-0 cursor-pointer text-center"
                      >
                        <CheckCircle2 className="w-4 h-4 text-zinc-950 shrink-0" />
                        Update Issue/Expiry Dates
                      </button>
                    )}
                  </div>

                  {progressData[step.id]?.files && progressData[step.id].files!.length > 0 ? (
                    <div className="mt-4 space-y-2">
                      {progressData[step.id].files!.map((file: any) => {
                        const traffic = getTrafficLight(file.date_expires);
                        return (
                          <div key={file.id} className="flex flex-col sm:flex-row sm:items-center justify-between p-2.5 bg-zinc-800/80 rounded border border-white/[0.08] gap-2">
                            <div className="flex flex-col gap-1">
                              <div className="flex items-center gap-3">
                                <FileIcon className="w-4 h-4 text-brand-teal shrink-0" />
                                <span className="text-xs font-medium text-zinc-200 break-all">{file.name}</span>
                              </div>
                              {(file.date_issued || file.date_expires) && (
                                <div className="flex items-center gap-2 ml-7">
                                  {(['ndis_screening', 'wwcc', 'cpr', 'first_aid', 'manual_handling', 'vevo', 'ahpra', 'driver_license', 'car_insurance', 'flu_shot', 'immunisation', 'covid_vaccine', 'police_check'].includes(step.id) || (step.id.startsWith('dynamic_') && step.requires_expiry === 1)) && (
                                     <span className="text-xs text-zinc-500 font-mono">[ID Number Redacted]</span>
                                  )}
                                  {file.date_issued && <span className="text-xs text-zinc-400">Issued: {file.date_issued}</span>}
                                  {file.date_expires && <span className="text-xs text-zinc-400">Expires: {file.date_expires}</span>}
                                  {traffic && (
                                    <span className={`text-[10px] px-1.5 py-0.5 rounded font-bold uppercase tracking-wider text-white ${traffic.color}`}>
                                      {traffic.text}
                                    </span>
                                  )}
                                </div>
                              )}
                            </div>
                            <div className="flex items-center gap-2 self-end sm:self-center">
                              <button
                                onClick={() => downloadFile(file.id, file.name)}
                                className="p-1.5 text-zinc-400 hover:text-white hover:bg-zinc-700 rounded transition-colors"
                                title="Download File"
                              >
                                <Download className="w-4 h-4" />
                              </button>
                              <button
                                onClick={() => handleDeleteFile(step.id, file)}
                                className="p-1.5 text-zinc-400 hover:text-red-400 hover:bg-zinc-700 rounded transition-colors"
                                title="Delete File"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    isCompleted && progressData[step.id]?.fileId && (
                      <div className="mt-4 flex items-center justify-between p-3 bg-zinc-800 rounded-lg border border-white/[0.12]">
                        <div className="flex items-center gap-3">
                          <FileIcon className="w-4 h-4 text-brand-teal" />
                          <span className="text-[14px] font-medium text-white">Uploaded File</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => downloadFile(progressData[step.id].fileId!, 'downloaded-file')}
                            className="p-1.5 text-zinc-400 hover:text-white hover:bg-zinc-700 rounded transition-colors"
                          >
                            <Download className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    )
                  )}
                </div>
              ) : (
                <div className="pt-2 space-y-3">
                  <div 
                    onClick={() => updateProgress(step.id, isCompleted ? 'pending' : 'completed')}
                    className={`flex items-start sm:items-center gap-3.5 p-4 rounded-xl border cursor-pointer select-none transition-all group ${
                      isCompleted 
                        ? 'bg-brand-green/10 border-brand-green/30 text-white shadow-[0_0_15px_rgba(34,197,94,0.08)]' 
                        : 'bg-[#18181B] border-white/[0.1] hover:border-brand-teal/50 hover:bg-[#202024] text-zinc-300'
                    }`}
                  >
                    <div className={`w-6 h-6 rounded-md border flex items-center justify-center shrink-0 mt-0.5 sm:mt-0 transition-colors ${
                      isCompleted 
                        ? 'bg-brand-green border-brand-green text-black font-bold' 
                        : 'bg-black/50 border-white/20 group-hover:border-brand-teal/60'
                    }`}>
                      {isCompleted && <Check className="w-4 h-4 stroke-[3]" />}
                    </div>
                    <div className="flex-1">
                      <div className="flex items-center gap-2">
                        <span className="text-[14px] font-semibold text-white">
                          I confirm that I have read and understood this requirement
                        </span>
                        {isCompleted && (
                          <span className="text-[11px] font-bold text-brand-green bg-brand-green/15 px-2 py-0.5 rounded-full border border-brand-green/20">
                            Completed
                          </span>
                        )}
                      </div>
                      <p className="text-[12px] text-zinc-400 mt-0.5">
                        {isCompleted 
                          ? 'You have confirmed and completed this requirement. Click to uncheck if needed.' 
                          : 'Check this box to confirm you have read and understood the instructions above and acknowledge this requirement.'}
                      </p>
                    </div>
                  </div>

                  {/* Optional supporting document upload on confirmation steps */}
                  <div className="pt-1">
                    <label 
                      className={`flex items-center justify-center gap-2.5 p-3 border border-dashed rounded-lg transition-all cursor-pointer ${
                        isDraggingStep[step.id]
                          ? 'border-brand-teal bg-brand-teal/5 text-white'
                          : 'border-white/[0.1] bg-[#161618] hover:border-brand-teal/40 hover:bg-zinc-800/60 text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      <Upload className="w-4 h-4 text-brand-teal shrink-0" />
                      <span className="text-xs">
                        {uploadingStep[step.id] ? (
                          <span className="text-brand-teal font-semibold">Uploading document...</span>
                        ) : (
                          <>Optional: Drag & drop a signed copy or supporting document here, or <span className="text-brand-teal font-semibold hover:underline">browse files</span></>
                        )}
                      </span>
                      <input 
                        ref={(el) => { fileInputRefs.current[step.id] = el; }}
                        type="file" 
                        className="hidden" 
                        onChange={(e) => handleFileUpload(e, step.id)}
                      />
                    </label>
                    {uploadError[step.id] && (
                      <p className="text-red-500 text-xs mt-1">{uploadError[step.id]}</p>
                    )}
                    {progressData[step.id]?.files && progressData[step.id].files!.length > 0 && (
                      <div className="mt-2 space-y-2">
                        {progressData[step.id].files!.map((file: any) => (
                          <div key={file.id} className="flex items-center justify-between p-2.5 bg-zinc-800/80 rounded border border-white/[0.08] gap-2">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <FileIcon className="w-4 h-4 text-brand-teal shrink-0" />
                              <span className="text-xs font-medium text-zinc-200 break-all">{file.name}</span>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                onClick={() => downloadFile(file.id, file.name)}
                                className="p-1.5 text-zinc-400 hover:text-white hover:bg-zinc-700 rounded transition-colors"
                                title="Download File"
                              >
                                <Download className="w-4 h-4" />
                              </button>
                              <button
                                onClick={() => handleDeleteFile(step.id, file)}
                                className="p-1.5 text-zinc-400 hover:text-red-400 hover:bg-zinc-700 rounded transition-colors"
                                title="Delete File"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className={embedded ? 'w-full' : 'flex-1 overflow-auto bg-black p-4 md:p-6'}>
      <div className={embedded ? 'w-full space-y-4' : 'max-w-4xl mx-auto space-y-4'}>
        {!embedded && (
          <div className="mb-4 flex flex-col gap-0.5 border-b border-white/[0.05] pb-3">
            <h1 className="text-sm font-semibold text-zinc-300 uppercase tracking-wider">Onboarding Hub</h1>
            <p className="text-xs text-zinc-500">Complete your profile requirements to begin shifts</p>
          </div>
        )}

        <div className="bg-[#111111] border border-white/[0.05] rounded-lg p-3 shadow-sm relative overflow-hidden mb-4">
          <div className="flex justify-between text-[11px] font-medium mb-2">
            <span className="text-zinc-500 uppercase tracking-wider font-semibold">OVERALL PROGRESS</span>
            <span className="text-brand-teal">{progressPercent}% COMPLETE</span>
          </div>
          <div className="h-1.5 w-full bg-zinc-800 rounded-full overflow-hidden">
            <div 
              className="h-full bg-indigo-500 transition-all duration-500"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>

        {/* General & Role-Specific Steps List */}
        {(() => {
          const allStaffSteps = dynamicSteps.filter(s => s.is_all_staff);
          const positionSteps = dynamicSteps.filter(s => !s.is_all_staff);

          // Group position steps by position_name preserving order (Primary first, then Additionals)
          const positionGroups: { 
            positionName: string; 
            isPrimary: boolean; 
            steps: Step[] 
          }[] = [];

          for (const step of positionSteps) {
            const pName = step.position_name || 'Role Specific';
            let group = positionGroups.find(g => g.positionName.toLowerCase() === pName.toLowerCase());
            if (!group) {
              group = {
                positionName: pName,
                isPrimary: Boolean(step.is_primary),
                steps: []
              };
              positionGroups.push(group);
            }
            group.steps.push(step);
          }

          let runningStepNumber = 1;

          return (
            <div className="space-y-6">
              {allStaffSteps.length > 0 && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between pb-2 border-b border-white/[0.08]">
                    <div className="flex items-center gap-2">
                      <Users className="w-4 h-4 text-brand-teal" />
                      <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-200">
                        General Requirements (All Staff)
                      </h2>
                    </div>
                    <span className="text-[11px] font-medium text-brand-teal bg-brand-teal/10 px-2 py-0.5 rounded border border-brand-teal/20">
                      Universal Section
                    </span>
                  </div>
                  <div className="space-y-2">
                    {allStaffSteps.map((step) => renderStepCard(step, runningStepNumber++))}
                  </div>
                </div>
              )}

              {positionGroups.map((group) => (
                <div key={group.positionName} className="space-y-3">
                  <div className="flex items-center justify-between pb-2 border-b border-white/[0.08]">
                    <div className="flex items-center gap-2">
                      <Briefcase className={`w-4 h-4 ${group.isPrimary ? 'text-brand-teal' : 'text-indigo-400'}`} />
                      <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-200">
                        {group.isPrimary ? 'Position Requirements' : 'Additional Position Requirements'} • {group.positionName}
                      </h2>
                    </div>
                    <span className={`text-[11px] font-medium px-2 py-0.5 rounded border ${
                      group.isPrimary 
                        ? 'text-zinc-400 bg-white/5 border-white/10' 
                        : 'text-indigo-400 bg-indigo-500/10 border-indigo-500/20'
                    }`}>
                      {group.isPrimary ? 'Primary Role' : 'Additional Role'}
                    </span>
                  </div>
                  <div className="space-y-2">
                    {group.steps.map((step) => renderStepCard(step, runningStepNumber++))}
                  </div>
                </div>
              ))}

              {dynamicSteps.length === 0 && (
                <div className="bg-[#111111] border border-white/[0.08] rounded-xl p-8 text-center text-zinc-500 text-sm">
                  No onboarding steps currently required.
                </div>
              )}
            </div>
          );
        })()}

        {/* NDIS Toggle Section */}


        <div className="bg-amber-500/10 border border-amber-500/20 rounded-lg p-3 flex items-start gap-2.5 mt-4">
          <div className="w-6 h-6 rounded-full bg-amber-500/20 text-amber-500 flex items-center justify-center shrink-0">
            <span className="font-bold text-sm">!</span>
          </div>
          <div>
            <h4 className="font-medium text-sm text-amber-400 mb-0.5">IMPORTANT NOTE</h4>
            <p className="text-xs text-zinc-400 leading-relaxed">
              All documents must be clear, legible, and current. Expired documents will not be accepted.
            </p>
          </div>
        </div>

      </div>
    </div>
  );
}
