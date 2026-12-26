/**
 * Keeps answers that are slow to work out. One older than `fresh` is still given at once, up to `keep`, while a new
 * one is worked out behind it: people wait only for an answer nobody has asked for in a while.
 */
export function remember<T>({ fresh, keep, max }: { fresh: number; keep: number; max: number }) {
  // Oldest first, so the ones to drop when it's full come first.
  const answers = new Map<string, { at: number; value: Promise<T>; old: boolean; renewing: boolean }>();

  function ask(key: string, read: () => Promise<T>) {
    const value = read();
    const answer = { at: Date.now(), value, old: false, renewing: false };
    answers.delete(key);
    if (answers.size >= max) answers.delete(answers.keys().next().value!);
    answers.set(key, answer);
    // A failed answer isn't kept.
    value.catch(() => { if (answers.get(key) === answer) answers.delete(key); });
    return value;
  }

  return {
    get(key: string, read: () => Promise<T>): Promise<T> {
      const hit = answers.get(key);
      const age = hit ? Date.now() - hit.at : Infinity;
      if (!hit || age >= keep) return ask(key, read);
      if ((hit.old || age >= fresh) && !hit.renewing) {
        hit.renewing = true;
        read().then(
          // Unless everything was forgotten meanwhile.
          (value) => { if (answers.get(key) === hit) void ask(key, () => Promise.resolve(value)); },
          (error) => { hit.renewing = false; console.error("Kept an earlier answer, a new one failed:", error); },
        );
      }
      return hit.value;
    },
    /** After an import: every answer is worked out again the next time it's asked for, and given as it is until then. */
    outdate() { for (const answer of answers.values()) answer.old = true; },
    clear() { answers.clear(); },
  };
}
