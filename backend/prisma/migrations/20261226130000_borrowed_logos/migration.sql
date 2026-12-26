-- Pictures saved as a company's logo that are really the mark of the hiring system it uses, or of a parked website.
-- Those companies show their initial. src/import/logos.ts (BORROWED) no longer takes them.
UPDATE "companies" SET "logo_url" = NULL WHERE "logo_url" ~
  '^https://(assets\.cdn\.personio\.de/build|www\.ycombinator\.com/images|assets-cdn\.breezy\.hr/favicon|cdn\.ashbyprd\.com/cdn_assets|av-www\.smartrecruiters\.com/sr-logo|jobs\.lever\.co/img|recruitee\.com/hubfs|forsale\.spaceship-cdn\.com|img[0-9]\.wsimg\.com/(isteam/ip/static|ux-assets))|/glassdoor_logo';
