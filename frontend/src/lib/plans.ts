/** The premium plans, as the pages written ahead of time show them. The API's PLANS (backend/src/payments.ts) is what's charged: change both. */
export const PLANS = [
  { id: "2-weeks", label: "2 weeks", price: 18, renews: "every 2 weeks", about: "For a short, focused search.", recommended: false },
  { id: "1-month", label: "1 month", price: 30, renews: "a month", about: "Time to apply, interview and hear back.", recommended: true },
  { id: "3-months", label: "3 months", price: 60, renews: "every 3 months", about: "Works out at $20 a month.", recommended: false },
];

/** "$18 for two weeks" */
export const STARTING_PRICE = `$${PLANS[0].price} for two weeks`;
