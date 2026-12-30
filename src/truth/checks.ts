import { newId } from "../platform/crypto";
import { Problem } from "../platform/fields";
import type { Space } from "../platform/space";
import { getSource } from "./sources";
import type { Check, Claim } from "./types";

const LOOK_AGAIN = 1000;
export const MAX_TEXT = 20_000;

export const showClaim = ({ text, verdict, reason, quote, source_id, source_name }: Claim) => ({ text, verdict, reason, quote, source: source_id && { id: source_id, name: source_name } });

export const showCheck = (check: Check, claims: Claim[]) => ({
  id: check.id,
  title: check.title,
  status: check.status,
  holds: check.status === "done" ? check.disputed + check.unsupported === 0 : null,
  proven: check.proven,
  disputed: check.disputed,
  unsupported: check.unsupported,
  problem: check.problem,
  createdAt: check.created_at,
  claims: claims.map(showClaim),
});

export async function getCheck({ store, workspace }: Space, id: string): Promise<Check> {
  const check = await store.first<Check>("SELECT * FROM checks WHERE id = ? AND workspace = ?", id, workspace);
  if (!check) throw new Problem(404, "This check doesn’t exist.");
  return check;
}

export const listClaims = ({ store }: Pick<Space, "store">, checkId: string) => store.all<Claim>("SELECT * FROM claims WHERE check_id = ? ORDER BY position", checkId);

export const listChecks = ({ store, workspace }: Space, { before, limit = 50 }: { before?: number; limit?: number } = {}) =>
  store.all<Check>("SELECT * FROM checks WHERE workspace = ? AND created_at < ? ORDER BY created_at DESC LIMIT ?", workspace, before ?? Number.MAX_SAFE_INTEGER, limit);

export async function addCheck(space: Space, { text, agent, sources }: { text: string; agent?: string; sources?: string[] }): Promise<Check> {
  if (!space.think) throw new Problem(409, "Proof needs a model. Set AI_URL, AI_KEY and AI_MODEL, then start again.");
  for (const id of sources ?? []) await getSource(space, id);
  await space.spend(space.workspace, "checks", 1);
  const id = newId("check");
  const title = text.split("\n")[0]!.slice(0, 120);
  await space.store.run(
    "INSERT INTO checks (id, workspace, title, text, agent, only_sources, status, created_at) VALUES (?, ?, ?, ?, ?, ?, 'waiting', ?)",
    id, space.workspace, title, text, agent ?? null, sources?.length ? JSON.stringify(sources) : null, Date.now(),
  );
  await space.wake();
  return getCheck(space, id);
}

const pause = (duration: number) => new Promise((resolve) => setTimeout(resolve, duration));

export async function waitForCheck(space: Space, id: string, seconds: number): Promise<Check> {
  const deadline = Date.now() + seconds * 1000;
  let check = await getCheck(space, id);
  while ((check.status === "waiting" || check.status === "working") && Date.now() < deadline) {
    await pause(LOOK_AGAIN);
    check = await getCheck(space, id);
  }
  return check;
}

export async function repeatCheck(space: Space, id: string): Promise<Check> {
  const check = await getCheck(space, id);
  if (check.status === "waiting" || check.status === "working") throw new Problem(409, "This check is still running.");
  await space.spend(space.workspace, "checks", 1);
  await space.store.run("UPDATE checks SET status = 'waiting', attempts = 0, problem = NULL WHERE id = ?", id);
  await space.wake();
  return getCheck(space, id);
}

export async function removeCheck(space: Space, id: string) {
  await getCheck(space, id);
  await space.store.run("DELETE FROM checks WHERE id = ?", id);
}
