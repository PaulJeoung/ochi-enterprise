import { useState, type FormEvent } from 'react';
import { Loader2, Lock } from 'lucide-react';
import { adminApi } from '../api';
import { btn, ErrorBox, inputClass } from '../ui';

export default function Login({ onLogin }: { onLogin: (username: string) => void }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<unknown>(null);
  const [submitting, setSubmitting] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const me = await adminApi<{ username: string }>('/login', { method: 'POST', body: { username: username.trim(), password } });
      setPassword('');
      onLogin(me.username);
    } catch (err) {
      setError(err);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-ochi-navy-50 px-4">
      <form onSubmit={submit} className="w-full max-w-sm rounded-lg border border-slate-200 bg-white p-8 shadow-sm">
        <div className="mb-6 flex items-center gap-2">
          <Lock className="h-5 w-5 text-ochi-navy-600" />
          <h1 className="text-lg font-bold text-ochi-navy-800">오치상사 관리자</h1>
        </div>
        <ErrorBox error={error} />
        <label className="mb-1 block text-xs font-semibold text-slate-700" htmlFor="admin-username">
          아이디
        </label>
        <input id="admin-username" className={`${inputClass} mb-4`} value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" required />
        <label className="mb-1 block text-xs font-semibold text-slate-700" htmlFor="admin-password">
          비밀번호
        </label>
        <input
          id="admin-password"
          type="password"
          className={`${inputClass} mb-6`}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete="current-password"
          required
        />
        <button type="submit" disabled={submitting} className={`${btn.primary} w-full py-2.5`}>
          {submitting && <Loader2 className="h-4 w-4 animate-spin" />} 로그인
        </button>
      </form>
    </div>
  );
}
