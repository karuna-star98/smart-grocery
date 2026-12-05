'use client';
import { FormEvent, useEffect, useState } from 'react';
import { Badge, Button, Card, Input, PageHeader, errMsg, toast } from '@/components/ui';
import { api } from '@/lib/api';
import { useResource, useSession } from '@/lib/session';

export default function Household() {
  const { user, household, householdId, refresh, switchHousehold } = useSession();
  const { data, reload } = useResource<any>(householdId ? `/households/${householdId}` : null, []);
  const [email, setEmail] = useState(''), [name, setName] = useState('');
  const [install, setInstall] = useState<any>(null);
  const [perm, setPerm] = useState<string>('default');
  useEffect(() => { const h = (e: any) => { e.preventDefault(); setInstall(e); }; window.addEventListener('beforeinstallprompt', h); if ('Notification' in window) setPerm(Notification.permission); return () => window.removeEventListener('beforeinstallprompt', h); }, []);

  const owner = household?.role === 'OWNER';
  async function invite(e: FormEvent) {
    e.preventDefault();
    try { const r = await api.post(`/households/${householdId}/invite`, { email }); toast(r.status === 'added' ? `${email} joined your household` : `Invite saved. ${email} joins when they register.`); setEmail(''); reload(); } catch (x) { toast(errMsg(x), 'bad'); }
  }
  async function create(e: FormEvent) {
    e.preventDefault();
    try { const h = await api.post('/households', { name }); await refresh(); switchHousehold(h.id); setName(''); toast('Household created'); } catch (x) { toast(errMsg(x), 'bad'); }
  }
  const remove = async (path: string, msg: string) => { try { await api.del(path); toast(msg); reload(); } catch (x) { toast(errMsg(x), 'bad'); } };

  return (
    <>
      <PageHeader title="Household" sub={household?.name} />
      <div className="grid md:grid-cols-2 gap-4">
        <Card className="p-4">
          <h2 className="font-bold mb-3">Members</h2>
          <ul className="divide-y divide-line">
            {data?.members.map((m: any) => (
              <li key={m.id} className="py-2 flex items-center gap-2"><div className="flex-1 min-w-0"><div className="font-medium truncate">{m.user.name || m.user.email}</div><div className="text-sm text-muted truncate">{m.user.email}</div></div>
                <Badge className={m.role === 'OWNER' ? 'bg-leaf-soft text-leaf' : 'bg-line text-muted'}>{m.role === 'OWNER' ? 'Owner' : 'Member'}</Badge>
                {owner && m.role !== 'OWNER' && <button className="text-beet text-sm" onClick={() => remove(`/households/${householdId}/members/${m.user.id}`, 'Member removed')}>Remove</button>}</li>))}
            {data?.invites.map((i: any) => (
              <li key={i.id} className="py-2 flex items-center gap-2"><div className="flex-1 truncate text-muted">{i.email}</div><Badge className="bg-mango-soft text-on-mango">Pending</Badge>
                {owner && <button className="text-beet text-sm" onClick={() => remove(`/households/${householdId}/invites/${i.id}`, 'Invite revoked')}>Revoke</button>}</li>))}
          </ul>
          {owner ? <form onSubmit={invite} className="flex gap-2 mt-4 items-end"><div className="flex-1"><Input label="Invite by email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></div><Button>Invite</Button></form>
            : <p className="text-sm text-muted mt-4">Only the owner can invite or remove members.</p>}
        </Card>

        <div className="space-y-4">
          <Card className="p-4">
            <h2 className="font-bold mb-2">Your households</h2>
            <ul className="space-y-1">{user?.households.map((h) => (
              <li key={h.id}><button onClick={() => switchHousehold(h.id)} className={`w-full text-left rounded-lg px-3 py-2 ${h.id === householdId ? 'bg-leaf-soft text-leaf font-medium' : 'hover:bg-line/40'}`}>{h.name}</button></li>))}</ul>
            <form onSubmit={create} className="flex gap-2 mt-3 items-end"><div className="flex-1"><Input label="New household" required value={name} onChange={(e) => setName(e.target.value)} /></div><Button variant="soft">Create</Button></form>
          </Card>
          <Card className="p-4 space-y-3">
            <h2 className="font-bold">This device</h2>
            {install ? <Button onClick={async () => { install.prompt(); setInstall(null); }}>Install PantryPal app</Button> : <p className="text-sm text-muted">Install from your browser menu (Add to Home Screen) for the full app experience and offline use.</p>}
            {'Notification' in globalThis && perm !== 'granted' && <Button variant="ghost" onClick={async () => setPerm(await Notification.requestPermission())}>Enable browser alerts</Button>}
            {perm === 'granted' && <Badge className="bg-leaf-soft text-leaf">Browser alerts on</Badge>}
          </Card>
        </div>
      </div>
    </>
  );
}
