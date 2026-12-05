'use client';
import { FormEvent, useState } from 'react';
import { Badge, Button, Card, Empty, Icon, Input, Modal, PageHeader, Select, Skeleton, errMsg, toast } from '@/components/ui';
import { api } from '@/lib/api';
import { UNITS, qtyText, unitLabel } from '@/lib/format';
import { useResource, useSession } from '@/lib/session';

export default function Recipes() {
  const { householdId } = useSession();
  const { data, loading, reload } = useResource<any[]>('/recipes', ['recipes', 'inventory']);
  const items = useResource<any[]>('/inventory/items', ['inventory']);
  const list = useResource<any>('/list/current', ['list']);
  const [open, setOpen] = useState<string | null>(null), [creating, setCreating] = useState(false);

  const act = async (fn: () => Promise<any>, msg: (r: any) => string) => { try { toast(msg(await fn())); reload(); } catch (e) { toast(errMsg(e), 'bad'); } };
  /** "I cooked this": deduct every catalogued ingredient from the pantry (FIFO by expiry). */
  const cooked = (r: any) => act(async () => {
    let n = 0;
    for (const g of r.ingredients.filter((x: any) => x.itemId)) {
      const item = items.data?.find((i) => i.id === g.itemId);
      try { await api.post('/inventory/consume-item', { itemId: g.itemId, qty: Math.min(g.qty, item?.stock ?? g.qty) }); n++; } catch {}
    }
    return n;
  }, (n) => `Used ingredients for ${n} item(s)`);

  return (
    <>
      <PageHeader title="Recipes" sub="Ranked by how much you can already cook" action={<Button onClick={() => setCreating(true)}><Icon name="plus" className="w-4 h-4" />New recipe</Button>} />
      {loading ? <Skeleton rows={3} /> : !data?.length ? <Card><Empty title="No recipes yet" hint="Save a few family favourites and PantryPal will tell you what you can cook tonight." /></Card> : (
        <div className="grid md:grid-cols-2 gap-4">
          {data.map((r) => (
            <Card key={r.id} className="p-4">
              <div className="flex items-start justify-between gap-2"><h2 className="font-bold text-lg">{r.title}</h2>
                <Badge className={r.canCook ? 'bg-leaf text-on-strong' : r.coverage >= 60 ? 'bg-mango text-on-mango' : 'bg-line text-muted'}>{r.canCook ? 'Ready to cook' : `${r.coverage}% in pantry`}</Badge></div>
              <div className="h-2 rounded-full bg-line mt-3 overflow-hidden"><div className="h-full bg-leaf" style={{ width: `${r.coverage}%` }} /></div>
              <ul className="mt-3 text-sm space-y-1">
                {r.ingredients.map((g: any) => (
                  <li key={g.id} className="flex justify-between gap-2"><span>{g.name}</span>
                    <span className={g.missing ? 'text-beet' : 'text-leaf'}>{g.missing ? `need ${qtyText(g.missing, g.unit)} more` : '✓ have it'}</span></li>))}
              </ul>
              {open === r.id && <pre className="mt-3 whitespace-pre-wrap text-sm bg-bg rounded-xl p-3 font-sans">{r.stepsMd}</pre>}
              <div className="mt-4 flex gap-2 flex-wrap">
                <Button small variant="ghost" onClick={() => setOpen(open === r.id ? null : r.id)}>{open === r.id ? 'Hide steps' : 'Steps'}</Button>
                <Button small variant="soft" disabled={r.canCook || !list.data} onClick={() => act(() => api.post(`/list/${list.data.id}/recipe/${r.id}`), (x) => `${x.added} missing ingredient(s) added to list`)}>Add missing to list</Button>
                <Button small disabled={r.coverage === 0} onClick={() => cooked(r)}>I cooked this</Button>
                <Button small variant="danger" onClick={() => confirm('Delete this recipe?') && act(() => api.del(`/recipes/${r.id}`), () => 'Deleted')} aria-label="Delete recipe"><Icon name="trash" className="w-4 h-4" /></Button>
              </div>
            </Card>))}
        </div>)}
      <NewRecipe open={creating} onClose={() => setCreating(false)} householdId={householdId!} items={items.data ?? []} onDone={reload} />
    </>
  );
}

function NewRecipe({ open, onClose, householdId, items, onDone }: any) {
  const blank = { title: '', steps: '', ings: [{ name: '', qty: '1', unit: 'PIECE' }] };
  const [f, setF] = useState(blank);
  const setIng = (i: number, k: string, v: string) => setF({ ...f, ings: f.ings.map((g, j) => (j === i ? { ...g, [k]: v } : g)) });
  async function submit(e: FormEvent) {
    e.preventDefault();
    const ingredients = f.ings.filter((g) => g.name.trim()).map((g) => ({ name: g.name.trim(), qty: +g.qty || 0, unit: g.unit, itemId: items.find((i: any) => i.name.toLowerCase() === g.name.trim().toLowerCase())?.id }));
    if (!ingredients.length) return toast('Add at least one ingredient', 'bad');
    try { await api.post('/recipes', { householdId, title: f.title, stepsMd: f.steps || '-', ingredients }); toast('Recipe saved'); setF(blank); onClose(); onDone(); } catch (x) { toast(errMsg(x), 'bad'); }
  }
  return (
    <Modal open={open} onClose={onClose} title="New recipe">
      <form onSubmit={submit} className="space-y-3">
        <Input label="Title" required value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
        <div className="space-y-2"><span className="text-sm text-muted">Ingredients (names matching pantry items are linked automatically)</span>
          <datalist id="ing-items">{items.map((i: any) => <option key={i.id} value={i.name} />)}</datalist>
          {f.ings.map((g, i) => (
            <div key={i} className="flex gap-2"><input aria-label="Ingredient" list="ing-items" className="flex-1 min-w-0 rounded-xl border border-line bg-surface px-3 py-2" placeholder="Ingredient" value={g.name} onChange={(e) => setIng(i, 'name', e.target.value)} />
              <input aria-label="Quantity" type="number" min="0" step="any" className="w-20 rounded-xl border border-line bg-surface px-2 py-2" value={g.qty} onChange={(e) => setIng(i, 'qty', e.target.value)} />
              <select aria-label="Unit" className="w-20 rounded-xl border border-line bg-surface px-1 py-2" value={g.unit} onChange={(e) => setIng(i, 'unit', e.target.value)}>{UNITS.map((u) => <option key={u} value={u}>{unitLabel(u)}</option>)}</select></div>))}
          <Button type="button" small variant="ghost" onClick={() => setF({ ...f, ings: [...f.ings, { name: '', qty: '1', unit: 'PIECE' }] })}>+ Ingredient</Button></div>
        <label className="block text-sm"><span className="mb-1 block text-muted">Steps (Markdown)</span><textarea rows={4} className="w-full rounded-xl border border-line bg-surface px-3 py-2" value={f.steps} onChange={(e) => setF({ ...f, steps: e.target.value })} /></label>
        <Button className="w-full">Save recipe</Button>
      </form>
    </Modal>
  );
}
