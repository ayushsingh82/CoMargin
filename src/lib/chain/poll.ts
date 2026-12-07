import { isTransient, patient } from "./client";
import { setLagging } from "./store";

const RETRY_CAP_MS = 5_000;

const inflight = new Map<string, Promise<unknown>>();

export function once<T>(key: string, task: () => Promise<T>): Promise<T> {
  const running = inflight.get(key) as Promise<T> | undefined;
  if (running) return running;
  const run = task().finally(() => inflight.delete(key));
  inflight.set(key, run);
  return run;
}

export function keepFresh(channel: string, every: number, task: (alive: () => boolean) => Promise<void>) {
  let stopped = false;
  let waiting = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const alive = () => !stopped;

  const cycle = async () => {
    timer = undefined;
    if (stopped) return;
    if (document.hidden) {
      waiting = true;
      return;
    }
    try {
      await patient(() => task(alive), {
        attempts: Number.POSITIVE_INFINITY,
        retry: isTransient,
        alive,
        maxDelay: RETRY_CAP_MS,
        onRetry: (attempt) => {
          if (attempt >= 1) setLagging(channel, true);
        },
      });
    } catch {}
    if (stopped) return;
    setLagging(channel, false);
    timer = setTimeout(cycle, every);
  };

  const wake = () => {
    if (document.hidden || !waiting || stopped) return;
    waiting = false;
    void cycle();
  };

  document.addEventListener("visibilitychange", wake);
  void cycle();

  return () => {
    stopped = true;
    if (timer) clearTimeout(timer);
    document.removeEventListener("visibilitychange", wake);
    setLagging(channel, false);
  };
}
