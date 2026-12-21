import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ExternalLink, ImageIcon, Loader2, Plus, Trash2, X } from 'lucide-react';
import { CATEGORY_META, LINK_META } from '../../features/portfolio/portfolioMeta';
import { resolveAssetUrl } from '../../lib/api';
import { PORTFOLIO_CATEGORIES } from '../../lib/portfolio';
import type { PortfolioCategory, PortfolioLink, PortfolioLinkType } from '../../types/portfolio';
import { adminApi } from '../api';
import FilePicker from '../FilePicker';
import type { AdminFile, AdminPortfolioItem } from '../types';
import { btn, Card, ErrorBox, inputClass, Loading, PageTitle } from '../ui';

const LINK_TYPES = Object.keys(LINK_META) as PortfolioLinkType[];

type Picked = { id: string; url: string } | null;

type Form = {
  id: string;
  category: PortfolioCategory;
  title: string;
  subtitle: string;
  period: string;
  summary: string;
  /** 한 줄에 하나 */
  features: string;
  /** 쉼표로 구분 */
  tags: string;
  links: PortfolioLink[];
  image: Picked;
  logo: Picked;
  visible: boolean;
  sortOrder: number;
};

const EMPTY: Form = {
  id: '',
  category: 'APP',
  title: '',
  subtitle: '',
  period: '',
  summary: '',
  features: '',
  tags: '',
  links: [],
  image: null,
  logo: null,
  visible: true,
  sortOrder: 100,
};

function toForm(item: AdminPortfolioItem): Form {
  return {
    id: item.id,
    category: item.category,
    title: item.title,
    subtitle: item.subtitle,
    period: item.period,
    summary: item.summary,
    features: item.features.join('\n'),
    tags: item.tags.join(', '),
    links: item.links,
    image: item.imageFileId && item.imageUrl ? { id: item.imageFileId, url: item.imageUrl } : null,
    logo: item.logoFileId && item.logoUrl ? { id: item.logoFileId, url: item.logoUrl } : null,
    visible: item.visible,
    sortOrder: item.sortOrder,
  };
}

function toBody(f: Form) {
  return {
    category: f.category,
    title: f.title.trim(),
    subtitle: f.subtitle.trim(),
    period: f.period.trim(),
    summary: f.summary.trim(),
    features: f.features.split('\n').map((s) => s.trim()).filter(Boolean),
    tags: f.tags.split(',').map((s) => s.trim()).filter(Boolean),
    links: f.links.filter((l) => l.url.trim()).map((l) => ({ type: l.type, url: l.url.trim(), ...(l.label?.trim() ? { label: l.label.trim() } : {}) })),
    imageFileId: f.image?.id ?? null,
    logoFileId: f.logo?.id ?? null,
    visible: f.visible,
    sortOrder: f.sortOrder,
  };
}

function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <div>
      <div className="mb-1 text-xs font-semibold text-slate-700">{label}</div>
      {children}
      {hint && <p className="mt-1 text-xs text-slate-400">{hint}</p>}
    </div>
  );
}

function ImageSlot({ label, value, onPick, onClear, dark }: { label: string; value: Picked; onPick: () => void; onClear: () => void; dark?: boolean }) {
  return (
    <Field label={label}>
      <div className={`flex aspect-video items-center justify-center overflow-hidden rounded border border-slate-200 ${dark ? 'bg-ochi-navy-800' : 'bg-slate-50'}`}>
        {value ? <img src={resolveAssetUrl(value.url)} alt="" className="h-full w-full object-contain" /> : <ImageIcon className="h-8 w-8 text-slate-300" />}
      </div>
      <div className="mt-2 flex gap-2">
        <button type="button" onClick={onPick} className={`${btn.secondary} flex-1 py-1.5`}>
          선택
        </button>
        {value && (
          <button type="button" onClick={onClear} className={`${btn.secondary} py-1.5`}>
            빼기
          </button>
        )}
      </div>
    </Field>
  );
}

