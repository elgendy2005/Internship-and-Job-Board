'use client';

import { LABELS, type ApplicationStatus } from '@ijb/shared';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

const axis = { fontSize: 11, fill: 'var(--muted-foreground)' };

export function TrendChart({ data }: { data: { date: string; registrations: number; applications: number }[] }) {
  return (
    <div className="h-64 w-full" role="img" aria-label="Registrations and applications per day over the last 30 days">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
          <defs>
            <linearGradient id="reg" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--chart-1)" stopOpacity={0.25} />
              <stop offset="100%" stopColor="var(--chart-1)" stopOpacity={0} />
            </linearGradient>
            <linearGradient id="app" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--chart-2)" stopOpacity={0.25} />
              <stop offset="100%" stopColor="var(--chart-2)" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis dataKey="date" tick={axis} tickLine={false} axisLine={false} tickFormatter={(d: string) => d.slice(5)} minTickGap={24} />
          <YAxis allowDecimals={false} tick={axis} tickLine={false} axisLine={false} width={40} />
          <Tooltip contentStyle={{ borderRadius: 8, border: '1px solid var(--border)', fontSize: 12 }} />
          <Area type="monotone" dataKey="registrations" name="Registrations" stroke="var(--chart-1)" fill="url(#reg)" strokeWidth={2} />
          <Area type="monotone" dataKey="applications" name="Applications" stroke="var(--chart-2)" fill="url(#app)" strokeWidth={2} />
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
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis dataKey="status" tick={axis} tickLine={false} axisLine={false} />
          <YAxis allowDecimals={false} tick={axis} tickLine={false} axisLine={false} width={40} />
          <Tooltip cursor={{ fill: 'var(--secondary)' }} contentStyle={{ borderRadius: 8, border: '1px solid var(--border)', fontSize: 12 }} />
          <Bar dataKey="count" name="Applications" radius={[4, 4, 0, 0]}>
            {rows.map((r) => (
              <Cell key={r.key} fill={STATUS_COLOR[r.key]} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
