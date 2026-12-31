'use client';

import { useEffect, useState, type ReactNode } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export default function PwaProvider({ children }: { children: ReactNode }) {
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch((error: unknown) => {
        console.error('Could not register the Nexus service worker:', error);
      });
    }

    const handleInstallPrompt = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as BeforeInstallPromptEvent);
    };
    const updateOnlineStatus = () => setOffline(!navigator.onLine);

    updateOnlineStatus();
    window.addEventListener('beforeinstallprompt', handleInstallPrompt);
    window.addEventListener('online', updateOnlineStatus);
    window.addEventListener('offline', updateOnlineStatus);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleInstallPrompt);
      window.removeEventListener('online', updateOnlineStatus);
      window.removeEventListener('offline', updateOnlineStatus);
    };
  }, []);

  const install = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    await installPrompt.userChoice;
    setInstallPrompt(null);
  };

  return (
    <>
      {children}
      {offline && (
        <div className="pwa-status pwa-status-offline" role="status">
          Offline — saved data is available; sharing actions need a connection
        </div>
      )}
      {installPrompt && (
        <button className="pwa-install" type="button" onClick={install}>
          <span>Install Nexus</span>
          <span aria-hidden="true">＋</span>
        </button>
      )}
    </>
  );
}
