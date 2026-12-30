import type { Jobs } from './jobs';

interface Order { job: keyof Jobs; what: unknown; done: (out: never) => void }

/** Slow things are made here, away from the thread that draws the game, so that nothing freezes while they are. Each bench does one thing at a time, in order. */
class Bench {
  private worker: Worker | null = null;
  private orders = new Map<number, Order>();
  private count = 0;

  ask<J extends keyof Jobs>(job: J, what: Parameters<Jobs[J]>[0]): Promise<ReturnType<Jobs[J]>> {
    return new Promise((done) => {
      const id = this.count++;
      this.orders.set(id, { job, what, done });
      if (!this.worker && id === 0) this.open();
      this.worker?.postMessage({ id, job, what });
    });
  }
  private open(): void {
    try {
      this.worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
      this.worker.onmessage = (e: MessageEvent<{ id: number; out: never }>) => { const o = this.orders.get(e.data.id); this.orders.delete(e.data.id); o?.done(e.data.out); };
      this.worker.onerror = (e) => { console.warn('Making things in the page instead', e.message); this.worker?.terminate(); this.worker = null; void this.byHand(); };
    } catch { void this.byHand(); }
  }
  /** Where the browser will not have it: here, one at a time, with room between for the game. */
  private async byHand(): Promise<void> {
    const { JOBS } = await import('./jobs');
    for (;;) {
      const next = this.orders.entries().next();
      if (next.done) { await new Promise((r) => setTimeout(r, 200)); continue; }
      const [id, { job, what, done }] = next.value;
      this.orders.delete(id);
      done((JOBS[job] as (what: unknown) => never)(what));
      await new Promise((r) => setTimeout(r, 60));
    }
  }
}
/** So that none of these waits for another. */
export const benches = { sounds: new Bench(), bodies: new Bench(), dead: new Bench(), faces: new Bench() };
