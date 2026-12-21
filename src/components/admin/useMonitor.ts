import { useQuery } from '@tanstack/react-query';
import { admin, operations, type Account, type Directory, type Service } from './control';
import { useAccess } from './context';
import { recentlyActive } from './services';

export type Presence = { last_login?: string; last_seen?: string; online: boolean };
type Snapshot = {
  online: number;
  now: string;
  accounts: Record<string, Presence>;
  connections?: number;
  capacity?: number;
  transactions?: number;
  active?: number;
  waiting?: number;
  pending?: number;
  speed?: { samples: number; ms: number | null };
};

// Use the existing activity index until the expanded monitor is deployed.
// Walk only pages containing recent accounts. Deduplicate across changing page boundaries.
async function previousMonitor() {
  const started = performance.now();
  const { now, paused } = await admin<Service>('site');
  const latency = Math.round(performance.now() - started);
  const accounts: Record<string, Presence> = {};
  for (let page = 0; ; page++) {
    const list = await admin<Directory>('list', undefined, { sort: 'activity', page });
    let done = false;
    for (const u of list.items) {
      if (!recentlyActive(u.last_seen, now)) {
        done = true;
        break;
      }
      if (!u.blocked && (!paused || u.admin)) accounts[u.id] = { last_seen: u.last_seen, online: true };
    }
    if (done || !list.items.length || (page + 1) * 20 >= list.count) break;
  }
  return { online: Object.keys(accounts).length, now, accounts, latency } as Snapshot & { latency: number };
}
export function useMonitor(items?: Account[], enabled = true) {
  const connected = !!useAccess()?.access.ops;
  const ids = items?.map((x) => x.id) ?? [];
  return useQuery({
    queryKey: ['oz-admin', 'monitor', connected, connected ? ids : []],
    queryFn: async () => {
      if (!connected) return previousMonitor();
      const start = performance.now();
      const result = await operations<Snapshot>('monitor', undefined, { ids });
      return { ...result, latency: Math.round(performance.now() - start) };
    },
    enabled,
    refetchInterval: connected ? 15000 : 30000,
    retry: 1,
    gcTime: 0,
  });
}
