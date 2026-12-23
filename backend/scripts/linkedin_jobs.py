"""
LinkedIn jobs that are applied for on the company's own site, as JSON lines on stdout.

Reads LinkedIn's public (logged-out) job search through JobSpy, one search at a time, with JobSpy's
pauses and no proxies. Jobs whose only way to apply is through LinkedIn ("Easy Apply") are left out:
a job is kept only when its page links out to an apply page off LinkedIn.

Input on stdin: {"searches": [{"term": "...", "location": "..."}], "hours_old": 24, "per_search": 50}
Progress and warnings go to stderr. Exits 0 even when LinkedIn stops answering part-way: the jobs
read before that are still printed, and the line {"blocked": true} says it stopped early.
"""
import json
import random
import sys
import time
from urllib.parse import parse_qs, unquote, urlparse

from bs4 import BeautifulSoup

from jobspy.linkedin import LinkedIn
from jobspy.model import DescriptionFormat, ScraperInput, Site


def company_apply_url(html: str) -> str | None:
    """The off-LinkedIn apply link a job page keeps in <code id="applyUrl">, or None (Easy Apply)."""
    code = BeautifulSoup(html, "html.parser").find("code", id="applyUrl")
    if not code:
        return None
    raw = code.decode_contents().strip().strip("<!->").strip()
    url = unquote(parse_qs(urlparse(raw).query).get("url", [raw])[0])
    host = urlparse(url).hostname or ""
    if not url.startswith("https://") or host.endswith("linkedin.com"):
        return None
    return url


PAGE_PAUSE = (4, 8)


class CompanyApplyLinkedIn(LinkedIn):
    """JobSpy's LinkedIn reader, also keeping each job page's own apply link."""

    refused = False

    def _fetch_details(self, job_id: str) -> dict[str, object]:
        # LinkedIn refuses job pages asked for back to back: pause, and after one refusal ask no more.
        if self.refused:
            return {}
        time.sleep(random.uniform(*PAGE_PAUSE))
        pages = []
        get = self.session.get

        def remember(url, *args, **kwargs):
            response = get(url, *args, **kwargs)
            pages.append(response)
            return response

        self.session.get = remember
        try:
            details = super()._fetch_details(job_id)
        finally:
            self.session.get = get
        page = pages[-1] if pages else None
        if page is not None and page.status_code == 429:
            self.refused = True
        apply = company_apply_url(page.text) if page is not None and page.status_code == 200 else None
        return {**details, "job_url_direct": apply}


def main() -> None:
    config = json.load(sys.stdin)
    blocked = False
    seen: set[str] = set()
    for search in config["searches"]:
        reader = CompanyApplyLinkedIn()
        try:
            jobs = reader.scrape(ScraperInput(
                site_name=[Site.LINKEDIN],
                search_term=search.get("term"),
                location=search.get("location"),
                results_wanted=config.get("per_search", 50),
                hours_old=config.get("hours_old", 24),
                fetch_description=True,
                description_format=DescriptionFormat.MARKDOWN,
            ))
        except Exception as error:  # a failed search doesn't stop the others
            print(f"search {search}: {error}", file=sys.stderr)
            continue
        kept = 0
        for job in jobs:
            if job.id in seen or not getattr(job, "job_url_direct", None):
                continue
            seen.add(job.id)
            kept += 1
            print(json.dumps({
                "id": job.id,
                "title": job.title,
                "company": job.company,
                "companyUrl": job.company_url,
                "location": job.location.display_location() if job.location else None,
                "remote": job.is_remote,
                "datePosted": job.date_posted.isoformat() if job.date_posted else None,
                "applyUrl": job.job_url_direct,
                "linkedinUrl": job.job_url,
                "description": job.description,
                "jobType": [t.value for t in job.job_type] if job.job_type else None,
                "salary": {"min": job.min_amount, "max": job.max_amount, "interval": job.interval.value if job.interval else None, "currency": job.currency}
                          if getattr(job, "min_amount", None) else None,
                "logo": job.company_logo,
            }, default=str), flush=True)
        print(f"{search.get('term')} / {search.get('location')}: {len(jobs)} read, {kept} apply on the company's site", file=sys.stderr)
        if reader.error or reader.refused:  # LinkedIn refused or answered with a block page: stop, don't push harder
            print(f"stopped: {reader.error or 'LinkedIn refused a job page (429)'}", file=sys.stderr)
            blocked = True
            break
    if blocked:
        print(json.dumps({"blocked": True}), flush=True)


if __name__ == "__main__":
    main()
