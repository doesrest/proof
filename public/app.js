const LIVE_INTERVAL = { fast: 1500, normal: 6000 };
const TOAST_TIME = 4000;

function toast(message) {
  const note = document.createElement("p");
  note.textContent = message;
  document.querySelector(".toasts").replaceChildren(note);
  setTimeout(() => note.remove(), TOAST_TIME);
}

function showNotice() {
  const notice = document.cookie.match(/(?:^|; )notice=([^;]*)/)?.[1];
  if (!notice) return;
  document.cookie = "notice=; path=/; max-age=0";
  toast(decodeURIComponent(notice));
}

const storage = {
  get: (key) => {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set: (key, value) => {
    try {
      if (value) localStorage.setItem(key, value);
      else localStorage.removeItem(key);
    } catch {}
  },
};

const draftKey = (form) => `draft:${form.dataset.draft}`;

function clearErrors(form) {
  form.querySelectorAll("p.wrong").forEach((element) => element.remove());
  form.querySelectorAll("[aria-invalid]").forEach((element) => element.removeAttribute("aria-invalid"));
}

function showError(form, { message, field }) {
  const input = field && form.elements[field.split(".")[0]];
  if (!(input instanceof HTMLElement) || input.type === "hidden") return toast(message);
  const note = document.createElement("p");
  note.className = "wrong";
  note.id = `error-${input.name}`;
  note.textContent = message;
  input.setAttribute("aria-invalid", "true");
  input.setAttribute("aria-describedby", note.id);
  input.insertAdjacentElement("afterend", note);
  input.focus();
}

async function submit(form, button) {
  if (form.dataset.confirm && !confirm(form.dataset.confirm)) return;
  clearErrors(form);
  const body = new URLSearchParams(new FormData(form, button));
  button?.classList.add("busy");
  form.inert = true;
  try {
    const response = await fetch(form.action, { method: "POST", body, headers: { Accept: "application/json" } });
    if (!response.ok) {
      const { error } = await response.json();
      form.inert = false;
      return showError(form, error);
    }
    if (form.dataset.draft) storage.set(draftKey(form), "");
    if (response.redirected) {
      if (response.url === location.href) return location.reload();
      return location.assign(response.url);
    }
    if (response.headers.get("content-type")?.includes("application/json")) return location.assign((await response.json()).next);
    const page = new DOMParser().parseFromString(await response.text(), "text/html");
    document.querySelector("main").replaceWith(page.querySelector("main"));
    document.title = page.title;
    scrollTo(0, 0);
  } catch {
    form.inert = false;
    toast("You seem to be offline. Try again.");
  } finally {
    button?.classList.remove("busy");
  }
}

document.addEventListener("submit", (event) => {
  if ("native" in event.target.dataset) return;
  event.preventDefault();
  submit(event.target, event.submitter);
});

function toggleMenu(open) {
  const sidebar = document.querySelector(".sidebar");
  if (!sidebar) return;
  sidebar.classList.toggle("open", open);
  sidebar.querySelector(".menu-button").setAttribute("aria-expanded", String(open));
}

document.addEventListener("click", ({ target }) => {
  const isOpen = document.querySelector(".sidebar.open");
  if (target.closest(".menu-button")) toggleMenu(!isOpen);
  else if (isOpen && !target.closest(".sidebar")) toggleMenu(false);
});

document.addEventListener("click", async (event) => {
  const button = event.target.closest("button");
  if (!button) return;
  const form = button.closest("form");
  if (button.dataset.copy) {
    await navigator.clipboard.writeText(button.dataset.copy);
    toast("Copied");
  }
  if ("idea" in button.dataset) {
    const input = form.querySelector("textarea");
    input.value = button.textContent;
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.focus();
  }
  if (button.dataset.fill) {
    for (const [name, value] of Object.entries(JSON.parse(button.dataset.fill))) form.elements[name].value = value;
    form.elements.model.focus();
  }
});

document.addEventListener("input", ({ target }) => {
  if (target.form?.dataset.draft && target.matches("textarea")) storage.set(draftKey(target.form), target.value);
});

function toggleParts(group) {
  const form = group.closest("form");
  const { value } = form.elements[group.dataset.toggles];
  form.querySelectorAll("[data-when]").forEach((part) => {
    part.hidden = !part.dataset.when.split(" ").includes(value);
  });
}

document.addEventListener("change", ({ target }) => {
  const group = target.closest("[data-toggles]");
  if (group) toggleParts(group);
  if (target.form && "autosave" in target.form.dataset) target.form.requestSubmit();
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") toggleMenu(false);
  if (event.key === "Enter" && !event.shiftKey && !event.isComposing && event.target.matches(".composer textarea") && matchMedia("(hover: hover)").matches) {
    event.preventDefault();
    event.target.form.requestSubmit(event.target.form.querySelector(".send"));
  }
});

function localTimes(root) {
  const format = new Intl.DateTimeFormat("en", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  root.querySelectorAll("time").forEach((element) => {
    element.textContent = format.format(new Date(element.dateTime));
  });
}

function prepare(root) {
  localTimes(root);
  root.querySelectorAll("[data-toggles]").forEach(toggleParts);
  root.querySelectorAll("[data-zone]").forEach((input) => {
    input.value = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  });
  root.querySelectorAll("form[data-draft]").forEach((form) => {
    form.querySelector("textarea").value ||= storage.get(draftKey(form)) ?? "";
  });
}

const isBusy = (region) => region.contains(document.activeElement) && document.activeElement.matches("input, textarea, select, button, summary");

function refreshMenu(page) {
  const next = page.querySelector(".sidebar");
  const sidebar = document.querySelector(".sidebar");
  if (!next || !sidebar || sidebar.classList.contains("open")) return;
  sidebar.querySelector("nav").replaceWith(next.querySelector("nav"));
  sidebar.querySelector(".waiting-link")?.remove();
  const waiting = next.querySelector(".waiting-link");
  if (waiting) sidebar.querySelector(".menu-button").before(waiting);
}

async function refresh() {
  const region = document.querySelector("[data-live]");
  if (region && !document.hidden && !isBusy(region) && !region.querySelector("details[open]")) {
    const response = await fetch(location.href).catch(() => null);
    if (response?.ok && !response.redirected) {
      const page = new DOMParser().parseFromString(await response.text(), "text/html");
      const next = page.querySelector("[data-live]");
      if (next) prepare(next);
      if (next && !isBusy(region) && next.outerHTML !== region.outerHTML) region.replaceWith(next);
      refreshMenu(page);
    }
  }
  schedule();
}

function schedule() {
  const region = document.querySelector("[data-live]");
  setTimeout(refresh, region?.dataset.live === "fast" ? LIVE_INTERVAL.fast : LIVE_INTERVAL.normal);
}

prepare(document);
showNotice();
schedule();
