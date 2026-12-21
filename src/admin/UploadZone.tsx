import { useRef, useState, type DragEvent } from 'react';
import { Loader2, Upload } from 'lucide-react';
import { AdminApiError, errorMessage, UPLOAD_ACCEPT, UPLOAD_MAX_MB, uploadFiles } from './api';
import type { AdminFile } from './types';

const IMAGE_ACCEPT = 'image/jpeg,image/png,image/webp,image/gif,.jpg,.jpeg,.png,.webp,.gif';
const MAX_FILES = 10;

type Props = {
  onUploaded: (files: AdminFile[]) => void;
  /** 이미지만 받기 (제작 사례 대표 이미지·로고) */
  imagesOnly?: boolean;
  multiple?: boolean;
};

/** 파일 선택 버튼 + 끌어다 놓기 업로드 */
export default function UploadZone({ onUploaded, imagesOnly = false, multiple = true }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [message, setMessage] = useState<{ type: 'error' | 'info'; text: string } | null>(null);

  const send = async (list: File[]) => {
    setMessage(null);
    if (list.length === 0) return;
    const files = multiple ? list : list.slice(0, 1);
    if (files.length > MAX_FILES) return setMessage({ type: 'error', text: `한 번에 최대 ${MAX_FILES}개까지 올릴 수 있습니다.` });
    const tooBig = files.filter((f) => f.size > UPLOAD_MAX_MB * 1024 * 1024);
    if (tooBig.length) return setMessage({ type: 'error', text: `${UPLOAD_MAX_MB}MB를 넘는 파일이 있습니다: ${tooBig.map((f) => f.name).join(', ')}` });

    setBusy(true);
    try {
      const result = await uploadFiles(files);
      const usable = imagesOnly ? result.files.filter((f) => f.kind === 'image') : result.files;
      const skipped = [...result.rejected.map((r) => r.name), ...result.files.filter((f) => !usable.includes(f)).map((f) => f.name)];
      if (skipped.length) setMessage({ type: 'error', text: `올리지 못한 파일 (${imagesOnly ? '이미지만 가능' : '이미지·PDF만 가능'}): ${skipped.join(', ')}` });
      if (usable.length) onUploaded(usable);
    } catch (err) {
      setMessage({ type: 'error', text: err instanceof AdminApiError ? errorMessage(err) : '업로드 중 오류가 발생했습니다.' });
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    if (!busy) void send(Array.from(e.dataTransfer.files));
  };

  return (
    <div>
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={`flex flex-col items-center justify-center gap-2 rounded border-2 border-dashed px-4 py-5 text-center text-sm transition ${
          dragging ? 'border-ochi-navy-500 bg-ochi-navy-50' : 'border-slate-300 bg-white'
        }`}
      >
        <button type="button" disabled={busy} onClick={() => inputRef.current?.click()} className="inline-flex items-center gap-1.5 rounded bg-ochi-navy-600 px-4 py-2 text-sm font-semibold text-white hover:bg-ochi-navy-800 disabled:opacity-60">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
          {busy ? '올리는 중…' : 'PC에서 파일 선택'}
        </button>
        <span className="text-xs text-slate-500">
          또는 여기로 끌어다 놓기 · {imagesOnly ? 'JPG·PNG·WEBP·GIF' : '이미지(JPG·PNG·WEBP·GIF)·PDF'} · 파일당 {UPLOAD_MAX_MB}MB{multiple ? `, 한 번에 ${MAX_FILES}개까지` : ''}
        </span>
        <input
          ref={inputRef}
          type="file"
          className="hidden"
          accept={imagesOnly ? IMAGE_ACCEPT : UPLOAD_ACCEPT}
          multiple={multiple}
          onChange={(e) => void send(Array.from(e.target.files ?? []))}
        />
      </div>
      {message && <p className={`mt-2 text-xs ${message.type === 'error' ? 'text-red-600' : 'text-slate-500'}`}>{message.text}</p>}
    </div>
  );
}
