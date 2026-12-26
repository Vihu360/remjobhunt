/**
 * Tells the site that something it keeps copies of has changed (frontend/src/app/revalidate/route.ts). Without
 * REVALIDATE_SECRET, or when the site can't be reached, its copies renew by the clock instead: nothing waits for this.
 */
export async function tellSite(...tags: ("jobs" | "places" | "ads")[]) {
  const { SITE_URL, REVALIDATE_SECRET } = process.env;
  if (!SITE_URL || !REVALIDATE_SECRET) return;
  try {
    const response = await fetch(new URL("/revalidate", SITE_URL), {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${REVALIDATE_SECRET}` },
      body: JSON.stringify({ tags }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) console.error(`The site answered ${response.status} when told that ${tags.join(", ")} changed`);
  } catch (error) {
    console.error("Could not tell the site that something changed:", error);
  }
}
