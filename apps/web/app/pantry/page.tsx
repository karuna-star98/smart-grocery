'use client';
import { FormEvent, useMemo, useState } from 'react';
import { Badge, Button, Card, Empty, Icon, Input, Modal, PageHeader, Select, Skeleton, errMsg, toast } from '@/components/ui';
import { api } from '@/lib/api';
import { UNITS, expiryTone, inr, qtyText, trendIcon, trendTone, unitLabel } from '@/lib/format';
import { useResource, useSession } from '@/lib/session';

const FILTERS = ['All', 'Expiring', 'Expired'] as const;

export default function Pantry() {
  const { householdId } = useSession();
  const lots = useResource<any[]>('/inventory/overview', ['inventory']);
  const items = useResource<any[]>('/inventory/items', ['inventory']);
  const [tab, setTab] = useState<'lots' | 'items'>('lots');
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('All');
  const [q, setQ] = useState('');
  const [adding, setAdding] = useState(false), [editing, setEditing] = useState<any>(null);
  const [useQty, setUseQty] = useState<Record<string, string>>({});

  const shown = useMemo(() => (lots.data ?? []).filter((l) => l.itemName.toLowerCase().includes(q.toLowerCase()) &&
    (filter === 'All' || (filter === 'Expired' ? l.daysLeft !== null && l.daysLeft < 0 : l.daysLeft !== null && l.daysLeft >= 0 && l.daysLeft <= 3))), [lots.data, filter, q]);
  const refresh = () => { lots.reload(); items.reload(); };
  const act = async (fn: () => Promise<any>, msg: string) => { try { await fn(); toast(msg); refresh(); } catch (e) { toast(errMsg(e), 'bad'); } };

  async function exportCsv() {
    const url = URL.createObjectURL(await api.blob(`/inventory/export.csv?householdId=${householdId}`));
    Object.assign(document.createElement('a'), { href: url, download: 'pantry.csv' }).click(); URL.revokeObjectURL(url);
  }

  return (
    <>
      <PageHeader title="Pantry" sub="Everything you have, soonest expiry first"
        action={<div className="flex gap-2"><Button variant="ghost" small onClick={exportCsv}>Export CSV</Button><Button onClick={() => setAdding(true)}><Icon name="plus" className="w-4 h-4" />Add stock</Button></div>} />
      <div className="flex gap-2 flex-wrap items-center mb-4">
        <div role="tablist" className="flex rounded-xl border border-line overflow-hidden">
          {(['lots', 'items'] as const).map((t) => <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={`px-4 py-2 text-sm font-medium ${tab === t ? 'bg-leaf text-on-strong' : ''}`}>{t === 'lots' ? 'On the shelf' : 'All items'}</button>)}
        </div>
        <div className="flex-1 min-w-[8rem]"><Input aria-label="Search" placeholder="Search…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        {tab === 'lots' && FILTERS.map((f) => <button key={f} onClick={() => setFilter(f)} className={`px-3 py-1.5 rounded-full text-sm border ${filter === f ? 'bg-leaf-soft border-leaf text-leaf' : 'border-line text-muted'}`}>{f}</button>)}
      </div>

      {lots.loading ? <Skeleton rows={5} /> : tab === 'lots' ? (
        shown.length === 0 ? <Card><Empty title="Nothing here" hint="Add stock manually, scan a barcode or import a receipt." /></Card> : (
          <Card className="divide-y divide-line">
            {shown.map((l) => { const t = expiryTone(l.daysLeft); return (
              <div key={l.lotId} className="p-3 flex items-center gap-3 flex-wrap">
                <div className="min-w-0 flex-1 basis-40"><div className="font-medium truncate">{l.itemName}</div><div className="text-sm text-muted">{qtyText(l.qty, l.unit)}{l.category ? ` · ${l.category}` : ''}</div></div>
                <Badge className={t.cls}>{t.label}</Badge>
                <div className="flex items-center gap-1.5">
                  <input aria-label={`Quantity to use of ${l.itemName}`} type="number" min="0" step="any" placeholder="qty" className="w-16 rounded-lg border border-line bg-surface px-2 py-1.5 text-sm"
                    value={useQty[l.lotId] ?? ''} onChange={(e) => setUseQty({ ...useQty, [l.lotId]: e.target.value })} />
                  <Button small variant="soft" onClick={() => act(() => api.post('/inventory/consume', { lotId: l.lotId, qty: +(useQty[l.lotId] || l.qty) }), 'Logged as used')}>Use{useQty[l.lotId] ? '' : ' all'}</Button>
                  <Button small variant="danger" onClick={() => act(() => api.post('/inventory/waste', { lotId: l.lotId }), 'Logged as waste')}>Discard</Button>
                </div>
              </div>); })}
          </Card>)
      ) : (
        <Card className="divide-y divide-line">
          {(items.data ?? []).filter((i) => i.name.toLowerCase().includes(q.toLowerCase())).map((i) => (
            <button key={i.id} onClick={() => setEditing(i)} className="w-full text-left p-3 flex items-center gap-3 hover:bg-line/30">
              <div className="min-w-0 flex-1"><div className="font-medium truncate">{i.name}</div><div className="text-sm text-muted">{i.category ?? 'Uncategorised'}{i.preferredAisle ? ` · ${i.preferredAisle}` : ''}</div></div>
              <div className="text-right text-sm"><div className={i.stock < i.minQty ? 'text-beet font-semibold' : ''}>{qtyText(i.stock, i.defaultUnit)}</div><div className={trendTone(i.trend)}>{i.lastPrice != null ? `${inr(i.lastPrice)} ${trendIcon(i.trend)}` : <span className="text-muted">min {i.minQty}</span>}</div></div>
            </button>))}
        </Card>)}

      <AddStock open={adding} onClose={() => setAdding(false)} householdId={householdId!} items={items.data ?? []} onDone={refresh} />
      <EditItem item={editing} onClose={() => setEditing(null)} onDone={refresh} />
    </>
  );
}

