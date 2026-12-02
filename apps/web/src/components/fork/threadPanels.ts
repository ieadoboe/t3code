import { FORK_MASTER_CHAT_PROJECT_ID } from "@t3tools/contracts";

import type { RightPanelSurface, ThreadRightPanelState } from "../../rightPanelStore";
import type { ThreadDetailsVisibility } from "../chat/threadDetailsItems";

export type PanelKind =
  | "browser"
  | "terminal"
  | "files"
  | "diff"
  | "pullRequest"
  | "linkedItems"
  | "device"
  | "sideChat";

// Module-level so their identity is stable: store selectors compare results by reference.
const MASTER_CHAT_HOSTED_PANELS: ReadonlySet<PanelKind> = new Set(["browser", "sideChat"]);
const MASTER_CHAT_LOCAL_PANELS: ReadonlySet<PanelKind> = new Set([
  "browser",
  "terminal",
  "sideChat",
]);

/**
 * The right panel's "+" list for a kind of thread. Undefined means T3's full list. Life, Money and
 * Factory join the Master chat's list here when they become panels.
 */
export function panelKindsFor(input: {
  readonly projectId: string | null | undefined;
  /** The server's own answer; unknown counts as hosted so a shell is never offered by guess. */
  readonly hosted: boolean;
}): ReadonlySet<PanelKind> | undefined {
  if (input.projectId !== FORK_MASTER_CHAT_PROJECT_ID) return undefined;
  // A shell belongs on the user's own computer, never on the hosted server beside its credentials.
  return input.hosted ? MASTER_CHAT_HOSTED_PANELS : MASTER_CHAT_LOCAL_PANELS;
}

export const isPanelAllowed = (kinds: ReadonlySet<PanelKind> | undefined, kind: PanelKind) =>
  kinds === undefined || kinds.has(kind);

/** The Master chat has no workspace, so its details card shows none of the workspace blocks. */
export function threadDetailsFor(
  projectId: string | null | undefined,
  visibility: ThreadDetailsVisibility,
): ThreadDetailsVisibility {
  if (projectId !== FORK_MASTER_CHAT_PROJECT_ID) return visibility;
  return {
    ...visibility,
    environment: false,
    openIn: false,
    scripts: false,
    branch: false,
    gitActions: false,
    changes: false,
    servers: false,
  };
}

const PANEL_KIND_OF_SURFACE: Record<RightPanelSurface["kind"], PanelKind> = {
  preview: "browser",
  terminal: "terminal",
  files: "files",
  file: "files",
  diff: "diff",
  "pull-request": "pullRequest",
  "pull-requests": "linkedItems",
  issue: "linkedItems",
  device: "device",
  thread: "sideChat",
  "linked-thread": "linkedItems",
};

/**
 * A panel tab saved earlier that the thread no longer offers is not shown. The saved state stays as
 * it is, so the tab returns where the kind is offered again, such as the terminal on a local server.
 */
// A store selector must return the same object for the same input, or the view re-renders forever.
const filteredStates = new WeakMap<
  ThreadRightPanelState,
  WeakMap<ReadonlySet<PanelKind>, ThreadRightPanelState>
>();

export function allowedThreadPanelState(
  state: ThreadRightPanelState,
  kinds: ReadonlySet<PanelKind> | undefined,
): ThreadRightPanelState {
  if (kinds === undefined) return state;
  const cached = filteredStates.get(state)?.get(kinds);
  if (cached !== undefined) return cached;
  const result = filterThreadPanelState(state, kinds);
  const byKinds = filteredStates.get(state) ?? new WeakMap();
  byKinds.set(kinds, result);
  filteredStates.set(state, byKinds);
  return result;
}

function filterThreadPanelState(
  state: ThreadRightPanelState,
  kinds: ReadonlySet<PanelKind>,
): ThreadRightPanelState {
  const surfaces = state.surfaces.filter((surface) =>
    kinds.has(PANEL_KIND_OF_SURFACE[surface.kind]),
  );
  if (surfaces.length === state.surfaces.length) return state;
  const activeSurfaceId = surfaces.some((surface) => surface.id === state.activeSurfaceId)
    ? state.activeSurfaceId
    : (surfaces[0]?.id ?? null);
  return { ...state, surfaces, activeSurfaceId };
}
