import { AD_DAYS, AD_PRICE, AD_PRODUCT_ENV } from "./ads.ts";
import { dodo, PLANS } from "./payments.ts";

/** Makes the products of the premium plans and the ad slots at Dodo Payments, and prints the lines to put in .env. Run once for test mode and once for live. */
if (!process.env.DODO_PAYMENTS_API_KEY) {
  console.error("Set DODO_PAYMENTS_API_KEY in backend/.env first (Dodo dashboard, Developer, API keys).");
  process.exit(1);
}
console.log(`Making products in ${process.env.DODO_PAYMENTS_ENVIRONMENT === "live_mode" ? "LIVE" : "test"} mode.\n`);
const products = [
  ...PLANS.map((plan) => ({
    env: plan.env, name: `RemjobHunt Premium, ${plan.label}`,
    description: "Full descriptions, apply links, company links and founder details on every job, and saved jobs.",
    price: {
      type: "recurring_price" as const, currency: "USD" as const, price: plan.price * 100,
      payment_frequency_count: plan.count, payment_frequency_interval: plan.interval,
      // Renews until cancelled: 20 years is the longest Dodo allows.
      subscription_period_count: 20, subscription_period_interval: "Year" as const,
    },
  })),
  {
    env: AD_PRODUCT_ENV, name: `RemjobHunt ad slot, ${AD_DAYS} days`, description: `Your brand’s ad on the RemjobHunt jobs page for ${AD_DAYS} days. Paid once.`,
    price: { type: "one_time_price" as const, currency: "USD" as const, price: AD_PRICE * 100 },
  },
];
for (const plan of products) {
  if (process.env[plan.env]) {
    console.log(`# ${plan.env} is already set: skipped`);
    continue;
  }
  const product = await dodo().products.create({
    name: plan.name,
    description: plan.description,
    tax_category: "saas",
    price: plan.price,
  });
  console.log(`${plan.env}=${product.product_id}`);
}
