import posthog, { type CaptureResult } from "posthog-js";
import type { TrackedEvent, TrackedProps } from "./tracking";

// Browser only. Without a project token nothing is loaded or sent, so local development stays out of the numbers.
const TOKEN = process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN;
const HOST = process.env.NEXT_PUBLIC_POSTHOG_HOST || "https://us.i.posthog.com";

/** What the checkout adds to the address people come back to: who paid, and for what. Never sent. */
const PRIVATE_PARAMS = /([?&](?:email|license_key|payment_id|subscription_id|ad)=)[^&#]*/gi;

function withoutPrivateParams<T>(value: T): T {
  if (typeof value === "string") return value.replace(PRIVATE_PARAMS, "$1removed") as T;
  if (Array.isArray(value)) return value.map(withoutPrivateParams) as T;
  if (value && Object.getPrototypeOf(value) === Object.prototype) {
    return Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, withoutPrivateParams(inner)])) as T;
  }
  return value;
}

export function startAnalytics() {
  if (!TOKEN) return;
  posthog.init(TOKEN, {
    api_host: HOST,
    defaults: "2026-08-30",
    person_profiles: "identified_only",
    // Recordings would show what people type and read. Turn on here if they're wanted, after telling visitors.
    disable_session_recording: true,
    before_send: (event: CaptureResult | null) => withoutPrivateParams(event),
  });

  // Links and buttons marked with tracked(). Middle clicks open links too.
  const onClick = (event: MouseEvent) => {
    if (event.type === "auxclick" && event.button !== 1) return;
    const marked = event.target instanceof Element ? event.target.closest<HTMLElement>("[data-track]") : null;
    if (marked) track(marked.dataset.track as TrackedEvent, JSON.parse(marked.dataset.trackProps ?? "{}"));
  };
  document.addEventListener("click", onClick, { capture: true });
  document.addEventListener("auxclick", onClick, { capture: true });
}

export function track(event: TrackedEvent, props?: TrackedProps) {
  if (TOKEN) posthog.capture(event, props);
}

let latest = 0;
/**
 * Ties what someone does to their account, on any device, or lets go of it when nobody is signed in.
 * PostHog gets a hash of the email address, not the address.
 */
export async function identify(account: { email: string; premium: boolean; plan: string | null } | null) {
  if (!TOKEN) return;
  const turn = ++latest;
  if (!account) {
    if (posthog.get_property("$user_state") === "identified") posthog.reset();
    return;
  }
  // Only on https and localhost.
  if (!globalThis.crypto?.subtle) return;
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(account.email.trim().toLowerCase()));
  // Someone else signed in, or they signed out, in the meantime.
  if (turn !== latest) return;
  posthog.identify([...new Uint8Array(hash)].map((byte) => byte.toString(16).padStart(2, "0")).join(""), { premium: account.premium, plan: account.plan });
}
