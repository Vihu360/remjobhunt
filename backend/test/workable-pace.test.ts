import assert from "node:assert/strict";
import { afterEach, mock, test } from "node:test";
import { LongWait } from "../src/import/http.ts";
import { workableJson } from "../src/import/readers.ts";

afterEach(() => mock.restoreAll());
const pace = { gapMs: 0, slowGapMs: 0, restMs: 1, quietMs: 0 };
const answer = (status: number, headers: Record<string, string> = {}) =>
  new Response("{}", { status, headers: { "content-type": "application/json", ...headers } });

test("asks Workable one request at a time, spaced out", async () => {
  let open = 0;
  const at: number[] = [];
  mock.method(globalThis, "fetch", async () => {
    assert.equal(++open, 1);
    at.push(performance.now());
    await new Promise((resolve) => setTimeout(resolve, 5));
    open--;
    return answer(200);
  });
  await Promise.all([1, 2, 3].map((n) => workableJson(`https://example.com/${n}`, undefined, { ...pace, gapMs: 40 })));
  assert.equal(at.length, 3);
  assert.ok(at[1] - at[0] >= 38 && at[2] - at[1] >= 38);
});

test("after a refusal nothing else is asked until the rest is over, then the same request goes again", async () => {
  const asked: [string, number][] = [];
  mock.method(globalThis, "fetch", async (url: string) => {
    asked.push([url, performance.now()]);
    return answer(asked.length === 1 ? 429 : 200, { "retry-after": "0" });
  });
  await Promise.all(["a", "b"].map((name) => workableJson(name, undefined, { ...pace, restMs: 60 })));
  assert.deepEqual(asked.map(([url]) => url), ["a", "a", "b"]);
  assert.ok(asked[1][1] - asked[0][1] >= 55);
});

test("gives up after three refusals, and at once when told to wait long", async () => {
  let calls = 0;
  mock.method(globalThis, "fetch", async () => (calls++, answer(429)));
  await assert.rejects(workableJson("x", undefined, pace), /^Error: 429 /);
  assert.equal(calls, 3);
  mock.restoreAll();
  mock.method(globalThis, "fetch", async () => answer(429, { "retry-after": "3550" }));
  await assert.rejects(workableJson("x", undefined, pace), LongWait);
});

test("slows down after a refusal, until Workable has been left alone for a while", async () => {
  const at: number[] = [];
  mock.method(globalThis, "fetch", async () => (at.push(performance.now()), answer(at.length === 1 ? 429 : 200)));
  const slow = { gapMs: 0, slowGapMs: 60, restMs: 1, quietMs: 150 };
  await Promise.all(["a", "b"].map((name) => workableJson(name, undefined, slow)));
  assert.ok(at[2] - at[1] >= 55);
  await new Promise((resolve) => setTimeout(resolve, 200));
  await Promise.all(["c", "d"].map((name) => workableJson(name, undefined, slow)));
  assert.ok(at[4] - at[3] < 50);
});
