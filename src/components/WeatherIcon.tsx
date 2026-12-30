import { CloudFog, CloudLightning, CloudRain, Sun, Sunrise } from 'lucide-react';
import { WeatherKind } from '../game/types';

interface WeatherIconProps {
  kind: WeatherKind;
  className?: string;
}

export function WeatherIcon({ kind, className = 'w-4 h-4' }: WeatherIconProps) {
  switch (kind) {
    case 'clear':
      return <Sun className={className} />;
    case 'sunset':
      return <Sunrise className={className} />;
    case 'fog':
      return <CloudFog className={className} />;
    case 'rain':
      return <CloudRain className={className} />;
    case 'storm':
      return <CloudLightning className={className} />;
  }
}
