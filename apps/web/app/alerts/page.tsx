'use client';
import { useEffect, useRef } from 'react';
import { Badge, Button, Card, Empty, PageHeader, Skeleton, errMsg, toast } from '@/components/ui';
import { api } from '@/lib/api';
import { useResource } from '@/lib/session';

const TONE: Record<string, string> = { expired: 'bg-beet text-on-strong', expiry: 'bg-mango text-on-mango', lowstock: 'bg-leaf-soft text-leaf' };

export default function Alerts() {
  const { data, loading, reload } = useResource<{ items: any[]; unread: number }>('/notifications', ['notification']);
  const seen = useRef<Set<string>>(new Set());

  // surface fresh alerts as native browser notifications when permission was granted
  useEffect(() => {
    if (!data || !('Notification' in window) || Notification.permission !== 'granted') return;
    data.items.filter((n) => !n.readAt && !seen.current.has(n.id)).forEach((n) => { seen.current.add(n.id); new Notification(n.title, { body: n.body, icon: '/icons/icon-192.png' }); });
  }, [data]);

  const run = async (fn: () => Promise<any>, msg: string) => { try { await fn(); toast(msg); reload(); } catch (e) { toast(errMsg(e), 'bad'); } };
  return (
    <>
      <PageHeader title="Alerts" sub={data ? `${data.unread} unread` : ''} action={<div className="flex gap-2">
        <Button variant="ghost" small onClick={() => run(() => api.post('/jobs/digest/run'), 'Digest checked')}>Run daily check</Button>
        <Button variant="soft" small disabled={!data?.unread} onClick={() => run(() => api.post('/notifications/read-all'), 'All read')}>Mark all read</Button></div>} />
      {loading ? <Skeleton /> : !data?.items.length ? <Card><Empty title="All quiet" hint="Daily digests (7:00) about expiring and low-stock items land here." /></Card> : (
        <Card className="divide-y divide-line">
          {data.items.map((n) => (
            <button key={n.id} onClick={() => !n.readAt && run(() => api.patch(`/notifications/${n.id}/read`), 'Marked read')} className={`w-full text-left p-3 flex gap-3 items-start ${n.readAt ? 'opacity-60' : ''}`}>
              <Badge className={TONE[n.type] ?? 'bg-line text-muted'}>{n.type}</Badge>
              <div className="flex-1"><div className="font-medium">{n.title}</div><div className="text-sm text-muted">{n.body}</div></div>
              <time className="text-xs text-muted whitespace-nowrap">{new Date(n.createdAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</time>
            </button>))}
        </Card>)}
    </>
  );
}
