import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

export function ElevationChart({ data, height = 160 }: { data: { km: number; ele: number }[]; height?: number }) {
  if (data.length < 2) return null;
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer>
        <AreaChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
          <defs>
            <linearGradient id="eleFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#86ad66" stopOpacity={0.7} />
              <stop offset="100%" stopColor="#c4dbae" stopOpacity={0.15} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="#ebdfc4" strokeDasharray="3 4" vertical={false} />
          <XAxis dataKey="km" type="number" domain={['dataMin', 'dataMax']} tickFormatter={(v: number) => `${v.toFixed(0)}`} tick={{ fontSize: 11, fill: '#7d786d' }} stroke="#dcc9a0" unit=" km" />
          <YAxis dataKey="ele" tick={{ fontSize: 11, fill: '#7d786d' }} stroke="#dcc9a0" width={48} unit=" m" domain={['dataMin - 10', 'dataMax + 10']} tickFormatter={(v: number) => String(Math.round(v))} />
          <Tooltip formatter={(v) => [`${v} m`, '海拔']} labelFormatter={(l) => `${Number(l).toFixed(2)} km`} contentStyle={{ borderRadius: 12, border: '1px solid #ebdfc4', background: '#fbf8f1' }} />
          <Area type="monotone" dataKey="ele" stroke="#6c9150" strokeWidth={2} fill="url(#eleFill)" isAnimationActive={false} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
