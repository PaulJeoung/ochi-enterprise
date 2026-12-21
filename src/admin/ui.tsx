import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { AlertCircle, Loader2 } from 'lucide-react';
import { twMerge } from 'tailwind-merge';
import type { DivisionKey } from '../data/business';
import { errorMessage } from './api';
import type { InquiryStatus } from './types';

export const DIVISION_LABEL: Record<DivisionKey, string> = {
  MATERIAL: '원자재',
  SOURCING: '소싱',
  IT: 'IT',
};

export const STATUS_META: Record<InquiryStatus, { label: string; className: string }> = {
  NEW: { label: '신규', className: 'bg-ochi-amber-100 text-ochi-amber-900' },
  CHECKED: { label: '확인', className: 'bg-ochi-navy-100 text-ochi-navy-800' },
  ANSWERED: { label: '답변 완료', className: 'bg-emerald-100 text-emerald-800' },
  HOLD: { label: '보류', className: 'bg-slate-200 text-slate-700' },
};
export const STATUSES = Object.keys(STATUS_META) as InquiryStatus[];

export const btn = {
  primary: 'inline-flex items-center justify-center gap-1.5 rounded bg-ochi-navy-600 px-4 py-2 text-sm font-semibold text-white hover:bg-ochi-navy-800 disabled:opacity-60',
  secondary: 'inline-flex items-center justify-center gap-1.5 rounded border border-slate-300 bg-white px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-60',
  danger: 'inline-flex items-center justify-center gap-1.5 rounded border border-red-200 bg-white px-4 py-2 text-sm text-red-600 hover:bg-red-50 disabled:opacity-60',
};
export const inputClass =
  'w-full rounded border border-slate-300 px-3 py-2 text-sm text-slate-800 focus:border-ochi-navy-500 focus:outline-none focus:ring-2 focus:ring-ochi-navy-100';

export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  return `${(bytes / 1024 / 1024 / 1024).toFixed(2)} GB`;
}

export function StatusBadge({ status }: { status: InquiryStatus }) {
  const meta = STATUS_META[status];
  return <span className={`inline-block rounded px-2 py-0.5 text-xs font-semibold ${meta.className}`}>{meta.label}</span>;
}

export function PageTitle({ title, desc, actions }: { title: string; desc?: string; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-xl font-bold text-ochi-navy-800">{title}</h1>
        {desc && <p className="mt-1 text-sm text-slate-500">{desc}</p>}
      </div>
      {actions && <div className="flex gap-2">{actions}</div>}
    </div>
  );
}

export function ErrorBox({ error }: { error: unknown }) {
  if (!error) return null;
  return (
    <div role="alert" className="mb-4 flex items-start gap-2 rounded bg-red-50 p-3 text-sm text-red-700">
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
      {errorMessage(error)}
    </div>
  );
}

export function Loading() {
  return (
    <div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-400">
      <Loader2 className="h-4 w-4 animate-spin" /> 불러오는 중…
    </div>
  );
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={twMerge('rounded-lg border border-slate-200 bg-white p-5', className)}>{children}</div>;
}

/** 데이터 불러오기 + 다시 불러오기 */
export function useLoad<T>(load: () => Promise<T>, deps: unknown[]) {
  const [state, setState] = useState<{ data: T | null; error: unknown; loading: boolean }>({ data: null, error: null, loading: true });
  const run = useCallback(load, deps);

  const reload = useCallback(() => {
    let alive = true;
    setState((s) => ({ ...s, loading: true, error: null }));
    run()
      .then((data) => alive && setState({ data, error: null, loading: false }))
      .catch((error) => alive && setState((s) => ({ ...s, error, loading: false })));
    return () => {
      alive = false;
    };
  }, [run]);

  useEffect(() => reload(), [reload]);
  return { ...state, reload };
}
