import DodoPayments from "dodopayments";
import { AccountError, SITE_URL } from "./accounts.ts";
import { adsOf, refreshAdPayment } from "./ads.ts";
import { prisma } from "./db.ts";
import type { Account, Subscription } from "./generated/prisma/client.ts";

/** Premium subscriptions, paid through Dodo Payments. */

/**
 * The plans on sale, each a subscription product at Dodo. Dodo charges the price on its product, so the
 * two must agree: `npm run dodo:setup -w backend` makes the products from this list. The pricing page shows them
 * from frontend/src/lib/plans.ts.
 */
export const PLANS = [
  { id: "2-weeks", label: "2 weeks", price: 18, renews: "every 2 weeks", count: 2, interval: "Week", env: "DODO_PRODUCT_2_WEEKS", recommended: false },
  { id: "1-month", label: "1 month", price: 30, renews: "a month", count: 1, interval: "Month", env: "DODO_PRODUCT_1_MONTH", recommended: true },
  { id: "3-months", label: "3 months", price: 60, renews: "every 3 months", count: 3, interval: "Month", env: "DODO_PRODUCT_3_MONTHS", recommended: false },
] as const;
export type PlanId = (typeof PLANS)[number]["id"];

const productOf = (plan: (typeof PLANS)[number]) => process.env[plan.env] || null;
const planOf = (productId: string) => PLANS.find((plan) => productOf(plan) === productId);

/** Whether the API key and all three products are set in .env. */
export const paymentsReady = () => Boolean(process.env.DODO_PAYMENTS_API_KEY) && PLANS.every(productOf);

let client: DodoPayments | null = null;
/** Test mode, with no real charges, unless .env says live_mode. */
export function dodo() {
  const baseURL = process.env.DODO_PAYMENTS_BASE_URL;
  client ??= new DodoPayments({
    bearerToken: process.env.DODO_PAYMENTS_API_KEY,
    webhookKey: process.env.DODO_PAYMENTS_WEBHOOK_KEY || null,
    ...(baseURL ? { baseURL } : { environment: process.env.DODO_PAYMENTS_ENVIRONMENT === "live_mode" ? "live_mode" as const : "test_mode" as const }),
  });
  return client;
}

/** Days premium lasts past the billing date, in case word of the renewal is late. */
const LATE_DAYS = 3;

/** Paid up, or past due: a renewal failed and Dodo is still within its grace period. */
export const givesPremium = (s: Pick<Subscription, "status" | "nextBillingAt">) =>
  s.status === "past_due" || (s.status === "active" && s.nextBillingAt.getTime() + LATE_DAYS * 86_400_000 > Date.now());

/** The account's subscription that gives premium now, if any. */
export async function premiumSubscription(accountId: bigint) {
  const all = await prisma.subscription.findMany({ where: { accountId }, orderBy: { nextBillingAt: "desc" } });
  return all.find(givesPremium) ?? null;
}

/** Premium we gave for free: a row in subscriptions whose id starts with "gift_". Dodo knows nothing of it, so it can't be renewed or cancelled. */
const isGift = (s: Subscription) => s.id.startsWith("gift_");

/** What we need of a subscription, from any of Dodo's answers. */
type DodoSubscription = Pick<DodoPayments.Subscription,
  "subscription_id" | "product_id" | "status" | "next_billing_date" | "cancel_at_next_billing_date" | "created_at" | "customer">;

/** Saves a subscription as Dodo describes it. Ones for other products, or other customers, aren't ours. */
async function save(s: DodoSubscription) {
  const plan = planOf(s.product_id);
  const account = plan && await prisma.account.findUnique({ where: { dodoCustomerId: s.customer.customer_id } });
  if (!plan || !account) return;
  const now = {
    plan: plan.id, status: s.status, nextBillingAt: new Date(s.next_billing_date), cancelAtPeriodEnd: s.cancel_at_next_billing_date,
  };
  await prisma.subscription.upsert({
    where: { id: s.subscription_id },
    create: { id: s.subscription_id, accountId: account.id, createdAt: new Date(s.created_at), ...now },
    update: now,
  });
}

/** Asks Dodo for the account's subscriptions: right after paying, its webhook may not have come yet. */
export async function refreshSubscriptions(account: Account) {
  if (!account.dodoCustomerId || !paymentsReady()) return;
  for await (const s of dodo().subscriptions.list({ customer_id: account.dodoCustomerId })) await save(s);
}

/** Starts a checkout and returns the Dodo page to pay on. `returnTo` is the page of the site to come back to. */
export async function startCheckout(account: Account, planId: PlanId, returnTo: string) {
  if (!paymentsReady()) throw new AccountError(503, "Payments aren’t open yet. Check back soon.");
  // Ask Dodo first: someone who just paid in another tab shouldn't pay twice.
  await refreshSubscriptions(account);
  if (await premiumSubscription(account.id)) throw new AccountError(409, "You already have premium. Reload the page to use it.");

  let customerId = account.dodoCustomerId;
  if (!customerId) {
    customerId = (await dodo().customers.create({ email: account.email, name: account.email })).customer_id;
    await prisma.account.update({ where: { id: account.id }, data: { dodoCustomerId: customerId } });
  }
  const back = new URL(returnTo, SITE_URL);
  const done = new URL(back);
  done.searchParams.set("checkout", "done");
  const session = await dodo().checkoutSessions.create({
    product_cart: [{ product_id: productOf(PLANS.find((p) => p.id === planId)!)!, quantity: 1 }],
    customer: { customer_id: customerId },
    return_url: done.href,
    cancel_url: back.href,
    metadata: { account_id: String(account.id) },
  });
  if (!session.checkout_url) throw new Error("Dodo Payments gave no checkout page.");
  return session.checkout_url;
}

/** Turns renewal off, keeping premium until the paid period ends, or back on. */
export async function setRenewal(account: Account, renew: boolean) {
  const subscription = await premiumSubscription(account.id);
  if (!subscription || isGift(subscription)) throw new AccountError(409, "You don’t have a subscription to change.");
  await save(await dodo().subscriptions.update(subscription.id, { cancel_at_next_billing_date: !renew }));
}

export class BadSignature extends Error {}

/**
 * A webhook from Dodo. Events can repeat or come out of order, so each is only a nudge: the state of the
 * subscription, or of the payment for an ad, is read from Dodo. A failure here makes Dodo send the event again.
 */
export async function handleWebhook(body: string, headers: Record<string, string>) {
  // Without the key nothing can be checked, so nothing is believed.
  if (!process.env.DODO_PAYMENTS_WEBHOOK_KEY) throw new BadSignature();
  let event;
  try {
    event = dodo().webhooks.unwrap(body, { headers });
  } catch {
    throw new BadSignature();
  }
  if (event.type === "payment.succeeded" || event.type === "refund.succeeded") {
    await refreshAdPayment((event.data as { payment_id: string }).payment_id);
  }
  if (!event.type.startsWith("subscription.")) return;
  const { subscription_id } = event.data as { subscription_id: string };
  await save(await dodo().subscriptions.retrieve(subscription_id));
}

/** The signed-in person, as the site shows them. */
export async function accountView(account: Account) {
  const [s, ads] = await Promise.all([premiumSubscription(account.id), adsOf(account.id)]);
  return {
    email: account.email,
    ads,
    subscription: s && !isGift(s) ? { plan: s.plan, renews: !s.cancelAtPeriodEnd, periodEndsAt: s.nextBillingAt.toISOString() } : null,
  };
}
