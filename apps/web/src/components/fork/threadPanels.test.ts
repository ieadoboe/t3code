import { describe, expect, it } from "vite-plus/test";

import { resolveThreadDetailsVisibility } from "../chat/threadDetailsItems";
import type { ThreadRightPanelState } from "../../rightPanelStore";
import {
  allowedThreadPanelState,
  isPanelAllowed,
  panelKindsFor,
  threadDetailsFor,
} from "./threadPanels";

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

describe("allowedThreadPanelState", () => {
  const saved = {
    isOpen: true,
    activeSurfaceId: "terminal:one",
    surfaces: [
      { id: "terminal:one", kind: "terminal", terminalIds: ["t1"], activeTerminalId: "t1" },
      { id: "browser:new", kind: "preview", resourceId: null },
      { id: "diff", kind: "diff" },
    ],
  } as unknown as ThreadRightPanelState;

  it("drops a saved Terminal tab on a hosted server and moves to the next tab", () => {
    const state = allowedThreadPanelState(
      saved,
      panelKindsFor({ projectId: MASTER, hosted: true }),
    );
    expect(state.surfaces.map((surface) => surface.id)).toEqual(["browser:new"]);
    expect(state.activeSurfaceId).toBe("browser:new");
    expect(saved.surfaces).toHaveLength(3);
  });

  it("keeps the Terminal tab where the terminal is offered", () => {
    const state = allowedThreadPanelState(
      saved,
      panelKindsFor({ projectId: MASTER, hosted: false }),
    );
    expect(state.surfaces.map((surface) => surface.id)).toEqual(["terminal:one", "browser:new"]);
    expect(state.activeSurfaceId).toBe("terminal:one");
  });

  it("returns the same object for the same input, which a store selector needs", () => {
    const kinds = panelKindsFor({ projectId: MASTER, hosted: true });
    expect(allowedThreadPanelState(saved, kinds)).toBe(allowedThreadPanelState(saved, kinds));
    expect(panelKindsFor({ projectId: MASTER, hosted: true })).toBe(kinds);
  });

  it("leaves every other thread's tabs untouched", () => {
    expect(allowedThreadPanelState(saved, undefined)).toBe(saved);
  });
});
