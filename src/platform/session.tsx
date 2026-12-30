import { Hono } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { product } from "../product";
import { sameText, sign } from "./crypto";
import type { App, Ctx } from "./space";
import { Page, Wordmark } from "./ui";

export interface Member {
  workspace: string;
  name: string;
}

export interface Access {
  routes: Hono<App>;
  identify(c: Ctx): Promise<Member | null>;
}

const COOKIE = "session";
const LIFETIME = 30 * 24 * 3600;

const SignIn = ({ wrong }: { wrong?: boolean }) => (
  <Page title="Sign in" shell="welcome">
    <section class="sign-in">
      <Wordmark />
      <h1>{product.tagline}</h1>
      <form method="post" action="/login" class="stack">
        <label>
          Access key
          <input name="key" type="password" autocomplete="current-password" required autofocus aria-invalid={wrong ? "true" : undefined} aria-describedby="key-help" />
          <small id="key-help" class={wrong ? "wrong" : undefined}>
            {wrong ? "This key isn’t right. Check the server’s log or its ACCESS_KEY setting." : "The server showed it when it started for the first time."}
          </small>
        </label>
        <button class="button">Sign in</button>
      </form>
    </section>
  </Page>
);

export function accessKeySignIn(accessKey: string): Access {
  const routes = new Hono<App>();
  const mark = async (c: Ctx, expires: string) => sign(c.get("services").secret, `session:${expires}:${accessKey}`);

  const identify = async (c: Ctx) => {
    const [expires = "", signature = ""] = (getCookie(c, COOKIE) ?? "").split(".");
    const isValid = Number(expires) > Date.now() / 1000 && (await sameText(signature, await mark(c, expires)));
    return isValid ? { workspace: "main", name: "You" } : null;
  };

  routes.get("/login", async (c) => ((await identify(c)) ? c.redirect("/") : c.html(<SignIn />)));

  routes.post("/login", async (c) => {
    const { key } = await c.req.parseBody();
    if (typeof key !== "string" || !(await sameText(key.trim(), accessKey))) return c.html(<SignIn wrong />, 401);
    const expires = String(Math.floor(Date.now() / 1000) + LIFETIME);
    const secure = c.get("services").url.startsWith("https:");
    setCookie(c, COOKIE, `${expires}.${await mark(c, expires)}`, { httpOnly: true, sameSite: "Lax", path: "/", maxAge: LIFETIME, secure });
    return c.redirect("/", 303);
  });

  routes.post("/logout", (c) => {
    deleteCookie(c, COOKIE, { path: "/" });
    return c.redirect("/login", 303);
  });

  return { routes, identify };
}
