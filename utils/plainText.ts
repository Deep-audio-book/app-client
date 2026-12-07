/**
 * Backend sometimes sends names / titles with markup (e.g. "<b>Kalki</b>" or
 * "&amp;"), which showed up as raw HTML-like text in Search. Anything that is
 * displayed as a plain <Text> should go through this first.
 */
const NAMED_ENTITIES: Record<string, string> = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#39;": "'",
  "&apos;": "'",
  "&nbsp;": " ",
};

export function plainText(value?: string | number | null): string {
  if (value === null || value === undefined) return "";
  let s = String(value);
  // drop tags such as <b>, </b>, <strong>, <br/>, <p class="x">
  s = s.replace(/<\/?[a-zA-Z][^>]*>/g, "");
  // decode the common entities (done after tag removal so "&lt;b&gt;" stays text)
  s = s.replace(/&(amp|lt|gt|quot|apos|nbsp|#39);/g, (m) => NAMED_ENTITIES[m] ?? m);
  // numeric entities  &#1234;
  s = s.replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));
  return s.replace(/\s+/g, " ").trim();
}
