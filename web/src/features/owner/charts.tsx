'use client';

import { INTERNSHIP_STATUSES, LABELS, type ApplicationStatus, type InternshipStatus } from '@ijb/shared';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

const axis = { fontSize: 11, fill: 'var(--muted-foreground)' };
const tooltip = {
  contentStyle: {
    borderRadius: 12,
    border: '1px solid var(--border)',
    background: 'var(--popover)',
    color: 'var(--popover-foreground)',
    fontSize: 12,
    boxShadow: '0 12px 32px -12px rgb(0 0 0 / 0.25)',
  },
  labelStyle: { color: 'var(--muted-foreground)', marginBottom: 4 },
  itemStyle: { color: 'var(--popover-foreground)' },
};

type Series = { key: string; label: string; color: string };

/** Smooth gradient area chart for daily series (theme-aware through CSS variables). */
export function TrendChart({
  data,
  series = [
    { key: 'registrations', label: 'Registrations', color: 'var(--chart-1)' },
    { key: 'applications', label: 'Applications', color: 'var(--chart-2)' },
  ],
  label = 'Registrations and applications per day over the last 30 days',
  height = 'h-64',
}: {
  data: Record<string, string | number>[];
  series?: Series[];
  label?: string;
  height?: string;
}) {
  return (
    <div className={`${height} w-full`} role="img" aria-label={label}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
          <defs>
            {series.map((s) => (
              <linearGradient key={s.key} id={`grad-${s.key}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={s.color} stopOpacity={0.35} />
                <stop offset="100%" stopColor={s.color} stopOpacity={0} />
              </linearGradient>
            ))}
          </defs>
          <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 3" />
          <XAxis dataKey="date" tick={axis} tickLine={false} axisLine={false} tickFormatter={(d: string) => d.slice(5)} minTickGap={24} />
          <YAxis allowDecimals={false} tick={axis} tickLine={false} axisLine={false} width={40} />
          <Tooltip {...tooltip} cursor={{ stroke: 'var(--ring)', strokeOpacity: 0.4 }} />
          {series.map((s) => (
            <Area key={s.key} type="monotone" dataKey={s.key} name={s.label} stroke={s.color} fill={`url(#grad-${s.key})`} strokeWidth={2.2} activeDot={{ r: 4 }} />
          ))}
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

const STATUS_COLOR: Record<ApplicationStatus, string> = {
  APPLIED: 'var(--status-applied)',
  SHORTLISTED: 'var(--status-shortlisted)',
  INTERVIEW: 'var(--status-interview)',
  OFFER: 'var(--status-offer)',
  REJECTED: 'var(--status-rejected)',
};

export function ApplicationsByStatusChart({ data }: { data: Record<ApplicationStatus, number> }) {
  const rows = (Object.keys(STATUS_COLOR) as ApplicationStatus[]).map((s) => ({ status: LABELS.applicationStatus[s], key: s, count: data[s] }));
  return (
    <div className="h-64 w-full" role="img" aria-label="Applications by status">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 3" />
          <XAxis dataKey="status" tick={axis} tickLine={false} axisLine={false} />
          <YAxis allowDecimals={false} tick={axis} tickLine={false} axisLine={false} width={40} />
          <Tooltip {...tooltip} cursor={{ fill: 'var(--secondary)' }} />
          <Bar dataKey="count" name="Applications" radius={[8, 8, 2, 2]} maxBarSize={48}>
            {rows.map((r) => (
              <Cell key={r.key} fill={STATUS_COLOR[r.key]} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

const POSTING_COLOR: Record<InternshipStatus, string> = {
  PENDING: 'var(--status-pending)',
  APPROVED: 'var(--status-approved)',
  REJECTED: 'var(--status-rejected)',
};

/** Donut of postings by review status, with the total in the middle. */
export function PostingStatusDonut({ data }: { data: Record<InternshipStatus, number> }) {
  const rows = INTERNSHIP_STATUSES.map((s) => ({ name: LABELS.internshipStatus[s], key: s, value: data[s] }));
  const total = rows.reduce((a, r) => a + r.value, 0);
  return (
    <div className="flex items-center gap-6">
      <div className="relative size-40 shrink-0" role="img" aria-label={`Postings by status: ${rows.map((r) => `${r.name} ${r.value}`).join(', ')}`}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={total ? rows : [{ name: 'None', key: 'none', value: 1 }]} dataKey="value" innerRadius="68%" outerRadius="100%" paddingAngle={total ? 3 : 0} stroke="none">
              {(total ? rows : [{ key: 'none' }]).map((r) => (
                <Cell key={r.key} fill={r.key === 'none' ? 'var(--secondary)' : POSTING_COLOR[r.key as InternshipStatus]} />
              ))}
            </Pie>
            {total ? <Tooltip {...tooltip} /> : null}
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-2xl font-semibold tabular">{total}</span>
          <span className="text-[11px] text-muted-foreground">postings</span>
        </div>
      </div>
      <ul className="flex flex-col gap-2.5 text-sm">
        {rows.map((r) => (
          <li key={r.key} className="flex items-center gap-2.5">
            <span className="size-2.5 rounded-full" style={{ background: POSTING_COLOR[r.key] }} />
            <span className="text-muted-foreground">{r.name}</span>
            <span className="font-semibold tabular">{r.value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
