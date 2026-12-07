import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { initPWAInstallListener } from './hooks/usePWAInstall.ts';
import './index.css';

if (typeof window !== 'undefined') {
  initPWAInstallListener();
  if (import.meta.env.PROD) {
    registerSW({ immediate: true });
  } else if ('serviceWorker' in navigator) {
    const devSwInjected = Boolean(document.getElementById('vite-plugin-pwa:register-dev-sw'));
    if (devSwInjected) {
      registerSW({ immediate: true });
    } else {
      void navigator.serviceWorker.getRegistrations().then((registrations) => {
        for (const registration of registrations) {
          const scriptUrl =
            registration.active?.scriptURL ||
            registration.waiting?.scriptURL ||
            registration.installing?.scriptURL ||
            '';
          if (scriptUrl.includes('dev-sw.js')) {
            void registration.unregister();
          }
        }
      });
    }
  }
}

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);
