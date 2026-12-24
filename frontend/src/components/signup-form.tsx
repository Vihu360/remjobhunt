"use client";

import { Check } from "lucide-react";
import { useState, type FormEvent } from "react";
import { track } from "@/lib/analytics";
import styles from "./signup-form.module.css";

interface Props {
  kind: "candidate" | "employer";
  button: string;
  done: string;
}

export function SignupForm({ kind, button, done }: Props) {
  const [state, setState] = useState<"idle" | "sending" | "done">("idle");
  const [error, setError] = useState("");
  const id = `${kind}-email`;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const email = new FormData(event.currentTarget).get("email");
    setState("sending");
    setError("");
    try {
      const response = await fetch("/api/subscribers", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, kind }),
      });
      if (response.ok) {
        track("email_signup_completed", { kind });
        return setState("done");
      }
      const body = await response.json().catch(() => null);
      setError(body?.error ?? "That didn’t go through. Try again in a moment.");
    } catch {
      setError("We couldn’t reach the server. Check your connection and try again.");
    }
    setState("idle");
  }

  if (state === "done") return <p className={styles.done} role="status"><Check size={22} aria-hidden /> {done}</p>;

  return (
    <form className={styles.form} onSubmit={submit} noValidate>
      <label htmlFor={id}>Email address</label>
      <div>
        <input id={id} name="email" type="email" autoComplete="email" placeholder="name@example.com" aria-invalid={!!error} aria-describedby={error ? `${id}-error` : undefined} />
        <button className={`button ${styles.button}`} disabled={state === "sending"}>{state === "sending" ? "Sending" : button}</button>
      </div>
      {error && <p id={`${id}-error`} role="alert">{error}</p>}
    </form>
  );
}
