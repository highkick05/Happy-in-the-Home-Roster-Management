// GPU-accelerated media utilities:
// 1. Single shared IntersectionObserver & Page Visibility registry for auto-pausing offscreen videos
// 2. Idle GPU texture pre-decoding via HTMLImageElement.decode()
// 3. Hardware-assisted off-main-thread camera/image capture via createImageBitmap + OffscreenCanvas

const decodedImageUrls = new Set<string>();

/**
 * Preloads and decodes shared image assets asynchronously so the browser uploads
 * them to GPU texture memory before shift cards mount, eliminating decode stutter.
 */
export function preloadAndDecodeImages(urls: string[]): void {
  if (typeof window === 'undefined') return;

  const uniquePending = urls.filter((url) => Boolean(url) && !decodedImageUrls.has(url));
  if (uniquePending.length === 0) return;

  const runDecode = () => {
    for (const url of uniquePending) {
      if (decodedImageUrls.has(url)) continue;
      decodedImageUrls.add(url);
      const img = new Image();
      img.decoding = 'async';
      img.src = url;
      if (typeof img.decode === 'function') {
        img.decode().catch(() => {
          // Ignore transient decode errors (e.g. aborted during route change)
        });
      }
    }
  };

  if ('requestIdleCallback' in window) {
    (window as any).requestIdleCallback(runDecode, { timeout: 1200 });
  } else {
    setTimeout(runDecode, 80);
  }
}

// --- Shared IntersectionObserver for Viewport Media Gating ---
type VisibilityCallback = (isVisible: boolean) => void;
let sharedObserver: IntersectionObserver | null = null;
const observerCallbacks = new Map<Element, VisibilityCallback>();

function getSharedIntersectionObserver(): IntersectionObserver | null {
  if (typeof window === 'undefined' || typeof IntersectionObserver === 'undefined') {
    return null;
  }
  if (!sharedObserver) {
    sharedObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const cb = observerCallbacks.get(entry.target);
          if (cb) {
            cb(entry.isIntersecting);
          }
        }
      },
      {
        rootMargin: '120px 0px',
        threshold: 0.01,
      }
    );
  }
  return sharedObserver;
}

export function observeViewportVisibility(
  el: Element,
  callback: VisibilityCallback
): () => void {
  const obs = getSharedIntersectionObserver();
  if (!obs) {
    callback(true);
    return () => {};
  }
  observerCallbacks.set(el, callback);
  obs.observe(el);
  return () => {
    observerCallbacks.delete(el);
    obs.unobserve(el);
  };
}

// --- Shared Page Visibility Listener ---
const docVisibilityListeners = new Set<VisibilityCallback>();
let docVisibilityAttached = false;

function handleDocVisibilityChange() {
  const visible = typeof document !== 'undefined' ? !document.hidden : true;
  docVisibilityListeners.forEach((cb) => cb(visible));
}

export function subscribeDocumentVisibility(callback: VisibilityCallback): () => void {
  if (typeof document === 'undefined') {
    callback(true);
    return () => {};
  }
  if (!docVisibilityAttached) {
    document.addEventListener('visibilitychange', handleDocVisibilityChange);
    docVisibilityAttached = true;
  }
  docVisibilityListeners.add(callback);
  callback(!document.hidden);
  return () => {
    docVisibilityListeners.delete(callback);
  };
}

// --- Off-Main-Thread GPU Camera & Image Processing ---
function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to encode image data URL'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read image blob'));
    reader.readAsDataURL(blob);
  });
}

async function encodeCanvasToBlob(
  canvas: HTMLCanvasElement | OffscreenCanvas,
  quality: number
): Promise<Blob> {
  if (typeof OffscreenCanvas !== 'undefined' && canvas instanceof OffscreenCanvas) {
    return canvas.convertToBlob({ type: 'image/jpeg', quality });
  }
  return new Promise<Blob>((resolve, reject) => {
    (canvas as HTMLCanvasElement).toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Failed to encode canvas image'));
      },
      'image/jpeg',
      quality
    );
  });
}

export interface CaptureFrameOptions {
  maxWidth?: number;
  maxHeight?: number;
  squareSize?: number;
  mirrorHorizontal?: boolean;
  quality?: number;
}

/**
 * Captures a frame from an active <video> camera stream using createImageBitmap +
 * OffscreenCanvas when available to keep JPEG encoding off the main UI thread.
 */
