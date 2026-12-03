import { useEffect, useState } from 'react';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

type Listener = () => void;

let globalDeferredPrompt: BeforeInstallPromptEvent | null = null;
let globalIsInstalled = false;
let globalLastOutcome: 'accepted' | 'dismissed' | null = null;
let listenersInitialized = false;
const subscribers = new Set<Listener>();

function notifySubscribers() {
  subscribers.forEach((listener) => listener());
}

function checkStandaloneMode(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

export function initPWAInstallListener() {
  if (typeof window === 'undefined' || listenersInitialized) return;
  listenersInitialized = true;

  globalIsInstalled = checkStandaloneMode();

  window.addEventListener('beforeinstallprompt', (e: Event) => {
    e.preventDefault();
    globalDeferredPrompt = e as BeforeInstallPromptEvent;
    globalLastOutcome = null;
    notifySubscribers();
  });

  window.addEventListener('appinstalled', () => {
    globalIsInstalled = true;
    globalDeferredPrompt = null;
    globalLastOutcome = 'accepted';
    notifySubscribers();
  });

  const mediaQuery = window.matchMedia('(display-mode: standalone)');
  const handleDisplayModeChange = (e: MediaQueryListEvent) => {
    if (e.matches) {
      globalIsInstalled = true;
      globalDeferredPrompt = null;
      notifySubscribers();
    }
  };
  if (typeof mediaQuery.addEventListener === 'function') {
    mediaQuery.addEventListener('change', handleDisplayModeChange);
  }
}

// Register immediately on module load so early beforeinstallprompt events
// fired during Firebase Auth loading are never missed.
initPWAInstallListener();

export function usePWAInstall() {
  const [, setTick] = useState(0);
  const [isIOS, setIsIOS] = useState(false);
  const [isMobileOrTablet, setIsMobileOrTablet] = useState(false);
  const [isInIframe, setIsInIframe] = useState(false);

  useEffect(() => {
    initPWAInstallListener();

    const triggerUpdate = () => setTick((n) => n + 1);
    subscribers.add(triggerUpdate);

    const ua = window.navigator.userAgent.toLowerCase();
    const isIOSDevice =
      /iphone|ipad|ipod/.test(ua) ||
      (window.navigator.platform === 'MacIntel' &&
        window.navigator.maxTouchPoints > 1);
    setIsIOS(isIOSDevice);
    setIsMobileOrTablet(/android|iphone|ipad|ipod|mobile|tablet/.test(ua));

    try {
      setIsInIframe(window.self !== window.top);
    } catch {
      setIsInIframe(true);
    }

    return () => {
      subscribers.delete(triggerUpdate);
    };
  }, []);

  const install = async (): Promise<'accepted' | 'dismissed' | 'unavailable'> => {
    if (!globalDeferredPrompt) return 'unavailable';
    const promptEvent = globalDeferredPrompt;
    try {
      await promptEvent.prompt();
      const { outcome } = await promptEvent.userChoice;
      globalLastOutcome = outcome;
      globalDeferredPrompt = null;
      if (outcome === 'accepted') {
        globalIsInstalled = true;
      }
      notifySubscribers();
      return outcome;
    } catch {
      return 'unavailable';
    }
  };

  return {
    isInstallable: !!globalDeferredPrompt,
    isInstalled: globalIsInstalled,
    isIOS,
    isMobileOrTablet,
    isInIframe,
    lastOutcome: globalLastOutcome,
    install,
  };
}
