import React, { useEffect, useRef, useState } from 'react';
import {
  observeViewportVisibility,
  subscribeDocumentVisibility,
} from '../../utils/gpuMedia';

interface HardwareVideoProps {
  src: string;
  poster?: string;
  /** Whether the parent wants this video playing (e.g. hovered or LIVE shift) */
  active?: boolean;
  /** Set false when rendered inside a hidden keep-alive tab so hardware decoders pause immediately */
  containerVisible?: boolean;
  loop?: boolean;
  muted?: boolean;
  controls?: boolean;
  preload?: 'none' | 'metadata' | 'auto';
  className?: string;
  style?: React.CSSProperties;
  /** Smoothly cross-fade over underlying poster once the first hardware-decoded frame is ready */
  fadeInOnPlay?: boolean;
  controlsList?: string;
}

/**
 * Hardware-accelerated <video> wrapper that:
 * - Promotes frames to a dedicated GPU compositor layer (direct hardware overlay path)
 * - Auto-pauses immediately when scrolled out of viewport, browser tab is hidden, or keep-alive tab is inactive
 * - Cross-fades cleanly once the first decoded frame is ready (zero black flash)
 */
const HardwareVideo: React.FC<HardwareVideoProps> = ({
  src,
  poster,
  active = true,
  containerVisible = true,
  loop = true,
  muted = true,
  controls = false,
  preload = 'metadata',
  className = '',
  style,
  fadeInOnPlay = false,
  controlsList,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [isInViewport, setIsInViewport] = useState(true);
  const [isDocVisible, setIsDocVisible] = useState(
    typeof document !== 'undefined' ? !document.hidden : true
  );
  const [isFrameReady, setIsFrameReady] = useState(!fadeInOnPlay);

  useEffect(() => {
    setIsFrameReady(!fadeInOnPlay);
  }, [src, fadeInOnPlay]);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    const unsubViewport = observeViewportVisibility(el, setIsInViewport);
    const unsubDoc = subscribeDocumentVisibility(setIsDocVisible);
    return () => {
      unsubViewport();
      unsubDoc();
    };
  }, []);

  const shouldPlay = active && containerVisible && isInViewport && isDocVisible;

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    if (shouldPlay) {
      if (muted) video.muted = true;
      const playPromise = video.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          // Ignore browser autoplay policy rejections
        });
      }
    } else if (!video.paused) {
      video.pause();
    }
  }, [shouldPlay, muted, src]);

  // Cleanly release hardware decoder pipeline on unmount
  useEffect(() => {
    const video = videoRef.current;
    return () => {
      if (video) {
        try {
          video.pause();
          video.removeAttribute('src');
          video.load();
        } catch {
          // Ignore cleanup errors
        }
      }
    };
  }, []);

  return (
    <video
      ref={videoRef}
      src={src}
      poster={poster}
      autoPlay={shouldPlay}
      loop={loop}
      muted={muted}
      controls={controls}
      controlsList={controlsList}
      playsInline
      disablePictureInPicture
      disableRemotePlayback
      preload={preload}
      onPlaying={() => {
        if (fadeInOnPlay) setIsFrameReady(true);
      }}
      onLoadedData={() => {
        if (fadeInOnPlay && videoRef.current && videoRef.current.readyState >= 2) {
          setIsFrameReady(true);
        }
      }}
      style={style}
      className={`gpu-media-layer ${className} ${
        fadeInOnPlay
          ? isFrameReady
            ? 'opacity-100 transition-opacity duration-200'
            : 'opacity-0 transition-opacity duration-200'
          : ''
      }`}
    />
  );
};

export default React.memo(HardwareVideo);
