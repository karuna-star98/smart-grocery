'use client';
import { FormEvent, useState } from 'react';
import { Badge, Button, Card, Empty, Input, PageHeader, Select, Skeleton, errMsg, toast } from '@/components/ui';
import { api } from '@/lib/api';
import { inr, trendIcon, trendTone } from '@/lib/format';
import { useResource } from '@/lib/session';

function Spark({ values }: { values: number[] }) {
  const v = [...values].reverse(), max = Math.max(...v), min = Math.min(...v), r = max - min || 1;
  const pts = v.map((x, i) => `${(i / Math.max(1, v.length - 1)) * 100},${28 - ((x - min) / r) * 24}`).join(' ');
  return <svg viewBox="0 0 100 32" className="w-24 h-8 text-leaf" aria-hidden><polyline points={pts} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" /></svg>;
}

export default function Prices() {
  const { data, loading, reload } = useResource<any[]>('/prices/summary', ['inventory']);
  const items = useResource<any[]>('/inventory/items', ['inventory']);
  const [f, setF] = useState({ itemId: '', price: '', store: '' });
  async function add(e: FormEvent) {
    e.preventDefault();
    try { await api.post(`/prices/item/${f.itemId}`, { price: +f.price, store: f.store || undefined }); toast('Price recorded'); setF({ ...f, price: '' }); reload(); } catch (x) { toast(errMsg(x), 'bad'); }
  }
  return (
    <>
      <PageHeader title="Price tracker" sub="Last five prices per item, with the cheapest store" />
      <form onSubmit={add} className="flex gap-2 flex-wrap items-end mb-5">
        <div className="flex-1 min-w-[10rem]"><Select label="Log a price" required value={f.itemId} onChange={(e) => setF({ ...f, itemId: e.target.value })}><option value="">Pick an item…</option>{items.data?.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}</Select></div>
        <div className="w-28"><Input aria-label="Price" type="number" min="0" step="any" required placeholder="₹" value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} /></div>
        <div className="w-36"><Input aria-label="Store" placeholder="Store" value={f.store} onChange={(e) => setF({ ...f, store: e.target.value })} /></div>
        <Button>Record</Button>
      </form>
      {loading ? <Skeleton /> : !data?.length ? <Card><Empty title="No prices yet" hint="Prices are saved when you add stock with a price or import a receipt." /></Card> : (
        <div className="grid md:grid-cols-2 gap-3">
          {data.map((p) => (
            <Card key={p.itemId} className="p-4">
              <div className="flex items-start justify-between gap-2">
                <div><h2 className="font-bold">{p.name}</h2><div className="text-sm text-muted">avg {inr(p.avg)}</div></div>
                <div className="text-right"><div className="font-display text-xl font-bold">{inr(p.latest)}</div><div className={`text-sm font-medium ${trendTone(p.trend)}`}>{trendIcon(p.trend)} {p.changePct ? `${Math.abs(p.changePct)}%` : 'no change'}</div></div>
              </div>
              <div className="flex items-center justify-between mt-3">
                <Spark values={p.last5.map((x: any) => x.price)} />
                {p.cheapestStore && <Badge className="bg-leaf-soft text-leaf">Cheapest: {p.cheapestStore}</Badge>}
              </div>
              <ul className="mt-3 text-xs text-muted flex gap-3 flex-wrap">{p.last5.map((x: any) => <li key={x.id}>{inr(x.price)}{x.store ? ` @ ${x.store}` : ''}</li>)}</ul>
            </Card>))}
        </div>)}
    </>
  );
}
