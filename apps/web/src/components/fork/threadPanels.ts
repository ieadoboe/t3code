import { FORK_MASTER_CHAT_PROJECT_ID } from "@t3tools/contracts";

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
  return new Set<PanelKind>(
    input.hosted ? ["browser", "sideChat"] : ["browser", "terminal", "sideChat"],
  );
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
