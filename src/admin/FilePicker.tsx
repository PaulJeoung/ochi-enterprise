import { useState } from 'react';
import { Check, FileText, X } from 'lucide-react';
import Modal from '../components/ui/Modal';
import { resolveAssetUrl } from '../lib/api';
import { adminApi } from './api';
import type { AdminFile } from './types';
import { btn, ErrorBox, formatBytes, Loading, useLoad } from './ui';
import UploadZone from './UploadZone';

type Props = {
  open: boolean;
  onClose: () => void;
  /** 선택 완료 시 (선택 순서대로) */
  onSelect: (files: AdminFile[]) => void;
  kind?: 'image' | 'document';
  multiple?: boolean;
};

/** PC에서 올리거나, 이미 등록된 파일 중에서 고르기 */
export default function FilePicker({ open, onClose, onSelect, kind, multiple = false }: Props) {
  return (
    <Modal open={open} onClose={onClose} labelledBy="file-picker-title" className="max-w-3xl">
      {open && <PickerBody onClose={onClose} onSelect={onSelect} kind={kind} multiple={multiple} />}
    </Modal>
  );
}

function PickerBody({ onClose, onSelect, kind, multiple }: Omit<Props, 'open'>) {
  const { data, error, loading, reload } = useLoad(() => adminApi<{ files: AdminFile[] }>(`/files${kind ? `?kind=${kind}` : ''}`), [kind]);
  const [picked, setPicked] = useState<AdminFile[]>([]);

  /** 새로 올린 파일: 하나만 고르는 경우 바로 선택, 여러 개면 선택 목록에 추가 */
  const onUploaded = (files: AdminFile[]) => {
    if (!multiple) {
      onSelect(files.slice(0, 1));
      onClose();
      return;
    }
    setPicked((prev) => [...prev, ...files.filter((f) => !prev.some((p) => p.id === f.id))]);
    reload();
  };

  const toggle = (f: AdminFile) => {
    if (!multiple) {
      onSelect([f]);
      onClose();
      return;
    }
    setPicked((prev) => (prev.some((p) => p.id === f.id) ? prev.filter((p) => p.id !== f.id) : [...prev, f]));
  };

  return (
    <div className="flex max-h-[80vh] flex-col">
      <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3">
        <h2 id="file-picker-title" className="font-bold text-ochi-navy-800">
          {kind === 'image' ? '이미지 선택' : '파일 선택'}
        </h2>
        <button type="button" onClick={onClose} className="rounded p-1 text-slate-400 hover:bg-slate-100" aria-label="닫기">
          <X className="h-5 w-5" />
        </button>
      </div>
      <div className="flex-1 overflow-y-auto p-5">
        <div className="mb-4">
          <UploadZone onUploaded={onUploaded} imagesOnly={kind === 'image'} multiple={multiple} />
        </div>
        <ErrorBox error={error} />
        {loading && !data ? (
          <Loading />
        ) : data && data.files.length === 0 ? (
          <p className="py-10 text-center text-sm text-slate-400">등록된 파일이 없습니다. 위에서 PC의 파일을 올려 주세요.</p>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {data?.files.map((f) => {
              const order = picked.findIndex((p) => p.id === f.id);
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => toggle(f)}
                  className={`relative overflow-hidden rounded border text-left ${order >= 0 ? 'border-ochi-navy-600 ring-2 ring-ochi-navy-200' : 'border-slate-200 hover:border-ochi-navy-500'}`}
                >
                  <div className="flex aspect-[4/3] items-center justify-center bg-slate-50">
                    {f.kind === 'image' ? (
                      <img src={resolveAssetUrl(f.url)} alt="" loading="lazy" className="h-full w-full object-contain" />
                    ) : (
                      <FileText className="h-10 w-10 text-ochi-navy-500" />
                    )}
                  </div>
                  <div className="truncate px-2 py-1.5 text-xs text-slate-700">{f.name}</div>
                  <div className="px-2 pb-1.5 text-[11px] text-slate-400">{formatBytes(f.size)}</div>
                  {order >= 0 && (
                    <span className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-ochi-navy-600 text-xs font-bold text-white">
                      {order + 1}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>
      {multiple && (
        <div className="flex justify-end gap-2 border-t border-slate-200 px-5 py-3">
          <button type="button" onClick={onClose} className={btn.secondary}>
            취소
          </button>
          <button
            type="button"
            disabled={picked.length === 0}
            onClick={() => {
              onSelect(picked);
              onClose();
            }}
            className={btn.primary}
          >
            <Check className="h-4 w-4" /> {picked.length}개 추가
          </button>
        </div>
      )}
    </div>
  );
}
