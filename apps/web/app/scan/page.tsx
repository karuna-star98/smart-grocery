'use client';
import { FormEvent, useEffect, useRef, useState } from 'react';
import { Badge, Button, Card, Input, PageHeader, Select, errMsg, toast } from '@/components/ui';
import { api } from '@/lib/api';
import { UNITS, unitLabel } from '@/lib/format';
import { useSession } from '@/lib/session';

export default function Scan() {
  const [tab, setTab] = useState<'barcode' | 'receipt'>('barcode');
  return (
    <>
      <PageHeader title="Add by scanning" sub="Barcode for one item, receipt for the whole trip" />
      <div role="tablist" className="inline-flex rounded-xl border border-line overflow-hidden mb-5">
        {(['barcode', 'receipt'] as const).map((t) => <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={`px-5 py-2 text-sm font-medium capitalize ${tab === t ? 'bg-leaf text-on-strong' : ''}`}>{t}</button>)}
      </div>
      {tab === 'barcode' ? <BarcodeTab /> : <ReceiptTab />}
    </>
  );
}

function BarcodeTab() {
  const { householdId } = useSession();
  const video = useRef<HTMLVideoElement>(null);
  const [code, setCode] = useState(''), [cam, setCam] = useState(false), [res, setRes] = useState<any>(null);
  const [f, setF] = useState({ name: '', unit: 'PIECE', category: '', qty: '1', expiry: '' });
  const supported = typeof window !== 'undefined' && 'BarcodeDetector' in window;

  async function lookup(c: string) {
    try { const r = await api.get<any>(`/inventory/barcode/${c}?householdId=${householdId}`); setRes(r); setF({ ...f, name: r.name, unit: r.unit, category: r.category ?? '' }); }
    catch (e) { toast(errMsg(e), 'bad'); }
  }
  useEffect(() => {
    if (!cam) return;
    let stop = false, stream: MediaStream, raf = 0;
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        video.current!.srcObject = stream; await video.current!.play();
        const det = new (window as any).BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e'] });
        const tick = async () => {
          if (stop) return;
          const found = await det.detect(video.current!).catch(() => []);
          if (found[0]) { setCode(found[0].rawValue); setCam(false); lookup(found[0].rawValue); return; }
          raf = requestAnimationFrame(tick);
        };
        tick();
      } catch { toast('Camera unavailable. Type the barcode instead.', 'bad'); setCam(false); }
    })();
    return () => { stop = true; cancelAnimationFrame(raf); stream?.getTracks().forEach((t) => t.stop()); };
  }, [cam]);

  async function save(e: FormEvent) {
    e.preventDefault();
    try {
      const itemId = res.known ? res.item.id : (await api.post('/inventory/items', { householdId, name: f.name, defaultUnit: f.unit, category: f.category || undefined, barcode: res.barcode || code })).id;
      await api.post('/inventory/lots', { itemId, qty: +f.qty, unit: f.unit, expiryAt: f.expiry ? new Date(f.expiry).toISOString() : undefined });
      toast(`${f.name} added to pantry`); setRes(null); setCode('');
    } catch (x) { toast(errMsg(x), 'bad'); }
  }
  return (
    <div className="grid md:grid-cols-2 gap-4">
      <Card className="p-4 space-y-3">
        {cam && <video ref={video} muted playsInline className="w-full rounded-xl bg-ink aspect-video object-cover" aria-label="Camera preview" />}
        <div className="flex gap-2">
          {supported ? <Button variant="soft" onClick={() => setCam(!cam)}>{cam ? 'Stop camera' : 'Use camera'}</Button> : <Badge className="bg-line text-muted self-center">Camera scanning isn't supported in this browser</Badge>}
        </div>
        <form onSubmit={(e) => { e.preventDefault(); code && lookup(code); }} className="flex gap-2 items-end">
          <div className="flex-1"><Input label="Barcode number" inputMode="numeric" pattern="\d{8,14}" placeholder="8901262010016" value={code} onChange={(e) => setCode(e.target.value.trim())} /></div>
          <Button disabled={!code}>Look up</Button>
        </form>
      </Card>
      {res && (
        <Card className="p-4">
          <div className="flex items-center gap-2 mb-3"><h2 className="font-bold">{res.known ? 'In your pantry catalog' : 'New product'}</h2>
            <Badge className="bg-line text-muted">{res.source ?? 'household'}</Badge>{res.valid === false && <Badge className="bg-mango-soft text-on-mango">Checksum looks off</Badge>}</div>
          <form onSubmit={save} className="space-y-3">
            <Input label="Name" required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} disabled={res.known} />
            <div className="grid grid-cols-2 gap-3"><Input label="Quantity" type="number" min="0.0001" step="any" required value={f.qty} onChange={(e) => setF({ ...f, qty: e.target.value })} />
              <Select label="Unit" value={f.unit} onChange={(e) => setF({ ...f, unit: e.target.value })}>{UNITS.map((u) => <option key={u} value={u}>{unitLabel(u)}</option>)}</Select></div>
            <Input label="Category" value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} />
            <Input label="Expiry date" type="date" value={f.expiry} onChange={(e) => setF({ ...f, expiry: e.target.value })} />
            <Button className="w-full">Add to pantry</Button>
          </form>
        </Card>)}
    </div>
  );
}

