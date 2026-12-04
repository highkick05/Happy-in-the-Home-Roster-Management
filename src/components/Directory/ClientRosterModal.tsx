import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import ClientRosterTemplates from './ClientRosterTemplates';

export interface RosterGlassSettings {
  transparency: number; // 0 (solid) to 85 (very transparent)
  blur: number;         // 0 to 24 (px)
}

const GLASS_STORAGE_KEY = 'roster_builder_glass_settings_v2';

const loadInitialGlassSettings = (): RosterGlassSettings => {
  try {
    const raw = localStorage.getItem(GLASS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      const parsedTransparency = Number(parsed.transparency);
      const parsedBlur = Number(parsed.blur);
      const transparency = Math.min(
        85,
        Math.max(0, Number.isFinite(parsedTransparency) ? parsedTransparency : 10)
      );
      const blur = Math.min(24, Math.max(0, Number.isFinite(parsedBlur) ? parsedBlur : 0));
      return { transparency, blur };
    }
  } catch {
    // Ignore storage read issues
  }
  return { transparency: 10, blur: 0 };
};

interface ClientRosterModalProps {
  isOpen: boolean;
  onClose: () => void;
  client: any;
}

export default function ClientRosterModal({ isOpen, onClose, client }: ClientRosterModalProps) {
  const [isMaximized, setIsMaximized] = useState(false);
  const [glassSettings, setGlassSettings] = useState<RosterGlassSettings>(loadInitialGlassSettings);

  useEffect(() => {
    try {
      localStorage.setItem(GLASS_STORAGE_KEY, JSON.stringify(glassSettings));
    } catch {
      // Ignore storage write issues
    }
  }, [glassSettings]);

  if (!isOpen || !client) return null;

  const isGlassActive = glassSettings.transparency > 0;
  const shellAlpha = isGlassActive
    ? Math.max(0.14, (100 - glassSettings.transparency) / 100)
    : 1;
  const backdropAlpha = isGlassActive
    ? Math.max(0.04, ((100 - glassSettings.transparency) / 100) * 0.45)
    : 0.8;
  const blurFilter =
    isGlassActive && glassSettings.blur > 0 ? `blur(${glassSettings.blur}px)` : undefined;

  const modalContent = (
    <div
      style={{ backgroundColor: `rgba(0, 0, 0, ${backdropAlpha})` }}
      className={`fixed inset-0 z-[999] flex items-center justify-center transition-colors duration-150 ${
        isMaximized ? 'p-0' : 'p-2 sm:p-4 md:p-6'
      }`}
      onClick={onClose}
    >
      <div
        style={{
          backgroundColor: `rgba(9, 9, 11, ${shellAlpha})`,
          backdropFilter: blurFilter,
          WebkitBackdropFilter: blurFilter
        }}
        className={`border border-white/[0.1] ${
          isMaximized ? 'rounded-none' : 'rounded-xl'
        } shadow-2xl w-full max-w-none h-full overflow-hidden flex flex-col transition-colors duration-150`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex-1 w-full bg-transparent min-h-0 overflow-y-auto">
          <ClientRosterTemplates
            client={client}
            isMaximized={isMaximized}
            onToggleMaximize={() => setIsMaximized(!isMaximized)}
            onClose={onClose}
            glassSettings={glassSettings}
            onChangeGlassSettings={setGlassSettings}
          />
        </div>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
}
