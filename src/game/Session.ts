/** Which world a run happens in: the one named in the address if there is one, otherwise a new one each time. */
const address = new URLSearchParams(location.search);

/** Somewhere to keep a separate save, for trying things out: `?slot=name`. */
export const slot = address.get('slot') ?? '';

export const askedFor = (): string | null => new URLSearchParams(location.search).get('seed') || null;

export const nextSeed = (): string => askedFor() ?? Math.random().toString(36).slice(2, 8).padEnd(6, '0');

/** Name a world in the address, so it stays there from run to run. */
export function pin(seed: string): void {
  const url = new URL(location.href);
  url.searchParams.set('seed', seed);
  history.replaceState(null, '', url);
}