export default function PortfolioEdit() {
  const { id } = useParams();
  const isNew = !id;
  const navigate = useNavigate();
  const [form, setForm] = useState<Form | null>(isNew ? EMPTY : null);
  const [error, setError] = useState<unknown>(null);
  const [saving, setSaving] = useState(false);
  const [picking, setPicking] = useState<'image' | 'logo' | null>(null);

  useEffect(() => {
    if (!id) return;
    adminApi<AdminPortfolioItem>(`/portfolio/${encodeURIComponent(id)}`)
      .then((item) => setForm(toForm(item)))
      .catch(setError);
  }, [id]);

  if (!form) return error ? <ErrorBox error={error} /> : <Loading />;

  const set = <K extends keyof Form>(key: K, value: Form[K]) => setForm((f) => (f ? { ...f, [key]: value } : f));
  const setLink = (i: number, patch: Partial<PortfolioLink>) => set('links', form.links.map((l, j) => (j === i ? { ...l, ...patch } : l)));

  const onPicked = (files: AdminFile[]) => {
    const file = files[0];
    if (!file || !picking) return;
    set(picking, { id: file.id, url: file.url });
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      if (id) await adminApi(`/portfolio/${encodeURIComponent(id)}`, { method: 'PUT', body: toBody(form) });
      else await adminApi('/portfolio', { method: 'POST', body: { id: form.id.trim(), ...toBody(form) } });
      navigate('/admin/portfolio', { replace: isNew });
    } catch (err) {
      setError(err);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!id || !window.confirm(`"${form.title}" 제작 사례를 삭제할까요?\n홈페이지에서 바로 사라집니다.`)) return;
    try {
      await adminApi(`/portfolio/${encodeURIComponent(id)}`, { method: 'DELETE' });
      navigate('/admin/portfolio');
    } catch (err) {
      setError(err);
    }
  };

  return (
    <form onSubmit={submit}>
      <PageTitle
        title={isNew ? '새 제작 사례' : '제작 사례 수정'}
        desc={isNew ? undefined : `id: ${id} (상세 주소 /portfolio/${id})`}
        actions={
          <>
            {!isNew && form.visible && (
              <a href={`/portfolio/${id}`} target="_blank" rel="noopener noreferrer" className={btn.secondary}>
                <ExternalLink className="h-4 w-4" /> 홈페이지에서 보기
              </a>
            )}
            <Link to="/admin/portfolio" className={btn.secondary}>
              <ArrowLeft className="h-4 w-4" /> 목록
            </Link>
          </>
        }
      />
      <ErrorBox error={error} />

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="space-y-4 lg:col-span-2">
          {isNew && (
            <Field label="id (주소에 쓰임, 저장 후 변경 불가)" hint="영문 소문자·숫자·하이픈. 예: family-album">
              <input className={inputClass} value={form.id} onChange={(e) => set('id', e.target.value.toLowerCase())} pattern="[a-z0-9][a-z0-9\-]{1,62}" required />
            </Field>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="분류">
              <select className={inputClass} value={form.category} onChange={(e) => set('category', e.target.value as PortfolioCategory)}>
                {PORTFOLIO_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {CATEGORY_META[c].label.ko}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="기간·출시 시기" hint="예: 2026.05 ~ 2026.12, 2026.11 출시">
              <input className={inputClass} value={form.period} onChange={(e) => set('period', e.target.value)} maxLength={50} />
            </Field>
          </div>
          <Field label="제목">
            <input className={inputClass} value={form.title} onChange={(e) => set('title', e.target.value)} maxLength={200} required />
          </Field>
          <Field label="부제목 (카드에 표시)">
            <input className={inputClass} value={form.subtitle} onChange={(e) => set('subtitle', e.target.value)} maxLength={200} />
          </Field>
          <Field label="소개">
            <textarea className={`${inputClass} min-h-[120px] resize-y`} value={form.summary} onChange={(e) => set('summary', e.target.value)} />
          </Field>
          <Field label="주요 기능" hint="한 줄에 하나씩">
            <textarea className={`${inputClass} min-h-[120px] resize-y`} value={form.features} onChange={(e) => set('features', e.target.value)} />
          </Field>
          <Field label="태그" hint="쉼표로 구분. 예: React, TypeScript">
            <input className={inputClass} value={form.tags} onChange={(e) => set('tags', e.target.value)} />
          </Field>

          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-700">링크 버튼 (첫 번째가 강조 버튼)</span>
              <button type="button" onClick={() => set('links', [...form.links, { type: 'web', url: '' }])} className={`${btn.secondary} py-1.5`}>
                <Plus className="h-4 w-4" /> 링크 추가
              </button>
            </div>
            {form.links.length === 0 ? (
              <p className="rounded border border-dashed border-slate-300 py-4 text-center text-xs text-slate-400">링크 없음</p>
            ) : (
              <ul className="space-y-2">
                {form.links.map((l, i) => (
                  <li key={i} className="flex flex-wrap gap-2">
                    <select className={`${inputClass} w-40`} value={l.type} onChange={(e) => setLink(i, { type: e.target.value as PortfolioLinkType })}>
                      {LINK_TYPES.map((t) => (
                        <option key={t} value={t}>
                          {LINK_META[t].label.ko}
                        </option>
                      ))}
                    </select>
                    <input className={`${inputClass} min-w-0 flex-[2]`} value={l.url} onChange={(e) => setLink(i, { url: e.target.value })} placeholder="https://" />
                    <input className={`${inputClass} min-w-0 flex-1`} value={l.label ?? ''} onChange={(e) => setLink(i, { label: e.target.value })} placeholder="버튼 문구 (비우면 기본)" />
                    <button type="button" onClick={() => set('links', form.links.filter((_, j) => j !== i))} className="rounded p-2 text-slate-400 hover:bg-red-50 hover:text-red-600" aria-label="링크 삭제">
                      <X className="h-4 w-4" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Card>

        <div className="space-y-4">
          <Card className="space-y-4">
            <ImageSlot label="대표 이미지 (16:9 권장)" value={form.image} onPick={() => setPicking('image')} onClear={() => set('image', null)} />
            <ImageSlot label="로고 (표지 위 흰 배지)" value={form.logo} onPick={() => setPicking('logo')} onClear={() => set('logo', null)} dark />
          </Card>

          <Card className="space-y-3">
            <label className="inline-flex items-center gap-2 text-sm text-slate-700">
              <input type="checkbox" checked={form.visible} onChange={(e) => set('visible', e.target.checked)} className="h-4 w-4 accent-ochi-navy-600" />
              홈페이지에 노출
            </label>
            <Field label="정렬 순서" hint="작을수록 앞 (기존 항목은 10, 20, 30…)">
              <input type="number" min={0} className={inputClass} value={form.sortOrder} onChange={(e) => set('sortOrder', Number(e.target.value) || 0)} />
            </Field>
          </Card>

          <div className="flex gap-2">
            <button type="submit" disabled={saving} className={`${btn.primary} flex-1`}>
              {saving && <Loader2 className="h-4 w-4 animate-spin" />} 저장
            </button>
            {!isNew && (
              <button type="button" onClick={() => void remove()} className={btn.danger}>
                <Trash2 className="h-4 w-4" /> 삭제
              </button>
            )}
          </div>
        </div>
      </div>

      <FilePicker open={picking !== null} onClose={() => setPicking(null)} onSelect={onPicked} kind="image" />
    </form>
  );
}
