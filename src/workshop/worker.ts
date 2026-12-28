import { handed, JOBS, type Jobs } from './jobs';

onmessage = (e: MessageEvent<{ id: number; job: keyof Jobs; what: never }>) => {
  const { id, job, what } = e.data, out = (JOBS[job] as (what: never) => ReturnType<Jobs[keyof Jobs]>)(what);
  (postMessage as (m: unknown, handed: ArrayBuffer[]) => void)({ id, out }, handed(out));
};
