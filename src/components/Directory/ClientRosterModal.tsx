import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Maximize2, Minimize2 } from 'lucide-react';
import ClientRosterTemplates from './ClientRosterTemplates';

interface ClientRosterModalProps {
  isOpen: boolean;
  onClose: () => void;
  client: any;
}

export default function ClientRosterModal({ isOpen, onClose, client }: ClientRosterModalProps) {
  const [isMaximized, setIsMaximized] = useState(false);

  if (!isOpen || !client) return null;

  const modalContent = (
    <div className={`fixed inset-0 bg-black/80 z-[999] flex items-center justify-center ${isMaximized ? 'p-0' : 'p-2 sm:p-4 md:p-6'}`} onClick={onClose}>
      <div className={`bg-[#09090b] border border-white/[0.08] ${isMaximized ? 'rounded-none' : 'rounded-xl'} shadow-2xl w-full max-w-none h-full overflow-hidden flex flex-col`} onClick={(e) => e.stopPropagation()}>
        <div className="flex-1 w-full bg-[#09090b] min-h-0 overflow-y-auto">
          <ClientRosterTemplates
            client={client}
            isMaximized={isMaximized}
            onToggleMaximize={() => setIsMaximized(!isMaximized)}
            onClose={onClose}
          />
        </div>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
}
