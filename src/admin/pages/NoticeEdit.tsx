import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowDown, ArrowLeft, ArrowUp, ExternalLink, FileText, Loader2, Paperclip, Trash2, X } from 'lucide-react';
import { NOTICE_CATEGORIES } from '../../lib/notices';
import { NOTICE_CATEGORY_LABEL } from '../../data/noticeCategories';
import { resolveAssetUrl } from '../../lib/api';
import { todayKST } from '../../lib/date';
import type { NoticeCategory } from '../../types/notice';
import { adminApi } from '../api';
import FilePicker from '../FilePicker';
import type { AdminFile, AdminNotice } from '../types';
import { btn, Card, ErrorBox, formatBytes, inputClass, Loading, PageTitle } from '../ui';

type Attachment = AdminNotice['attachments'][number];

type Form = {
  category: NoticeCategory;
  title: string;
  author: string;
  date: string;
  content: string;
  visible: boolean;
  pinned: boolean;
  linkEnabled: boolean;
  linkUrl: string;
  linkLabel: string;
  popupEnabled: boolean;
  popupStart: string;
  popupEnd: string;
  popupPriority: number;
  allowHideToday: boolean;
  allowHideForever: boolean;
  attachments: Attachment[];
};

function emptyForm(): Form {
  const today = todayKST();
  return {
    category: 'NOTICE',
    title: '',
    author: '오치상사',
    date: today,
    content: '',
    visible: true,
    pinned: false,
    linkEnabled: false,
    linkUrl: '',
    linkLabel: '바로가기',
    popupEnabled: false,
    popupStart: today,
    popupEnd: today,
    popupPriority: 10,
    allowHideToday: true,
    allowHideForever: true,
    attachments: [],
  };
}

function toForm(n: AdminNotice): Form {
  const base = emptyForm();
  return {
    ...base,
    category: n.category,
    title: n.title,
    author: n.author,
    date: n.date,
    content: n.content,
    visible: n.visible,
    pinned: n.pinned,
    linkEnabled: Boolean(n.link),
    linkUrl: n.link?.url ?? '',
    linkLabel: n.link?.label ?? base.linkLabel,
    popupEnabled: n.popup?.enabled ?? false,
    popupStart: n.popup?.start ?? base.popupStart,
    popupEnd: n.popup?.end ?? base.popupEnd,
    popupPriority: n.popup?.priority ?? base.popupPriority,
    allowHideToday: n.popup?.allowHideToday ?? true,
    allowHideForever: n.popup?.allowHideForever ?? true,
    attachments: n.attachments,
  };
}

