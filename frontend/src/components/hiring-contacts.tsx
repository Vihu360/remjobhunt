import { Lock } from "lucide-react";
import type { JobPremium, PublicJob } from "@/lib/jobs";
import { tracked } from "@/lib/tracking";
import { PremiumButton } from "./premium";

const SOURCES = { ycombinator: "Y Combinator", wikidata: "Wikidata" } as const;

/**
 * Founders from Y Combinator or Wikidata, hand-picked hiring posts, and recruiting contacts the company published.
 * Founders are premium: the page only knows that there are some, until `premium` brings them.
 */
export function HiringContacts({ job, premium, waiting, unlockClass }: { job: PublicJob; premium: JobPremium | null; waiting: boolean; unlockClass?: string }) {
  const posts = premium?.founderPosts ?? [];
  const people = premium?.founders ?? [];
  const contacts = job.hiringContacts ?? [];
  const foundersLocked = !people.length && !posts.length && (job.locked?.some((field) => field === "founders" || field === "founderPosts") ?? false);
  if (!people.length && !posts.length && !contacts.length && !foundersLocked) return null;
  const source = people[0];
  // Which way of reaching out, never whose: ph-no-capture keeps the address or number itself out of PostHog.
  const contact = (kind: string) => ({ className: "ph-no-capture", ...tracked("contact_clicked", { kind, job_id: job.id, company: job.company }) });
  return (
    <section aria-labelledby="contacts-title">
      <h3 id="contacts-title">Founders and hiring contacts</h3>
      {foundersLocked && !waiting && <PremiumButton className={unlockClass} source="founder_details"><Lock size={16} aria-hidden /> Unlock the founder details</PremiumButton>}
      {people.map((person) => (
        <p key={person.name}>
          <strong>{person.name}</strong>{person.title && <> · {person.title}</>}
          {(person.linkedinUrl || person.twitterUrl) && <br />}
          {person.linkedinUrl && <a href={person.linkedinUrl} target="_blank" rel="noopener noreferrer" {...contact("linkedin")}>LinkedIn</a>}
          {person.linkedinUrl && person.twitterUrl && " · "}
          {person.twitterUrl && <a href={person.twitterUrl} target="_blank" rel="noopener noreferrer" {...contact("x")}>X</a>}
        </p>
      ))}
      {source && (
        <p><small>Founders as listed on <a href={source.sourceUrl} target="_blank" rel="noopener noreferrer">{SOURCES[source.source]}</a>.</small></p>
      )}
      {posts.map((person) => (
        <p key={person.href}><strong>{person.name}</strong><br /><a href={person.href} {...contact("post")}>{person.label}</a></p>
      ))}
      {contacts.map(({ kind, value, context }) => {
        const href = kind === "email" ? `mailto:${value}` : `tel:${value.replace(/[ ().-]/g, "")}`;
        const at = context.toLowerCase().indexOf(value.toLowerCase());
        // The sentence the company wrote, with the address or number in it as the link.
        return at < 0
          ? <p key={value}><a href={href} {...contact(kind)}>{value}</a></p>
          : <p key={value}>{context.slice(0, at)}<a href={href} {...contact(kind)}>{context.slice(at, at + value.length)}</a>{context.slice(at + value.length)}</p>;
      })}
    </section>
  );
}
