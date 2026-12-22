import React, { useState, useRef, useEffect, useCallback, forwardRef, useImperativeHandle } from 'react';
import { createPortal } from 'react-dom';
import {
  Paperclip,
  Upload,
  X,
  Trash2,
  ZoomIn,
  ChevronLeft,
  ChevronRight,
  Download,
  Loader2,
  AlertCircle,
  Check,
  Clipboard,
  FileText,
  FileSpreadsheet,
  File as FileIcon,
  Eye,
} from 'lucide-react';

export interface CarePlanImage {
  id: string;
  fileId?: number;
  filename: string;
  originalName: string;
  folderPath?: string;
  mimeType?: string;
  isImage?: boolean;
  caption?: string;
  size?: number;
  uploadedAt?: string;
}

export interface PendingCarePlanPhoto {
  tempId: string;
  file: File;
  previewUrl: string;
  caption: string;
}

export interface CarePlanPhotosHandle {
  uploadFiles: (files: FileList | File[]) => void;
  handlePasteEvent: (e: React.ClipboardEvent) => void;
}

const IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
]);
const IMAGE_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif']);
const DOC_EXTENSIONS = new Set([
  '.pdf',
  '.doc',
  '.docx',
  '.xls',
  '.xlsx',
  '.csv',
  '.txt',
  '.rtf',
  '.ppt',
  '.pptx',
  '.odt',
  '.ods',
]);
const BLOCKED_MIME_TYPES = new Set([
  'text/html',
  'application/xhtml+xml',
  'image/svg+xml',
  'application/javascript',
  'text/javascript',
  'application/x-javascript',
  'application/x-msdownload',
  'application/x-sh',
  'application/x-httpd-php',
]);

const ACCEPT_ATTR = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  '.pdf',
  '.doc',
  '.docx',
  '.xls',
  '.xlsx',
  '.csv',
  '.txt',
  '.rtf',
  '.ppt',
  '.pptx',
  '.odt',
  '.ods',
].join(',');

const MAX_FILE_SIZE_BYTES = 25 * 1024 * 1024; // 25 MB
const MAX_FILES_PER_BATCH = 12;

export function getCarePlanImageUrl(
  clientId: string | number,
  filename: string,
  token: string | null,
  download = false
): string {
  const params = new URLSearchParams();
  if (token) params.set('token', token);
  if (download) params.set('download', 'true');
  const query = params.toString();
  return `/api/clients/${encodeURIComponent(String(clientId))}/care-plan/images/${encodeURIComponent(
    filename
  )}${query ? `?${query}` : ''}`;
}

function getFileExtension(name: string): string {
  const idx = name.lastIndexOf('.');
  return idx >= 0 ? name.slice(idx).toLowerCase() : '';
}

function isSavedImage(item: CarePlanImage): boolean {
  if (typeof item.isImage === 'boolean') return item.isImage;
  const ext = getFileExtension(item.filename || item.originalName || '');
  return IMAGE_EXTENSIONS.has(ext);
}

function isPendingImage(photo: PendingCarePlanPhoto): boolean {
  const ext = getFileExtension(photo.file.name || '');
  if (ext) return IMAGE_EXTENSIONS.has(ext);
  return IMAGE_MIME_TYPES.has(photo.file.type);
}

function formatFileSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function getDocBadgeStyle(filename: string): {
  label: string;
  bgClass: string;
  textClass: string;
  borderClass: string;
  kind: 'pdf' | 'sheet' | 'doc';
} {
  const ext = getFileExtension(filename);
  if (ext === '.pdf') {
    return {
      label: 'PDF',
      bgClass: 'bg-red-500/15',
      textClass: 'text-red-400',
      borderClass: 'border-red-500/30',
      kind: 'pdf',
    };
  }
  if (ext === '.xls' || ext === '.xlsx' || ext === '.csv' || ext === '.ods') {
    return {
      label: ext.slice(1).toUpperCase(),
      bgClass: 'bg-emerald-500/15',
      textClass: 'text-emerald-400',
      borderClass: 'border-emerald-500/30',
      kind: 'sheet',
    };
  }
  if (ext === '.doc' || ext === '.docx' || ext === '.odt') {
    return {
      label: ext.slice(1).toUpperCase(),
      bgClass: 'bg-brand-blue/15',
      textClass: 'text-brand-blue',
      borderClass: 'border-brand-blue/30',
      kind: 'doc',
    };
  }
  if (ext === '.ppt' || ext === '.pptx') {
    return {
      label: ext.slice(1).toUpperCase(),
      bgClass: 'bg-amber-500/15',
      textClass: 'text-amber-400',
      borderClass: 'border-amber-500/30',
      kind: 'doc',
    };
  }
  return {
    label: (ext ? ext.slice(1) : 'FILE').toUpperCase(),
    bgClass: 'bg-white/[0.06]',
    textClass: 'text-zinc-300',
    borderClass: 'border-white/[0.12]',
    kind: 'doc',
  };
}

