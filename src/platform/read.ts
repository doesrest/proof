import { webAddress } from "./address";
import { Problem } from "./fields";

export interface RawResponse {
  status: number;
  location: string | null;
  type: string;
  body: string;
}

type Get = (url: URL, limit: number) => Promise<RawResponse>;

const MAX_REDIRECTS = 5;

export async function readPublic(get: Get, address: string, limit: number): Promise<{ type: string; body: string }> {
  let url = webAddress(address);
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const { status, location, type, body } = await get(url, limit);
    if (status >= 300 && status < 400 && location) {
      url = webAddress(new URL(location, url).href);
      continue;
    }
    if (status >= 400) throw new Problem(502, `The page answered with status ${status}.`);
    if (!/^(text\/|application\/(json|xml|xhtml|rss|atom))/.test(type)) throw new Problem(502, "This address isn’t a page with text.");
    return { type, body };
  }
  throw new Problem(502, "The page redirects too many times.");
}

export async function getWithFetch(url: URL, limit: number): Promise<RawResponse> {
  const response = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(20_000), headers: { "User-Agent": "Proof", Accept: "text/html, text/plain, application/json" } });
  const reader = response.body?.pipeThrough(new TextDecoderStream()).getReader();
  let body = "";
  while (reader && body.length < limit) {
    const { done, value } = await reader.read();
    if (done) break;
    body += value;
  }
  await reader?.cancel().catch(() => null);
  return { status: response.status, location: response.headers.get("location"), type: response.headers.get("content-type") ?? "", body: body.slice(0, limit) };
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

export function toPlainText(html: string): string {
  return html
    .replace(/<(script|style|noscript|svg|template)\b[\s\S]*?(<\/\1\s*>|$)/gi, " ")
    .replace(/<!--[\s\S]*?(-->|$)/g, " ")
    .replace(/<\/?(p|div|section|article|header|footer|li|ul|ol|tr|table|h[1-6]|br|pre|blockquote)\b[^>]*>/gi, "\n")
    .replace(/<[^>]*>/g, " ")
    .replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (entity, name: string) => {
      if (!name.startsWith("#")) return ENTITIES[name.toLowerCase()] ?? entity;
      const code = name[1]?.toLowerCase() === "x" ? parseInt(name.slice(2), 16) : parseInt(name.slice(1), 10);
      return code > 0 && code < 0x110000 ? String.fromCodePoint(code) : " ";
    })
    .replace(/[ \t]+/g, " ")
    .replace(/\s*\n\s*/g, "\n")
    .trim();
}