function AddStock({ open, onClose, householdId, items, onDone }: any) {
  const blank = { itemId: '', name: '', unit: 'PIECE', category: '', aisle: '', minQty: '1', qty: '1', expiry: '', price: '', store: '' };
  const [f, setF] = useState(blank), [busy, setBusy] = useState(false);
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });
  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true);
    try {
      let itemId = f.itemId;
      if (!itemId) itemId = (await api.post('/inventory/items', { householdId, name: f.name, defaultUnit: f.unit, category: f.category || undefined, preferredAisle: f.aisle || undefined, minQty: +f.minQty || 1 })).id;
      await api.post('/inventory/lots', { itemId, qty: +f.qty, unit: f.unit, expiryAt: f.expiry ? new Date(f.expiry).toISOString() : undefined, price: f.price ? +f.price : undefined, store: f.store || undefined });
      toast('Stock added'); setF(blank); onClose(); onDone();
    } catch (x) { toast(errMsg(x), 'bad'); } finally { setBusy(false); }
  }
  return (
    <Modal open={open} onClose={onClose} title="Add stock">
      <form onSubmit={submit} className="space-y-3">
        <Select label="Item" value={f.itemId} onChange={(e) => { const it = items.find((i: any) => i.id === e.target.value); setF({ ...f, itemId: e.target.value, unit: it?.defaultUnit ?? f.unit }); }}>
          <option value="">+ New item…</option>{items.map((i: any) => <option key={i.id} value={i.id}>{i.name}</option>)}</Select>
        {!f.itemId && <>
          <Input label="Name" required value={f.name} onChange={set('name')} />
          <div className="grid grid-cols-2 gap-3"><Input label="Category" placeholder="Dairy" value={f.category} onChange={set('category')} /><Input label="Aisle" placeholder="Aisle 1" value={f.aisle} onChange={set('aisle')} /></div>
          <Input label="Restock when below" type="number" min="0" step="any" value={f.minQty} onChange={set('minQty')} /></>}
        <div className="grid grid-cols-2 gap-3"><Input label="Quantity" type="number" required min="0.0001" step="any" value={f.qty} onChange={set('qty')} />
          <Select label="Unit" value={f.unit} onChange={set('unit')}>{UNITS.map((u) => <option key={u} value={u}>{unitLabel(u)}</option>)}</Select></div>
        <Input label="Expiry date" type="date" value={f.expiry} onChange={set('expiry')} />
        <div className="grid grid-cols-2 gap-3"><Input label="Price paid (₹)" type="number" min="0" step="any" value={f.price} onChange={set('price')} /><Input label="Store" value={f.store} onChange={set('store')} /></div>
        <Button disabled={busy} className="w-full">Save</Button>
      </form>
    </Modal>
  );
}

function EditItem({ item, onClose, onDone }: any) {
  const [f, setF] = useState<any>({}); const [key, setKey] = useState('');
  if (item && key !== item.id) { setKey(item.id); setF({ name: item.name, category: item.category ?? '', preferredAisle: item.preferredAisle ?? '', preferredStore: item.preferredStore ?? '', minQty: String(item.minQty) }); }
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });
  const save = async (e: FormEvent) => { e.preventDefault(); try { await api.patch(`/inventory/items/${item.id}`, { ...f, minQty: +f.minQty }); toast('Saved'); onClose(); onDone(); } catch (x) { toast(errMsg(x), 'bad'); } };
  const del = async () => { if (!confirm(`Delete ${item.name} and all its stock?`)) return; try { await api.del(`/inventory/items/${item.id}`); onClose(); onDone(); } catch (x) { toast(errMsg(x), 'bad'); } };
  return (
    <Modal open={!!item} onClose={onClose} title={item ? `Edit ${item.name}` : ''}>
      <form onSubmit={save} className="space-y-3">
        <Input label="Name" value={f.name ?? ''} onChange={set('name')} />
        <div className="grid grid-cols-2 gap-3"><Input label="Category" value={f.category ?? ''} onChange={set('category')} /><Input label="Aisle" value={f.preferredAisle ?? ''} onChange={set('preferredAisle')} /></div>
        <div className="grid grid-cols-2 gap-3"><Input label="Preferred store" value={f.preferredStore ?? ''} onChange={set('preferredStore')} /><Input label={`Restock below (${unitLabel(item?.defaultUnit)})`} type="number" min="0" step="any" value={f.minQty ?? ''} onChange={set('minQty')} /></div>
        <div className="flex gap-2"><Button className="flex-1">Save</Button><Button type="button" variant="danger" onClick={del}>Delete</Button></div>
      </form>
    </Modal>
  );
}
