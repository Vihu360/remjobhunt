import Link from "next/link";
import { AsOf, DataTable, InfoPage, infoMetadata } from "@/components/info-page";
import styles from "@/components/info-page.module.css";
import { JsonLd } from "@/components/json-ld";
import { postPath, POSTS } from "@/lib/posts";
import { SITE_NAME } from "@/lib/site";
import { blogPostingLd } from "@/lib/structured-data";

const post = POSTS.find((p) => p.slug === "why-is-it-hard-to-find-a-remote-job")!;
const PATH = postPath(post);

export const metadata = infoMetadata(PATH, `Why Is It So Hard to Find a Remote Job? · ${SITE_NAME}`, post.description);

/** The numbers are a count taken on 26 December 2026, not live ones: the text explains that day's list. */
export default function Page() {
  return (
    <InfoPage path={PATH} name={post.title} title={post.title} parent={["Blog", "/blogs"]}>
      <p className={styles.note}>By {post.author}, who runs {SITE_NAME} · <AsOf at={post.published} /> · {post.minutes} min read</p>
      <p className={styles.lead}>
        Part of the reason is that the list you’re scrolling is padded. On December 26 I counted every remote job on {SITE_NAME} from the last 15 days.
        Three employers out of 3,896 had posted 35% of them. The biggest had 3,145 ads up, and between them they used eight different descriptions.
      </p>
      <p>
        I run a job board, so this isn’t a comfortable thing to publish. Those ads are on my site too. We hide a job when the same company posts the same title in the same
        place twice, but that doesn’t catch a company that posts one role in hundreds of towns, or gives it ten different names.
      </p>

      <section>
        <h2>Who posts all these remote jobs?</h2>
        <DataTable caption="Remote jobs on RemjobHunt posted in the 15 days to December 26, 2026" head={["Who posted them", "Listings", "Share", "Show pay"]}
          rows={[
            { key: "agency", cells: ["A US financial services sales agency", "3,145", "17%", "0"] },
            { key: "platform", cells: ["A recruiting platform, for other companies", "2,438", "13%", "0"] },
            { key: "insurer", cells: ["One insurance company, hiring in many countries", "971", "5%", "0"] },
            { key: "rest", cells: ["The other 3,893 companies", "12,210", "65%", "3,452"] },
          ]} />
        <p>
          The agency’s ads cover 386 places. Fort Worth, Texas alone has ten, from “100% Remote Benefits Navigation Associate” to “Work From Home - Virtual Benefits Concierge”.
          Across all 3,145 I found 156 titles and only eight descriptions. The one I opened first is a consultant role over Zoom that promises “no cold calling”. That can be a real job. It’s just not ten jobs in Fort Worth.
        </p>
        <p>
          I’ve left the names out because posting a lot isn’t wrongdoing, and the recruiting platform’s ads do seem to be for many different roles. If you search often, you’ve probably met all three.
        </p>
        <p>
          People have noticed. In a <a href="https://www.reddit.com/r/recruitinghell/comments/1d5nfql/now_this_is_hell_same_job_posted_hundreds_of_times/">Reddit thread about one job posted hundreds of times</a>,
          a commenter who had seen it from the inside wrote:
        </p>
        <blockquote className={styles.quote}>“many companies just post the same remote job to every major city”</blockquote>
      </section>

      <section>
        <h2>What’s left when you take them out</h2>
        <p>12,210 listings, which is still plenty, but it’s a different market from the one the first page of results suggests:</p>
        <ul className={styles.list}>
          <li><strong>Half of the companies have one opening.</strong> 1,926 of the 3,893 were hiring for a single remote job. They’re easy to miss under someone else’s 3,000.</li>
          <li><strong>79% name one country.</strong> Only 12% hire anywhere in the world.</li>
          <li><strong>28% show pay.</strong> It’s 32% in sales and 36% in healthcare, but 26% in engineering.</li>
          <li><strong>8% suit beginners.</strong> Of the 7,952 ads that say how much experience they want, 659 accept a year or less. More than half ask for five years or more.</li>
        </ul>
        <p>
          That last one matters most if you’re starting out. If you’ve sent a hundred applications for remote entry-level work and heard nothing, there were a few hundred
          of those jobs in the whole list, and everybody else found them too.
        </p>
      </section>

      <section>
        <h2>Old ads, and my six months without a job</h2>
        <p>
          I was unemployed for six months before I found a job. One of the reasons was that I kept applying to old listings, for jobs that were already gone.
        </p>
        <p>
          It’s one of the reasons {SITE_NAME} drops every job 15 days after it was posted. While counting for this post I also looked at what that rule hides. Companies had 74,600 remote jobs
          marked open on their own job boards. This is how old they were:
        </p>
        <DataTable caption="Remote jobs still marked open by the company, December 26, 2026" head={["Posted", "Jobs", "Share"]}
          rows={[
            { key: "15", cells: ["More than 15 days ago", "55,840", "75%"] },
            { key: "90", cells: ["More than 90 days ago", "25,486", "34%"] },
            { key: "180", cells: ["More than 6 months ago", "14,773", "20%"] },
            { key: "365", cells: ["More than a year ago", "7,188", "10%"] },
          ]} />
        <p>
          Some of those are real. A company that always needs nurses or salespeople can leave one ad up all year. But from the outside you can’t tell which ones. If I were starting again, I’d look at the date before I looked at anything else.
        </p>
      </section>

      <section>
        <h2>Six ways to search the part that’s real</h2>
        <h3>1. Sort by pay, even if pay isn’t your priority</h3>
        <p>None of the 6,554 ads from the big three showed a salary, so sorting by pay pushes every one of them to the bottom. It’s the quickest clean-up I found. You’ll also lose good jobs that don’t say what they pay, so do a second pass without it. On {SITE_NAME} it’s <Link href="/jobs?workplace=remote&sort=pay">this list</Link>.</p>
        <h3>2. Look for the company with one job</h3>
        <p>When you see a name you don’t recognise, open its page and check how many roles it has. A company with one or two is more likely to be filling a particular seat. One with the same role in 300 towns is more likely to be building a pool of applicants.</p>
        <h3>3. Search the first line of the ad</h3>
        <p>Copy a full sentence from the description, put it in quotes and search the web. If it comes back under several titles or cities, apply once and move on. That check would have shrunk those 3,145 ads to eight.</p>
        <h3>4. Read the place before the title</h3>
        <p>“Remote” tells you there’s no office. It doesn’t tell you where you have to live, and four out of five ads name a single country. Press Ctrl+F and look for “must be based in”, “must reside” and “authorized to work”. One person on <a href="https://www.reddit.com/r/remotework/comments/1tmwsmb/this_should_be_illegal/">r/remotework</a> described getting three interviews from more than a hundred applications, two of them for jobs that turned out not to be remote.</p>
        <h3>5. Do your searching Monday to Thursday</h3>
        <p>I looked at 30,772 remote jobs posted between October 26 and December 20, leaving out the big three. 79% went up from Monday to Thursday, 15% on Friday and 7% over the weekend. Saturday was close to nothing. If you save your job search for Sunday, you’re reading the week’s leftovers.</p>
        <h3>6. Apply on the company’s own site</h3>
        <p>You’ll see whether the job is still open, and which other roles they have. <a href="https://www.reddit.com/r/RemoteJobs/comments/1w1dd4k/whats_the_best_app_or_search_engine_to_find_legit/">A commenter on r/RemoteJobs</a> gives the same advice: find the job on a big board, then go to the company’s careers page. You don’t need my site for that. Searching here is free, but the direct apply links are part of our paid plan, and typing the company’s name and “careers” into Google costs nothing.</p>
      </section>

      <section>
        <h2>If you only have 20 minutes a day</h2>
        <p>This is how I’d spend them. Filter to remote and your country, and to the last 24 hours. Sort by pay and read down until the salaries stop. Open only the companies you haven’t seen before. Pick two and write to them properly. I’d take two good applications over twenty quick ones, although that part is my opinion and not something I can show you in the numbers.</p>
      </section>

      <section>
        <h2>How I counted</h2>
        <p>
          The count covers jobs marked remote that were open on {SITE_NAME} at 12:05 UTC on December 26, 2026 and posted in the 15 days before. We read them from company job boards, mostly
          Greenhouse, Ashby, Lever and similar systems, so companies that only post on LinkedIn or Indeed aren’t here. The table of older jobs uses the same boards, without the 15-day limit. The weekday figures only include jobs that were still open when I counted.
          Late December is quiet, and I’d expect the totals to be higher in January. “Show pay” means the ad gave a range our site could read. Some give one in a form we miss.
        </p>
        <p>The live version of these numbers is in the <Link href="/remote-work-report">remote work report</Link>. That one includes the big three.</p>
      </section>
      <nav className={styles.links} aria-label="More">
        <Link href="/jobs?workplace=remote&posted=24h">Remote jobs from the last 24 hours</Link>
        <Link href="/remote-salaries">Compare remote salaries</Link>
        <Link href="/remote-jobs/anywhere">Remote jobs open worldwide</Link>
      </nav>
      <JsonLd data={blogPostingLd(post, PATH)} />
    </InfoPage>
  );
}
