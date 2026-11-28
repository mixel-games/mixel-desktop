export function pending<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}

/** One selected Windows sandbox owner. A replacement waits for its predecessor to release its grants. */
export class WarmDeepSeekSelection<T extends { close(): Promise<void> }> {
  #current?: { key: string; ready: Promise<T>; retiring: Promise<void>; preparation: AbortController };
  #retired: Promise<void> = Promise.resolve();

  get selected() {
    return this.#current !== undefined;
  }

  get(key: string) {
    return this.#current?.key === key ? this.#current.ready : undefined;
  }

  select(key: string | null, open?: (signal: AbortSignal) => Promise<T>, replace = false): Promise<void> {
    const old = this.#current;
    if (!replace && old && old.key === key) return old.retiring;
    this.#current = undefined;
    if (old) {
      old.preparation.abort();
      this.#retired = old.retiring.then(() =>
        old.ready.then(
          (worker) => worker.close(),
          () => {},
        ),
      );
    }
    const retiring = this.#retired;
    if (key && open) {
      const preparation = new AbortController();
      const ready = retiring.then(() => open(preparation.signal));
      const entry = { key, ready, retiring, preparation };
      this.#current = entry;
      void ready.catch(() => {
        if (this.#current === entry) this.#current = undefined;
      });
    }
    return retiring;
  }
}
