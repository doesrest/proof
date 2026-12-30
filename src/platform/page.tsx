import { setCookie } from "hono/cookie";
import type { Child } from "hono/jsx";
import { parseFields, type Fields, type Input } from "./fields";
import type { Ctx } from "./space";
import { Page } from "./ui";

export const show = async (c: Ctx, title: string, content: Child) =>
  c.html(
    <Page title={title} path={c.req.path} waiting={await c.get("waiting")(c.get("space"))} frame={c.get("space").frame}>
      {content}
    </Page>,
  );

export const readForm = async <F extends Fields>(c: Ctx, fields: F): Promise<Input<F>> => parseFields(fields, await c.req.parseBody({ all: true }));

export function goTo(c: Ctx, path: string, notice?: string) {
  if (notice) setCookie(c, "notice", notice, { path: "/", maxAge: 20, sameSite: "Lax" });
  return c.redirect(path, 303);
}
