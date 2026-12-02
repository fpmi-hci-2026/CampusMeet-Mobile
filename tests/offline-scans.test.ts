import { beforeEach, describe, expect, it, vi } from 'vitest';

// In-memory AsyncStorage and a controllable API: the offline check-in flow is tested without a device.
const memory = new Map<string, string>();
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: async (k: string) => memory.get(k) ?? null,
    setItem: async (k: string, v: string) => void memory.set(k, v),
    removeItem: async (k: string) => void memory.delete(k),
    multiSet: async (pairs: [string, string][]) => pairs.forEach(([k, v]) => memory.set(k, v)),
  },
}));

const post = vi.fn();
const get = vi.fn();
class ApiError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message);
  }
}
vi.mock('@/lib/api', () => ({
  api: { post: (...a: unknown[]) => post(...a), get: (...a: unknown[]) => get(...a) },
  isNetworkError: (e: unknown) => e instanceof ApiError && e.code === 'NETWORK_ERROR',
  newIdempotencyKey: () => `scan-${Math.random().toString(36).slice(2)}`,
}));

const { downloadManifest, loadQueue, scan, syncQueue } = await import('@/lib/offline-scans');

const manifest = {
  event_id: 'ev-1',
  generated_at: '2026-12-05T08:00:00Z',
  valid_until: '2026-12-05T20:00:00Z',
  tickets: [
    { ticket_id: 't1', ticket_code: 'DEMO-AAA', status: 'registered', qr_payload: 'v1.t1.u1.sig' },
    { ticket_id: 't2', ticket_code: 'DEMO-BBB', status: 'registered', qr_payload: 'v1.t2.u2.sig' },
  ],
};
const offline = () => Promise.reject(new ApiError(0, 'NETWORK_ERROR', 'offline'));

describe('volunteer check-in that survives bad Wi-Fi', () => {
  beforeEach(async () => {
    memory.clear();
    post.mockReset();
    get.mockReset().mockResolvedValue(manifest);
    await downloadManifest('ev-1');
  });

  it('grants online when the API accepts the scan and queues nothing', async () => {
    post.mockResolvedValue({});
    expect(await scan('ev-1', 'v1.t1.u1.sig')).toEqual({ kind: 'granted', mode: 'online' });
    expect(await loadQueue('ev-1')).toEqual([]);
  });

  it('maps online denials to readable reasons', async () => {
    post.mockRejectedValue(new ApiError(409, 'DENIED_ALREADY_USED', 'used'));
    expect(await scan('ev-1', 'v1.t1.u1.sig')).toEqual({ kind: 'denied', reason: 'Билет уже использован', mode: 'online' });
  });

  it('falls back to the manifest offline, queues the scan and blocks a second use', async () => {
    post.mockImplementation(offline);
    expect(await scan('ev-1', 'v1.t1.u1.sig')).toMatchObject({ kind: 'granted', mode: 'offline' });
    expect(await scan('ev-1', 'v1.t1.u1.sig')).toMatchObject({ kind: 'denied', reason: 'Билет уже использован' });
    expect(await scan('ev-1', 'DEMO-BBB')).toMatchObject({ kind: 'granted' });
    expect((await loadQueue('ev-1')).map((s) => s.scanned_payload)).toEqual(['v1.t1.u1.sig', 'DEMO-BBB']);
  });

  it('syncs the queue in one batch and clears it', async () => {
    post.mockImplementation(offline);
    await scan('ev-1', 'v1.t1.u1.sig');
    post.mockReset().mockResolvedValue({ received: 1, granted: 1 });

    expect(await syncQueue('ev-1', 'device-1')).toEqual({ received: 1, granted: 1 });
    expect(post).toHaveBeenCalledWith('/events/ev-1/check-in-batches', expect.objectContaining({ device_id: 'device-1', scans: [expect.objectContaining({ scanned_payload: 'v1.t1.u1.sig' })] }));
    expect(await loadQueue('ev-1')).toEqual([]);
    expect(await syncQueue('ev-1')).toEqual({ received: 0, granted: 0 });
  });
});
