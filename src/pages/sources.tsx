import { Hono } from "hono";
import { choice, optional, text } from "../platform/fields";
import { goTo, readForm, show } from "../platform/page";
import type { App } from "../platform/space";
import { Badge, Card, Choice, Dot, Empty, Head, Icon, IconButton, Time, type Option } from "../platform/ui";
import { addSource, getSource, listSources, MAX_SOURCE, readSource, refreshSource, removeSource } from "../truth/sources";

export const sources = new Hono<App>();

const KINDS: Option[] = [
  { value: "url", label: "Web page", icon: "globe" },
  { value: "text", label: "Text", icon: "file-text" },
];

sources.get("/sources", async (c) => {
  const all = await listSources(c.get("space"));
  return show(
    c,
    "Sources",
    <div class="narrow">
      <Head title="Sources">
        <a class="button" href="/sources/new"><Icon name="plus" size={16} />Add</a>
      </Head>
      {all.length ? (
        <Card>
          <ul class="log flush">
            {all.map((source) => (
              <li>
                <a class="between" href={`/sources/${source.id}`}>
                  <Dot tone={source.problem ? "bad" : "calm"} icon={source.problem ? "triangle-alert" : source.url ? "globe" : "file-text"} label={source.problem ?? ""} />
                  <span class="grow">{source.name}<span class="muted small">{source.problem ?? <>Read <Time at={source.read_at} /></>}</span></span>
                  <Icon name="chevron-right" />
                </a>
              </li>
            ))}
          </ul>
        </Card>
      ) : (
        <Empty title="What do you trust?"><p class="muted">Your pricing page, a contract or a handbook is a good start.</p></Empty>
      )}
    </div>,
  );
});

sources.get("/sources/new", (c) =>
  show(
    c,
    "Add a source",
    <div class="narrow">
      <Head title="Add a source" back={{ label: "Sources", href: "/sources" }} />
      <form method="post" action="/sources" class="card stack">
        <Choice name="kind" label="What is it" options={KINDS} toggles />
        <label data-when="url">Address<input name="url" type="url" placeholder="https://example.com/pricing" /></label>
        <label data-when="text">Text<textarea name="text" rows={10} maxlength={MAX_SOURCE} /></label>
        <label>Name<input name="name" maxlength={160} placeholder="Pricing page" /></label>
        <button class="button">Add source</button>
      </form>
    </div>,
  ),
);

sources.post("/sources", async (c) => {
  const { kind, name, url, text: pasted } = await readForm(c, {
    kind: choice("Kind", ["url", "text"]),
    name: optional(text("Name", { max: 160 })),
    url: optional(text("Address")),
    text: optional(text("Text", { max: MAX_SOURCE })),
  });
  await addSource(c.get("space"), kind === "url" ? { name, url: url ?? "" } : { name, text: pasted });
  return goTo(c, "/sources", "Source added");
});

sources.get("/sources/:id", async (c) => {
  const space = c.get("space");
  const source = await getSource(space, c.req.param("id"));
  const passages = await readSource(space, source.id);
  const path = `/sources/${source.id}`;
  return show(
    c,
    source.name,
    <div class="narrow">
      <Head title={source.name} back={{ label: "Sources", href: "/sources" }} lead={source.url && <a href={source.url} target="_blank" rel="noopener noreferrer">{source.url}</a>}>
        {source.url && <IconButton action={`${path}/refresh`} label="Read again" icon="refresh-cw" />}
        <IconButton action={`${path}/remove`} label="Remove" icon="trash-2" tone="bad" confirm={`Remove “${source.name}”? Earlier checks keep their quotes.`} />
      </Head>
      {source.problem && <p class="notice bad">{source.problem}</p>}
      <p class="facts-line muted"><Badge tone="calm" icon="clock"><Time at={source.read_at} /></Badge><Badge tone="calm" icon="file-text">{source.size.toLocaleString("en-US")} characters</Badge></p>
      <Card>{passages.slice(0, 200).map((passage) => <p class="brief">{passage}</p>)}</Card>
    </div>,
  );
});

sources.post("/sources/:id/refresh", async (c) => {
  const space = c.get("space");
  const changed = await refreshSource(space, await getSource(space, c.req.param("id")));
  return goTo(c, `/sources/${c.req.param("id")}`, changed ? "The page changed. Checks use the new text." : "Nothing changed");
});

sources.post("/sources/:id/remove", async (c) => {
  await removeSource(c.get("space"), c.req.param("id"));
  return goTo(c, "/sources", "Source removed");
});