function toBody(f: Form) {
  return {
    category: f.category,
    title: f.title.trim(),
    author: f.author.trim() || '오치상사',
    date: f.date,
    content: f.content,
    visible: f.visible,
    pinned: f.pinned,
    link: f.linkEnabled && f.linkUrl.trim() ? { url: f.linkUrl.trim(), label: f.linkLabel.trim() || '바로가기' } : null,
    // 팝업을 끈 경우에도 기간 값은 보관 (다시 켤 때 재사용)
    popup: {
      enabled: f.popupEnabled,
      start: f.popupStart,
      end: f.popupEnd,
      priority: f.popupPriority,
      allowHideToday: f.allowHideToday,
      allowHideForever: f.allowHideForever,
    },
    attachmentIds: f.attachments.map((a) => a.id),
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

function Check({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label className="inline-flex items-center gap-2 text-sm text-slate-700">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="h-4 w-4 accent-ochi-navy-600" />
      {label}
    </label>
  );
}

export default function NoticeEdit() {
  const { id } = useParams();
  const isNew = !id;
  const navigate = useNavigate();
  const [form, setForm] = useState<Form | null>(isNew ? emptyForm() : null);
  const [error, setError] = useState<unknown>(null);
  const [saving, setSaving] = useState(false);
  const [picker, setPicker] = useState(false);

  useEffect(() => {
    if (!id) return;
    adminApi<AdminNotice>(`/notices/${encodeURIComponent(id)}`)
      .then((n) => setForm(toForm(n)))
      .catch(setError);
  }, [id]);

  if (!form) return error ? <ErrorBox error={error} /> : <Loading />;

  const set = <K extends keyof Form>(key: K, value: Form[K]) => setForm((f) => (f ? { ...f, [key]: value } : f));

  const moveAttachment = (index: number, dir: -1 | 1) => {
    const list = [...form.attachments];
    const target = index + dir;
    if (target < 0 || target >= list.length) return;
    [list[index], list[target]] = [list[target], list[index]];
    set('attachments', list);
  };

  const addFiles = (files: AdminFile[]) => {
    const existing = new Set(form.attachments.map((a) => a.id));
    set('attachments', [...form.attachments, ...files.filter((f) => !existing.has(f.id))]);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const body = toBody(form);
      if (id) await adminApi(`/notices/${encodeURIComponent(id)}`, { method: 'PUT', body });
      else await adminApi('/notices', { method: 'POST', body });
      navigate('/admin/notices', { replace: isNew });
    } catch (err) {
      setError(err);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!id || !window.confirm(`"${form.title}" 공지를 삭제할까요?\n홈페이지와 팝업에서 바로 사라집니다.`)) return;
    try {
      await adminApi(`/notices/${encodeURIComponent(id)}`, { method: 'DELETE' });
      navigate('/admin/notices');
    } catch (err) {
      setError(err);
    }
  };

  return (
    <form onSubmit={submit}>
      <PageTitle
        title={isNew ? '새 공지' : '공지 수정'}
        desc={isNew ? '번호(YYYY-NNN)는 저장할 때 자동으로 붙습니다.' : `공지 번호 ${id}`}
        actions={
          <>
            {!isNew && form.visible && (
              <a href={`/notice/${id}`} target="_blank" rel="noopener noreferrer" className={btn.secondary}>
                <ExternalLink className="h-4 w-4" /> 홈페이지에서 보기
              </a>
            )}
            <Link to="/admin/notices" className={btn.secondary}>
              <ArrowLeft className="h-4 w-4" /> 목록
            </Link>
          </>
        }
      />
      <ErrorBox error={error} />

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="space-y-4 lg:col-span-2">
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="분류">
              <select className={inputClass} value={form.category} onChange={(e) => set('category', e.target.value as NoticeCategory)}>
                {NOTICE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {NOTICE_CATEGORY_LABEL[c].ko}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="등록일">
              <input type="date" className={inputClass} value={form.date} onChange={(e) => set('date', e.target.value)} required />
            </Field>
            <Field label="작성자">
              <input className={inputClass} value={form.author} onChange={(e) => set('author', e.target.value)} maxLength={50} />
            </Field>
          </div>
          <Field label="제목">
            <input className={inputClass} value={form.title} onChange={(e) => set('title', e.target.value)} maxLength={200} required />
          </Field>
          <Field label="내용" hint="줄바꿈은 그대로 표시됩니다.">
            <textarea className={`${inputClass} min-h-[280px] resize-y leading-relaxed`} value={form.content} onChange={(e) => set('content', e.target.value)} />
          </Field>

          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-700">첨부 (이미지는 본문 아래 갤러리, PDF는 첨부파일 목록으로 표시)</span>
              <button type="button" onClick={() => setPicker(true)} className={btn.secondary}>
                <Paperclip className="h-4 w-4" /> 파일 추가
              </button>
            </div>
            {form.attachments.length === 0 ? (
              <p className="rounded border border-dashed border-slate-300 py-6 text-center text-xs text-slate-400">첨부 없음</p>
            ) : (
              <ul className="divide-y divide-slate-100 rounded border border-slate-200">
                {form.attachments.map((a, i) => (
                  <li key={a.id} className="flex items-center gap-3 px-3 py-2 text-sm">
                    {a.kind === 'image' ? (
                      <img src={resolveAssetUrl(a.url)} alt="" className="h-10 w-14 rounded object-cover" />
                    ) : (
                      <FileText className="h-5 w-14 text-ochi-navy-500" />
                    )}
                    <span className="min-w-0 flex-1 truncate">{a.name}</span>
                    <span className="text-xs text-slate-400">{formatBytes(a.size)}</span>
                    <button type="button" onClick={() => moveAttachment(i, -1)} className="rounded p-1 text-slate-400 hover:bg-slate-100" aria-label="위로">
                      <ArrowUp className="h-4 w-4" />
                    </button>
                    <button type="button" onClick={() => moveAttachment(i, 1)} className="rounded p-1 text-slate-400 hover:bg-slate-100" aria-label="아래로">
                      <ArrowDown className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => set('attachments', form.attachments.filter((x) => x.id !== a.id))}
                      className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                      aria-label="첨부 빼기"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Card>

        <div className="space-y-4">
          <Card className="space-y-3">
            <h2 className="text-sm font-bold text-ochi-navy-800">게시</h2>
            <Check checked={form.visible} onChange={(v) => set('visible', v)} label="홈페이지에 노출" />
            <Check checked={form.pinned} onChange={(v) => set('pinned', v)} label="목록 맨 위에 고정" />
          </Card>

          <Card className="space-y-3">
            <h2 className="text-sm font-bold text-ochi-navy-800">바로가기 버튼</h2>
            <Check checked={form.linkEnabled} onChange={(v) => set('linkEnabled', v)} label="본문 아래 버튼 표시" />
            {form.linkEnabled && (
              <>
                <Field label="주소" hint="내부 페이지는 /contact?division=IT 처럼, 외부는 https:// 로 시작">
                  <input className={inputClass} value={form.linkUrl} onChange={(e) => set('linkUrl', e.target.value)} placeholder="/portfolio/gamdori-world" />
                </Field>
                <Field label="버튼 문구">
                  <input className={inputClass} value={form.linkLabel} onChange={(e) => set('linkLabel', e.target.value)} maxLength={50} />
                </Field>
              </>
            )}
          </Card>

          <Card className="space-y-3">
            <h2 className="text-sm font-bold text-ochi-navy-800">팝업</h2>
            <Check checked={form.popupEnabled} onChange={(v) => set('popupEnabled', v)} label="홈페이지 접속 시 팝업으로 띄우기" />
            {form.popupEnabled && (
              <>
                <div className="grid grid-cols-2 gap-2">
                  <Field label="시작일">
                    <input type="date" className={inputClass} value={form.popupStart} onChange={(e) => set('popupStart', e.target.value)} />
                  </Field>
                  <Field label="종료일">
                    <input type="date" className={inputClass} value={form.popupEnd} onChange={(e) => set('popupEnd', e.target.value)} />
                  </Field>
                </div>
                <Field label="우선순위" hint="숫자가 작을수록 먼저 표시">
                  <input type="number" min={0} max={999} className={inputClass} value={form.popupPriority} onChange={(e) => set('popupPriority', Number(e.target.value) || 0)} />
                </Field>
                <Check checked={form.allowHideToday} onChange={(v) => set('allowHideToday', v)} label="'오늘 하루 보지 않기' 허용" />
                <Check checked={form.allowHideForever} onChange={(v) => set('allowHideForever', v)} label="'다시 보지 않기' 허용" />
              </>
            )}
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

      <FilePicker open={picker} onClose={() => setPicker(false)} onSelect={addFiles} multiple />
    </form>
  );
}
