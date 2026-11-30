import { useEffect, useState } from 'react';
import {
  Sun,
  Moon,
  Cloud,
  CloudSun,
  CloudMoon,
  CloudRain,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
} from 'lucide-react';
import type { Lang } from '../../lib/i18n';

interface Props {
  lang: Lang;
  variant?: 'topbar' | 'light';
}

interface WeatherState {
  temp: number;
  code: number;
  isDay: boolean;
}

function getConditionMeta(code: number, isDay: boolean, lang: Lang) {
  // Códigos WMO estándar devueltos por Open-Meteo
  if (code === 0) {
    return {
      Icon: isDay ? Sun : Moon,
      color: isDay ? 'text-gold-light' : 'text-amber-200',
      label: lang === 'es' ? (isDay ? 'Despejado' : 'Noche despejada') : isDay ? 'Clear sky' : 'Clear night',
    };
  }
  if (code === 1 || code === 2) {
    return {
      Icon: isDay ? CloudSun : CloudMoon,
      color: 'text-gold-light',
      label: lang === 'es' ? 'Parcialmente nublado' : 'Partly cloudy',
    };
  }
  if (code === 3) {
    return {
      Icon: Cloud,
      color: 'text-stone-300',
      label: lang === 'es' ? 'Nublado' : 'Overcast',
    };
  }
  if (code === 45 || code === 48) {
    return {
      Icon: CloudFog,
      color: 'text-stone-300',
      label: lang === 'es' ? 'Niebla' : 'Fog',
    };
  }
  if (code >= 51 && code <= 57) {
    return {
      Icon: CloudDrizzle,
      color: 'text-sky-300',
      label: lang === 'es' ? 'Llovizna' : 'Drizzle',
    };
  }
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) {
    return {
      Icon: CloudRain,
      color: 'text-sky-300',
      label: lang === 'es' ? 'Lluvia' : 'Rain',
    };
  }
  if (code >= 95) {
    return {
      Icon: CloudLightning,
      color: 'text-amber-300',
      label: lang === 'es' ? 'Tormenta' : 'Thunderstorm',
    };
  }
  return {
    Icon: isDay ? CloudSun : CloudMoon,
    color: 'text-gold-light',
    label: lang === 'es' ? 'Marbella' : 'Marbella',
  };
}

export default function MarbellaWeather({ lang, variant = 'topbar' }: Props) {
  const [weather, setWeather] = useState<WeatherState | null>(null);

  useEffect(() => {
    let active = true;
    fetch(
      'https://api.open-meteo.com/v1/forecast?latitude=36.5101&longitude=-4.8824&current=temperature_2m,weather_code,is_day&timezone=Europe%2FMadrid'
    )
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { current?: { temperature_2m?: number; weather_code?: number; is_day?: number } } | null) => {
        if (active && typeof data?.current?.temperature_2m === 'number') {
          setWeather({
            temp: Math.round(data.current.temperature_2m),
            code: typeof data.current.weather_code === 'number' ? data.current.weather_code : 0,
            isDay: data.current.is_day !== 0,
          });
        }
      })
      .catch(() => {
        // Silencioso si no hay red
      });
    return () => {
      active = false;
    };
  }, []);

  if (!weather) return null;

  const { Icon, color, label } = getConditionMeta(weather.code, weather.isDay, lang);
  const titleText = `${label} · ${weather.temp}°C en Marbella`;

  if (variant === 'topbar') {
    return (
      <span
        title={titleText}
        className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-medium text-white/90"
      >
        <Icon className={`h-3.5 w-3.5 ${color}`} />
        <span className="tabular-nums">{weather.temp}°C</span>
        <span className="hidden text-white/70 sm:inline">Marbella</span>
      </span>
    );
  }

  return (
    <span
      title={titleText}
      className="inline-flex items-center gap-1.5 rounded-full border border-gold/35 bg-gold-soft px-3 py-1.5 text-xs font-semibold text-navy-900"
    >
      <Icon className="h-3.5 w-3.5 text-bronze" />
      <span className="tabular-nums">{weather.temp}°C</span>
      <span className="text-[11px] font-medium text-ink-muted">Marbella</span>
    </span>
  );
}
