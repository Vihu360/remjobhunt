import assert from "node:assert/strict";
import { after, test } from "node:test";
import sharp from "sharp";
import { download, isInside, smallPicture } from "../src/company-logo.ts";
import { prisma } from "../src/db.ts";
import { logoInPage } from "../src/import/logos.ts";

after(() => prisma.$disconnect());

test("only fetches from the open internet", async () => {
  for (const address of ["127.0.0.1", "10.1.2.3", "169.254.169.254", "172.18.0.2", "192.168.1.1", "::1", "::ffff:127.0.0.1", "fd00::1"]) assert.ok(isInside(address), address);
  for (const address of ["1.1.1.1", "172.32.0.1", "2606:4700::1111"]) assert.ok(!isInside(address), address);
  for (const url of ["http://example.com/a.png", "https://127.0.0.1/a.png", "https://[::1]/a.png", "https://2130706433/a.png", "https://localhost/a.png"]) await assert.rejects(download(url), url);
});

test("makes any picture a small WebP", async () => {
  const drawing = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="900" height="300"><script>alert(1)</script><rect width="900" height="300" fill="red"/></svg>');
  const { format, width, height } = await sharp(await smallPicture(drawing)).metadata();
  assert.deepEqual([format, width, height], ["webp", 192, 64]);
  await assert.rejects(smallPicture(Buffer.from("<html>Not found</html>")));
});

test("a hiring system's own mark isn't the company's logo", () => {
  const page = "https://acme.jobs.personio.de/";
  assert.equal(logoInPage('<link rel="apple-touch-icon" href="https://assets.cdn.personio.de/build/client/img/brandmark.png">', page), null);
  assert.equal(logoInPage('<img class="logo" src="https://jobs.lever.co/img/lever-logo-refresh.svg"><link rel="apple-touch-icon" href="https://acme.com/icon.png">', page), "https://acme.com/icon.png");
});
