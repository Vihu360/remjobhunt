import { USER_AGENT } from "./http.ts";

/** Reading companies' own websites politely: their robots.txt, and the links on a page. */

export type Rule = { allow: boolean; path: string };

/** The rules for us (or for every robot) in a robots.txt. Exported for tests. */
export function robotsRules(text: string, agent = USER_AGENT): Rule[] {
  const groups: { agents: string[]; rules: Rule[] }[] = [];
  let current: { agents: string[]; rules: Rule[] } | null = null;
  for (const raw of text.split(/\r?\n/)) {
    const match = raw.replace(/#.*/, "").trim().match(/^(user-agent|disallow|allow)\s*:\s*(.*)$/i);
    if (!match) continue;
    const [, field, value] = match;
    if (/^user-agent$/i.test(field)) {
      if (!current || current.rules.length) groups.push((current = { agents: [], rules: [] }));
      current.agents.push(value.toLowerCase());
    } else if (current && value) current.rules.push({ allow: /^allow$/i.test(field), path: value });
  }
  const name = agent.toLowerCase().split("/")[0];
  return (groups.find((g) => g.agents.some((a) => a && a !== "*" && name.includes(a))) ?? groups.find((g) => g.agents.includes("*")))?.rules ?? [];
}

function rulePattern(path: string) {
  const anchored = path.endsWith("$");
  const body = (anchored ? path.slice(0, -1) : path).replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*");
  return new RegExp(`^${body}${anchored ? "$" : ""}`);
}

/** Whether a path may be read: the longest matching rule decides, Allow winning a tie. Exported for tests. */
export function robotsAllow(rules: Rule[], path: string) {
  let best: Rule | null = null;
  for (const rule of rules) {
    if (!rulePattern(rule.path).test(path)) continue;
    if (!best || rule.path.length > best.path.length || (rule.path.length === best.path.length && rule.allow)) best = rule;
  }
  return !best || best.allow;
}

/** A site's robots.txt rules for us. */
export async function robotsFor(origin: string) {
  try {
    const response = await fetch(`${origin}/robots.txt`, { headers: { "user-agent": USER_AGENT }, redirect: "follow", signal: AbortSignal.timeout(10_000) });
    // A missing robots.txt allows everything; one that refuses us is read as "keep out".
    if (response.status === 401 || response.status === 403) return [{ allow: false, path: "/" }];
    return response.ok ? robotsRules(await response.text()) : [];
  } catch {
    return [];
  }
}

/** Links on a page with their text, made absolute. Exported for tests. */
export function pageLinks(html: string, base: string) {
  const links: { url: string; text: string }[] = [];
  for (const match of html.matchAll(/<a\b[^>]*href=["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    try {
      links.push({ url: new URL(match[1], base).href, text: match[2].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 80) });
    } catch {}
  }
  return links;
}
