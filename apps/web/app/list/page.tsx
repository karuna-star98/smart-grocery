'use client';
import { FormEvent, useMemo, useState } from 'react';
import { Badge, Button, Card, Empty, Icon, Input, Modal, PageHeader, Select, Skeleton, errMsg, toast } from '@/components/ui';
import { api } from '@/lib/api';
import { SOURCE_LABEL, UNITS, inr, qtyText, trendIcon, trendTone, unitLabel } from '@/lib/format';
import { useResource } from '@/lib/session';

export default function ShoppingList() {
  const { data: list, setData, loading, reload } = useResource<any>('/list/current', ['list']);
  const items = useResource<any[]>('/inventory/items', ['inventory']);
  const sugg = useResource<any[]>('/list/suggestions', ['inventory', 'list']);
  const recipes = useResource<any[]>('/recipes', ['recipes', 'inventory']);
  const [f, setF] = useState({ text: '', qty: '1', unit: 'PIECE' });
  const [done, setDone] = useState(false), [store, setStore] = useState(''), [shelf, setShelf] = useState('');
  const [recipeId, setRecipeId] = useState('');

  const entries: any[] = list?.entries ?? [];
  const groups = useMemo(() => {
    const m = new Map<string, any[]>();
    entries.filter((e) => !e.checked).forEach((e) => m.set(e.aisle, [...(m.get(e.aisle) ?? []), e]));
    return [...m].sort((a, b) => (a[0] === 'Other' ? 1 : b[0] === 'Other' ? -1 : a[0].localeCompare(b[0])));
  }, [entries]);
  const checked = entries.filter((e) => e.checked);
  const pct = entries.length ? Math.round((checked.length / entries.length) * 100) : 0;
  const total = entries.reduce((a, e) => a + (e.lastPrice && !e.checked ? e.lastPrice : 0), 0);

  async function toggle(e: any) {
    setData({ ...list, entries: entries.map((x) => (x.id === e.id ? { ...x, checked: !x.checked } : x)) }); // optimistic
    try { await api.patch(`/list/entry/${e.id}/check`, { checked: !e.checked }, { queue: true }); } catch (x) { toast(errMsg(x), 'bad'); reload(); }
  }
  async function add(ev: FormEvent) {
    ev.preventDefault();
    const name = f.text.trim(); if (!name) return;
    const match = items.data?.find((i) => i.name.toLowerCase() === name.toLowerCase());
    try {
      await api.post(`/list/${list.id}/add`, { ...(match ? { itemId: match.id } : { customText: name }), qty: +f.qty || 1, unit: f.unit, source: 'manual' }, { queue: true });
      setF({ ...f, text: '', qty: '1' }); reload();
    } catch (x) { toast(errMsg(x), 'bad'); }
  }
  const run = async (fn: () => Promise<any>, msg: (r: any) => string) => { try { const r = await fn(); toast(msg(r)); reload(); sugg.reload(); items.reload(); } catch (x) { toast(errMsg(x), 'bad'); } };
  const addSuggestion = (s: any) => run(() => api.post(`/list/${list.id}/add`, { itemId: s.itemId, qty: s.qty, unit: s.unit, source: s.reason === 'predicted' ? 'suggestion' : s.reason }), () => `${s.name} added`);

  return (
    <>
      <PageHeader title="Shopping list" sub={`${entries.length - checked.length} to buy${total ? ` · about ${inr(total)} at last prices` : ''}`}
        action={<Button disabled={!checked.length} onClick={() => setDone(true)}><Icon name="check" className="w-4 h-4" />Finished shopping</Button>} />
      {entries.length > 0 && <div className="h-2 rounded-full bg-line mb-4 overflow-hidden" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}><div className="h-full bg-leaf transition-all" style={{ width: `${pct}%` }} /></div>}

      <form onSubmit={add} className="flex gap-2 mb-5 items-end flex-wrap">
        <div className="flex-1 min-w-[10rem]"><Input aria-label="Item" placeholder="Add an item…" list="known-items" value={f.text} onChange={(e) => setF({ ...f, text: e.target.value })} />
          <datalist id="known-items">{items.data?.map((i) => <option key={i.id} value={i.name} />)}</datalist></div>
        <div className="w-20"><Input aria-label="Quantity" type="number" min="0" step="any" value={f.qty} onChange={(e) => setF({ ...f, qty: e.target.value })} /></div>
        <div className="w-24"><Select aria-label="Unit" value={f.unit} onChange={(e) => setF({ ...f, unit: e.target.value })}>{UNITS.map((u) => <option key={u} value={u}>{unitLabel(u)}</option>)}</Select></div>
        <Button disabled={!list}><Icon name="plus" className="w-4 h-4" />Add</Button>
      </form>

      {sugg.data && sugg.data.length > 0 && (
        <Card className="p-4 mb-5">
          <div className="flex items-center justify-between gap-2 mb-2"><h2 className="font-bold">Suggested for you</h2>
            {sugg.data.some((s) => s.reason !== 'expiry') && <Button small variant="soft" onClick={() => run(() => api.post(`/list/${list.id}/suggest/apply`, {}), (r) => `Added ${r.added} item(s)`)}>Add all restocks</Button>}</div>
          <ul className="divide-y divide-line">
            {sugg.data.map((s) => (
              <li key={s.itemId + s.reason} className="py-2 flex items-center gap-3">
                <div className="min-w-0 flex-1"><div className="font-medium truncate">{s.name} {s.qty ? <span className="text-muted font-normal">· {qtyText(s.qty, s.unit)}</span> : null}</div><div className="text-sm text-muted">{s.detail}</div></div>
                {s.reason !== 'expiry' ? <Button small variant="ghost" onClick={() => addSuggestion(s)} aria-label={`Add ${s.name}`}><Icon name="plus" className="w-4 h-4" /></Button> : <Badge className="bg-mango-soft text-on-mango">Use soon</Badge>}
              </li>))}
          </ul>
        </Card>)}

      {recipes.data && recipes.data.length > 0 && (
        <div className="flex gap-2 mb-5 items-end">
          <div className="flex-1"><Select label="Plan a meal: add only the missing ingredients" value={recipeId} onChange={(e) => setRecipeId(e.target.value)}>
            <option value="">Choose a recipe…</option>{recipes.data.map((r) => <option key={r.id} value={r.id}>{r.title} ({r.coverage}% in pantry)</option>)}</Select></div>
          <Button variant="soft" disabled={!recipeId} onClick={() => run(() => api.post(`/list/${list.id}/recipe/${recipeId}`), (r) => `${r.added} added, ${r.skipped} already in pantry`)}>Add</Button>
        </div>)}

      {loading ? <Skeleton /> : entries.length === 0 ? <Card><Empty title="Your list is empty" hint="Add something above, or let the suggestions fill it for you." /></Card> : (
        <div className="space-y-5">
          {groups.map(([aisle, es]) => (
            <section key={aisle} aria-label={aisle}>
              <h2 className="text-xs font-bold uppercase tracking-wider text-muted mb-1.5">{aisle}</h2>
              <Card className="divide-y divide-line">
                {es.map((e) => <Row key={e.id} e={e} onToggle={() => toggle(e)} onDelete={() => run(() => api.del(`/list/entry/${e.id}`, { queue: true }), () => 'Removed')} />)}
              </Card>
            </section>))}
          {checked.length > 0 && (
            <section aria-label="In the basket">
              <div className="flex items-center justify-between mb-1.5"><h2 className="text-xs font-bold uppercase tracking-wider text-muted">In the basket ({checked.length})</h2>
                <button className="text-sm text-muted underline" onClick={() => run(() => api.post(`/list/${list.id}/clear-checked`), (r) => `Cleared ${r.cleared}`)}>Clear</button></div>
              <Card className="divide-y divide-line opacity-70">{checked.map((e) => <Row key={e.id} e={e} onToggle={() => toggle(e)} onDelete={() => run(() => api.del(`/list/entry/${e.id}`), () => 'Removed')} />)}</Card>
            </section>)}
        </div>)}

      <Modal open={done} onClose={() => setDone(false)} title="Finished shopping?">
        <p className="text-muted text-sm mb-4">{checked.length} checked item(s) move into your pantry and leave the list.</p>
        <div className="space-y-3">
          <Input label="Store (optional, saved for price tracking)" value={store} onChange={(e) => setStore(e.target.value)} placeholder="e.g. DMart" />
          <Input label="Default shelf life in days (optional)" type="number" min="0" value={shelf} onChange={(e) => setShelf(e.target.value)} placeholder="e.g. 7" />
          <Button className="w-full" onClick={() => run(() => api.post(`/list/${list.id}/complete`, { store: store || undefined, defaultShelfLifeDays: shelf ? +shelf : undefined }), (r) => `${r.stocked} item(s) added to pantry`).then(() => setDone(false))}>Move to pantry</Button>
        </div>
      </Modal>
    </>
  );
}

function Row({ e, onToggle, onDelete }: { e: any; onToggle: () => void; onDelete: () => void }) {
  const name = e.item?.name ?? e.customText;
  return (
    <div className="flex items-center gap-3 px-3 py-2.5">
      <input type="checkbox" checked={e.checked} onChange={onToggle} aria-label={`Mark ${name} bought`} />
      <div className="min-w-0 flex-1">
        <div className={`font-medium truncate ${e.checked ? 'line-through text-muted' : ''}`}>{name}</div>
        <div className="text-sm text-muted flex items-center gap-2 flex-wrap">
          {e.qty != null && <span>{qtyText(e.qty, e.unit)}</span>}
          {e.source && e.source !== 'manual' && <Badge className="bg-leaf-soft text-leaf">{SOURCE_LABEL[e.source] ?? e.source}</Badge>}
          {e.lastPrice != null && <span className={trendTone(e.trend)}>{inr(e.lastPrice)} {trendIcon(e.trend)}</span>}
        </div>
      </div>
      <button onClick={onDelete} aria-label={`Remove ${name}`} className="p-2 text-muted hover:text-beet"><Icon name="trash" className="w-4 h-4" /></button>
    </div>
  );
}
