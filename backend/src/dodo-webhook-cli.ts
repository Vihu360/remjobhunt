import type { WebhookEventType } from "dodopayments/resources/webhook-events";
import { SITE_URL } from "./accounts.ts";
import { dodo } from "./payments.ts";

/**
 * Tells Dodo Payments to send its webhooks to the site, and prints the line to put in .env. Run once for
 * test mode and once for live. Running it again for the same address updates that webhook.
 */
const EVENTS: WebhookEventType[] = [
  "subscription.active", "subscription.renewed", "subscription.on_hold", "subscription.past_due", "subscription.paused", "subscription.unpaused",
  "subscription.cancelled", "subscription.failed", "subscription.expired", "subscription.plan_changed", "subscription.updated",
  // Ads: one payment each.
  "payment.succeeded", "refund.succeeded",
];
function stop(message: string): never {
  console.error(message);
  process.exit(1);
}

if (!process.env.DODO_PAYMENTS_API_KEY) stop("Set DODO_PAYMENTS_API_KEY in backend/.env first (Dodo dashboard, Developer, API keys).");
const site = URL.parse(process.argv[2] ?? SITE_URL);
if (site?.protocol !== "https:" || !site.hostname.includes(".")) {
  stop("Dodo can only reach a site that's online. Give its address: npm run dodo:webhook -w backend -- https://yoursite.com");
}
const url = new URL("/api/webhooks/dodo", site).href;

let id: string | undefined;
for await (const webhook of dodo().webhooks.list()) if (webhook.url === url) id = webhook.id;
if (id) await dodo().webhooks.update(id, { filter_types: EVENTS, disabled: false });
else id = (await dodo().webhooks.create({ url, filter_types: EVENTS, description: "Premium plans and ads" })).id;
const { secret } = await dodo().webhooks.retrieveSecret(id);

console.log(`Dodo sends ${process.env.DODO_PAYMENTS_ENVIRONMENT === "live_mode" ? "LIVE" : "test"} payments to ${url}\n`);
console.log(`DODO_PAYMENTS_WEBHOOK_KEY=${secret}`);
