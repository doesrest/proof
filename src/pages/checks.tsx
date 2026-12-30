import { Hono } from "hono";
import type { Child } from "hono/jsx";
import { text } from "../platform/fields";
import type { IconName } from "../platform/icons";
import { goTo, readForm, show } from "../platform/page";
import type { App } from "../platform/space";
import { Button, Card, Composer, Dot, Empty, Head, Icon, IconButton, Segments, Time, type Tone } from "../platform/ui";
import { addCheck, getCheck, listChecks, listClaims, MAX_TEXT, removeCheck, repeatCheck } from "../truth/checks";
import { listSources } from "../truth/sources";
import type { Check, Claim, Verdict } from "../truth/types";

export const checks = new Hono<App>();

const VERDICT: Record<Verdict, { tone: Tone; label: string; icon: IconName }> = {
  proven: { tone: "good", label: "Proven", icon: "check" },
  disputed: { tone: "waiting", label: "Disputed", icon: "triangle-alert" },
  unsupported: { tone: "bad", label: "Unsupported", icon: "circle-question-mark" },
};

const VERDICTS = ["proven", "disputed", "unsupported"] as const;

const isOpen = ({ status }: Check) => status === "waiting" || status === "working";

const lookOf = (check: Check): { tone: Tone; label: string; icon: IconName } => {
  if (isOpen(check)) return { tone: "active", label: "Checking", icon: "loader-circle" };
  if (check.status === "failed") return { tone: "bad", label: "Couldn’t check", icon: "x" };
  if (!check.proven && !check.disputed && !check.unsupported) return { tone: "calm", label: "Nothing to check", icon: "minus" };
  if (check.unsupported) return VERDICT.unsupported;
  return check.disputed ? VERDICT.disputed : VERDICT.proven;
};

const tonesOf = (check: Check): Tone[] => VERDICTS.flatMap((verdict) => Array<Tone>(check[verdict]).fill(VERDICT[verdict].tone));

checks.get("/checks", async (c) => {
  const space = c.get("space");
  const [all, sources] = await Promise.all([listChecks(space), listSources(space)]);
  return show(
    c,
    "Checks",
    <>
      <header class="hello">
        <h1>Does it hold up?</h1>
        {!space.think ? (
          <Card title="Connect a model first" icon="brain" lead="Set AI_URL, AI_KEY and AI_MODEL on the server. The readme shows how." />
        ) : sources.length ? (
          <Composer action="/checks" name="text" placeholder="Paste an answer, an article or an email" button="Check" max={MAX_TEXT}>
            <a class="fact small" href="/sources"><Icon name="library" size={16} />{sources.length === 1 ? "1 source" : `${sources.length} sources`}</a>
          </Composer>
        ) : (
          <Card title="Add a source you trust" icon="library" action={<a class="button" href="/sources/new">Add</a>} />
        )}
      </header>
      {all.length > 0 && (
        <section data-live={all.some(isOpen) ? "fast" : ""}>
          <ul class="rows checks">
            {all.map((check) => (
              <li>
                <a href={`/checks/${check.id}`}>
                  <Dot {...lookOf(check)} />
                  <span class="row-title">{check.title}</span>
                  <span class="muted">{check.agent ?? ""}</span>
                  <Segments tones={tonesOf(check)} label={`${check.proven} proven, ${check.disputed} disputed, ${check.unsupported} unsupported`} />
                  <span class="muted small"><Time at={check.created_at} /></span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>,
  );
});

checks.post("/checks", async (c) => {
  const input = await readForm(c, { text: text("Text", { max: MAX_TEXT }) });
  return goTo(c, `/checks/${(await addCheck(c.get("space"), input)).id}`);
});

function markClaims(source: string, claims: Claim[]): Child[] {
  const places = claims
    .map((claim) => ({ claim, start: source.toLowerCase().indexOf(claim.text.toLowerCase()) }))
    .filter(({ start }) => start >= 0)
    .sort((a, b) => a.start - b.start);
  const parts: Child[] = [];
  let end = 0;
  for (const { claim, start } of places) {
    if (start < end) continue;
    const stop = start + claim.text.length;
    parts.push(source.slice(end, start), <a class={VERDICT[claim.verdict].tone} href={`#${claim.id}`} title={VERDICT[claim.verdict].label}>{source.slice(start, stop)}</a>);
    end = stop;
  }
  return [...parts, source.slice(end)];
}

const ClaimCard = ({ claim }: { claim: Claim }) => (
  <section class="card" id={claim.id}>
    <header>
      <Dot {...VERDICT[claim.verdict]} />
      <div>
        <h2>{claim.text}</h2>
        {claim.reason && <p class="muted small">{claim.reason}</p>}
      </div>
    </header>
    {claim.quote && (
      <blockquote>
        <p>{claim.quote}</p>
        <p class="muted small fact"><Icon name="library" size={14} />{claim.source_id ? <a href={`/sources/${claim.source_id}`}>{claim.source_name}</a> : claim.source_name}</p>
      </blockquote>
    )}
  </section>
);

checks.get("/checks/:id", async (c) => {
  const space = c.get("space");
  const check = await getCheck(space, c.req.param("id"));
  const claims = await listClaims(space, check.id);
  const path = `/checks/${check.id}`;
  return show(
    c,
    check.title,
    <div class="narrow" data-live={isOpen(check) ? "fast" : ""}>
      <Head title="Check" back={{ label: "Checks", href: "/checks" }}>
        {!isOpen(check) && <Button action={`${path}/repeat`} label="Check again" icon="rotate-ccw" kind="quiet" />}
        <IconButton action={`${path}/delete`} label="Delete" icon="trash-2" tone="bad" confirm="Delete this check?" />
      </Head>
      {isOpen(check) && <Empty title="Checking every claim" busy />}
      {check.status === "failed" && <p class="notice bad">{check.problem}</p>}
      {check.status === "done" && (
        <>
          <p class="score">
            {VERDICTS.map((verdict) => <span class={VERDICT[verdict].tone} title={VERDICT[verdict].label}><Icon name={VERDICT[verdict].icon} size={20} />{check[verdict]}</span>)}
          </p>
          <Card><p class="claimed">{markClaims(check.text, claims)}</p></Card>
          {claims.map((claim) => <ClaimCard claim={claim} />)}
          {!claims.length && <Empty title="No claims to check in this text" />}
        </>
      )}
    </div>,
  );
});

checks.post("/checks/:id/repeat", async (c) => {
  await repeatCheck(c.get("space"), c.req.param("id"));
  return goTo(c, `/checks/${c.req.param("id")}`);
});

checks.post("/checks/:id/delete", async (c) => {
  await removeCheck(c.get("space"), c.req.param("id"));
  return goTo(c, "/checks", "Check deleted");
});
