import { describe, expect, it } from "vite-plus/test";

import { resolveThreadDetailsVisibility } from "../chat/threadDetailsItems";
import { isPanelAllowed, panelKindsFor, threadDetailsFor } from "./threadPanels";

const MASTER = "master-chat-project";

describe("panelKindsFor", () => {
  it("leaves every other thread with T3's full list", () => {
    expect(panelKindsFor({ projectId: "alpha", hosted: true })).toBeUndefined();
    expect(isPanelAllowed(undefined, "terminal")).toBe(true);
  });

  it("gives the Master chat the browser and side chat on a hosted server", () => {
    const kinds = panelKindsFor({ projectId: MASTER, hosted: true });
    expect([...kinds!].sort()).toEqual(["browser", "sideChat"]);
    expect(isPanelAllowed(kinds, "terminal")).toBe(false);
    for (const kind of ["files", "diff", "pullRequest", "linkedItems", "device"] as const) {
      expect(isPanelAllowed(kinds, kind)).toBe(false);
    }
  });

  it("adds the terminal on the user's own computer", () => {
    const kinds = panelKindsFor({ projectId: MASTER, hosted: false });
    expect(isPanelAllowed(kinds, "terminal")).toBe(true);
    expect(isPanelAllowed(kinds, "files")).toBe(false);
  });
});

describe("threadDetailsFor", () => {
  const defaults = resolveThreadDetailsVisibility({
    threadDetailsItems: {},
    threadDetailsUsageEnabled: false,
  } as never);

  it("hides the workspace blocks for the Master chat only", () => {
    const master = threadDetailsFor(MASTER, defaults);
    for (const id of [
      "environment",
      "openIn",
      "scripts",
      "branch",
      "gitActions",
      "changes",
    ] as const) {
      expect(master[id]).toBe(false);
    }
    expect(master.sideChats).toBe(defaults.sideChats);
    expect(threadDetailsFor("alpha", defaults)).toBe(defaults);
  });
});
