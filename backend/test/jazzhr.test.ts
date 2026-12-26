import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { readBoard, type KnownJobs } from "../src/import/ats.ts";
import { boardInUrl } from "../src/import/commoncrawl.ts";
import { JAZZ_MAX, jazzList, jazzWorkplace } from "../src/import/readers.ts";

const row = (id: string, title: string, where: string, department = "") => `<li class="list-group-item"><h3 class='list-group-item-heading'>
  <a href="http://acme.applytojob.com/apply/${id}/A-Job"> ${title} </a></h3><ul class='list-inline list-group-item-text'>
  <li><i class='fa fa-map-marker'></i>${where}</li>${department && `<li><i class='fa fa-sitemap'></i>${department}</li>`}</ul></li>`;
const page = (date: string | null) => `<script type="application/ld+json">${JSON.stringify({
  "@type": "JobPosting", datePosted: date ?? undefined, description: "<p>The work</p>", employmentType: "FULL_TIME", applicantLocationRequirements: { "@type": "Country", name: "CA" },
  hiringOrganization: { name: "Acme" }, baseSalary: { currency: "USD", value: { unitText: "YEAR", minValue: 90000, maxValue: 120000 } },
})}</script>`;
const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);

const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; });
/** Answers for acme's JazzHR pages; returns the addresses asked for. */
function serve(list: string, job: (id: string) => string) {
  const asked: string[] = [];
  globalThis.fetch = (async (input: string | URL | Request) => {
    const url = String(input);
    asked.push(url);
    const response = new Response(url.endsWith("/apply") ? list : job(url.split("/")[4]));
    Object.defineProperty(response, "url", { value: url });
    return response;
  }) as typeof fetch;
  return asked;
}
const board = { name: "Acme", ats: "jazzhr" as const, token: "acme" };

test("names a JazzHR board in URLs, and reads its list", () => {
  assert.equal(boardInUrl("jazzhr", "https://acme.applytojob.com/apply/3JP8/Designer"), "acme");
  assert.equal(boardInUrl("jazzhr", "https://www.applytojob.com/"), null);
  assert.deepEqual(jazzList(row("3JP8", "Sales &amp; Support", "Remote", "Sales"), "acme"),
    [{ id: "3JP8", url: "https://acme.applytojob.com/apply/3JP8/A-Job", title: "Sales & Support", where: "Remote", department: "Sales" }]);
});

test("takes only remote desk jobs and hybrid office ones", () => {
  const takes = (title: string, where: string, department = "") => jazzWorkplace({ title, where, department });
  assert.equal(takes("Frontend Engineer", "Remote"), "remote");
  assert.equal(takes("Marketing Manager (Hybrid)", "Denver, CO"), "hybrid");
  assert.equal(takes("Frontend Engineer", "Denver, CO"), null);
  assert.equal(takes("Box Truck Driver", "Remote"), null);
  assert.equal(takes("Travel Nurse (Hybrid)", "Denver, CO"), null);
  assert.equal(takes("Account Executive - 1099 Independent Contractor", "Remote"), null);
  assert.equal(takes("Life Insurance Agent", "Remote"), null);
});

test("opens only the jobs it takes, and keeps the first date it saw", async () => {
  const asked = serve(row("a1", "Backend Engineer", "Remote") + row("a2", "Warehouse Associate", "Dallas, TX") + row("a3", "Product Designer", "Remote"), () => page(daysAgo(1)));
  const known: KnownJobs = new Map([["a3", { description: ["Old text"], hiresIn: "Remote", postedAt: new Date(Date.now() - 9 * 86_400_000).toISOString(), salary: null, savedType: "Part-time" }]]);
  const jobs = await readBoard(board, known);
  assert.deepEqual(asked, ["https://acme.applytojob.com/apply", "https://acme.applytojob.com/apply/a1/A-Job"]);
  const [saved, fresh] = jobs;
  assert.deepEqual([saved.id, saved.postedAt, saved.type, saved.description], ["jazzhr-acme-a3", known.get("a3")!.postedAt, "Part-time", ["Old text"]]);
  assert.deepEqual([fresh.id, fresh.hiresIn, fresh.type, fresh.salary?.max], ["jazzhr-acme-a1", "Remote, Canada", "Full-time", 120000]);
});

test("shows no more than its share from one company, and doesn't ask for undated jobs twice", async () => {
  const many = Array.from({ length: JAZZ_MAX + 5 }, (_, i) => row(`b${i}`, `Software Engineer ${i}`, "Remote")).join("");
  serve(many, () => page(daysAgo(2)));
  assert.equal((await readBoard({ ...board, token: "many" })).length, JAZZ_MAX);

  const asked = serve(row("c1", "Data Analyst", "Remote"), () => page(null));
  assert.equal((await readBoard({ ...board, token: "undated" })).length, 0);
  assert.equal((await readBoard({ ...board, token: "undated" })).length, 0);
  assert.equal(asked.filter((url) => url.includes("c1")).length, 1);
});
