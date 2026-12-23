/**
 * Structured data (schema.org JSON-LD) for search engines and AI answer engines.
 * `<` is escaped so text from job listings can't close the script tag.
 */
export function JsonLd({ data }: { data: object }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }} />;
}
