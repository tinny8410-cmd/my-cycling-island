import type { AchievementDef } from '@/lib/achievements';

const TIERS: Record<AchievementDef['tier'], { ring: string; inner: string; ribbon: string }> = {
  bronze: { ring: '#d6a27a', inner: '#f5dcc6', ribbon: '#bf6e50' },
  silver: { ring: '#a9b8bd', inner: '#e6eef0', ribbon: '#5f9fb2' },
  gold: { ring: '#e4b04a', inner: '#fbefcf', ribbon: '#cf9533' },
  special: { ring: '#9bb784', inner: '#e0ecd4', ribbon: '#6c9150' },
};

/** 紀念徽章（SVG），未解鎖時為灰階剪影 */
export function Badge({ icon, tier, unlocked, size = 88 }: { icon: string; tier: AchievementDef['tier']; unlocked: boolean; size?: number }) {
  const t = TIERS[tier];
  return (
    <div className="relative" style={{ width: size, height: size * 1.12 }} aria-hidden>
      <svg viewBox="0 0 100 112" width={size} height={size * 1.12} className={unlocked ? '' : 'grayscale opacity-40'}>
        <path d="M30 72 L22 110 L36 102 L44 112 L50 78Z" fill={t.ribbon} opacity={0.9} />
        <path d="M70 72 L78 110 L64 102 L56 112 L50 78Z" fill={t.ribbon} />
        <g>
          {Array.from({ length: 16 }).map((_, i) => {
            const a = (i / 16) * Math.PI * 2;
            return <circle key={i} cx={50 + Math.cos(a) * 40} cy={46 + Math.sin(a) * 40} r={7} fill={t.ring} />;
          })}
        </g>
        <circle cx="50" cy="46" r="40" fill={t.ring} />
        <circle cx="50" cy="46" r="33" fill={t.inner} stroke="#fff" strokeOpacity=".7" strokeWidth="2" strokeDasharray="3 4" />
        <ellipse cx="38" cy="30" rx="12" ry="6" fill="#fff" opacity=".45" transform="rotate(-30 38 30)" />
      </svg>
      <div
        className="absolute left-0 right-0 text-center"
        style={{ top: size * 0.27, fontSize: size * 0.34, lineHeight: 1, filter: unlocked ? 'none' : 'grayscale(1) brightness(0.2) opacity(0.25)' }}
      >
        {icon}
      </div>
    </div>
  );
}
