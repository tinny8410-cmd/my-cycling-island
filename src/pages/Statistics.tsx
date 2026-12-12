import { useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useApp } from '@/app/AppContext';
import { Empty, PageHeader, Spinner, Stat } from '@/components/ui';
import { cumulativeByMonth, distanceDistribution, monthly, ridesInYear, totals, typeShare, yearsOf } from '@/lib/stats';
import { fmtHours, fmtInt, fmtKm, round } from '@/lib/format';

const AXIS = { tick: { fontSize: 11, fill: '#7d786d' }, stroke: '#dcc9a0' };
const GRID = <CartesianGrid stroke="#ebdfc4" strokeDasharray="3 4" vertical={false} />;
const TIP = { contentStyle: { borderRadius: 12, border: '1px solid #ebdfc4', background: '#fbf8f1', fontSize: 13 }, cursor: { fill: 'rgba(220,201,160,.25)' } };
const BLUE = '#2f7fc4', GREEN = '#3f8f4f', VIOLET = '#7a5bc9', GRAY = '#a39a8a';

export default function Statistics() {
  const { rides, loading } = useApp();
  const years = useMemo(() => yearsOf(rides), [rides]);
  const [year, setYear] = useState<number | 'all'>(() => years[0] ?? new Date().getFullYear());
  const [table, setTable] = useState(false);
  const yr = year === 'all' ? 'all' : (years.includes(year) ? year : years[0] ?? year);
  const list = useMemo(() => ridesInYear(rides, yr), [rides, yr]);
  const t = useMemo(() => totals(list), [list]);
  const months = useMemo(() => (yr === 'all' ? null : monthly(rides, yr)), [rides, yr]);
  const byYear = useMemo(() => [...years].reverse().map((y) => { const tt = totals(ridesInYear(rides, y)); return { month: `${y}`, distance: tt.distance_km, count: tt.count, elevation: tt.elevation_m }; }), [rides, years]);
  const series = months ?? byYear;
  const cmpYears = yr === 'all' ? years.slice(0, 2).reverse() : [yr - 1, yr].filter((y) => years.includes(y));
  const cumulative = useMemo(() => cumulativeByMonth(rides, cmpYears), [rides, cmpYears.join()]);
  const dist = useMemo(() => distanceDistribution(list), [list]);
  const share = useMemo(() => typeShare(list), [list]);

  if (loading) return <Spinner />;
  if (!rides.length) return <Empty icon="📊" title="還沒有數據可以統計">新增騎乘紀錄後，這裡會自動計算所有統計。<div className="mt-3"><Link to="/rides/new" className="btn-primary">新增騎乘</Link></div></Empty>;

  const unitLabel = yr === 'all' ? '每年' : '每月';
  return (
    <>
      <PageHeader
        eyebrow="Statistics"
        title="數據統計"
        subtitle="所有數字都由你儲存的騎乘紀錄即時計算。"
        actions={
          <>
            <select className="input w-auto" value={String(yr)} onChange={(e) => setYear(e.target.value === 'all' ? 'all' : Number(e.target.value))} aria-label="年度">
              {years.map((y) => <option key={y} value={y}>{y} 年</option>)}
              <option value="all">全部年份</option>
            </select>
            <button className="btn-ghost" onClick={() => setTable((v) => !v)}>{table ? '📈 圖表' : '📋 表格'}</button>
          </>
        }
      />
      <section className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Stat icon="📏" label="累積距離" value={fmtKm(t.distance_km)} unit="km" tone="leaf" />
        <Stat icon="🚲" label="騎乘次數" value={fmtInt(t.count)} unit="次" tone="sea" />
        <Stat icon="⏱️" label="累積時間" value={fmtHours(t.duration_sec)} unit="小時" tone="sun" />
        <Stat icon="⛰️" label="累積爬升" value={fmtInt(t.elevation_m)} unit="m" tone="clay" />
        <Stat icon="📐" label="平均距離" value={fmtKm(t.avg_distance_km)} unit="km" />
        <Stat icon="💨" label="平均速度" value={t.avg_speed_kmh.toFixed(1)} unit="km/h" />
      </section>

      {table ? (
        <div className="paper overflow-x-auto p-4">
          <table className="w-full text-sm">
            <thead><tr className="border-b border-sand-200 text-left text-ink-400"><th className="py-2">{yr === 'all' ? '年份' : '月份'}</th><th className="text-right">距離 (km)</th><th className="text-right">次數</th><th className="text-right">爬升 (m)</th></tr></thead>
            <tbody>{series.map((r) => <tr key={r.month} className="border-b border-sand-100"><td className="py-1.5">{r.month}</td><td className="text-right">{fmtKm(r.distance)}</td><td className="text-right">{r.count}</td><td className="text-right">{fmtInt(r.elevation)}</td></tr>)}</tbody>
          </table>
        </div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-2">
          <ChartCard title={`${unitLabel}騎乘距離`} unit="km">
            <BarChart data={series} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
              {GRID}<XAxis dataKey="month" {...AXIS} /><YAxis {...AXIS} width={44} />
              <Tooltip {...TIP} formatter={(v) => [`${v} km`, '距離']} />
              <Bar dataKey="distance" fill={BLUE} radius={[4, 4, 0, 0]} maxBarSize={28} />
            </BarChart>
          </ChartCard>
          <ChartCard title={`${unitLabel}騎乘次數`} unit="次">
            <BarChart data={series} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
              {GRID}<XAxis dataKey="month" {...AXIS} /><YAxis {...AXIS} width={44} allowDecimals={false} />
              <Tooltip {...TIP} formatter={(v) => [`${v} 次`, '次數']} />
              <Bar dataKey="count" fill={GREEN} radius={[4, 4, 0, 0]} maxBarSize={28} />
            </BarChart>
          </ChartCard>
          <ChartCard title="年度累積里程" unit="km" note={cmpYears.length > 1 ? `${cmpYears[0]} 與 ${cmpYears[1]} 比較` : undefined}>
            <LineChart data={cumulative} margin={{ top: 8, right: 16, left: -8, bottom: 0 }}>
              {GRID}<XAxis dataKey="month" {...AXIS} /><YAxis {...AXIS} width={44} />
              <Tooltip {...TIP} cursor={{ stroke: '#dcc9a0' }} formatter={(v, n) => [`${v} km`, `${n} 年`]} />
              {cmpYears.length > 1 && <Legend formatter={(v) => <span className="text-xs text-ink-600">{v} 年</span>} />}
              {cmpYears.map((y, i) => (
                <Line key={y} dataKey={String(y)} stroke={i === cmpYears.length - 1 ? BLUE : GRAY} strokeWidth={2} strokeDasharray={i === cmpYears.length - 1 ? undefined : '5 4'} dot={{ r: 3 }} activeDot={{ r: 5 }} connectNulls={false} isAnimationActive={false} />
              ))}
            </LineChart>
          </ChartCard>
          <ChartCard title={`${unitLabel}爬升高度`} unit="m">
            <BarChart data={series} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
              {GRID}<XAxis dataKey="month" {...AXIS} /><YAxis {...AXIS} width={48} />
              <Tooltip {...TIP} formatter={(v) => [`${v} m`, '爬升']} />
              <Bar dataKey="elevation" fill={VIOLET} radius={[4, 4, 0, 0]} maxBarSize={28} />
            </BarChart>
          </ChartCard>
          <ChartCard title="騎乘距離分布" unit="次數 / 距離區間（km）">
            <BarChart data={dist} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
              {GRID}<XAxis dataKey="bucket" {...AXIS} /><YAxis {...AXIS} width={44} allowDecimals={false} />
              <Tooltip {...TIP} formatter={(v) => [`${v} 次`, '騎乘']} labelFormatter={(l) => `${l} km`} />
              <Bar dataKey="count" fill={BLUE} radius={[4, 4, 0, 0]} maxBarSize={44} />
            </BarChart>
          </ChartCard>
          <div className="paper p-4 md:p-5">
            <h3 className="mb-3 font-bold">騎乘類型比例</h3>
            {share.length === 0 ? <div className="py-16 text-center text-ink-400">沒有資料</div> : (
              <div className="flex flex-col items-center gap-4 sm:flex-row">
                <div className="h-52 w-52 shrink-0">
                  <ResponsiveContainer>
                    <PieChart>
                      <Pie data={share} dataKey="count" nameKey="label" innerRadius="58%" outerRadius="95%" stroke="#fbf8f1" strokeWidth={2} isAnimationActive={false}>
                        {share.map((s) => <Cell key={s.type} fill={s.color} />)}
                      </Pie>
                      <Tooltip {...TIP} formatter={(v, n) => [`${v} 次`, n]} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <ul className="w-full space-y-1.5 text-sm">
                  {share.map((s) => (
                    <li key={s.type} className="flex items-center gap-2">
                      <span className="h-3 w-3 shrink-0 rounded-sm" style={{ background: s.color }} />
                      <span className="flex-1 text-ink-600">{s.label}</span>
                      <span className="font-semibold text-ink-700">{s.count} 次</span>
                      <span className="w-14 text-right text-ink-400">{round((s.count / t.count) * 100, 0)}%</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      )}
      <section className="mt-6 grid gap-3 sm:grid-cols-2">
        <Stat icon="🏆" label="最長單次距離" value={fmtKm(t.longest_km)} unit="km" />
        <Stat icon="🧗" label="單次最大爬升" value={fmtInt(t.max_climb_m)} unit="m" />
      </section>
    </>
  );
}

function ChartCard({ title, unit, note, children }: { title: string; unit: string; note?: string; children: ReactNode }) {
  return (
    <div className="paper p-4 md:p-5">
      <div className="mb-3 flex items-baseline justify-between gap-2">
        <h3 className="font-bold">{title}</h3>
        <span className="text-xs text-ink-400">{note ?? unit}</span>
      </div>
      <div className="h-56"><ResponsiveContainer>{children as React.ReactElement}</ResponsiveContainer></div>
    </div>
  );
}
