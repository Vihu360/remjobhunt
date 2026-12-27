import { COPYING_BANNED } from "@/lib/copying";
import { absolute } from "@/lib/site";

/** Private and API pages (not the logos there), and lists with filters: the same jobs in endless combinations. The sitemap lists every job. */
const CLOSED = ["/api/", "/saved", "/mascot", "/zz-", "/jobs?", "/companies?"];

/**
 * Crawlers that collect data, for AI training or for sale, get the pages about the site and not each job, company
 * and place. Search engines and the AI searches that link to us (OAI-SearchBot, PerplexityBot) follow the rules for "*".
 * This only asks: what stops a crawler that doesn't listen is Cloudflare, and the API's limits (backend/src/access.ts).
 */
const COLLECTORS = ["GPTBot", "ClaudeBot", "anthropic-ai", "CCBot", "Google-Extended", "Applebot-Extended", "Bytespider", "meta-externalagent", "FacebookBot",
  "Amazonbot", "cohere-ai", "cohere-training-data-crawler", "Diffbot", "Omgilibot", "omgili", "ImagesiftBot", "Timpibot", "AI2Bot", "DataForSeoBot", "Scrapy"];

const lines = (name: string, paths: string[]) => paths.map((path) => `${name}: ${path}`);

export function GET() {
  const text = [
    ...COPYING_BANNED.map((line) => `# ${line}`),
    "",
    "User-Agent: *", "Allow: /", "Allow: /api/logos/", ...lines("Disallow", CLOSED),
    "",
    ...lines("User-Agent", COLLECTORS), "Allow: /", ...lines("Disallow", [...CLOSED, "/jobs", "/companies", "/places", "/remote-jobs", "/fr/", "/sitemaps/"]),
    "",
    `Sitemap: ${absolute("/sitemap.xml")}`,
    "",
  ].join("\n");
  return new Response(text, { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=3600" } });
}
