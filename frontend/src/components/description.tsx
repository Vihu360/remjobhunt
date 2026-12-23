/** Plain-text lines from the importer. "• " lines become lists; short unpunctuated lines become headings. */
export function Description({ lines }: { lines: string[] }) {
  const blocks: (string | string[])[] = [];
  for (const line of lines) {
    if (line.startsWith("• ")) {
      const last = blocks.at(-1);
      if (Array.isArray(last)) last.push(line.slice(2));
      else blocks.push([line.slice(2)]);
    } else blocks.push(line);
  }
  return blocks.map((block, i) =>
    Array.isArray(block)
      ? <ul key={i}>{block.map((item, j) => <li key={j}>{item}</li>)}</ul>
      : block.length <= 60 && !/[.:;,!?)]$/.test(block) ? <h3 key={i}>{block}</h3> : <p key={i}>{block}</p>);
}
