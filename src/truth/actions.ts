import { action } from "../platform/actions";
import { list, number, optional, text } from "../platform/fields";
import type { Space } from "../platform/space";
import { addCheck, listChecks, listClaims, MAX_TEXT, removeCheck, repeatCheck, showCheck, waitForCheck } from "./checks";
import { addSource, getSource, listSources, MAX_SOURCE, refreshSource, removeSource, showSource } from "./sources";
import type { Check } from "./types";

const checkId = text("The check’s id");
const sourceId = text("The source’s id");
const wait = optional(number("How many seconds to wait for the result", { max: 25 }));

const withClaims = async (space: Space, check: Check) => showCheck(check, await listClaims(space, check.id));

export const agentTools = [
  action({
    name: "check_text",
    title: "Check a text",
    description: "Check every claim in a text against the trusted sources. Holds is true only if all of them are proven.",
    method: "post",
    path: "/checks",
    fields: {
      text: text("The full text, such as an answer you’re about to give", { max: MAX_TEXT }),
      agent: optional(text("Your name", { max: 60 })),
      sources: optional(list("Check only against these sources", sourceId, 20)),
      wait,
    },
    run: async (space, { wait: seconds = 0, ...input }) => {
      const { id } = await addCheck(space, input);
      return withClaims(space, await waitForCheck(space, id, seconds));
    },
  }),
  action({
    name: "get_check",
    title: "Get a check",
    description: "The verdict on every claim, with the quote that decides it.",
    method: "get",
    path: "/checks/:check",
    fields: { check: checkId, wait },
    run: async (space, { check, wait: seconds = 0 }) => withClaims(space, await waitForCheck(space, check, seconds)),
  }),
  action({
    name: "list_checks",
    title: "List checks",
    description: "The newest checks first, without their claims.",
    method: "get",
    path: "/checks",
    fields: { before: optional(number("Only checks from before this time, in milliseconds", { max: Number.MAX_SAFE_INTEGER })), limit: optional(number("How many", { min: 1, max: 200 })) },
    run: async (space, input) => ({ checks: (await listChecks(space, input)).map((check) => showCheck(check, [])) }),
  }),
  action({
    name: "list_sources",
    title: "List sources",
    description: "Everything claims are checked against.",
    method: "get",
    path: "/sources",
    fields: {},
    run: async (space) => ({ sources: (await listSources(space)).map(showSource) }),
  }),
];

const personActions = [
  action({
    name: "add_source",
    title: "Add a source",
    description: "Add a text or a public web page that you trust.",
    method: "post",
    path: "/sources",
    fields: { name: optional(text("A short name", { max: 160 })), url: optional(text("The address of a public page")), text: optional(text("The text itself", { max: MAX_SOURCE })) },
    run: async (space, input) => showSource(await addSource(space, input)),
  }),
  action({
    name: "refresh_source",
    title: "Read a source again",
    description: "Load a web page again. Says whether it changed.",
    method: "post",
    path: "/sources/:source/refresh",
    fields: { source: sourceId },
    run: async (space, { source }) => {
      const changed = await refreshSource(space, await getSource(space, source));
      return { ...showSource(await getSource(space, source)), changed };
    },
  }),
  action({
    name: "remove_source",
    title: "Remove a source",
    description: "Stop checking against a source. Earlier checks keep their quotes.",
    method: "delete",
    path: "/sources/:source",
    fields: { source: sourceId },
    destructive: true,
    run: async (space, { source }) => {
      await removeSource(space, source);
      return { removed: true };
    },
  }),
  action({
    name: "repeat_check",
    title: "Check again",
    description: "Repeat a check with the sources as they are now.",
    method: "post",
    path: "/checks/:check/repeat",
    fields: { check: checkId },
    run: async (space, { check }) => withClaims(space, await repeatCheck(space, check)),
  }),
  action({
    name: "delete_check",
    title: "Delete a check",
    description: "Delete a check with its claims.",
    method: "delete",
    path: "/checks/:check",
    fields: { check: checkId },
    destructive: true,
    run: async (space, { check }) => {
      await removeCheck(space, check);
      return { deleted: true };
    },
  }),
];

export const apiActions = [...agentTools, ...personActions];
