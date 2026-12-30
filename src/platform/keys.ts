import { hash, newId, randomText } from "./crypto";
import { Problem } from "./fields";
import type { Services, Space } from "./space";

export type Scope = "agent" | "full";

export interface Key {
  id: string;
  workspace: string;
  name: string;
  scope: Scope;
  hint: string;
  created_at: number;
  used_at: number | null;
}

const USED_EVERY = 60_000;

export const listKeys = ({ store, workspace }: Space) => store.all<Key>("SELECT * FROM keys WHERE workspace = ? ORDER BY created_at DESC", workspace);

export async function addKey({ store, workspace }: Space, name: string, scope: Scope): Promise<string> {
  const value = `${scope === "agent" ? "ag" : "sk"}_${randomText(40)}`;
  await store.run(
    "INSERT INTO keys (id, workspace, name, scope, hash, hint, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
    newId("key"), workspace, name, scope, await hash(value), value.slice(-4), Date.now(),
  );
  return value;
}

export async function removeKey({ store, workspace }: Space, id: string) {
  if (!(await store.run("DELETE FROM keys WHERE id = ? AND workspace = ?", id, workspace))) throw new Problem(404, "This key doesn’t exist.");
}

export async function findKey({ store }: Services, value: string): Promise<Key | null> {
  const key = await store.first<Key>("SELECT * FROM keys WHERE hash = ?", await hash(value));
  const now = Date.now();
  if (key && now - (key.used_at ?? 0) > USED_EVERY) await store.run("UPDATE keys SET used_at = ? WHERE id = ?", now, key.id);
  return key;
}
