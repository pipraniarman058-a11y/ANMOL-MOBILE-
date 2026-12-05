import React, { createContext, useContext, useEffect, useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface PwaInstallContextValue {
  isStandalone: boolean;
  canPromptInstall: boolean;
  triggerInstall: () => Promise<void>;
}

const PwaInstallContext = createContext<PwaInstallContextValue>({
  isStandalone: false,
  canPromptInstall: false,
  triggerInstall: async () => undefined,
});

export function PwaInstallProvider({ children }: { children: React.ReactNode }) {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalone, setIsStandalone] = useState(false);
  const [showGuideModal, setShowGuideModal] = useState(false);

  useEffect(() => {
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      Boolean((window.navigator as { standalone?: boolean }).standalone);
    setIsStandalone(standalone);

    function onBeforeInstall(e: Event) {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    }

    function onInstalled() {
      setDeferredPrompt(null);
      setIsStandalone(true);
      setShowGuideModal(false);
    }

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  async function triggerInstall() {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        setDeferredPrompt(null);
      }
      return;
    }
    setShowGuideModal(true);
  }

  return (
    <PwaInstallContext.Provider
      value={{
        isStandalone,
        canPromptInstall: Boolean(deferredPrompt),
        triggerInstall,
      }}
    >
      {children}

      {showGuideModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(6, 19, 38, 0.65)',
            zIndex: 90,
            display: 'grid',
            placeItems: 'center',
            padding: 16,
          }}
        >
          <div className="card" style={{ maxWidth: 420, width: '100%', padding: 24, display: 'grid', gap: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong style={{ fontSize: 17, color: '#0b1f3a', display: 'flex', alignItems: 'center', gap: 8 }}>
                <Smartphone size={19} color="#ff5722" /> Install ANMOL MOBILE App
              </strong>
              <button
                type="button"
                className="btn btn-outline"
                style={{ padding: 6 }}
                onClick={() => setShowGuideModal(false)}
              >
                <X size={16} />
              </button>
            </div>

            <div style={{ fontSize: 13.5, color: '#334155', display: 'grid', gap: 8 }}>
              <p>
                <strong>Android (Chrome):</strong> Tap the <strong>3 dots (⋮)</strong> menu at top-right and select{' '}
                <strong>"Add to Home screen"</strong> or <strong>"Install app"</strong>.
              </p>
              <p>
                <strong>iPhone (Safari):</strong> Tap the <strong>Share (↑)</strong> button at the bottom and tap{' '}
                <strong>"Add to Home Screen"</strong>.
              </p>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button type="button" className="btn btn-primary" onClick={() => setShowGuideModal(false)}>
                <Download size={15} /> Got It
              </button>
            </div>
          </div>
        </div>
      )}
    </PwaInstallContext.Provider>
  );
}

export function usePwaInstall() {
  return useContext(PwaInstallContext);
}
