import { useState, type FormEvent } from 'react';
import { useApp } from '@/app/AppContext';
import { Logo } from '@/app/Layout';

export default function Login() {
  const { sb } = useApp();
  const [mode, setMode] = useState<'signin' | 'signup' | 'magic'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [msg, setMsg] = useState<{ t: string; ok: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!sb) return;
    setBusy(true);
    setMsg(null);
    try {
      if (mode === 'magic') {
        const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: window.location.origin + import.meta.env.BASE_URL } });
        if (error) throw error;
        setMsg({ t: '登入連結已寄出，請到信箱點擊連結。', ok: true });
      } else if (mode === 'signup') {
        const { data, error } = await sb.auth.signUp({ email, password, options: { emailRedirectTo: window.location.origin + import.meta.env.BASE_URL } });
        if (error) throw error;
        if (!data.session) setMsg({ t: '註冊成功！請到信箱確認後登入。', ok: true });
      } else {
        const { error } = await sb.auth.signInWithPassword({ email, password });
        if (error) throw error;
      }
    } catch (err) {
      setMsg({ t: (err as Error).message, ok: false });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid min-h-screen place-items-center p-6">
      <div className="paper relative w-full max-w-sm p-8">
        <div className="washi" />
        <div className="mb-6 flex justify-center"><Logo /></div>
        <h1 className="text-center text-2xl font-extrabold">歡迎回到你的島嶼</h1>
        <p className="mb-6 text-center text-sm text-ink-500">每一次出發，都是一段新的探索。</p>
        <form onSubmit={submit} className="space-y-3">
          <input className="input" type="email" required placeholder="Email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          {mode !== 'magic' && <input className="input" type="password" required minLength={8} placeholder="密碼（至少 8 字元）" autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} value={password} onChange={(e) => setPassword(e.target.value)} />}
          <button className="btn-primary w-full" disabled={busy || !sb}>{busy ? '處理中…' : mode === 'signin' ? '登入' : mode === 'signup' ? '建立帳號' : '寄送登入連結'}</button>
        </form>
        {msg && <p className={`mt-3 text-center text-sm ${msg.ok ? 'text-leaf-600' : 'text-clay-500'}`}>{msg.t}</p>}
        <div className="mt-5 flex justify-center gap-3 text-xs font-semibold text-ink-400">
          {mode !== 'signin' && <button onClick={() => setMode('signin')} className="underline">密碼登入</button>}
          {mode !== 'signup' && <button onClick={() => setMode('signup')} className="underline">建立帳號</button>}
          {mode !== 'magic' && <button onClick={() => setMode('magic')} className="underline">Email 連結登入</button>}
        </div>
      </div>
    </div>
  );
}
