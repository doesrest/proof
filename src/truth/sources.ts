import { webAddress } from "../platform/address";
import { hash, newId } from "../platform/crypto";
import { Problem } from "../platform/fields";
import { toPlainText } from "../platform/read";
import type { Services, Space } from "../platform/space";
import type { Passage, Source } from "./types";

export const MAX_SOURCE = 400_000;
const MAX_PAGE = 2_000_000;
const PASSAGE = 900;

export const showSource = ({ id, name, url, size, problem, read_at }: Source) => ({ id, name, url, size, problem, readAt: read_at });

const toPieces = (text: string) => text.split(/(?<=[.!?])\s+(?=[\p{Lu}\p{N}"“(])/u).flatMap((sentence) => sentence.match(new RegExp(`[^]{1,${PASSAGE}}`, "gu")) ?? []);

export function toPassages(text: string): string[] {
  const passages: string[] = [];
  let current = "";
  for (const paragraph of text.split(/\n+/)) {
    for (const piece of toPieces(paragraph)) {
      if (current && current.length + piece.length > PASSAGE) {
        passages.push(current.trim());
        current = "";
      }
      current += `${piece} `;
    }
    current = `${current.trimEnd()}\n`;
  }
  return [...passages, current.trim()].filter(Boolean);
}

const store = async ({ store: database }: Services, source: Pick<Source, "id" | "workspace">, text: string) => {
  const { id, workspace } = source;
  await database.batch([
    database.query("DELETE FROM passages_search WHERE source = ?", id),
    database.query("DELETE FROM passages WHERE source_id = ?", id),
    ...toPassages(text).flatMap((passage, position) => [
      database.query("INSERT INTO passages (source_id, position, text) VALUES (?, ?, ?)", id, position, passage),
      database.query("INSERT INTO passages_search (text, passage, source, workspace) VALUES (?, last_insert_rowid(), ?, ?)", passage, id, workspace),
    ]),
  ]);
};

async function readPage(services: Services, url: string): Promise<string> {
  const { type, body } = await services.readPublic(url, MAX_PAGE);
  const text = (type.includes("html") ? toPlainText(body) : body).trim();
  if (!text) throw new Problem(502, "This page has no text. It may need JavaScript, so paste its text instead.");
  return text.slice(0, MAX_SOURCE);
}

export const listSources = ({ store: database, workspace }: Space) => database.all<Source>("SELECT * FROM sources WHERE workspace = ? ORDER BY created_at DESC", workspace);

export async function getSource({ store: database, workspace }: Space, id: string): Promise<Source> {
  const source = await database.first<Source>("SELECT * FROM sources WHERE id = ? AND workspace = ?", id, workspace);
  if (!source) throw new Problem(404, "This source doesn’t exist.");
  return source;
}

export const readSource = async ({ store: database }: Services, id: string) =>
  (await database.all<{ text: string }>("SELECT text FROM passages WHERE source_id = ? ORDER BY position", id)).map(({ text }) => text);

export async function addSource(space: Space, { name, url, text }: { name?: string; url?: string; text?: string }): Promise<Source> {
  if (!url && !text) throw new Problem(400, "Paste a text or give a web address.", "text");
  const address = url ? webAddress(url).href : null;
  const content = address ? await readPage(space, address) : text!.slice(0, MAX_SOURCE);
  await space.spend(space.workspace, "sources", 1);
  const id = newId("src");
  const now = Date.now();
  const title = name ?? (address ? new URL(address).hostname.replace(/^www\./, "") + new URL(address).pathname.replace(/\/$/, "") : content.split("\n")[0]!.slice(0, 80));
  await space.store.run(
    "INSERT INTO sources (id, workspace, name, url, digest, size, created_at, read_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    id, space.workspace, title.slice(0, 160), address, await hash(content), content.length, now, now,
  );
  await store(space, { id, workspace: space.workspace }, content);
  return getSource(space, id);
}

export async function refreshSource(services: Services, source: Source): Promise<boolean> {
  if (!source.url) return false;
  const now = Date.now();
  try {
    const text = await readPage(services, source.url);
    const digest = await hash(text);
    await services.store.run("UPDATE sources SET digest = ?, size = ?, problem = NULL, read_at = ? WHERE id = ?", digest, text.length, now, source.id);
    if (digest === source.digest) return false;
    await store(services, source, text);
    return true;
  } catch (error) {
    if (!(error instanceof Problem)) throw error;
    await services.store.run("UPDATE sources SET problem = ?, read_at = ? WHERE id = ?", error.message, now, source.id);
    return false;
  }
}

export async function removeSource(space: Space, id: string) {
  await getSource(space, id);
  await space.store.batch([space.store.query("DELETE FROM passages_search WHERE source = ?", id), space.store.query("DELETE FROM sources WHERE id = ?", id)]);
}

const COMMON = new Set("a an and are as at be by can for from has have in is it its of on or our that the their this to was were will with you your".split(" "));

export async function findPassages({ store: database }: Services, workspace: string, claim: string, only: string[] | null, limit = 5): Promise<Passage[]> {
  const words = [...new Set(claim.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [])].filter((word) => !COMMON.has(word)).slice(0, 24);
  if (!words.length) return [];
  const chosen = only?.length ? ` AND passages_search.source IN (${only.map(() => "?").join(", ")})` : "";
  return database.all<Passage>(
    `SELECT passage AS id, passages_search.source AS source_id, sources.name AS source_name, passages_search.text FROM passages_search JOIN sources ON sources.id = passages_search.source
     WHERE passages_search MATCH ? AND passages_search.workspace = ?${chosen} ORDER BY rank LIMIT ?`,
    `text : (${words.map((word) => `"${word}"`).join(" OR ")})`, workspace, ...(only ?? []), limit,
  );
}
