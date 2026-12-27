import { Check, Lock, Minus } from "lucide-react";
import Link from "next/link";
import { InfoPage, infoMetadata } from "@/components/info-page";
import { JsonLd } from "@/components/json-ld";
import { PlanButton } from "@/components/premium";
import { PLANS, STARTING_PRICE } from "@/lib/plans";
import { SITE_NAME } from "@/lib/site";
import { faqLd } from "@/lib/structured-data";
import styles from "./page.module.css";

const PATH = "/pricing";

export const metadata = infoMetadata(PATH, `Pricing: Free to Search, Premium From $${PLANS[0].price} · ${SITE_NAME}`,
  `Searching and browsing jobs on ${SITE_NAME} is free. Premium starts at ${STARTING_PRICE} and opens full job descriptions, apply links, founder details and saved jobs.`);

/** What each side gets: true, false, or a word on how much. */
const COMPARED: { what: string; free: boolean | string; premium: boolean | string }[] = [
  { what: "Search, filter and browse every open job", free: true, premium: true },
  { what: "Pay, when the company publishes it", free: true, premium: true },
  { what: "Where each job hires, and the experience it asks for", free: true, premium: true },
  { what: "Job descriptions", free: "The opening", premium: "In full" },
  { what: "The apply link on every job", free: false, premium: true },
  { what: "The list of companies, and who’s hiring in each country and city", free: false, premium: true },
  { what: "Every open role at a company, with its website and careers page where we have them", free: false, premium: true },
  { what: "Founders, with their LinkedIn and X, where we’ve found them", free: false, premium: true },
  { what: "Saved jobs, on every device you use", free: false, premium: true },
];

const QUESTIONS = [
  { question: "Do the plans differ in what they include?", answer: "No. Every plan opens all of premium. The only difference is how long it lasts before it renews, and the longer plans cost less per week." },
  { question: "Does it renew by itself?", answer: "Yes, at the same price, until you turn renewal off. You can do that from your account at any time." },
  { question: "What happens when I cancel?", answer: "You keep premium until the end of the time you’ve paid for. After that you’re back on the free plan and aren’t charged again." },
  { question: "Is tax included?", answer: "Prices are in US dollars, before tax. If tax applies where you live, the checkout page adds it and shows the total before you pay." },
  { question: "How do I pay?", answer: "Through Dodo Payments, on its own secure checkout page. You’ll need a free account first, so your premium works on any device you sign in on." },
  { question: "Does premium help me get hired?", answer: `It gets you to the company’s own application, with everything the company wrote about the job. ${SITE_NAME} isn’t a recruiter, so who gets hired is up to the company.` },
];

function Has({ value }: { value: boolean | string }) {
  if (typeof value === "string") return value;
  const Icon = value ? Check : Minus;
  return <><Icon size={20} strokeWidth={value ? 3 : 2} className={value ? styles.yes : styles.no} aria-hidden /><span className="visually-hidden">{value ? "Yes" : "No"}</span></>;
}

export default function PricingPage() {
  return (
    <InfoPage path={PATH} name="Pricing" title="Look around for free. Go premium to apply.">
      <JsonLd data={faqLd(QUESTIONS)} />
      <p>Searching and browsing cost nothing, and you don’t need an account. Premium opens the full description and the apply link on every job.</p>

      <section aria-labelledby="plans" className={styles.plans}>
        <h2 id="plans" className="visually-hidden">Premium plans</h2>
        <ul>
          {PLANS.map((plan) => (
            <li key={plan.id} className={plan.recommended ? styles.recommended : undefined}>
              <h3>{plan.label} {plan.recommended && <span>Recommended</span>}</h3>
              <p className={styles.price}>${plan.price}</p>
              <p>{plan.about}</p>
              <PlanButton plan={plan.id} className={`button ${styles.get}`}>Get {plan.label}</PlanButton>
              <p className={styles.renews}>Renews at ${plan.price} {plan.renews}</p>
            </li>
          ))}
        </ul>
        <p className={styles.secure}><Lock size={15} aria-hidden /> Cancel anytime. Secure checkout by Dodo Payments, plus tax where it applies.</p>
      </section>

      <section aria-labelledby="compare">
        <h2 id="compare">What’s free and what’s premium</h2>
        <table className={styles.compare}>
          <thead><tr><td /><th scope="col">Free</th><th scope="col">Premium</th></tr></thead>
          <tbody>
            {COMPARED.map(({ what, free, premium }) => (
              <tr key={what}><th scope="row">{what}</th><td><Has value={free} /></td><td><Has value={premium} /></td></tr>
            ))}
          </tbody>
        </table>
        <p>Not ready to pay? <Link href="/jobs">Browse the open jobs</Link> first.</p>
      </section>

      <section aria-labelledby="questions">
        <h2 id="questions">Before you pay</h2>
        <dl className={styles.questions}>
          {QUESTIONS.map(({ question, answer }) => <div key={question}><dt>{question}</dt><dd>{answer}</dd></div>)}
        </dl>
      </section>
    </InfoPage>
  );
}
