import { it as effectIt } from "@effect/vitest";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import { TestClock } from "effect/testing";
import { describe, expect, it } from "vite-plus/test";

import * as Orchestrator from "../orchestration-v2/Orchestrator.ts";
import * as ProjectionStore from "../orchestration-v2/ProjectionStore.ts";
import * as ManagedProjectFolders from "../project/ManagedProjectFolders.ts";
import {
  archiveIdleQuickChats,
  IDLE_CHAT_ARCHIVE_AFTER_MS,
  isIdleQuickChat,
} from "./idleChatArchive.ts";

const NOW = Date.parse("2026-12-10T12:00:00Z");
const ago = (ms: number) => DateTime.makeUnsafe(NOW - ms);
const HOUR = 60 * 60 * 1_000;

const quickChat = (overrides: Record<string, unknown> = {}) =>
  ({
    id: "chat-1",
    projectId: "scratch",
    archivedAt: null,
    pinnedAt: null,
    snoozedUntil: null,
    status: "completed",
    pendingRuntimeRequest: null,
    pendingBackgroundTasks: [],
    pendingGuestMessageCount: 0,
    lineage: { relationshipToParent: "none" },
    createdAt: ago(30 * HOUR),
    updatedAt: ago(25 * HOUR),
    latestRunRequestedAt: ago(26 * HOUR),
    latestRunStartedAt: ago(26 * HOUR),
    latestRunCompletedAt: ago(25 * HOUR),
    latestUserMessageAt: ago(26 * HOUR),
    ...overrides,
  }) as unknown as Parameters<typeof isIdleQuickChat>[0];

const scratch = { nowMs: NOW, inScratchProject: true };

describe("isIdleQuickChat", () => {
  it("archives a settled No project chat idle for a day", () => {
    expect(isIdleQuickChat(quickChat(), scratch)).toBe(true);
    expect(IDLE_CHAT_ARCHIVE_AFTER_MS).toBe(24 * HOUR);
  });

  it("waits until the chat has been idle for a full day", () => {
    const recent = quickChat({ updatedAt: ago(23 * HOUR), latestRunCompletedAt: ago(23 * HOUR) });
    expect(isIdleQuickChat(recent, scratch)).toBe(false);
  });

  it("leaves a reopened chat alone for another day", () => {
    expect(isIdleQuickChat(quickChat({ updatedAt: ago(HOUR) }), scratch)).toBe(false);
  });

  it("never touches project threads", () => {
    expect(isIdleQuickChat(quickChat(), { nowMs: NOW, inScratchProject: false })).toBe(false);
  });

  it("never touches the Master chat or its project", () => {
    expect(isIdleQuickChat(quickChat({ id: "master-chat" }), scratch)).toBe(false);
    expect(isIdleQuickChat(quickChat({ projectId: "master-chat-project" }), scratch)).toBe(false);
  });

  it("skips chats that are working or waiting on the user", () => {
    for (const status of ["running", "waiting", "queued", "starting", "preparing"]) {
      expect(isIdleQuickChat(quickChat({ status }), scratch)).toBe(false);
    }
    const question = { id: "q", kind: "user-input", createdAt: ago(HOUR) };
    expect(isIdleQuickChat(quickChat({ pendingRuntimeRequest: question }), scratch)).toBe(false);
    expect(isIdleQuickChat(quickChat({ pendingBackgroundTasks: [{}] }), scratch)).toBe(false);
  });

  it("skips archived, pinned, snoozed and delegated chats", () => {
    expect(isIdleQuickChat(quickChat({ archivedAt: ago(HOUR) }), scratch)).toBe(false);
    expect(isIdleQuickChat(quickChat({ pinnedAt: ago(HOUR) }), scratch)).toBe(false);
    expect(
      isIdleQuickChat(quickChat({ snoozedUntil: DateTime.makeUnsafe(NOW + HOUR) }), scratch),
    ).toBe(false);
    expect(
      isIdleQuickChat(quickChat({ lineage: { relationshipToParent: "subagent" } }), scratch),
    ).toBe(false);
  });
});

describe("archiveIdleQuickChats", () => {
  effectIt.effect("archives only idle No project chats, through the orchestrator", () => {
    const archived: string[] = [];
    const candidates = [
      quickChat({ id: "old-quick" }),
      quickChat({ id: "old-project-thread", projectId: "alpha" }),
      quickChat({ id: "master-chat", projectId: "scratch" }),
      quickChat({ id: "fresh-quick", updatedAt: ago(HOUR) }),
    ];
    const layer = Layer.mergeAll(
      Layer.succeed(ProjectionStore.ProjectionStoreV2, {
        getSettlementCandidates: () => Effect.succeed(candidates),
      } as never),
      Layer.succeed(ManagedProjectFolders.ManagedProjectFolders, {
        isScratchProject: (projectId: string) => Effect.succeed(projectId === "scratch"),
      } as never),
      Layer.succeed(Orchestrator.OrchestratorV2, {
        dispatch: (command: { type: string; threadId: string }) =>
          Effect.sync(() => {
            archived.push(`${command.type}:${command.threadId}`);
          }),
      } as never),
    );
    return TestClock.setTime(NOW).pipe(
      Effect.andThen(archiveIdleQuickChats),
      Effect.provide(layer),
      Effect.tap(() => Effect.sync(() => expect(archived).toEqual(["thread.archive:old-quick"]))),
    );
  });
});
