import type { NextConfig } from "next";

/** On every page. Frames: only this site may show its pages in one, so another can't lay its own buttons over ours. */
const securityHeaders = [
  { key: "Content-Security-Policy", value: "frame-ancestors 'self'" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

/**
 * Crawlers that get a page whole, in one piece. Next sends everyone else the page's frame first, with a 200, before
 * it knows whether the job still exists; for these it finds out first, so a job that's gone is a real 404.
 * Next's own list (dist/shared/lib/router/utils/html-bots.js) is replaced, not added to, so it's repeated here.
 */
const WHOLE_PAGE_CRAWLERS = /[\w-]-Google|Google-[\w-]|Chrome-Lighthouse|Slurp|DuckDuckBot|baiduspider|yandex|sogou|bitlybot|tumblr|vkShare|quora link preview|redditbot|ia_archiver|Bingbot|BingPreview|applebot|facebookexternalhit|facebookcatalog|Twitterbot|LinkedInBot|Slackbot|Discordbot|WhatsApp|SkypeUriPreview|Yeti|googleweblight|Googlebot/i;

/** Filters the home page's address could once have. */
const HOME_FILTERS = ["q", "company", "city", "category", "country", "anywhere", "posted", "workplace", "kind", "experience", "sort", "page"];

const nextConfig: NextConfig = {
  /** Also packs just the files the site needs to run, for a small Docker image. */
  output: "standalone",
  htmlLimitedBots: WHOLE_PAGE_CRAWLERS,
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    // On, each page carries a second copy of its shared parts, to open them faster if someone comes back to them within
    // the site. Most of our pages are opened once, so it only made them a third larger.
    cachedNavigations: false,
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  /** The home page is the same for everyone, so old addresses with a search on them go to the list of jobs. */
  async redirects() {
    return [
      ...HOME_FILTERS.map((key) => ({ source: "/", has: [{ type: "query" as const, key }], destination: "/jobs", permanent: false })),
      // One company's jobs are on its own page, with premium.
      { source: "/jobs", has: [{ type: "query" as const, key: "company", value: "(?<company>[a-z0-9-]{1,120})" }], destination: "/companies/:company", permanent: false },
    ];
  },
  async rewrites() {
    const api = process.env.API_URL ?? "http://localhost:4000";
    return [{ source: "/api/:path*", destination: `${api}/api/:path*` }];
  },
};

export default nextConfig;
