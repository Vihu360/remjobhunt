import { absolute, SITE_NAME } from "./site";

/** The rule on copying, in the words robots.txt, llms.txt and the sitemaps carry. The full text is on /terms. No double hyphens: it goes into XML comments. */
export const COPYING_BANNED = [
  `Copying ${SITE_NAME}'s data is strictly prohibited.`,
  "You may not scrape, crawl, harvest, bulk download, republish, resell or build a dataset from this site, by any means, or use it to train AI models, without our written permission.",
  "Search engines may index the pages robots.txt allows, only to show links to them in search results.",
  `Terms: ${absolute("/terms")}`,
];
