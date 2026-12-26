/** What happened, as it's named in PostHog. Page views and plain clicks are recorded without being listed here. */
export type TrackedEvent =
  // Looking for a job
  | "search_submitted" | "jobs_filtered" | "companies_filtered" | "job_opened" | "apply_clicked" | "job_saved" | "job_unsaved"
  | "company_link_clicked" | "contact_clicked" | "email_signup_completed"
  // Accounts and premium
  | "premium_modal_opened" | "plan_selected" | "checkout_started" | "premium_purchased" | "checkout_failed" | "renewal_changed"
  | "email_code_sent" | "signed_up" | "signed_in" | "signed_out"
  // Brand ads
  | "ad_clicked" | "ad_form_opened" | "ad_checkout_started" | "ad_purchased";

export type TrackedProps = Record<string, string | number | boolean | string[] | null | undefined>;

/**
 * Attributes that record a click on a link or button, for ones rendered on the server too:
 * `<a href={…} {...tracked("apply_clicked", { job_id })}>`. instrumentation-client.ts listens for them.
 */
export const tracked = (event: TrackedEvent, props: TrackedProps = {}) => ({ "data-track": event, "data-track-props": JSON.stringify(props) });

/** What's worth knowing about a job in any event about it. */
export const jobProps = (job: { id: string; title: string; company: string; category: string; workplace: string }) =>
  ({ job_id: job.id, job_title: job.title, company: job.company, category: job.category, workplace: job.workplace });
