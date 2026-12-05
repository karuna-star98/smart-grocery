'use client';
import { FormEvent, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button, Input, errMsg } from '@/components/ui';
import { useSession } from '@/lib/session';

export default function Login() {
  const { login, register, user } = useSession(), router = useRouter();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [f, setF] = useState({ email: '', password: '', name: '' });
  const [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  useEffect(() => { if (user) router.replace('/'); }, [user, router]);

  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true); setErr('');
    try { mode === 'login' ? await login(f.email, f.password) : await register(f.email, f.password, f.name || undefined); router.replace('/'); }
    catch (x) { setErr(errMsg(x)); } finally { setBusy(false); }
  }
  return (
    <div className="min-h-screen grid md:grid-cols-2">
      <div className="hidden md:flex flex-col justify-end p-12 bg-leaf text-on-strong">
        <div className="font-display text-5xl font-bold leading-tight">Never buy a second<br />jar of cumin again.</div>
        <p className="mt-4 max-w-md opacity-90">One shared list, one honest view of your pantry. PantryPal tracks what you have, what's about to expire and what you're about to run out of.</p>
      </div>
      <div className="flex items-center justify-center p-6">
        <form onSubmit={submit} className="w-full max-w-sm space-y-4">
          <div><h1 className="text-2xl font-bold">{mode === 'login' ? 'Welcome back' : 'Create your household'}</h1>
            <p className="text-muted text-sm mt-1">{mode === 'login' ? 'Sign in to your shared kitchen.' : "You'll get a household and a shopping list right away."}</p></div>
          {mode === 'register' && <Input label="Your name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} autoComplete="name" />}
          <Input label="Email" type="email" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} autoComplete="email" />
          <Input label={mode === 'register' ? 'Password (min 8 characters)' : 'Password'} type="password" required minLength={mode === 'register' ? 8 : 1} value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} />
          {err && <p role="alert" className="text-beet text-sm">{err}</p>}
          <Button disabled={busy} className="w-full">{busy ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Create account'}</Button>
          <p className="text-sm text-center text-muted">
            {mode === 'login' ? 'New here?' : 'Already have an account?'}{' '}
            <button type="button" className="text-leaf font-medium" onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setErr(''); }}>{mode === 'login' ? 'Create an account' : 'Sign in'}</button>
          </p>
          {mode === 'login' && <button type="button" className="w-full text-xs text-muted underline" onClick={() => setF({ ...f, email: 'demo@grocery.app', password: 'demo1234' })}>Fill demo credentials</button>}
        </form>
      </div>
    </div>
  );
}
