import { aiQuotaMonitor } from "./quotaMonitor.ts";

interface ProviderQueueConfig {
  maxConcurrent: number;
  minSpacingMs: number;
}

const DEFAULT_CONFIG: ProviderQueueConfig = {
  maxConcurrent: 2,
  minSpacingMs: 250,
};

const PROVIDER_QUEUE_CONFIG: Record<string, ProviderQueueConfig> = {
  "NASA POWER": { maxConcurrent: 1, minSpacingMs: 500 },
  "NASA NeoWs": { maxConcurrent: 1, minSpacingMs: 450 },
  "NASA Exoplanet Archive": { maxConcurrent: 1, minSpacingMs: 500 },
  "NASA DONKI": { maxConcurrent: 1, minSpacingMs: 450 },
  "Open-Meteo": { maxConcurrent: 2, minSpacingMs: 250 },
  "Open-Meteo CMIP6": { maxConcurrent: 1, minSpacingMs: 400 },
  "NOAA GML": { maxConcurrent: 2, minSpacingMs: 250 },
  "NOAA SWPC": { maxConcurrent: 2, minSpacingMs: 250 },
  "NASA GISS": { maxConcurrent: 1, minSpacingMs: 300 },
};

interface QueueEntry {
  task: () => void;
}

class ProviderQueueState {
  active = 0;
  lastRunAt = 0;
  waiters: QueueEntry[] = [];
}

const providerQueues = new Map<string, ProviderQueueState>();

function getQueueState(provider: string): ProviderQueueState {
  let state = providerQueues.get(provider);
  if (!state) {
    state = new ProviderQueueState();
    providerQueues.set(provider, state);
  }
  return state;
}

function scheduleNext(provider: string, cfg: ProviderQueueConfig): void {
  const state = getQueueState(provider);
  if (state.active >= cfg.maxConcurrent || state.waiters.length === 0) return;

  const elapsed = Date.now() - state.lastRunAt;
  const delay = Math.max(0, cfg.minSpacingMs - elapsed);

  const launch = () => {
    if (state.active >= cfg.maxConcurrent || state.waiters.length === 0) return;
    const next = state.waiters.shift();
    if (!next) return;
    state.active += 1;
    state.lastRunAt = Date.now();
    next.task();
  };

  if (delay > 0) {
    setTimeout(launch, delay);
  } else {
    launch();
  }
}

/**
 * Queues and paces outgoing HTTP calls per external scientific data provider
 * so concurrent user traffic never slams upstream NASA/NOAA/Caltech rate limits.
 */
export async function enqueueProviderRequest<T>(
  provider: string,
  fn: () => Promise<T>,
): Promise<T> {
  const cfg = PROVIDER_QUEUE_CONFIG[provider] ?? DEFAULT_CONFIG;
  const state = getQueueState(provider);

  return new Promise<T>((resolve, reject) => {
    state.waiters.push({
      task: () => {
        Promise.resolve()
          .then(fn)
          .then(
            (val) => {
              aiQuotaMonitor.recordProviderCall(provider, false);
              state.active = Math.max(0, state.active - 1);
              scheduleNext(provider, cfg);
              resolve(val);
            },
            (err) => {
              aiQuotaMonitor.recordProviderCall(provider, true);
              state.active = Math.max(0, state.active - 1);
              scheduleNext(provider, cfg);
              reject(err);
            },
          );
      },
    });

    scheduleNext(provider, cfg);
  });
}
