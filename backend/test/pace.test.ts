import assert from "node:assert/strict";
import { afterEach, mock, test } from "node:test";
import { getJson, Pace } from "../src/import/http.ts";

afterEach(() => {
  mock.timers.reset();
  mock.restoreAll();
});

/** Runs on a clock moved by hand, a step at a time, so the times are exact. */
async function until(ms: number) {
  for (let passed = 0; passed < ms; passed += 10) {
    await new Promise((resolve) => setImmediate(resolve));
    mock.timers.tick(10);
  }
  await new Promise((resolve) => setImmediate(resolve));
}

test("requests to a paced system start apart, without waiting for each other's answers", async () => {
  mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const at: number[] = [];
  let answered = 0;
  mock.method(globalThis, "fetch", async () => {
    at.push(Date.now());
    await new Promise((resolve) => setTimeout(resolve, 500));
    answered++;
    return Response.json({});
  });
  const pace = new Pace({ gapMs: 40, slowGapMs: 40, restMs: 0, slowMs: 0 });
  const all = Promise.all([1, 2, 3].map((n) => getJson(`https://example.com/${n}`, undefined, pace)));
  await until(300);
  assert.deepEqual(at, [0, 40, 80]);
  assert.equal(answered, 0);
  await until(400);
  await all;
});

test("a refusal makes every request rest, then go slower for a while", async () => {
  mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const at: number[] = [];
  mock.method(globalThis, "fetch", async () => {
    at.push(Date.now());
    return at.length === 1 ? new Response("", { status: 429 }) : Response.json({});
  });
  const pace = new Pace({ gapMs: 30, slowGapMs: 100, restMs: 200, slowMs: 250 });
  const all = Promise.all(["a", "b", "c", "d", "e"].map((name) => getJson(name, undefined, pace)));
  await until(1500);
  await all;
  // One refused at 0; the five then go from 200 on, 100 apart until 450, then 30 apart.
  assert.deepEqual(at, [0, 200, 300, 400, 500, 530]);
});