export async function captureVideoFrameToBlob(
  video: HTMLVideoElement,
  options: CaptureFrameOptions = {}
): Promise<Blob> {
  const {
    maxWidth = 1280,
    maxHeight = 960,
    squareSize,
    mirrorHorizontal = false,
    quality = 0.82,
  } = options;

  const srcW = video.videoWidth || 640;
  const srcH = video.videoHeight || 480;

  let sx = 0;
  let sy = 0;
  let sw = srcW;
  let sh = srcH;
  let targetW = srcW;
  let targetH = srcH;

  if (squareSize) {
    const minDim = Math.min(srcW, srcH);
    sx = (srcW - minDim) / 2;
    sy = (srcH - minDim) / 2;
    sw = minDim;
    sh = minDim;
    targetW = squareSize;
    targetH = squareSize;
  } else {
    const scale = Math.min(1, maxWidth / srcW, maxHeight / srcH);
    targetW = Math.max(1, Math.round(srcW * scale));
    targetH = Math.max(1, Math.round(srcH * scale));
  }

  let bitmap: ImageBitmap | null = null;
  try {
    if (typeof createImageBitmap === 'function') {
      bitmap = await createImageBitmap(video, sx, sy, sw, sh, {
        resizeWidth: targetW,
        resizeHeight: targetH,
        resizeQuality: 'high',
      });
    }
  } catch {
    bitmap = null;
  }

  try {
    const useOffscreen =
      typeof OffscreenCanvas !== 'undefined' &&
      typeof OffscreenCanvas.prototype.convertToBlob === 'function';

    const canvas: HTMLCanvasElement | OffscreenCanvas = useOffscreen
      ? new OffscreenCanvas(targetW, targetH)
      : Object.assign(document.createElement('canvas'), { width: targetW, height: targetH });

    const ctx = canvas.getContext('2d', { alpha: false }) as
      | CanvasRenderingContext2D
      | OffscreenCanvasRenderingContext2D
      | null;

    if (!ctx) {
      throw new Error('2D canvas context not available');
    }

    if (mirrorHorizontal) {
      ctx.translate(targetW, 0);
      ctx.scale(-1, 1);
    }

    if (bitmap) {
      ctx.drawImage(bitmap, 0, 0, targetW, targetH);
    } else {
      ctx.drawImage(video, sx, sy, sw, sh, 0, 0, targetW, targetH);
    }

    return await encodeCanvasToBlob(canvas, quality);
  } finally {
    if (bitmap) {
      bitmap.close();
    }
  }
}

export async function captureVideoFrameToDataUrl(
  video: HTMLVideoElement,
  options: CaptureFrameOptions = {}
): Promise<string> {
  const blob = await captureVideoFrameToBlob(video, options);
  return blobToDataUrl(blob);
}

/**
 * Decodes and center-crops an uploaded image file to a square JPEG Blob using
 * hardware-accelerated createImageBitmap + OffscreenCanvas (avoiding FileReader Base64 overhead).
 */
export async function processImageFileToSquareBlob(
  file: File,
  size = 512,
  quality = 0.88
): Promise<Blob> {
  if (typeof createImageBitmap === 'function') {
    let bitmap: ImageBitmap | null = null;
    try {
      bitmap = await createImageBitmap(file);
      const minDim = Math.min(bitmap.width, bitmap.height);
      const sx = (bitmap.width - minDim) / 2;
      const sy = (bitmap.height - minDim) / 2;

      const useOffscreen =
        typeof OffscreenCanvas !== 'undefined' &&
        typeof OffscreenCanvas.prototype.convertToBlob === 'function';
      const canvas: HTMLCanvasElement | OffscreenCanvas = useOffscreen
        ? new OffscreenCanvas(size, size)
        : Object.assign(document.createElement('canvas'), { width: size, height: size });

      const ctx = canvas.getContext('2d', { alpha: false }) as
        | CanvasRenderingContext2D
        | OffscreenCanvasRenderingContext2D
        | null;

      if (!ctx) throw new Error('Canvas context not available');
      ctx.drawImage(bitmap, sx, sy, minDim, minDim, 0, 0, size, size);
      return await encodeCanvasToBlob(canvas, quality);
    } finally {
      if (bitmap) bitmap.close();
    }
  }

  // Fallback for older browsers without createImageBitmap
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d', { alpha: false });
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          return reject(new Error('Canvas context not available'));
        }
        const minDim = Math.min(img.width, img.height);
        const startX = (img.width - minDim) / 2;
        const startY = (img.height - minDim) / 2;
        ctx.drawImage(img, startX, startY, minDim, minDim, 0, 0, size, size);
        URL.revokeObjectURL(objectUrl);
        canvas.toBlob(
          (blob) => {
            if (blob) resolve(blob);
            else reject(new Error('Failed to create image blob'));
          },
          'image/jpeg',
          quality
        );
      } catch (err) {
        URL.revokeObjectURL(objectUrl);
        reject(err);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Failed to read image'));
    };
    img.src = objectUrl;
  });
}
