'use client';
import { Card, PageHeader, Skeleton } from '@/components/ui';
import { inr } from '@/lib/format';
import { useResource } from '@/lib/session';

function Bars({ rows, fmt = (n: number) => String(n) }: { rows: { label: string; value: number }[]; fmt?: (n: number) => string }) {
  const max = Math.max(...rows.map((r) => r.value), 1);
  return (
    <ul className="space-y-2">{rows.map((r) => (
      <li key={r.label} className="text-sm"><div className="flex justify-between"><span>{r.label}</span><span className="text-muted">{fmt(r.value)}</span></div>
        <div className="h-2 rounded-full bg-line mt-1 overflow-hidden"><div className="h-full bg-leaf" style={{ width: `${(r.value / max) * 100}%` }} /></div></li>))}</ul>
  );
}

export default function Insights() {
  const { data, loading } = useResource<any>('/insights/overview', ['inventory', 'list']);
  if (loading || !data) return <><PageHeader title="Insights" /><Skeleton rows={4} /></>;
  const { waste, topConsumed, monthlySpend, categories, kpis } = data;
  return (
    <>
      <PageHeader title="Insights" sub="How your household really eats" />
      <div className="grid md:grid-cols-2 gap-4">
        <Card className="p-4"><h2 className="font-bold mb-3">Monthly spend (logged prices)</h2><Bars rows={monthlySpend.map((m: any) => ({ label: m.month, value: m.total }))} fmt={inr} /></Card>
        <Card className="p-4">
          <h2 className="font-bold mb-3">Food waste (30 days)</h2>
          <div className="font-display text-4xl font-bold">{waste.wastePct}%</div>
          <p className="text-sm text-muted mt-1">{waste.wasted30d} wasted vs {waste.consumed30d} used (in item units). {waste.wastePct > 15 ? 'Try smaller packs or freezing leftovers.' : 'Nicely done.'}</p>
        </Card>
        <Card className="p-4"><h2 className="font-bold mb-3">Most used (30 days)</h2>{topConsumed.length ? <Bars rows={topConsumed.map((t: any) => ({ label: t.name, value: t.qty }))} /> : <p className="text-muted text-sm">Log usage from the Pantry to see this.</p>}</Card>
        <Card className="p-4"><h2 className="font-bold mb-3">Pantry by category</h2>{categories.length ? <Bars rows={categories.map((c: any) => ({ label: c.name, value: c.count }))} fmt={(n) => `${n} lots`} /> : <p className="text-muted text-sm">No stock yet.</p>}</Card>
      </div>
      <p className="text-sm text-muted mt-4">{kpis.items} tracked items · {kpis.activeLots} active lots · {kpis.expired} expired</p>
    </>
  );
}
