import type { MetadataRoute } from "next";
import { absolute } from "@/lib/site";

/** Private and API pages (not the logos there), and /jobs with filters: the same jobs in endless combinations. The sitemap lists every job. */
const CLOSED = ["/api/", "/saved", "/mascot", "/zz-", "/jobs?"];

/**
 * Crawlers are welcome, AI search included (OAI-SearchBot, PerplexityBot): being read is how the site gets
 * cited in their answers. GPTBot only collects training data, and read 125,000 pages in 12 hours, so it gets
 * the pages about the site and not each job, company and city. A bot with rules of its own ignores those for "*".
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: "*", allow: ["/", "/api/logos/"], disallow: CLOSED },
      { userAgent: "GPTBot", allow: "/", disallow: [...CLOSED, "/jobs", "/companies", "/places/*/"] },
    ],
    sitemap: absolute("/sitemap.xml"),
  };
}
