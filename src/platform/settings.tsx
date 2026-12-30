import { Hono } from "hono";
import { product } from "../product";
import { choice, text } from "./fields";
import { addKey, listKeys, removeKey } from "./keys";
import { goTo, readForm, show } from "./page";
import type { App } from "./space";
import { Badge, Card, Choice, Head, IconButton, Snippet, Time, type Option } from "./ui";

export const settings = new Hono<App>();

const SCOPES: Option[] = [
  { value: "agent", label: "An agent", icon: "bot" },
  { value: "full", label: "My own code", icon: "code" },
];

settings.get("/settings", async (c) => {
  const space = c.get("space");
  const keys = await listKeys(space);
  return show(
    c,
    "Settings",
    <div class="narrow">
      <Head title="Settings" />
      <Card title="Keys" icon="key-round">
        {keys.length > 0 && (
          <ul class="log">
            {keys.map((key) => (
              <li class="between">
                <span>
                  {key.name} {key.scope === "agent" ? <Badge tone="active" icon="bot">Agent</Badge> : <Badge tone="calm" icon="code">Code</Badge>}
                  <span class="muted small">•••• {key.hint}{key.used_at ? <>, used <Time at={key.used_at} /></> : ""}</span>
                </span>
                <IconButton action={`/settings/keys/${key.id}/remove`} label="Remove" icon="trash-2" tone="bad" confirm={`Remove “${key.name}”? Anything that uses it stops working.`} />
              </li>
            ))}
          </ul>
        )}
        <form method="post" action="/settings/keys" class="stack">
          <label>Name<input name="name" required maxlength={60} placeholder="Laptop" /></label>
          <div>
            <Choice name="scope" label="For" options={SCOPES} />
            <small class="muted">{product.agentLimit}</small>
          </div>
          <button class="button">Create key</button>
        </form>
      </Card>
      <Snippet title="MCP address" value={`${space.url}/mcp`} />
      <Snippet title="API" value={`curl ${space.url}/v1${product.example.path} \\\n  -H "Authorization: Bearer YOUR_KEY" \\\n  -H "Content-Type: application/json" \\\n  -d '${JSON.stringify(product.example.body)}'`} />
      <p class="muted small">The full API description is at <a href="/openapi.json">/openapi.json</a>.</p>
    </div>,
  );
});

settings.post("/settings/keys", async (c) => {
  const space = c.get("space");
  const { name, scope } = await readForm(c, { name: text("Name", { max: 60 }), scope: choice("For", ["agent", "full"]) });
  const value = await addKey(space, name, scope);
  return show(
    c,
    "Your new key",
    <div class="narrow">
      <Head title="Your new key" lead="Copy it now, because it’s shown only once." back={{ label: "Settings", href: "/settings" }} />
      <Snippet title={name} value={value} />
      <Snippet title="Any MCP client" value={JSON.stringify({ mcpServers: { [product.slug]: { type: "http", url: `${space.url}/mcp`, headers: { Authorization: `Bearer ${value}` } } } }, null, 2)} />
    </div>,
  );
});

settings.post("/settings/keys/:id/remove", async (c) => {
  await removeKey(c.get("space"), c.req.param("id"));
  return goTo(c, "/settings", "Key removed");
});
