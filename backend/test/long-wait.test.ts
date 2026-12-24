import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { readBoard } from "../src/import/ats.ts";
import { getJson, LongWait } from "../src/import/http.ts";

const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; });
const refused = (seconds: number) => new Response("", { status: 429, statusText: "Too Many Requests", headers: { "retry-after": String(seconds) } });

test("a server that asks for hours is not waited for", async () => {
  let asked = 0;
  globalThis.fetch = async () => { asked++; return refused(30_422); };
  await assert.rejects(getJson("https://example.com/jobs"), (error) => error instanceof LongWait && error.until > Date.now() + 30_000_000 && error.message.startsWith("429 "));
  assert.equal(asked, 1);
});

test("a server that asks for a moment is asked again", async () => {
  let asked = 0;
  globalThis.fetch = async () => (++asked === 1 ? refused(1) : Response.json({ ok: true }));
  assert.deepEqual(await getJson("https://example.com/jobs"), { ok: true });
  assert.equal(asked, 2);
});

test("Workable's jobs are still read while its newer API refuses, which is asked only once", async () => {
  let newer = 0;
  globalThis.fetch = async (url) => {
    if (String(url).includes("/api/v3/")) { newer++; return refused(30_422); }
    return Response.json({ name: "Acme", jobs: [{ title: "Engineer", shortcode: "A1", url: "https://apply.workable.com/j/A1", published_on: new Date().toISOString().slice(0, 10), telecommuting: true, city: "", state: "", country: "Germany" }] });
  };
  const started = Date.now();
  for (const token of ["zz-one", "zz-two", "zz-three"]) {
    assert.equal((await readBoard({ name: "Acme", ats: "workable", token })).length, 1);
  }
  assert.equal(newer, 1);
  // Spaced out by a second each, but never the hours it asked for.
  assert.ok(Date.now() - started < 10_000);
});
