import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { test } from "node:test";
import express, { type ErrorRequestHandler, type Request } from "express";
import { AccountError } from "../src/errors.ts";
import { gate, perVisitor, visitorOf } from "../src/limits.ts";

const from = (headers: Record<string, string>) => visitorOf({ get: (name: string) => headers[name], ip: "10.0.0.1" } as unknown as Request);

test("the visitor is who the site says, not the hosts in between", () => {
  assert.equal(from({ "x-visitor": "203.0.113.7", "x-forwarded-for": "172.69.0.1" }), "203.0.113.7");
  assert.equal(from({ "x-forwarded-for": "198.51.100.2, 10.0.0.9" }), "198.51.100.2");
  assert.equal(from({}), "10.0.0.1");
});

test("addresses of one IPv6 network are one visitor", () => {
  const home = from({ "x-visitor": "2001:db8:1:2:aaaa:bbbb:cccc:dddd" });
  assert.equal(from({ "x-visitor": "2001:0DB8:1:2::5" }), home);
  assert.notEqual(from({ "x-visitor": "2001:db8:1:3::5" }), home);
  assert.equal(from({ "x-visitor": "2001:db8::1" }), "2001:db8:0:0::/64");
  assert.equal(from({ "x-visitor": "::ffff:203.0.113.7" }), "203.0.113.7");
});

test("a visitor over the limit waits, others don't", async (t) => {
  const onError: ErrorRequestHandler = (error, _req, res, _next) => { res.status(error instanceof AccountError ? error.status : 500).end(); };
  const site = express().post("/", perVisitor(3, 1), (_req, res) => { res.end(); }).use(onError).listen(0);
  t.after(() => site.close());
  await new Promise((resolve) => (site.listening ? resolve(null) : site.once("listening", resolve)));
  const post = (visitor: string) => fetch(`http://localhost:${(site.address() as AddressInfo).port}/`, { method: "POST", headers: { "x-visitor": visitor } });
  const statuses = [];
  for (let i = 0; i < 4; i++) statuses.push((await post("203.0.113.7")).status);
  assert.deepEqual(statuses, [200, 200, 200, 429]);
  assert.ok(Number((await post("203.0.113.7")).headers.get("retry-after")) > 50);
  assert.equal((await post("203.0.113.8")).status, 200);
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() + 61_000 });
  assert.equal((await post("203.0.113.7")).status, 200);
});

test("a gate keeps to its number, turns away what can't wait, and carries on after a failure", async () => {
  const run = gate(2, 3);
  let now = 0, most = 0;
  const work = (fail = false) => run(async () => {
    most = Math.max(most, ++now);
    await new Promise((resolve) => setTimeout(resolve, 5));
    now--;
    if (fail) throw new Error("failed");
    return "done";
  });
  const results = await Promise.allSettled([work(true), work(), work(true), work(), work(), work()]);
  assert.deepEqual(results.map((r) => r.status), ["rejected", "fulfilled", "rejected", "fulfilled", "fulfilled", "rejected"]);
  assert.equal((results[5] as PromiseRejectedResult).reason.status, 503);
  assert.deepEqual([most, await work()], [2, "done"]);
});
