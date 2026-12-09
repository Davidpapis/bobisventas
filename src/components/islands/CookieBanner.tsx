import { useEffect, useState } from 'react';
import type { Lang } from '../../lib/i18n';

const STORAGE_KEY = 'bobis_cookie_consent';

interface Props {
  lang: Lang;
}

export default function CookieBanner({ lang }: Props) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (!saved) setVisible(true);
    } catch {
      // Si el navegador bloquea localStorage, no bloqueamos la experiencia
    }

    const onOpen = () => setVisible(true);
    window.addEventListener('bobis:open-cookie-banner', onOpen);
    return () => window.removeEventListener('bobis:open-cookie-banner', onOpen);
  }, []);

  function saveChoice(choice: 'accepted' | 'essential') {
    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ choice, updatedAt: new Date().toISOString() })
      );
    } catch {
      // ignore
    }
    setVisible(false);
  }

  if (!visible) return null;

  const isEs = lang === 'es';
  const cookiesHref = isEs ? '/cookies' : '/en/cookies';
  const privacyHref = isEs ? '/privacidad' : '/en/privacy';

  return (
    <aside
      role="dialog"
      aria-label={isEs ? 'Aviso de cookies y privacidad' : 'Cookie and privacy notice'}
      className="fixed right-4 bottom-4 left-4 z-50 mx-auto max-w-3xl rounded-2xl border border-gold/40 bg-navy-950/95 p-4 text-white shadow-2xl backdrop-blur-md sm:p-5"
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1 text-xs leading-relaxed text-white/85">
          <p className="font-semibold text-gold-light">
            {isEs ? 'Privacidad y Cookies' : 'Privacy & Cookies'}
          </p>
          <p>
            {isEs
              ? 'Utilizamos únicamente cookies técnicas esenciales para el funcionamiento del sitio y guardar sus favoritos (sin rastreadores publicitarios de terceros). '
              : 'We only use strictly necessary technical storage for site operation and your saved favorites (no third-party advertising trackers). '}
            <a href={cookiesHref} className="underline hover:text-gold-light">
              {isEs ? 'Política de Cookies' : 'Cookie Policy'}
            </a>
            {' · '}
            <a href={privacyHref} className="underline hover:text-gold-light">
              {isEs ? 'Privacidad' : 'Privacy'}
            </a>
          </p>
        </div>

        {/* Botones de igual visibilidad en primer nivel conforme a la Guía AEPD */}
        <div className="flex shrink-0 flex-wrap gap-2">
          <button
            type="button"
            onClick={() => saveChoice('essential')}
            className="min-h-[40px] cursor-pointer rounded-xl border border-white/25 bg-white/10 px-4 text-xs font-semibold text-white transition-colors hover:border-gold hover:text-gold-light"
          >
            {isEs ? 'Solo esenciales' : 'Essential only'}
          </button>
          <button
            type="button"
            onClick={() => saveChoice('accepted')}
            className="btn-brand-gold min-h-[40px] cursor-pointer rounded-xl px-5 text-xs font-bold"
          >
            {isEs ? 'Aceptar' : 'Accept'}
          </button>
        </div>
      </div>
    </aside>
  );
}
