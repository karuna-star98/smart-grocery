'use client';
import Link from 'next/link';
import { useState } from 'react';
import { Badge, Button, Card, Empty, PageHeader, Skeleton, errMsg, toast } from '@/components/ui';
import { api } from '@/lib/api';
import { expiryTone, inr, qtyText } from '@/lib/format';
import { useResource, useSession } from '@/lib/session';

export default function Dashboard() {
  const { user, household } = useSession();
  const { data, loading, reload } = useResource<any>('/insights/overview', ['inventory', 'list', 'notification']);
  const list = useResource<any>('/list/current', ['list']);
  const [busy, setBusy] = useState(false);

  async function addAll() {
    setBusy(true);
    try { const r = await api.post(`/list/${list.data.id}/suggest/apply`, {}); toast(`Added ${r.added} item(s) to your list`); reload(); list.reload(); }
    catch (e) { toast(errMsg(e), 'bad'); } finally { setBusy(false); }
  }
  const hour = new Date().getHours();
  const k = data?.kpis;
  return (
    <>
      <PageHeader title={`Good ${hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening'}, ${user?.name?.split(' ')[0] || 'there'}`} sub={household?.name} />
      {loading || !data ? <Skeleton rows={4} /> : (
        <div className="space-y-6">
          {/* the "use-soon shelf": shelf-edge labels counting down to expiry */}
          <section aria-labelledby="soon">
            <div className="flex items-center justify-between mb-2"><h2 id="soon" className="font-bold text-lg">Use soon</h2><Link href="/pantry" className="text-sm text-leaf font-medium">Open pantry →</Link></div>
            {data.useSoon.length === 0 ? <Card><Empty title="Nothing is about to expire" hint="Your shelves are in good shape." /></Card> : (
              <div className="flex gap-3 overflow-x-auto pb-2 -mx-4 px-4 snap-x">
                {data.useSoon.map((l: any) => {
                  const t = expiryTone(l.days);
                  return (
                    <div key={l.lotId} className="snap-start shrink-0 w-40 bg-surface border border-line rounded-shelf overflow-hidden">
                      <div className={`px-3 py-2 text-center font-display font-bold text-xl ${t.cls}`}>{l.days < 0 ? `${-l.days}d over` : l.days === 0 ? 'Today' : `${l.days}d`}</div>
                      <div className="p-3"><div className="font-medium truncate">{l.name}</div><div className="text-sm text-muted">{qtyText(l.qty, l.unit)}</div></div>
                    </div>);
                })}
              </div>)}
          </section>

          <Card className="p-4">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div><h2 className="font-bold text-lg">Smart suggestions</h2><p className="text-sm text-muted">Based on stock levels, expiry dates and how fast you use things.</p></div>
              {data.suggestions.some((s: any) => s.reason !== 'expiry') && list.data && <Button small onClick={addAll} disabled={busy}>Add restocks to list</Button>}
            </div>
            {data.suggestions.length === 0 ? <p className="text-muted mt-3">You're all stocked up. 🎉</p> : (
              <ul className="mt-3 divide-y divide-line">
                {data.suggestions.map((s: any) => (
                  <li key={s.itemId + s.reason} className="py-2.5 flex items-start gap-3">
                    <Badge className={s.reason === 'expiry' ? 'bg-mango-soft text-on-mango' : s.reason === 'predicted' ? 'bg-leaf-soft text-leaf' : 'bg-beet-soft text-beet'}>{s.reason === 'expiry' ? 'Expiry' : s.reason === 'predicted' ? 'Running out' : 'Low'}</Badge>
                    <div className="min-w-0"><div className="font-medium">{s.name}</div><div className="text-sm text-muted">{s.detail}</div></div>
                  </li>))}
              </ul>)}
          </Card>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {[['On the list', k.openListItems, '/list'], ['Low / running out', k.lowStock, '/list'], ['Expiring ≤3d', k.expiringSoon, '/pantry'], ['Expired', k.expired, '/pantry']].map(([l, v, h]: any) => (
              <Link key={l} href={h} className="bg-surface border border-line rounded-shelf p-3 hover:border-leaf"><div className="text-sm text-muted">{l}</div><div className="font-display text-2xl font-bold">{v}</div></Link>))}
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            <Card className="p-4">
              <h2 className="font-bold">Waste, last 30 days</h2>
              <div className="mt-3 h-3 rounded-full bg-leaf-soft overflow-hidden"><div className="h-full bg-beet" style={{ width: `${Math.min(100, data.waste.wastePct)}%` }} /></div>
              <p className="text-sm text-muted mt-2">{data.waste.wastePct}% of what left your pantry was thrown away.</p>
            </Card>
            <Card className="p-4">
              <h2 className="font-bold">Spend, last 6 months</h2>
              <div className="mt-3 flex items-end gap-2 h-20" role="img" aria-label="Monthly spend">
                {data.monthlySpend.map((m: any) => { const max = Math.max(...data.monthlySpend.map((x: any) => x.total), 1); return (
                  <div key={m.month} className="flex-1 flex flex-col items-center gap-1"><div className="w-full bg-leaf rounded-t" style={{ height: `${Math.max(4, (m.total / max) * 100)}%` }} title={inr(m.total)} /><span className="text-[10px] text-muted">{m.month.slice(5)}</span></div>); })}
              </div>
            </Card>
          </div>
        </div>)}
    </>
  );
}
