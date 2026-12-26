/** Blog posts, newest first. Each has its own page in src/app/blogs/<slug>, written by hand. */
export interface Post {
  slug: string;
  title: string;
  description: string;
  author: string;
  /** Days, as YYYY-MM-DD. */
  published: string;
  updated: string;
  minutes: number;
}

export const POSTS: Post[] = [
  {
    slug: "why-is-it-hard-to-find-a-remote-job",
    title: "Why is it so hard to find a remote job? I counted 18,764 listings",
    description: "Three employers posted 35% of the remote jobs I counted, one of them using eight descriptions for 3,145 ads. What’s left without them, and six ways to search it.",
    author: "Vivek Barnwal",
    published: "2026-12-26",
    updated: "2026-12-26",
    minutes: 7,
  },
];

export const postPath = (post: Post) => `/blogs/${post.slug}`;
