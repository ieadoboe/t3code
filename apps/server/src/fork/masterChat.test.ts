import { describe, expect, it } from "vite-plus/test";

import {
  autonomySection,
  composeMasterChatPrompt,
  DEFAULT_MASTER_CHAT_INSTRUCTIONS,
  formatSnapshot,
  isSecondMasterChatThread,
  MASTER_CHAT_LAUNCH_MESSAGE,
  MASTER_CHAT_PROJECT_ID,
  MASTER_CHAT_THREAD_ID,
} from "./masterChat.ts";

const projects = [
  { id: "p1", title: "townsquar" },
  { id: "p2", title: "coach" },
];

describe("autonomySection", () => {
  it("asks before the irreversible by default and names what counts", () => {
    const text = autonomySection("act_ask_irreversible");
    for (const word of ["push", "deploy", "delete", "money entry", "outside"]) {
      expect(text).toContain(word);
    }
  });

  it("differs for each setting", () => {
    expect(
      new Set([
        autonomySection("ask_first"),
        autonomySection("act_ask_irreversible"),
        autonomySection("full"),
      ]).size,
    ).toBe(3);
  });
});

describe("formatSnapshot", () => {
  it("lists projects, threads waiting on Isaac and threads working", () => {
    const text = formatSnapshot({
      projects,
      threads: [
        {
          id: "t1",
          projectId: "p1",
          title: "Seller payouts export",
          status: "running",
          waitingOnUser: false,
        },
        {
          id: "t2",
          projectId: "p2",
          title: "Run the migration?",
          status: "waiting",
          waitingOnUser: true,
        },
        { id: "t3", projectId: "p1", title: "Old idea", status: "idle", waitingOnUser: false },
      ],
    });
    expect(text).toContain("Projects (2): townsquar, coach");
    expect(text).toMatch(/Waiting on Isaac \(1\):\n- Run the migration\? \(coach, id t2\)/);
    expect(text).toMatch(/Working now \(1\):\n- Seller payouts export \(townsquar, id t1\)/);
    expect(text).not.toContain("Old idea");
  });

  it("says none when nothing is going on", () => {
    const text = formatSnapshot({ projects: [], threads: [] });
    expect(text).toContain("Projects (0): none");
    expect(text).toContain("Waiting on Isaac: none");
    expect(text).toContain("Working now: none");
  });

  it("stays small however much work there is", () => {
    const threads = Array.from({ length: 200 }, (_, index) => ({
      id: `t${index}`,
      projectId: "p1",
      title: `Thread ${index} ${"x".repeat(300)}`,
      status: "running",
      waitingOnUser: false,
    }));
    const text = formatSnapshot({
      projects: Array.from({ length: 100 }, (_, index) => ({
        id: `p${index}`,
        title: `P${index}`,
      })),
      threads,
    });
    expect(text.length).toBeLessThan(4000);
    expect(text).toContain("and 180 more");
  });
});

describe("composeMasterChatPrompt", () => {
  const snapshot = "### Live view\nProjects (0): none";

  it("uses the built-in instructions when the setting is empty", () => {
    const text = composeMasterChatPrompt({ instructions: "  ", autonomy: "full", snapshot });
    expect(text).toContain(DEFAULT_MASTER_CHAT_INSTRUCTIONS);
    expect(text).toContain("Autonomy: full");
    expect(text.endsWith(snapshot)).toBe(true);
  });

  it("uses Isaac's own instructions when set", () => {
    const text = composeMasterChatPrompt({
      instructions: "Be terse.",
      autonomy: "ask_first",
      snapshot,
    });
    expect(text.startsWith("Be terse.")).toBe(true);
    expect(text).not.toContain(DEFAULT_MASTER_CHAT_INSTRUCTIONS);
  });
});

describe("isSecondMasterChatThread", () => {
  it("allows only the Master chat's own thread in its project", () => {
    expect(isSecondMasterChatThread(MASTER_CHAT_PROJECT_ID, MASTER_CHAT_THREAD_ID)).toBe(false);
    expect(isSecondMasterChatThread(MASTER_CHAT_PROJECT_ID, "another")).toBe(true);
    expect(isSecondMasterChatThread("alpha", "another")).toBe(false);
  });
});

describe("launch contract", () => {
  it("tells the agent where to send a thread instead of failing opaquely", () => {
    expect(MASTER_CHAT_LAUNCH_MESSAGE).toContain("projectId");
    expect(MASTER_CHAT_LAUNCH_MESSAGE).toContain("scratch:true");
  });
});

describe("default instructions", () => {
  it("state the launch contract", () => {
    expect(DEFAULT_MASTER_CHAT_INSTRUCTIONS).toContain("scratch: true");
    expect(DEFAULT_MASTER_CHAT_INSTRUCTIONS).toContain("projectId");
  });
});
