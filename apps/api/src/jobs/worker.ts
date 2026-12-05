import { Queue, Worker, Job } from 'bullmq';
import { PrismaClient } from '@prisma/client';
import { SuggestService } from '../suggest/suggest.service';
import { daysUntil } from '../common/units';
import { lotRemaining } from '../common/stock';

export interface JobDeps { prisma: PrismaClient; suggest: SuggestService; onNotify?: (householdId: string) => void }

/** Computes the daily digest (expired / expiring / low stock), stores a Notification and refreshes usage rates. */
export async function processDaily(d: JobDeps, householdId: string) {
  const { prisma, suggest } = d;
  await suggest.refreshUsageRates(householdId);
  const lots = await prisma.inventoryLot.findMany({ where: { item: { householdId } }, include: { item: true } });
  const live = lots.filter((l) => lotRemaining(l) > 0 && l.expiryAt);
  const expired = live.filter((l) => daysUntil(l.expiryAt)! < 0);
  const soon = live.filter((l) => { const x = daysUntil(l.expiryAt)!; return x >= 0 && x <= 3; });
  const low = (await suggest.suggestRestocks(householdId)).filter((s) => s.reason !== 'expiry');
  const names = (a: { item: { name: string } }[]) => [...new Set(a.map((l) => l.item.name))].slice(0, 4).join(', ');

  const rows: { type: string; title: string; body: string }[] = [];
  if (expired.length) rows.push({ type: 'expired', title: `${expired.length} item(s) have expired`, body: `${names(expired)}. Use the Pantry page to discard them.` });
  if (soon.length) rows.push({ type: 'expiry', title: `${soon.length} item(s) expire within 3 days`, body: `${names(soon)}. Plan meals around them.` });
  if (low.length) rows.push({ type: 'lowstock', title: `${low.length} item(s) need restocking`, body: `${low.slice(0, 4).map((s) => s.name).join(', ')}. Open Shopping list to add them.` });

  const since = new Date(Date.now() - 20 * 3600_000);
  for (const r of rows) {
    const dupe = await prisma.notification.findFirst({ where: { householdId, type: r.type, createdAt: { gte: since } } });
    if (dupe) continue;
    await prisma.notification.create({ data: { householdId, ...r } });
    console.log(`[digest] ${householdId} :: ${r.title}`); // email/push stub: plug a mailer here
  }
  if (rows.length) d.onNotify?.(householdId);
  return { householdId, notifications: rows.length };
}

export function startJobs(d: JobDeps, connection: { host: string; port: number }) {
  const conn = { ...connection, maxRetriesPerRequest: null as any };
  const queue = new Queue('digest', { connection: conn });
  const swallow = (e: Error) => console.warn('[jobs] redis/queue error:', e.message);
  queue.on('error', swallow);

  /** Repeatable job per household, every day at 07:00. Idempotent: same jobId => same schedule. */
  const scheduleDaily = (householdId: string) =>
    queue.add('daily', { householdId }, { repeat: { pattern: '0 7 * * *', tz: process.env.TZ || 'Asia/Kolkata' }, jobId: `daily:${householdId}`, removeOnComplete: 20, removeOnFail: 50 });

  const scheduleAll = async () => {
    const hh = await d.prisma.household.findMany({ select: { id: true } });
    await Promise.all(hh.map((h) => scheduleDaily(h.id)));
  };

  const worker = new Worker('digest', async (job: Job) => {
    if (job.name === 'sync') return scheduleAll();           // picks up households created since boot
    return processDaily(d, job.data.householdId);
  }, { connection: conn, concurrency: 3 });
  worker.on('error', swallow);
  worker.on('failed', (j, e) => console.error('[jobs] failed', j?.id, e.message));

  queue.add('sync', {}, { repeat: { pattern: '0 * * * *' }, jobId: 'sync-schedules', removeOnComplete: 5 }).catch(swallow);
  scheduleAll().catch(swallow);
  return { queue, worker, scheduleDaily, scheduleAll, close: async () => { await worker.close(); await queue.close(); } };
}
