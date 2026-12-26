import Link from "next/link";
import { AsOf, InfoPage, infoMetadata } from "@/components/info-page";
import styles from "@/components/info-page.module.css";
import { postPath, POSTS } from "@/lib/posts";
import { SITE_NAME } from "@/lib/site";

const PATH = "/blogs";

export const metadata = infoMetadata(PATH, `Blog: Remote Job Search, With Numbers · ${SITE_NAME}`,
  `What ${SITE_NAME} sees in the remote jobs it tracks: who is really hiring, what ads leave out, and how to search with less wasted effort.`);

export default function BlogsPage() {
  return (
    <InfoPage path={PATH} name="Blog" title="Blog">
      <p>What we see in the jobs we track, and how to use it in your own search.</p>
      {POSTS.map((post) => (
        <section key={post.slug}>
          <h2><Link href={postPath(post)}>{post.title}</Link></h2>
          <p>{post.description}</p>
          <p className={styles.note}>{post.author} · <AsOf at={post.published} /> · {post.minutes} min read</p>
        </section>
      ))}
    </InfoPage>
  );
}