function validateAttachmentFiles(files: File[]): { valid: File[]; error: string | null } {
  const valid: File[] = [];
  const rejectedReasons: string[] = [];

  for (const file of files) {
    const ext = getFileExtension(file.name || '');
    const mime = String(file.type || '').toLowerCase();

    if (BLOCKED_MIME_TYPES.has(mime)) {
      rejectedReasons.push(`"${file.name || 'file'}" is not an allowed file type.`);
      continue;
    }

    const isAllowedImage = IMAGE_MIME_TYPES.has(mime) && (!ext || IMAGE_EXTENSIONS.has(ext));
    const isAllowedDoc = Boolean(ext) && DOC_EXTENSIONS.has(ext);

    if (!isAllowedImage && !isAllowedDoc) {
      rejectedReasons.push(
        `"${file.name || 'file'}" is unsupported. Allowed: JPG, PNG, WebP, GIF, PDF, Word, Excel, CSV, TXT, RTF, PowerPoint.`
      );
      continue;
    }
    if (file.size > MAX_FILE_SIZE_BYTES) {
      rejectedReasons.push(`"${file.name || 'file'}" exceeds the 25 MB size limit.`);
      continue;
    }
    valid.push(file);
  }

  if (valid.length > MAX_FILES_PER_BATCH) {
    rejectedReasons.push(`Only up to ${MAX_FILES_PER_BATCH} files can be added at once.`);
    valid.splice(MAX_FILES_PER_BATCH);
  }

  return {
    valid,
    error: rejectedReasons.length > 0 ? rejectedReasons[0] : null,
  };
}

interface LightboxItem {
  key: string;
  src: string;
  downloadSrc?: string;
  title: string;
  caption?: string;
  uploadedAt?: string;
}

interface PdfPreviewState {
  src: string;
  downloadSrc?: string;
  title: string;
  caption?: string;
}

interface CarePlanPhotosSectionProps {
  mode: 'view' | 'edit';
  clientId?: string | number | null;
  token: string | null;
  images: CarePlanImage[];
  onImagesChange?: (images: CarePlanImage[]) => void;
  /** Used on /clients/new before the client record has an ID */
  pendingPhotos?: PendingCarePlanPhoto[];
  onPendingPhotosChange?: React.Dispatch<React.SetStateAction<PendingCarePlanPhoto[]>>;
  canEdit?: boolean;
  onRequestEdit?: () => void;
  compact?: boolean;
  /** True when the enclosing Care Plan Notes container handles drag & drop */
  externalDropZone?: boolean;
}

