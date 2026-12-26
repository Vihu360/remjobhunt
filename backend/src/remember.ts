import { forgetStored, readStored, store } from "./redis.ts";

/**
 * Keeps answers that are slow to work out, here and in Redis. One older than `fresh` is still given at once, up to
 * `keep`, while a new one is worked out behind it: people wait only for an answer nobody has asked for in a while.
 * What `T` holds has to survive JSON: text for dates, no bigint.
 */
export function remember<T>({ name, fresh, keep, max }: { name: string; fresh: number; keep: number; max: number }) {
  // Oldest first, so the ones to drop when it's full come first.
  const answers = new Map<string, { at: number; value: Promise<T>; old: boolean; renewing: boolean }>();
  /** The last import: answers in Redis from before it are old, whatever their age. */
  let outdatedAt = 0;

  function put(key: string, at: number, value: Promise<T>) {
    const answer = { at, value, old: false, renewing: false };
    answers.delete(key);
    if (answers.size >= max) answers.delete(answers.keys().next().value!);
    answers.set(key, answer);
    // A failed answer isn't kept.
    value.catch(() => { if (answers.get(key) === answer) answers.delete(key); });
    return answer;
  }

  /** An answer from Redis keeps its age. */
  function ask(key: string, read: () => Promise<T>) {
    const stored = readStored<T>(`${name}:${key}`).then((found) => (found && Date.now() - found.at < keep ? found : null));
    const answer = put(key, Date.now(), stored.then(async (found) => {
      if (found) return found.value;
      const at = Date.now();
      const value = await read();
      store(`${name}:${key}`, { at, value }, keep);
      return value;
    }));
    void stored.then((found) => { if (found) Object.assign(answer, { at: found.at, old: found.at < outdatedAt }); });
    return answer.value;
  }

  return {
    get(key: string, read: () => Promise<T>): Promise<T> {
      const hit = answers.get(key);
      const age = hit ? Date.now() - hit.at : Infinity;
      if (!hit || age >= keep) return ask(key, read);
      if ((hit.old || age >= fresh) && !hit.renewing) {
        hit.renewing = true;
        const at = Date.now();
        read().then(
          (value) => {
            // Unless everything was forgotten meanwhile.
            if (answers.get(key) !== hit) return;
            put(key, at, Promise.resolve(value));
            store(`${name}:${key}`, { at, value }, keep);
          },
          (error) => { hit.renewing = false; console.error("Kept an earlier answer, a new one failed:", error); },
        );
      }
      return hit.value;
    },
    /** After an import: every answer is worked out again the next time it's asked for, and given as it is until then. */
    outdate() {
      outdatedAt = Date.now();
      for (const answer of answers.values()) answer.old = true;
    },
    /** For tests. */
    clear() { answers.clear(); forgetStored(); },
  };
}
