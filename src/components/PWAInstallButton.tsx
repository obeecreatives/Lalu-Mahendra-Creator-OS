import {
  CheckCircle2,
  Download,
  Loader2,
  MonitorSmartphone,
  Share2,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'compact' | 'sidebar' | 'card';
}

export function PWAInstallButton({ variant = 'compact' }: PWAInstallButtonProps) {
  const {
    isInstallable,
    isInstalled,
    isIOS,
    isMobileOrTablet,
    isInIframe,
    lastOutcome,
    install,
  } = usePWAInstall();
  const [showModal, setShowModal] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [installSuccess, setInstallSuccess] = useState(false);

  useEffect(() => {
    if (!showModal) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowModal(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showModal]);

  // Never show when already running as an installed standalone PWA
  if (isInstalled && !installSuccess) {
    return null;
  }

  const handleOpenModal = () => {
    setInstallSuccess(false);
    setShowModal(true);
  };

  const handleDirectInstall = async () => {
    if (!isInstallable || installing) return;
    setInstalling(true);
    try {
      const outcome = await install();
      if (outcome === 'accepted') {
        setInstallSuccess(true);
      }
    } finally {
      setInstalling(false);
    }
  };

  const buttonLabel = isInstallable
    ? variant === 'compact'
      ? 'Install App'
      : 'Install Aplikasi ke Perangkat'
    : isIOS
      ? variant === 'compact'
        ? 'Install iOS'
        : 'Pasang di iPhone / iPad'
      : variant === 'compact'
        ? 'Pasang App'
        : 'Install Aplikasi (PC / HP)';

  const buttonClasses =
    variant === 'sidebar'
      ? 'w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-[#1E3A8A] bg-[#F4F0E8] border border-stone-300 hover:bg-stone-200/70 transition-colors cursor-pointer min-h-[40px]'
      : variant === 'card'
        ? 'inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-[#172D6B] transition-colors cursor-pointer whitespace-nowrap min-h-[44px]'
        : 'inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#1E3A8A] bg-[#F4F0E8] border border-stone-300 hover:bg-stone-200/70 transition-colors cursor-pointer whitespace-nowrap shrink-0 min-h-[40px]';

  const modalContent =
    showModal && typeof document !== 'undefined'
      ? createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="pwa-install-title"
            className="fixed inset-0 z-[100] flex items-center justify-center bg-stone-900/60 p-4 overflow-y-auto"
            onClick={() => setShowModal(false)}
          >
            <div
              className="w-full max-w-md max-h-[calc(100dvh-2rem)] overflow-y-auto bg-[#FBF9F5] border border-stone-300 p-5 sm:p-6 space-y-4 shadow-2xl my-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-4 pb-3 border-b border-stone-200">
                <div className="flex items-center gap-3 min-w-0">
                  <img
                    src="/pwa-192x192.png"
                    alt="Ikon Lalu Mahendra Creator OS"
                    className="w-11 h-11 rounded-lg border border-stone-200 shrink-0 bg-[#FBF9F5]"
                  />
                  <div className="min-w-0">
                    <p className="text-[11px] uppercase tracking-widest text-[#1E3A8A] font-semibold">
                      Instalasi Aplikasi
                    </p>
                    <h3
                      id="pwa-install-title"
                      className="font-serif text-lg sm:text-xl font-semibold text-stone-900 leading-tight"
                    >
                      Lalu Mahendra Creator OS
                    </h3>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  aria-label="Tutup jendela instalasi"
                  className="p-2 -mr-1 text-stone-500 hover:text-stone-900 cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {installSuccess ? (
                <div className="space-y-4">
                  <div className="p-4 bg-emerald-50 border border-emerald-200 flex items-start gap-3">
                    <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
                    <div className="text-sm text-emerald-900 space-y-1">
                      <p className="font-semibold">Proses instalasi dimulai!</p>
                      <p className="text-xs text-emerald-800 leading-relaxed">
                        Aplikasi sedang dipasang ke perangkat Anda. Setelah selesai, Anda dapat
                        membukanya langsung dari desktop, dock, atau layar utama HP tanpa
                        address bar browser.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowModal(false)}
                    className="w-full py-2.5 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-[#172D6B] cursor-pointer min-h-[42px]"
                  >
                    Selesai
                  </button>
                </div>
              ) : isInstallable ? (
                <div className="space-y-4">
                  <div className="space-y-2 text-sm text-stone-700 leading-relaxed">
                    <p>
                      Pasang <strong>Lalu Mahendra Creator OS</strong> sebagai aplikasi native
                      di perangkat Anda untuk akses lebih cepat dan layar penuh:
                    </p>
                    <ul className="space-y-1.5 text-xs text-stone-600 list-disc pl-5">
                      <li>Tampilan jendela mandiri tanpa bilah alamat browser.</li>
                      <li>Studio Teleprompter siap pakai di tablet/laptop saat syuting.</li>
                      <li>Sinkronisasi real-time dengan Workspace &amp; Papan Batching.</li>
                    </ul>
                  </div>

                  <div className="flex flex-col-reverse sm:flex-row gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setShowModal(false)}
                      className="sm:w-1/3 py-2.5 px-4 text-xs font-medium text-stone-700 bg-white border border-stone-300 hover:bg-stone-50 cursor-pointer min-h-[44px]"
                    >
                      Nanti Saja
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDirectInstall()}
                      disabled={installing}
                      className="sm:w-2/3 inline-flex items-center justify-center gap-2 py-2.5 px-4 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-[#172D6B] disabled:opacity-70 cursor-pointer min-h-[44px]"
                    >
                      {installing ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                          <span>Memulai Instalasi...</span>
                        </>
                      ) : (
                        <>
                          <Download className="w-4 h-4" aria-hidden="true" />
                          <span>Install Sekarang</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              ) : isIOS ? (
                <div className="space-y-4">
                  <p className="text-xs text-stone-600 leading-relaxed">
                    Safari iOS tidak menyediakan tombol install otomatis. Ikuti 3 langkah
                    singkat berikut di iPhone / iPad Anda:
                  </p>
                  <ol className="space-y-2.5 text-sm text-stone-700 leading-relaxed">
                    <li className="flex items-start gap-2.5">
                      <span className="font-mono font-semibold text-[#1E3A8A]">01.</span>
                      <span>
                        Pastikan halaman ini dibuka di browser <strong>Safari</strong>.
                      </span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="font-mono font-semibold text-[#1E3A8A]">02.</span>
                      <span className="inline-flex flex-wrap items-center gap-1">
                        Ketuk ikon <Share2 className="w-4 h-4 inline text-[#1E3A8A]" />{' '}
                        <strong>Share (Bagikan)</strong> pada toolbar Safari.
                      </span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="font-mono font-semibold text-[#1E3A8A]">03.</span>
                      <span>
                        Pilih <strong>Add to Home Screen</strong>, lalu tekan{' '}
                        <strong>Add</strong>.
                      </span>
                    </li>
                  </ol>
                  <button
                    type="button"
                    onClick={() => setShowModal(false)}
                    className="w-full py-2.5 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-[#172D6B] cursor-pointer min-h-[42px]"
                  >
                    Mengerti
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="p-3 bg-[#F4F0E8] border border-stone-200 text-xs text-stone-700 leading-relaxed space-y-1">
                    <p className="font-semibold text-stone-900">
                      {isInIframe
                        ? 'Instalasi otomatis diblokir di mode pratinjau/iframe.'
                        : lastOutcome === 'dismissed'
                          ? 'Dialog install baru saja dibatalkan.'
                          : 'Prompt install satu-klik belum aktif dari browser ini.'}
                    </p>
                    <p>
                      {isMobileOrTablet
                        ? 'Anda dapat langsung memasangnya melalui menu ⋮ di kanan atas Chrome → Install app / Add to Home screen.'
                        : 'Klik langsung ikon Install (Monitor + Panah) di sisi kanan address bar Chrome/Edge Anda, atau menu ⋮ → Cast, save, and share → Install.'}
                    </p>
                  </div>

                  <ul className="space-y-2 text-xs text-stone-700 list-disc pl-5 leading-relaxed">
                    <li>
                      <strong>PC / Laptop (Chrome &amp; Edge):</strong> Ikon{' '}
                      <strong>Install (Monitor + Panah)</strong> di kanan address bar.
                    </li>
                    <li>
                      <strong>HP / Tablet Android (Chrome):</strong> Menu{' '}
                      <strong>⋮ → Install app</strong>.
                    </li>
                    <li>
                      <strong>Mac Safari:</strong> Menu <strong>File → Add to Dock</strong>.
                    </li>
                  </ul>

                  <button
                    type="button"
                    onClick={() => setShowModal(false)}
                    className="w-full py-2.5 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-[#172D6B] cursor-pointer min-h-[42px]"
                  >
                    Tutup
                  </button>
                </div>
              )}
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <>
      <button type="button" onClick={handleOpenModal} className={buttonClasses}>
        {isInstallable ? (
          <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        ) : (
          <MonitorSmartphone className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        )}
        <span>{buttonLabel}</span>
      </button>
      {modalContent}
    </>
  );
}
