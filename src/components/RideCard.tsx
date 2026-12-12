import { Link } from 'react-router-dom';
import type { Ride } from '@/lib/types';
import { MOODS, WEATHERS, rideTypeMeta } from '@/lib/constants';
import { fmtDate, fmtDuration, fmtInt, fmtKm } from '@/lib/format';
import { effectiveAvgSpeed } from '@/lib/stats';
import { isDemo } from '@/lib/demo';

export function RideCard({ ride, cover }: { ride: Ride; cover?: string }) {
  const meta = rideTypeMeta(ride.ride_type);
  const mood = MOODS.find((m) => m.value === ride.mood);
  const weather = WEATHERS.find((w) => w.value === ride.weather);
  const avg = effectiveAvgSpeed(ride);
  return (
    <Link to={`/rides/${ride.id}`} className="paper group flex flex-col overflow-hidden transition hover:-translate-y-0.5 hover:shadow-soft">
      <div className="relative aspect-[16/9] overflow-hidden" style={{ background: `linear-gradient(135deg, ${meta.color}33, ${meta.color}66)` }}>
        {cover ? (
          <img src={cover} alt="" loading="lazy" className="h-full w-full object-cover transition duration-500 group-hover:scale-105" />
        ) : (
          <div className="grid h-full place-items-center text-5xl opacity-70">{meta.emoji}</div>
        )}
        <div className="absolute left-3 top-3 flex gap-1.5">
          <span className="tag bg-white/90 text-ink-600">{meta.emoji} {meta.label}</span>
          {ride.has_route && <span className="tag bg-sea-500/90 text-white">GPS</span>}
          {ride.is_public && <span className="tag bg-leaf-500/90 text-white">公開</span>}
          {isDemo(ride.notes) && <span className="tag bg-ink-700/70 text-white">示範</span>}
        </div>
      </div>
      <div className="flex flex-1 flex-col p-4">
        <div className="text-xs font-semibold text-ink-400">{fmtDate(ride.date)}{ride.start_time && ` · ${ride.start_time}`} {weather?.emoji} {mood?.emoji}</div>
        <h3 className="mt-0.5 line-clamp-1 text-lg font-bold">{ride.title}</h3>
        {(ride.start_location || ride.end_location) && (
          <div className="line-clamp-1 text-sm text-ink-500">{ride.start_location || '—'} → {ride.end_location || '—'}</div>
        )}
        <div className="mt-3 grid grid-cols-4 gap-1 border-t border-dashed border-sand-300 pt-3 text-center">
          <Mini v={fmtKm(ride.distance_km)} u="km" />
          <Mini v={fmtDuration(ride.duration_sec, { short: true })} u="時間" />
          <Mini v={avg != null ? avg.toFixed(1) : '—'} u="km/h" />
          <Mini v={ride.elevation_gain_m != null ? fmtInt(ride.elevation_gain_m) : '—'} u="m 爬升" />
        </div>
      </div>
    </Link>
  );
}

function Mini({ v, u }: { v: string; u: string }) {
  return (
    <div>
      <div className="font-display text-base font-bold leading-tight">{v}</div>
      <div className="text-[10px] font-semibold text-ink-400">{u}</div>
    </div>
  );
}
