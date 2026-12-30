import { html, raw } from "hono/html";
import type { Child, PropsWithChildren } from "hono/jsx";
import { product } from "../product";
import { ICONS, type IconName } from "./icons";
import type { Frame } from "./space";

export interface NavItem {
  label: string;
  href: string;
  icon: IconName;
  also?: string;
}

export const Icon = ({ name, size = 18 }: { name: IconName; size?: number }) => (
  <svg class="icon" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">{raw(ICONS[name])}</svg>
);

export const Wordmark = ({ href = "/" }: { href?: string }) => (
  <a class="wordmark" href={href}>
    <img src="/wordmark.svg" alt={product.name} height="24" />
  </a>
);

type PageProps = PropsWithChildren<{ title: string; shell?: "app" | "plain" | "welcome"; path?: string; waiting?: number; frame?: Frame }>;

export const Page = ({ title, shell = "app", path = "", waiting = 0, frame, children }: PageProps) => html`<!doctype html>${(
  <html lang="en">
    <head>
      <meta charset="utf-8" />
      <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
      <title>{`${title} | ${product.name}`}</title>
      <meta name="robots" content="noindex" />
      <meta name="theme-color" content="#fdfcfc" />
      <link rel="icon" href="/icon.svg" type="image/svg+xml" />
      <link rel="apple-touch-icon" href="/icon-180.png" />
      <link rel="preload" href="/fonts/manrope.woff2" as="font" type="font/woff2" crossorigin="" />
      <link rel="stylesheet" href="/app.css" />
      <script src="/app.js" type="module" />
      {product.scripts.map((src) => <script src={src} type="module" />)}
    </head>
    <body class={shell}>
      <a class="skip" href="#content">Skip to content</a>
      {shell === "app" && <Sidebar path={path} waiting={waiting} frame={frame} />}
      <main id="content">{children}</main>
      {frame?.welcome}
      <div class="toasts" role="status" aria-live="polite" />
    </body>
  </html>
)}`;

const SignOut = () => (
  <form method="post" action="/logout">
    <button class="text-button">
      <Icon name="log-out" />
      Sign out
    </button>
  </form>
);

const Sidebar = ({ path, waiting, frame }: { path: string; waiting: number; frame?: Frame }) => (
  <aside class="sidebar">
    <Wordmark href={product.navigation[0]!.href} />
    {waiting > 0 && (
      <a class="waiting-link" href={product.waitingAt} aria-label={`${waiting} waiting for you`}>
        <Icon name={product.navigation.find(({ href }) => href === product.waitingAt)!.icon} size={20} />
        <b class="count">{waiting}</b>
      </a>
    )}
    <button class="menu-button" type="button" aria-label="Menu" aria-controls="menu" aria-expanded="false">
      <Icon name="menu" size={22} />
      <Icon name="x" size={22} />
    </button>
    <div class="menu" id="menu">
      <nav aria-label="Main">
        {[...product.navigation.slice(0, -1), ...(frame?.links ?? []), ...product.navigation.slice(-1)].map(({ label, href, icon, also = href }) => (
          <a href={href} aria-current={path.startsWith(href) || path.startsWith(also) ? "page" : undefined}>
            <Icon name={icon} size={20} />
            <span>{label}</span>
            {href === product.waitingAt && waiting > 0 && <b class="count">{waiting}</b>}
          </a>
        ))}
      </nav>
      <div class="sidebar-end">{frame?.footer ?? <SignOut />}</div>
    </div>
  </aside>
);

export const Head = ({ title, lead, back, children }: PropsWithChildren<{ title: Child; lead?: Child; back?: { label: string; href: string } }>) => (
  <header class="head">
    <div>
      {back && (
        <a class="back" href={back.href}>
          <Icon name="arrow-left" size={16} />
          {back.label}
        </a>
      )}
      <h1>{title}</h1>
      {lead && <p class="lead">{lead}</p>}
    </div>
    {children && <div class="buttons">{children}</div>}
  </header>
);

type CardProps = PropsWithChildren<{ title?: Child; lead?: Child; action?: Child; icon?: IconName; tone?: Tone }>;

export const Card = ({ title, lead, action, icon, tone = "calm", children }: CardProps) => (
  <section class="card">
    {title && (
      <header>
        {icon && <Dot tone={tone} icon={icon} label="" />}
        <div>
          <h2>{title}</h2>
          {lead && <p class="muted">{lead}</p>}
        </div>
        {action}
      </header>
    )}
    {children}
  </section>
);

export const Empty = ({ title, busy, children }: PropsWithChildren<{ title: string; busy?: boolean }>) => (
  <section class={busy ? "empty busy-orb" : "empty"}>
    <img src="/orbs/1.webp" alt="" width="72" height="72" />
    <h2>{title}</h2>
    {children}
  </section>
);

export const Orb = ({ look, size = 32 }: { look: number; size?: number }) => <img class="orb" src={`/orbs/${look + 1}.webp`} alt="" width={size} height={size} />;

