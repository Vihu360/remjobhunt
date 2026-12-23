import type { Ats } from "./companies.ts";
import { boardOfLink, checkFoundBoards } from "./commoncrawl.ts";
import { decodeEntities } from "./text.ts";

/**
 * Hacker News "Ask HN: Who is hiring?": a monthly thread where companies, mostly startups, post
 * their openings, often nowhere else. Read through Hacker News's official API, only to find each
 * company's own board from the links in its post; boards with jobs are read by every import.
 */

const API = "https://hacker-news.firebaseio.com/v0";
/** The account that posts the monthly threads. */
const POSTER = "whoishiring";
/** The latest threads read: a post stays relevant for about two months. */
const THREADS = 2;

async function item(id: number): Promise<any> {
  const response = await fetch(`${API}/item/${id}.json`, { signal: AbortSignal.timeout(30_000) });
  if (!response.ok) throw new Error(`${response.status} from Hacker News item ${id}`);
  return response.json();
}

/** The links in a post's HTML text: hrefs, plus bare URLs. Exported for tests. */
export function linksIn(html: string): string[] {
  const text = decodeEntities(html.replace(/<p>/g, " "));
  const hrefs = [...text.matchAll(/href="([^"]+)"/g)].map((m) => m[1]);
  const bare = [...text.replace(/<[^>]+>/g, " ").matchAll(/https?:\/\/[^\s<>"')]+/g)].map((m) => m[0].replace(/[.,;:]+$/, ""));
  return [...new Set([...hrefs, ...bare])];
}

/** Hiring-system boards named in a post's links. Exported for tests. */
export function boardsInPost(html: string): { ats: Ats; token: string }[] {
  return linksIn(html).flatMap((url) => boardOfLink(url) ?? []);
}

/** Reads the latest threads' top-level posts and checks the boards they link to. */
export async function discoverHackerNews(log: (line: string) => void = () => {}) {
  const user = await (await fetch(`${API}/user/${POSTER}.json`, { signal: AbortSignal.timeout(30_000) })).json();
  const threads: any[] = [];
  for (const id of (user?.submitted ?? []).slice(0, 30)) {
    const story = await item(id);
    if (/^Ask HN: Who is hiring\?/i.test(story?.title ?? "")) threads.push(story);
    if (threads.length >= THREADS) break;
  }
  const ids: number[] = threads.flatMap((t) => t.kids ?? []);
  log(`  Hacker News: ${threads.map((t) => t.title).join("; ")}: ${ids.length} posts`);

  const boards: { ats: Ats; token: string }[] = [];
  let failed = 0;
  async function worker() {
    for (let id = ids.shift(); id !== undefined; id = ids.shift()) {
      try {
        const post = await item(id);
        if (post && !post.deleted && !post.dead && post.text) boards.push(...boardsInPost(post.text));
      } catch {
        failed++;
      }
    }
  }
  await Promise.all(Array.from({ length: 8 }, worker));
  if (failed) log(`  Hacker News: ${failed} posts couldn't be read`);
  return checkFoundBoards(boards, "hackernews", {}, log);
}
