// frontend/src/components/ui/InstallPWA.tsx
// Bouton flottant clignotant proposant l'installation de l'application
// (PWA) directement sur le téléphone, pour un accès plus rapide et
// fiable des utilisateurs — notamment ceux en zone rurale.
import { useEffect, useState } from 'react';
import { X, Share, Download } from 'lucide-react';
import { C } from '../../lib/design';

// Désactivable par variable d'environnement : VITE_ENABLE_INSTALL_PROMPT=false
const ENABLED = (import.meta.env.VITE_ENABLE_INSTALL_PROMPT ?? 'true') === 'true';

// Détection mobile + plateforme
function getOS(): 'ios' | 'android' | 'other' {
  const ua = navigator.userAgent;
  if (/iphone|ipad|ipod/i.test(ua)) return 'ios';
  if (/android/i.test(ua)) return 'android';
  return 'other';
}

function isStandalone(): boolean {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as any).standalone === true
  );
}

export default function InstallPWA() {
  const [show, setShow] = useState(false);
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const [guide, setGuide] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [os, setOs] = useState<'ios' | 'android' | 'other'>('other');

  useEffect(() => {
    setOs(getOS());

    const onInstallPrompt = (e: BeforeInstallPromptEvent) => {
      e.preventDefault();
      setDeferred(e);
      setShow(true);
    };
    const onInstalled = () => {
      setShow(false);
      setGuide(false);
      setDeferred(null);
    };

    window.addEventListener('beforeinstallprompt', onInstallPrompt);
    window.addEventListener('appinstalled', onInstalled);

    // iOS : pas d'événement beforeinstallprompt → on affiche le guide au bout d'un moment
    if (getOS() === 'ios' && !isStandalone()) {
      const t = setTimeout(() => setShow(true), 4000);
      return () => {
        clearTimeout(t);
        window.removeEventListener('beforeinstallprompt', onInstallPrompt);
        window.removeEventListener('appinstalled', onInstalled);
      };
    }

    return () => {
      window.removeEventListener('beforeinstallprompt', onInstallPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  // Ne rien afficher si désactivé par env, déjà installé, fermé par
  // l'utilisateur, ou si on n'a ni prompt natif ni plateforme iOS.
  if (!ENABLED || isStandalone() || !show || dismissed) return null;
  if (os !== 'ios' && !deferred) return null;

  async function handleInstall() {
    if (deferred) {
      await deferred.prompt();
      const { outcome } = await deferred.userChoice;
      if (outcome === 'accepted') {
        setShow(false);
        setDeferred(null);
      }
    } else if (os === 'ios') {
      setGuide(true);
    }
  }

  return (
    <>
      <style>{`
        @keyframes pwa-blink {
          0%, 100% { opacity: 1; transform: scale(1); }
          50%      { opacity: 0.75; transform: scale(1.04); }
        }
      `}</style>

      {/* Bouton flottant principal */}
      <button
        onClick={handleInstall}
        aria-label="Installer l'application"
        title="Installer l'application Semence Epargne"
        style={{
          position: 'fixed',
          right: 22,
          bottom: 98,
          zIndex: 998,
          width: 62,
          height: 62,
          borderRadius: '50%',
          background: `linear-gradient(135deg, ${C.primary}, ${C.primaryDark})`,
          color: '#fff',
          border: '3px solid #fff',
          boxShadow: '0 6px 24px rgba(246,90,4,0.5)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          cursor: 'pointer',
          animation: 'pwa-blink 2.2s ease-in-out infinite',
          boxSizing: 'border-box',
        }}
      >
        <Download size={26} strokeWidth={2.4} />
        <span
          style={{
            position: 'absolute',
            top: -6,
            right: -6,
            background: C.red,
            color: '#fff',
            fontSize: 13,
            fontWeight: 800,
            width: 22,
            height: 22,
            borderRadius: '50%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          1
        </span>
      </button>

      {/* Croix pour fermer */}
      <button
        onClick={() => setDismissed(true)}
        aria-label="Fermer"
        title="Ne plus afficher"
        style={{
          position: 'fixed',
          right: 72,
          bottom: 148,
          zIndex: 998,
          width: 26,
          height: 26,
          borderRadius: '50%',
          background: 'rgba(15,46,82,0.75)',
          color: '#fff',
          border: 'none',
          cursor: 'pointer',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <X size={15} />
      </button>

      {/* Popup guide iOS */}
      {guide && os === 'ios' && (
        <div
          onClick={() => setGuide(false)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(6,14,26,0.7)',
            zIndex: 999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 24,
          }}
        >
          <div
            onClick={e => e.stopPropagation()}
            style={{
              background: '#fff',
              borderRadius: 18,
              padding: '28px 24px',
              maxWidth: 340,
              width: '100%',
              boxShadow: '0 20px 60px rgba(0,0,0,0.4)',
            }}
          >
            <div style={{ fontSize: 34, textAlign: 'center', marginBottom: 12 }}>📱</div>
            <h3 style={{ margin: '0 0 16px', fontSize: 18, fontWeight: 800, color: C.text, textAlign: 'center' }}>
              Installer l'application
            </h3>
            <p style={{ fontSize: 14, color: C.textMuted, lineHeight: 1.6, margin: '0 0 16px' }}>
              Pour un accès rapide et fiable, ajoutez Semence Epargne à votre écran d'accueil :
            </p>
            <ol style={{ margin: 0, padding: '0 0 0 20px', fontSize: 14, color: C.text, lineHeight: 1.9 }}>
              <li>Appuyez sur le bouton <Share size={13} style={{ verticalAlign: 'middle' }} /> <strong>Partager</strong></li>
              <li>Choisissez <strong>« Sur l'écran d'accueil »</strong></li>
              <li>Touchez <strong>« Ajouter »</strong></li>
            </ol>
            <button
              onClick={() => setGuide(false)}
              style={{
                width: '100%',
                marginTop: 20,
                background: `linear-gradient(135deg, ${C.primary}, ${C.primaryDark})`,
                color: '#fff',
                border: 'none',
                borderRadius: 12,
                padding: '12px',
                fontSize: 15,
                fontWeight: 700,
                cursor: 'pointer',
                fontFamily: 'inherit',
              }}
            >
              J'ai compris
            </button>
          </div>
        </div>
      )}
    </>
  );
}
