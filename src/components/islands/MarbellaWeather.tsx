import { useEffect, useState } from 'react';
import { Sun } from 'lucide-react';
import type { Lang } from '../../lib/i18n';

interface Props {
  lang: Lang;
}

export default function MarbellaWeather({ lang }: Props) {
  const [temp, setTemp] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    fetch(
      'https://api.open-meteo.com/v1/forecast?latitude=36.5101&longitude=-4.8824&current=temperature_2m&timezone=Europe%2FMadrid'
    )
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { current?: { temperature_2m?: number } } | null) => {
        if (active && typeof data?.current?.temperature_2m === 'number') {
          setTemp(Math.round(data.current.temperature_2m));
        }
      })
      .catch(() => {
        // Silencioso si no hay red
      });
    return () => {
      active = false;
    };
  }, []);

  if (temp === null) return null;

  return (
    <span
      title={lang === 'es' ? 'Temperatura actual en Marbella' : 'Current temperature in Marbella'}
      className="hidden items-center gap-1.5 rounded-full border border-gold/35 bg-gold-soft px-3 py-1.5 text-xs font-semibold text-navy-900 xl:inline-flex"
    >
      <Sun className="h-3.5 w-3.5 text-gold" />
      <span className="tabular-nums">{temp}°C</span>
      <span className="text-[11px] font-medium text-ink-muted">Marbella</span>
    </span>
  );
}
