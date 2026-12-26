import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { setTimeout as wait } from "node:timers/promises";
import { remember } from "../src/remember.ts";

test("an old answer is given at once while one new one is worked out", async () => {
  const kept = remember<number>({ name: randomUUID(), fresh: 60_000, keep: 120_000, max: 10 });
  let reads = 0;
  const read = async () => { const n = ++reads; await wait(20); return n; };
  assert.deepEqual(await Promise.all([kept.get("a", read), kept.get("a", read)]), [1, 1]);
  kept.outdate();
  assert.deepEqual(await Promise.all([kept.get("a", read), kept.get("a", read)]), [1, 1]);
  await wait(50);
  assert.equal(reads, 2);
  assert.equal(await kept.get("a", read), 2);
  assert.equal(reads, 2);
});

test("an answer past keeping is waited for", async () => {
  const kept = remember<number>({ name: randomUUID(), fresh: 5, keep: 10, max: 10 });
  await kept.get("a", async () => 1);
  await wait(30);
  assert.equal(await kept.get("a", async () => 2), 2);
});

test("a failed answer isn't kept, and a failed renewal keeps the earlier one", async () => {
  const kept = remember<number>({ name: randomUUID(), fresh: 60_000, keep: 120_000, max: 10 });
  await assert.rejects(kept.get("a", async () => { throw new Error("no"); }));
  assert.equal(await kept.get("a", async () => 1), 1);
  kept.outdate();
  assert.equal(await kept.get("a", async () => { throw new Error("no"); }), 1);
  await wait(5);
  assert.equal(await kept.get("a", async () => 2), 1);
  await wait(5);
  assert.equal(await kept.get("a", async () => 3), 2);
});

// With a Redis it comes back from there instead.
test("the oldest answer goes when it's full", { skip: Boolean(process.env.REDIS_URL) }, async () => {
  const kept = remember<string>({ name: randomUUID(), fresh: 60_000, keep: 120_000, max: 2 });
  for (const key of ["a", "b", "c"]) await kept.get(key, async () => key);
  assert.equal(await kept.get("b", async () => "new"), "b");
  assert.equal(await kept.get("a", async () => "new"), "new");
});

// Only where there's a Redis, as on the server.
test("a new version starts with the answers in Redis, at their real age", { skip: !process.env.REDIS_URL }, async () => {
  await wait(1500); // connects
  const name = randomUUID();
  const before = remember<{ n: number }>({ name, fresh: 60_000, keep: 120_000, max: 10 });
  await before.get("a", async () => ({ n: 1 }));
  await wait(600);
  const after = remember<{ n: number }>({ name, fresh: 300, keep: 120_000, max: 10 });
  assert.deepEqual(await after.get("a", async () => ({ n: 2 })), { n: 1 });
  // Older than fresh, as its age came along: renewed behind the next one.
  assert.deepEqual(await after.get("a", async () => ({ n: 3 })), { n: 1 });
  await wait(20);
  assert.deepEqual(await after.get("a", async () => ({ n: 4 })), { n: 3 });
});