const CarePlanPhotosSection = forwardRef<CarePlanPhotosHandle, CarePlanPhotosSectionProps>(
  function CarePlanPhotosSection(
    {
      mode,
      clientId,
      token,
      images,
      onImagesChange,
      pendingPhotos = [],
      onPendingPhotosChange,
      canEdit = false,
      onRequestEdit,
      compact = false,
      externalDropZone = false,
    },
    ref
  ) {
    const fileInputRef = useRef<HTMLInputElement | null>(null);
    const [isDragging, setIsDragging] = useState(false);
    const [uploading, setUploading] = useState(false);
    const [deletingId, setDeletingId] = useState<string | null>(null);
    const [savingCaptionId, setSavingCaptionId] = useState<string | null>(null);
    const [savedCaptionId, setSavedCaptionId] = useState<string | null>(null);
    const [captionDrafts, setCaptionDrafts] = useState<Record<string, string>>({});
    const [error, setError] = useState<string | null>(null);
    const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
    const [pdfPreview, setPdfPreview] = useState<PdfPreviewState | null>(null);

    // Sync local caption drafts when persisted attachments update
    useEffect(() => {
      setCaptionDrafts((prev) => {
        const next: Record<string, string> = {};
        for (const item of images) {
          next[item.id] = prev[item.id] !== undefined ? prev[item.id] : item.caption || '';
        }
        return next;
      });
    }, [images]);

    const savedPhotos = images.filter(isSavedImage);
    const savedDocs = images.filter((item) => !isSavedImage(item));
    const pendingImageItems = pendingPhotos.filter(isPendingImage);
    const pendingDocItems = pendingPhotos.filter((p) => !isPendingImage(p));

    const lightboxItems: LightboxItem[] = [
      ...savedPhotos.map((img) => ({
        key: `saved-${img.id}`,
        src: clientId ? getCarePlanImageUrl(clientId, img.filename, token, false) : '',
        downloadSrc: clientId ? getCarePlanImageUrl(clientId, img.filename, token, true) : undefined,
        title: img.originalName || img.filename,
        caption: captionDrafts[img.id] ?? img.caption ?? '',
        uploadedAt: img.uploadedAt,
      })),
      ...pendingImageItems.map((p) => ({
        key: `pending-${p.tempId}`,
        src: p.previewUrl,
        title: p.file.name || 'Pending photo',
        caption: p.caption,
      })),
    ];

    const closeLightbox = useCallback(() => setLightboxIndex(null), []);
    const prevLightbox = useCallback(() => {
      setLightboxIndex((idx) => {
        if (idx === null || lightboxItems.length === 0) return null;
        return idx > 0 ? idx - 1 : lightboxItems.length - 1;
      });
    }, [lightboxItems.length]);
    const nextLightbox = useCallback(() => {
      setLightboxIndex((idx) => {
        if (idx === null || lightboxItems.length === 0) return null;
        return idx < lightboxItems.length - 1 ? idx + 1 : 0;
      });
    }, [lightboxItems.length]);

    useEffect(() => {
      if (lightboxIndex === null && !pdfPreview) return;
      if (lightboxIndex !== null && lightboxIndex >= lightboxItems.length) {
        setLightboxIndex(lightboxItems.length > 0 ? lightboxItems.length - 1 : null);
        return;
      }
      const handleKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          if (pdfPreview) setPdfPreview(null);
          else closeLightbox();
        } else if (lightboxIndex !== null && e.key === 'ArrowLeft') {
          e.preventDefault();
          prevLightbox();
        } else if (lightboxIndex !== null && e.key === 'ArrowRight') {
          e.preventDefault();
          nextLightbox();
        }
      };
      window.addEventListener('keydown', handleKeyDown);
      return () => window.removeEventListener('keydown', handleKeyDown);
    }, [lightboxIndex, lightboxItems.length, pdfPreview, closeLightbox, prevLightbox, nextLightbox]);

    const handleFilesSelected = async (rawFileList: FileList | File[]) => {
      const rawFiles = Array.from(rawFileList || []);
      if (rawFiles.length === 0) return;

      const { valid, error: validationErr } = validateAttachmentFiles(rawFiles);
      setError(validationErr);
      if (valid.length === 0) return;

      // Mode A: Queued locally for /clients/new (no clientId yet)
      if (!clientId) {
        if (!onPendingPhotosChange) return;
        const newPending: PendingCarePlanPhoto[] = valid.map((file) => ({
          tempId: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          file,
          previewUrl: URL.createObjectURL(file),
          caption: '',
        }));
        onPendingPhotosChange((prev) => [...prev, ...newPending]);
        return;
      }

      // Mode B: Immediate upload to existing client
      if (!token) {
        setError('Authentication session missing. Please sign in again.');
        return;
      }

      setUploading(true);
      try {
        const formData = new FormData();
        valid.forEach((file) => {
          let uploadFile = file;
          if (!getFileExtension(file.name || '')) {
            const extFromMime =
              file.type === 'image/png'
                ? '.png'
                : file.type === 'image/webp'
                ? '.webp'
                : file.type === 'image/gif'
                ? '.gif'
                : '.jpg';
            uploadFile = new File([file], `pasted_photo_${Date.now()}${extFromMime}`, {
              type: file.type,
            });
          }
          formData.append('images', uploadFile);
        });

        const res = await fetch(`/api/clients/${encodeURIComponent(String(clientId))}/care-plan/images`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
          },
          body: formData,
        });

        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setError(data?.error || 'Failed to upload files.');
          return;
        }

        if (Array.isArray(data?.images) && onImagesChange) {
          onImagesChange(data.images);
        }
      } catch (err) {
        console.error('Care plan attachment upload failed:', err);
        setError('Network error while uploading files. Please try again.');
      } finally {
        setUploading(false);
      }
    };

    const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
      if (externalDropZone) return;
      e.preventDefault();
      e.stopPropagation();
      setIsDragging(false);
      if (e.dataTransfer?.files && e.dataTransfer.files.length > 0) {
        handleFilesSelected(e.dataTransfer.files);
      }
    };

    const handlePaste = (e: React.ClipboardEvent) => {
      if (mode !== 'edit' && !canEdit) return;
      const items = e.clipboardData?.items;
      if (!items) return;
      const pastedFiles: File[] = [];
      for (let i = 0; i < items.length; i++) {
        if (items[i].kind === 'file') {
          const f = items[i].getAsFile();
          if (f) pastedFiles.push(f);
        }
      }
      if (pastedFiles.length > 0) {
        e.preventDefault();
        handleFilesSelected(pastedFiles);
      }
    };

    useImperativeHandle(ref, () => ({
      uploadFiles: (files: FileList | File[]) => {
        handleFilesSelected(files);
      },
      handlePasteEvent: (e: React.ClipboardEvent) => {
        handlePaste(e);
      },
    }));

    const handleSaveCaption = async (item: CarePlanImage) => {
      if (!clientId || !token) return;
      const draft = (captionDrafts[item.id] ?? '').trim();
      const current = (item.caption ?? '').trim();
      if (draft === current) return;

      setSavingCaptionId(item.id);
      setError(null);
      try {
        const res = await fetch(
          `/api/clients/${encodeURIComponent(String(clientId))}/care-plan/images/${encodeURIComponent(
            item.id
          )}`,
          {
            method: 'PATCH',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ caption: draft }),
          }
        );
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setError(data?.error || 'Failed to update note.');
          return;
        }
        if (Array.isArray(data?.images) && onImagesChange) {
          onImagesChange(data.images);
        }
        setSavedCaptionId(item.id);
        window.setTimeout(() => {
          setSavedCaptionId((curr) => (curr === item.id ? null : curr));
        }, 1500);
      } catch (err) {
        console.error('Failed to update attachment caption:', err);
        setError('Failed to save caption.');
      } finally {
        setSavingCaptionId(null);
      }
    };

    const handleDeleteSavedItem = async (item: CarePlanImage) => {
      if (!clientId || !token) return;
      setDeletingId(item.id);
      setError(null);
      try {
        const res = await fetch(
          `/api/clients/${encodeURIComponent(String(clientId))}/care-plan/images/${encodeURIComponent(
            item.id
          )}`,
          {
            method: 'DELETE',
            headers: {
              Authorization: `Bearer ${token}`,
            },
          }
        );
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setError(data?.error || 'Failed to remove attachment.');
          return;
        }
        if (Array.isArray(data?.images) && onImagesChange) {
          onImagesChange(data.images);
        }
      } catch (err) {
        console.error('Failed to delete care plan attachment:', err);
        setError('Network error while removing attachment.');
      } finally {
        setDeletingId(null);
      }
    };

    const handleRemovePendingItem = (tempId: string) => {
      if (!onPendingPhotosChange) return;
      onPendingPhotosChange((prev) => {
        const target = prev.find((p) => p.tempId === tempId);
        if (target) {
          URL.revokeObjectURL(target.previewUrl);
        }
        return prev.filter((p) => p.tempId !== tempId);
      });
    };

    const handlePendingCaptionChange = (tempId: string, caption: string) => {
      if (!onPendingPhotosChange) return;
      onPendingPhotosChange((prev) =>
        prev.map((p) => (p.tempId === tempId ? { ...p, caption: caption.slice(0, 300) } : p))
      );
    };

    const totalCount = images.length + pendingPhotos.length;
    const totalPhotosCount = savedPhotos.length + pendingImageItems.length;
    const totalDocsCount = savedDocs.length + pendingDocItems.length;

    // In view mode with no attachments, render nothing unless actively uploading or showing an error
    if (mode === 'view' && totalCount === 0 && !uploading && !error) {
      return null;
    }

    const activeLightboxItem =
      lightboxIndex !== null && lightboxIndex >= 0 && lightboxIndex < lightboxItems.length
        ? lightboxItems[lightboxIndex]
        : null;

    return (
      <div className={compact ? 'mt-3 pt-3 border-t border-white/[0.06]' : 'mt-4 pt-4 border-t border-white/[0.06]'}>
        {/* Section Header */}
        <div className="flex items-center justify-between gap-2 mb-2.5">
          <div className="flex items-center gap-2">
            <Paperclip className="w-3.5 h-3.5 text-brand-teal shrink-0" />
            <span className="text-[11px] font-semibold text-[#8B949E] uppercase tracking-wider">
              Care Plan Photos &amp; Files
            </span>
            {totalCount > 0 && (
              <span className="px-1.5 py-0.5 rounded bg-white/[0.06] border border-white/[0.08] text-[10px] font-medium text-[#E6EDF3]">
                {totalCount} {totalCount === 1 ? 'file' : 'files'}
              </span>
            )}
          </div>

          {mode === 'view' && canEdit && onRequestEdit && (
            <button
              type="button"
              onClick={onRequestEdit}
              className="text-brand-teal hover:text-white transition-colors text-[11px] font-medium flex items-center gap-1 cursor-pointer"
            >
              <Paperclip className="w-3 h-3" />
              <span>Manage Files</span>
            </button>
          )}

          {mode === 'edit' && !clientId && pendingPhotos.length > 0 && (
            <span className="text-[11px] text-amber-300/90">
              Will upload automatically when client is saved
            </span>
          )}
        </div>

        {/* Inline Error Banner */}
        {error && (
          <div className="mb-2.5 px-3 py-2 rounded-md bg-red-500/10 border border-red-500/30 text-red-300 text-xs flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <AlertCircle className="w-3.5 h-3.5 shrink-0 text-red-400" />
              <span className="truncate">{error}</span>
            </div>
            <button
              type="button"
              onClick={() => setError(null)}
              className="text-red-300/70 hover:text-red-100 p-0.5 shrink-0 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Uploading Banner in View Mode (e.g. direct drop onto dashboard) */}
        {mode === 'view' && uploading && (
          <div className="mb-2.5 px-3 py-2 rounded-md bg-brand-teal/10 border border-brand-teal/30 text-brand-teal text-xs flex items-center gap-2">
            <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
            <span>Uploading Care Plan files...</span>
          </div>
        )}

        {/* Drag & Drop Upload Zone (Edit Mode Only) */}
        {mode === 'edit' && (
          <div
            tabIndex={0}
            onPaste={externalDropZone ? undefined : handlePaste}
            onDragEnter={
              externalDropZone
                ? undefined
                : (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setIsDragging(true);
                  }
            }
            onDragOver={
              externalDropZone
                ? undefined
                : (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    if (!isDragging) setIsDragging(true);
                  }
            }
            onDragLeave={
              externalDropZone
                ? undefined
                : (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    if (e.currentTarget.contains(e.relatedTarget as Node)) return;
                    setIsDragging(false);
                  }
            }
            onDrop={externalDropZone ? undefined : handleDrop}
            onClick={() => !uploading && fileInputRef.current?.click()}
            role="button"
            aria-label="Upload care plan photos and files"
            className={`mb-3 rounded-lg border-2 border-dashed px-4 py-4 transition-all cursor-pointer outline-none focus:border-brand-teal ${
              isDragging
                ? 'border-brand-teal bg-brand-teal/10'
                : 'border-white/[0.12] bg-black/25 hover:border-brand-teal/50 hover:bg-black/35'
            } ${uploading ? 'opacity-70 pointer-events-none' : ''}`}
          >
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept={ACCEPT_ATTR}
              className="hidden"
              onChange={(e) => {
                if (e.target.files && e.target.files.length > 0) {
                  handleFilesSelected(e.target.files);
                }
                e.target.value = '';
              }}
            />
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 text-center sm:text-left">
              <div
                className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 border ${
                  isDragging
                    ? 'bg-brand-teal/20 border-brand-teal/50 text-brand-teal'
                    : 'bg-white/[0.04] border-white/[0.08] text-[#8B949E]'
                }`}
              >
                {uploading ? (
                  <Loader2 className="w-4 h-4 animate-spin text-brand-teal" />
                ) : (
                  <Upload className="w-4 h-4" />
                )}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-medium text-[#E6EDF3]">
                  {uploading
                    ? 'Uploading files...'
                    : isDragging
                    ? 'Drop photos or files here to attach'
                    : externalDropZone
                    ? 'Drag & drop photos or files anywhere in Care Plan Notes, or click to browse'
                    : 'Drag & drop photos or files here, or click to browse'}
                </p>
                <p className="text-[11px] text-[#8B949E] mt-0.5 flex flex-wrap items-center justify-center sm:justify-start gap-x-2 gap-y-0.5">
                  <span>Images (JPG, PNG, WebP, GIF) &amp; Documents (PDF, Word, Excel, CSV, TXT) — max 25 MB</span>
                  <span className="hidden sm:inline text-white/20">•</span>
                  <span className="inline-flex items-center gap-1">
                    <Clipboard className="w-3 h-3" />
                    Paste with Ctrl+V
                  </span>
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Photos Grid (Uniform 4:3) */}
        {totalPhotosCount > 0 && (
          <div
            className={`grid gap-2.5 ${
              compact
                ? 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4'
                : 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4'
            }`}
          >
            {/* Persisted Photos */}
            {savedPhotos.map((img, idx) => {
              const imgUrl = clientId ? getCarePlanImageUrl(clientId, img.filename, token, false) : '';
              const captionVal = captionDrafts[img.id] ?? img.caption ?? '';
              const isDeleting = deletingId === img.id;
              const isSavingCap = savingCaptionId === img.id;
              const isSavedCap = savedCaptionId === img.id;

              return (
                <div
                  key={img.id}
                  className="group bg-black/35 border border-white/[0.08] hover:border-brand-teal/40 rounded-lg overflow-hidden flex flex-col transition-all"
                >
                  <div
                    onClick={() => setLightboxIndex(idx)}
                    className="relative aspect-[4/3] w-full bg-[#0b0e13] overflow-hidden cursor-pointer"
                  >
                    {imgUrl && (
                      <img
                        src={imgUrl}
                        alt={captionVal || img.originalName || 'Care plan photo'}
                        loading="lazy"
                        className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
                      />
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                      <span className="w-8 h-8 rounded-full bg-black/70 border border-white/20 text-white flex items-center justify-center shadow-md">
                        <ZoomIn className="w-4 h-4" />
                      </span>
                    </div>

                    {mode === 'edit' && (
                      <button
                        type="button"
                        disabled={isDeleting}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteSavedItem(img);
                        }}
                        title="Remove photo"
                        className="absolute top-1.5 right-1.5 w-6 h-6 rounded-md bg-black/75 hover:bg-red-600/90 border border-white/15 text-zinc-200 hover:text-white flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50"
                      >
                        {isDeleting ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <Trash2 className="w-3 h-3" />
                        )}
                      </button>
                    )}
                  </div>

                  {/* Caption Area */}
                  {mode === 'edit' ? (
                    <div className="p-2 bg-[#0d1117]/90 border-t border-white/[0.06] flex items-center gap-1">
                      <input
                        type="text"
                        value={captionVal}
                        maxLength={300}
                        onChange={(e) =>
                          setCaptionDrafts((prev) => ({ ...prev, [img.id]: e.target.value }))
                        }
                        onBlur={() => handleSaveCaption(img)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            e.currentTarget.blur();
                          }
                        }}
                        placeholder="Add caption (e.g. Key safe location)..."
                        className="w-full bg-transparent text-[11px] text-[#E6EDF3] placeholder-zinc-500 outline-none focus:text-white"
                      />
                      {isSavingCap ? (
                        <Loader2 className="w-3 h-3 animate-spin text-brand-teal shrink-0" />
                      ) : isSavedCap ? (
                        <Check className="w-3 h-3 text-emerald-400 shrink-0" />
                      ) : null}
                    </div>
                  ) : captionVal ? (
                    <div
                      onClick={() => setLightboxIndex(idx)}
                      className="px-2.5 py-1.5 bg-[#0d1117]/90 border-t border-white/[0.06] cursor-pointer"
                    >
                      <p className="text-[11px] text-[#E6EDF3] leading-snug line-clamp-2" title={captionVal}>
                        {captionVal}
                      </p>
                    </div>
                  ) : null}
                </div>
              );
            })}

            {/* Queued Pending Photos (Add New Client Mode) */}
            {pendingImageItems.map((photo, pIdx) => {
              const lbIdx = savedPhotos.length + pIdx;
              return (
                <div
                  key={photo.tempId}
                  className="group bg-black/35 border border-brand-teal/30 rounded-lg overflow-hidden flex flex-col transition-all"
                >
                  <div
                    onClick={() => setLightboxIndex(lbIdx)}
                    className="relative aspect-[4/3] w-full bg-[#0b0e13] overflow-hidden cursor-pointer"
                  >
                    <img
                      src={photo.previewUrl}
                      alt={photo.caption || photo.file.name || 'New care plan photo'}
                      className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
                    />
                    <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-black/75 border border-brand-teal/40 text-[9px] font-semibold uppercase tracking-wider text-brand-teal">
                      Ready
                    </span>
                    <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                      <span className="w-8 h-8 rounded-full bg-black/70 border border-white/20 text-white flex items-center justify-center shadow-md">
                        <ZoomIn className="w-4 h-4" />
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleRemovePendingItem(photo.tempId);
                      }}
                      title="Remove photo"
                      className="absolute top-1.5 right-1.5 w-6 h-6 rounded-md bg-black/75 hover:bg-red-600/90 border border-white/15 text-zinc-200 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>

                  <div className="p-2 bg-[#0d1117]/90 border-t border-white/[0.06]">
                    <input
                      type="text"
                      value={photo.caption}
                      maxLength={300}
                      onChange={(e) => handlePendingCaptionChange(photo.tempId, e.target.value)}
                      placeholder="Add caption (optional)..."
                      className="w-full bg-transparent text-[11px] text-[#E6EDF3] placeholder-zinc-500 outline-none focus:text-white"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Attached Documents List */}
        {totalDocsCount > 0 && (
          <div className={`${totalPhotosCount > 0 ? 'mt-3' : ''} grid grid-cols-1 sm:grid-cols-2 gap-2`}>
            {/* Persisted Documents */}
            {savedDocs.map((doc) => {
              const badge = getDocBadgeStyle(doc.originalName || doc.filename);
              const isPdf = getFileExtension(doc.filename || doc.originalName || '') === '.pdf';
              const inlineUrl = clientId ? getCarePlanImageUrl(clientId, doc.filename, token, false) : '';
              const downloadUrl = clientId ? getCarePlanImageUrl(clientId, doc.filename, token, true) : '';
              const captionVal = captionDrafts[doc.id] ?? doc.caption ?? '';
              const isDeleting = deletingId === doc.id;
              const isSavingCap = savingCaptionId === doc.id;
              const isSavedCap = savedCaptionId === doc.id;
              const sizeLabel = formatFileSize(doc.size);

              return (
                <div
                  key={doc.id}
                  className="bg-black/35 border border-white/[0.08] hover:border-brand-teal/40 rounded-lg p-2.5 flex flex-col gap-2 transition-all"
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <div
                      className={`w-9 h-9 rounded-md border ${badge.bgClass} ${badge.borderClass} ${badge.textClass} flex items-center justify-center shrink-0`}
                    >
                      {badge.kind === 'sheet' ? (
                        <FileSpreadsheet className="w-4 h-4" />
                      ) : badge.kind === 'pdf' ? (
                        <FileText className="w-4 h-4" />
                      ) : (
                        <FileIcon className="w-4 h-4" />
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span
                          className="text-xs font-medium text-[#E6EDF3] truncate"
                          title={doc.originalName || doc.filename}
                        >
                          {doc.originalName || doc.filename}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 mt-0.5 text-[10px] text-[#8B949E]">
                        <span
                          className={`px-1 py-0.2 rounded border font-semibold ${badge.bgClass} ${badge.borderClass} ${badge.textClass}`}
                        >
                          {badge.label}
                        </span>
                        {sizeLabel && <span>{sizeLabel}</span>}
                        {doc.uploadedAt && (
                          <>
                            <span>•</span>
                            <span>
                              {new Date(doc.uploadedAt).toLocaleDateString('en-AU', {
                                day: 'numeric',
                                month: 'short',
                                year: 'numeric',
                              })}
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {isPdf && inlineUrl && (
                        <button
                          type="button"
                          onClick={() =>
                            setPdfPreview({
                              src: inlineUrl,
                              downloadSrc: downloadUrl,
                              title: doc.originalName || doc.filename,
                              caption: captionVal,
                            })
                          }
                          title="Preview PDF"
                          className="p-1.5 rounded-md bg-white/[0.05] hover:bg-brand-teal/20 border border-white/[0.08] hover:border-brand-teal/40 text-zinc-300 hover:text-brand-teal transition-colors cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {downloadUrl && (
                        <a
                          href={downloadUrl}
                          download={doc.originalName || doc.filename}
                          title="Download file"
                          className="p-1.5 rounded-md bg-white/[0.05] hover:bg-white/[0.12] border border-white/[0.08] text-zinc-300 hover:text-white transition-colors"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </a>
                      )}
                      {mode === 'edit' && (
                        <button
                          type="button"
                          disabled={isDeleting}
                          onClick={() => handleDeleteSavedItem(doc)}
                          title="Remove file"
                          className="p-1.5 rounded-md bg-white/[0.05] hover:bg-red-600/80 border border-white/[0.08] hover:border-red-500/50 text-zinc-300 hover:text-white transition-colors cursor-pointer disabled:opacity-50"
                        >
                          {isDeleting ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Trash2 className="w-3.5 h-3.5" />
                          )}
                        </button>
                      )}
                    </div>
                  </div>

                  {mode === 'edit' ? (
                    <div className="px-2 py-1 rounded bg-[#0d1117]/90 border border-white/[0.06] flex items-center gap-1">
                      <input
                        type="text"
                        value={captionVal}
                        maxLength={300}
                        onChange={(e) =>
                          setCaptionDrafts((prev) => ({ ...prev, [doc.id]: e.target.value }))
                        }
                        onBlur={() => handleSaveCaption(doc)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            e.currentTarget.blur();
                          }
                        }}
                        placeholder="Add description (e.g. Hospital discharge summary)..."
                        className="w-full bg-transparent text-[11px] text-[#E6EDF3] placeholder-zinc-500 outline-none focus:text-white"
                      />
                      {isSavingCap ? (
                        <Loader2 className="w-3 h-3 animate-spin text-brand-teal shrink-0" />
                      ) : isSavedCap ? (
                        <Check className="w-3 h-3 text-emerald-400 shrink-0" />
                      ) : null}
                    </div>
                  ) : captionVal ? (
                    <p className="text-[11px] text-[#8B949E] leading-snug px-0.5 line-clamp-2" title={captionVal}>
                      {captionVal}
                    </p>
                  ) : null}
                </div>
              );
            })}

            {/* Queued Pending Documents (Add New Client Mode) */}
            {pendingDocItems.map((doc) => {
              const badge = getDocBadgeStyle(doc.file.name || '');
              const isPdf = getFileExtension(doc.file.name || '') === '.pdf';
              const sizeLabel = formatFileSize(doc.file.size);

              return (
                <div
                  key={doc.tempId}
                  className="bg-black/35 border border-brand-teal/30 rounded-lg p-2.5 flex flex-col gap-2"
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <div
                      className={`w-9 h-9 rounded-md border ${badge.bgClass} ${badge.borderClass} ${badge.textClass} flex items-center justify-center shrink-0`}
                    >
                      {badge.kind === 'sheet' ? (
                        <FileSpreadsheet className="w-4 h-4" />
                      ) : badge.kind === 'pdf' ? (
                        <FileText className="w-4 h-4" />
                      ) : (
                        <FileIcon className="w-4 h-4" />
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-medium text-[#E6EDF3] truncate" title={doc.file.name}>
                          {doc.file.name}
                        </span>
                        <span className="px-1.5 py-0.2 rounded bg-brand-teal/15 border border-brand-teal/40 text-[9px] font-semibold uppercase text-brand-teal shrink-0">
                          Ready
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 mt-0.5 text-[10px] text-[#8B949E]">
                        <span
                          className={`px-1 py-0.2 rounded border font-semibold ${badge.bgClass} ${badge.borderClass} ${badge.textClass}`}
                        >
                          {badge.label}
                        </span>
                        {sizeLabel && <span>{sizeLabel}</span>}
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {isPdf && (
                        <button
                          type="button"
                          onClick={() =>
                            setPdfPreview({
                              src: doc.previewUrl,
                              title: doc.file.name,
                              caption: doc.caption,
                            })
                          }
                          title="Preview PDF"
                          className="p-1.5 rounded-md bg-white/[0.05] hover:bg-brand-teal/20 border border-white/[0.08] text-zinc-300 hover:text-brand-teal transition-colors cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleRemovePendingItem(doc.tempId)}
                        title="Remove file"
                        className="p-1.5 rounded-md bg-white/[0.05] hover:bg-red-600/80 border border-white/[0.08] text-zinc-300 hover:text-white transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="px-2 py-1 rounded bg-[#0d1117]/90 border border-white/[0.06]">
                    <input
                      type="text"
                      value={doc.caption}
                      maxLength={300}
                      onChange={(e) => handlePendingCaptionChange(doc.tempId, e.target.value)}
                      placeholder="Add description (optional)..."
                      className="w-full bg-transparent text-[11px] text-[#E6EDF3] placeholder-zinc-500 outline-none focus:text-white"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Full-Screen Photo Lightbox Viewer */}
        {activeLightboxItem &&
          createPortal(
            <div
              onClick={closeLightbox}
              className="fixed inset-0 z-[100] bg-black/90 backdrop-blur-sm flex flex-col justify-between p-4 sm:p-6"
              role="dialog"
              aria-modal="true"
              aria-label="Care Plan Photo Viewer"
            >
              {/* Lightbox Top Bar */}
              <div
                onClick={(e) => e.stopPropagation()}
                className="flex items-center justify-between gap-3 text-[#E6EDF3] shrink-0"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="px-2 py-0.5 rounded bg-white/10 border border-white/15 text-xs font-mono shrink-0">
                    {(lightboxIndex ?? 0) + 1} / {lightboxItems.length}
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-medium truncate">
                      {activeLightboxItem.caption || activeLightboxItem.title}
                    </div>
                    {activeLightboxItem.uploadedAt && (
                      <div className="text-[11px] text-[#8B949E]">
                        Added{' '}
                        {new Date(activeLightboxItem.uploadedAt).toLocaleDateString('en-AU', {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                        })}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {activeLightboxItem.downloadSrc && (
                    <a
                      href={activeLightboxItem.downloadSrc}
                      download={activeLightboxItem.title}
                      className="px-2.5 py-1.5 rounded-md bg-white/10 hover:bg-white/20 border border-white/15 text-xs text-white flex items-center gap-1.5 transition-colors"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Download</span>
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={closeLightbox}
                    className="p-1.5 rounded-md bg-white/10 hover:bg-white/20 border border-white/15 text-white transition-colors cursor-pointer"
                    title="Close (Esc)"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Lightbox Center Image + Arrows */}
              <div className="relative flex-1 min-h-0 flex items-center justify-center my-4">
                {lightboxItems.length > 1 && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      prevLightbox();
                    }}
                    className="absolute left-0 sm:left-2 z-10 w-10 h-10 rounded-full bg-black/70 hover:bg-black/90 border border-white/20 text-white flex items-center justify-center transition-colors cursor-pointer"
                    title="Previous photo (←)"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                )}

                <img
                  src={activeLightboxItem.src}
                  alt={activeLightboxItem.caption || activeLightboxItem.title}
                  onClick={(e) => e.stopPropagation()}
                  className="max-h-[72vh] max-w-[88vw] object-contain rounded-lg border border-white/10 shadow-2xl select-none"
                />

                {lightboxItems.length > 1 && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      nextLightbox();
                    }}
                    className="absolute right-0 sm:right-2 z-10 w-10 h-10 rounded-full bg-black/70 hover:bg-black/90 border border-white/20 text-white flex items-center justify-center transition-colors cursor-pointer"
                    title="Next photo (→)"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                )}
              </div>

              {/* Lightbox Bottom Caption & Filmstrip */}
              <div
                onClick={(e) => e.stopPropagation()}
                className="flex flex-col items-center gap-3 shrink-0"
              >
                {activeLightboxItem.caption && (
                  <div className="max-w-2xl px-4 py-2 rounded-md bg-white/[0.08] border border-white/10 text-xs sm:text-sm text-[#E6EDF3] text-center">
                    {activeLightboxItem.caption}
                  </div>
                )}

                {lightboxItems.length > 1 && (
                  <div className="flex items-center gap-2 overflow-x-auto max-w-full pb-1">
                    {lightboxItems.map((item, i) => (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => setLightboxIndex(i)}
                        className={`w-12 h-9 rounded overflow-hidden border-2 shrink-0 transition-all cursor-pointer ${
                          i === lightboxIndex
                            ? 'border-brand-teal opacity-100 scale-105'
                            : 'border-transparent opacity-50 hover:opacity-85'
                        }`}
                      >
                        <img src={item.src} alt={item.title} className="w-full h-full object-cover" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>,
            document.body
          )}

        {/* Inline PDF Preview Modal */}
        {pdfPreview &&
          createPortal(
            <div
              onClick={() => setPdfPreview(null)}
              className="fixed inset-0 z-[100] bg-black/85 backdrop-blur-sm flex items-center justify-center p-4 sm:p-6"
              role="dialog"
              aria-modal="true"
              aria-label="Care Plan PDF Preview"
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-5xl h-[86vh] bg-[#0d1117] border border-white/15 rounded-xl shadow-2xl flex flex-col overflow-hidden"
              >
                <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between gap-3 shrink-0">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[#E6EDF3] truncate">
                      {pdfPreview.title}
                    </div>
                    {pdfPreview.caption && (
                      <div className="text-xs text-[#8B949E] truncate">{pdfPreview.caption}</div>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {pdfPreview.downloadSrc && (
                      <a
                        href={pdfPreview.downloadSrc}
                        download={pdfPreview.title}
                        className="px-2.5 py-1.5 rounded-md bg-white/10 hover:bg-white/20 border border-white/15 text-xs text-white flex items-center gap-1.5 transition-colors"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Download</span>
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => setPdfPreview(null)}
                      className="p-1.5 rounded-md bg-white/10 hover:bg-white/20 border border-white/15 text-white transition-colors cursor-pointer"
                      title="Close (Esc)"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                <iframe
                  src={pdfPreview.src}
                  title={pdfPreview.title}
                  className="flex-1 w-full bg-[#161b22]"
                />
              </div>
            </div>,
            document.body
          )}
      </div>
    );
  }
);

export default CarePlanPhotosSection;