function ReceiptTab() {
  const { householdId } = useSession();
  const [store, setStore] = useState(''), [rows, setRows] = useState<any[] | null>(null), [engine, setEngine] = useState(''), [busy, setBusy] = useState(false);

  async function upload(file: File) {
    setBusy(true);
    try {
      const fd = new FormData(); fd.append('file', file); fd.append('householdId', householdId!); if (store) fd.append('store', store);
      const r = await api.upload<{ items: any[]; engine: string }>('/import/receipt/preview', fd);
      setRows(r.items.map((i) => ({ ...i, qty: String(i.qty), price: String(i.price ?? ''), keep: true }))); setEngine(r.engine);
      if (!r.items.length) toast('No line items recognised. Try a clearer photo.', 'bad');
    } catch (e) { toast(errMsg(e), 'bad'); } finally { setBusy(false); }
  }
  const upd = (i: number, k: string, v: any) => setRows(rows!.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
  async function commit() {
    const items = rows!.filter((r) => r.keep && r.name.trim()).map((r) => ({ name: r.name.trim(), qty: +r.qty || 1, unit: r.unit, price: r.price ? +r.price : undefined }));
    try { await api.post('/import/commit', { householdId, store: store || undefined, items }); toast(`${items.length} item(s) added to pantry`); setRows(null); } catch (e) { toast(errMsg(e), 'bad'); }
  }
  return (
    <div className="space-y-4">
      <Card className="p-4 space-y-3">
        <Input label="Store name (used for price tracking)" value={store} onChange={(e) => setStore(e.target.value)} placeholder="e.g. DMart" />
        <label className={`block rounded-xl border-2 border-dashed border-line p-6 text-center cursor-pointer hover:border-leaf ${busy ? 'opacity-50' : ''}`}>
          <span className="font-medium">{busy ? 'Reading receipt…' : 'Take a photo or choose a receipt (JPG, PNG, WEBP, PDF · max 5 MB)'}</span>
          <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" capture="environment" className="sr-only" disabled={busy}
            onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
        </label>
      </Card>
      {rows && (
        <Card className="p-4">
          <div className="flex items-center gap-2 mb-3"><h2 className="font-bold">Review items</h2>
            {engine === 'stub' && <Badge className="bg-mango-soft text-on-mango">Demo OCR: install Tesseract for real receipts</Badge>}</div>
          <div className="space-y-2">
            {rows.map((r, i) => (
              <div key={i} className="flex gap-2 items-center flex-wrap">
                <input type="checkbox" checked={r.keep} onChange={(e) => upd(i, 'keep', e.target.checked)} aria-label={`Keep ${r.name}`} />
                <input aria-label="Name" className="flex-1 min-w-[8rem] rounded-lg border border-line bg-surface px-2 py-1.5" value={r.name} onChange={(e) => upd(i, 'name', e.target.value)} />
                <input aria-label="Quantity" type="number" step="any" className="w-20 rounded-lg border border-line bg-surface px-2 py-1.5" value={r.qty} onChange={(e) => upd(i, 'qty', e.target.value)} />
                <select aria-label="Unit" className="w-20 rounded-lg border border-line bg-surface px-1 py-1.5" value={r.unit} onChange={(e) => upd(i, 'unit', e.target.value)}>{UNITS.map((u) => <option key={u} value={u}>{unitLabel(u)}</option>)}</select>
                <input aria-label="Price" type="number" step="any" className="w-24 rounded-lg border border-line bg-surface px-2 py-1.5" placeholder="₹" value={r.price} onChange={(e) => upd(i, 'price', e.target.value)} />
                {r.confidence < 0.8 && <Badge className="bg-mango-soft text-on-mango">Check</Badge>}
              </div>))}
          </div>
          <div className="flex gap-2 mt-4"><Button onClick={commit}>Add {rows.filter((r) => r.keep).length} items to pantry</Button><Button variant="ghost" onClick={() => setRows(null)}>Discard</Button></div>
        </Card>)}
    </div>
  );
}
