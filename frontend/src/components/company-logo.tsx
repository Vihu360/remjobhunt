"use client";

import { useState } from "react";

/** The company's logo, or its initial when there's none or the image won't load. */
export function CompanyLogo({ name, src, className }: { name: string; src: string | null; className?: string }) {
  const [failed, setFailed] = useState(false);
  return (
    <span aria-hidden="true" className={className} data-logo={Boolean(src && !failed)}>
      {src && !failed
        // The API already sends logos small, so a plain img: no image optimiser in between.
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={src} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed(true)}
            // One that failed before the page became interactive never tells onError.
            ref={(img) => { if (img?.complete && img.currentSrc && !img.naturalWidth) setFailed(true); }} />
        : name.slice(0, 1)}
    </span>
  );
}