export type Tone = "calm" | "active" | "waiting" | "good" | "bad";

export const Badge = ({ tone, icon, children }: PropsWithChildren<{ tone: Tone; icon?: IconName }>) => (
  <span class={`badge ${tone}`}>
    {icon && <Icon name={icon} size={14} />}
    {children}
  </span>
);

export const Dot = ({ tone, icon, label, size = 32 }: { tone: Tone; icon: IconName; label: string; size?: number }) => (
  <span class={`dot ${tone}`} role={label ? "img" : undefined} aria-label={label || undefined} title={label || undefined}>
    <Icon name={icon} size={size / 2} />
  </span>
);

export const IconLink = ({ href, label, icon }: { href: string; label: string; icon: IconName }) => (
  <a class="icon-button" href={href} aria-label={label} title={label}>
    <Icon name={icon} />
  </a>
);

export const IconButton = ({ action, label, icon, confirm, tone = "" }: { action: string; label: string; icon: IconName; confirm?: string; tone?: "bad" | "" }) => (
  <form method="post" action={action} data-confirm={confirm}>
    <button class={`icon-button ${tone}`} aria-label={label} title={label}>
      <Icon name={icon} />
    </button>
  </form>
);

export interface Option {
  value: string;
  label: string;
  icon: IconName;
  tone?: Tone;
}

type ChoiceProps = { name: string; label: string; options: Option[]; selected?: string; compact?: boolean; toggles?: boolean };

export const Choice = ({ name, label, options, selected = options[0]?.value, compact, toggles }: ChoiceProps) => (
  <fieldset class={compact ? "choice compact" : "choice"} data-toggles={toggles ? name : undefined}>
    <legend class={compact ? "hidden-label" : undefined}>{label}</legend>
    {options.map(({ value, label: text, icon, tone = "calm" }) => (
      <label class={tone} title={compact ? text : undefined}>
        <input type="radio" name={name} value={value} checked={value === selected} aria-label={compact ? text : undefined} />
        <Icon name={icon} size={compact ? 16 : 20} />
        {!compact && <span>{text}</span>}
      </label>
    ))}
  </fieldset>
);

export const Segments = ({ tones, label }: { tones: Tone[]; label: string }) => (
  <span class="segments" role="img" aria-label={label}>
    {tones.map((tone) => <i class={tone} />)}
  </span>
);

const METER_PARTS = 24;

export const Meter = ({ value, max, label }: { value: number; max: number; label: string }) => {
  const share = max > 0 ? Math.min(value / max, 1) : 1;
  const filled = Math.ceil(share * METER_PARTS);
  const tone = share >= 1 ? "bad" : share >= 0.8 ? "waiting" : "good";
  return (
    <span class="segments wide" role="meter" aria-label={label} aria-valuenow={value} aria-valuemin={0} aria-valuemax={max}>
      {Array.from({ length: METER_PARTS }, (_, index) => <i class={index < filled ? tone : ""} />)}
    </span>
  );
};

export const Button = ({ action, label, icon, kind = "", confirm, values = {} }: { action: string; label: string; icon?: IconName; kind?: string; confirm?: string; values?: Record<string, string> }) => (
  <form method="post" action={action} data-confirm={confirm}>
    {Object.entries(values).map(([name, value]) => <input type="hidden" name={name} value={value} />)}
    <button class={`button ${kind}`}>
      {icon && <Icon name={icon} size={16} />}
      {label}
    </button>
  </form>
);

export const Composer = ({ action, name, placeholder, ideas = [], button, max = 12_000, children }: PropsWithChildren<{ action: string; name: string; placeholder: string; ideas?: string[]; button: string; max?: number }>) => (
  <form method="post" action={action} class="composer" data-draft={action}>
    <div class="box">
      <textarea name={name} rows={3} required maxlength={max} aria-label={placeholder} placeholder={placeholder} />
      <div class="bar">
        {children}
        <button class="send" aria-label={button} title={button}>
          <Icon name="arrow-up" size={20} />
        </button>
      </div>
    </div>
    {ideas.length > 0 && (
      <ul class="ideas">
        {ideas.map((idea) => (
          <li>
            <button type="button" data-idea>{idea}</button>
          </li>
        ))}
      </ul>
    )}
  </form>
);

export const Copy = ({ value, label = "Copy" }: { value: string; label?: string }) => (
  <button type="button" class="button quiet small" data-copy={value}>
    <Icon name="copy" size={16} />
    {label}
  </button>
);

export const Snippet = ({ title, value }: { title: string; value: string }) => (
  <figure class="snippet">
    <figcaption>
      {title}
      <Copy value={value} />
    </figcaption>
    <pre tabindex={0}>{value}</pre>
  </figure>
);

export const Time = ({ at }: { at: number }) => {
  const iso = new Date(at).toISOString();
  return <time datetime={iso}>{iso.slice(0, 16).replace("T", " ")}</time>;
};
