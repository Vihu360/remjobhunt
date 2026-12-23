import type { MetadataRoute } from "next";
import { absolute } from "@/lib/site";

/**
 * Every crawler is welcome, AI answer engines included (GPTBot, OAI-SearchBot, ClaudeBot, PerplexityBot,
 * Google-Extended): being read is how the site gets cited in their answers. Only private and API pages are closed.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/api/", "/saved", "/mascot", "/zz-"] }],
    sitemap: absolute("/sitemap.xml"),
  };
}
