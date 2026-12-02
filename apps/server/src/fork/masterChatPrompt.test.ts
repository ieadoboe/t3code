import { it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import { describe, expect } from "vite-plus/test";

import { DEFAULT_STANDING_RULES, MASTER_CHAT_THREAD_ID } from "./masterChat.ts";
import { threadPromptFor } from "./masterChatPrompt.ts";

const settings = (overrides: Record<string, unknown> = {}) => ({
  forkStandingRules: "",
  forkMasterChatInstructions: "",
  forkMasterChatAutonomy: "act_ask_irreversible",
  ...overrides,
});

// Fakes carry only the calls the builder makes.
const services = (current: Record<string, unknown> | "unreadable") =>
  ({
    serverSettings: Option.some({
      getSettings: current === "unreadable" ? Effect.fail("unreadable") : Effect.succeed(current),
    }),
    projectService: Option.some({
      listShells: () => Effect.succeed([{ id: "p1", title: "townsquar" }]),
    }),
    projectionStore: {
      listActiveShellIndex: () => Effect.succeed([{ id: "t1", mayBeLive: true }]),
      getShellSnapshot: () =>
        Effect.succeed({
          threads: [
            {
              id: "t1",
              projectId: "p1",
              title: "Seller payouts export",
              status: "running",
              pendingRuntimeRequest: null,
            },
          ],
        }),
    },
  }) as unknown as Parameters<typeof threadPromptFor>[0];

const run = (input: Parameters<typeof threadPromptFor>[0], threadId: string) =>
  threadPromptFor(input)(threadId);

describe("threadPromptFor", () => {
  it.effect(
    "gives a thread in an ordinary project the standing rules and nothing about coordinating",
    () =>
      Effect.gen(function* () {
        const text = yield* run(services(settings()), "some-thread");
        expect(text).toBe(DEFAULT_STANDING_RULES);
        expect(text).toContain("healthiest in the long run");
        expect(text).not.toContain("Master chat");
      }),
  );

  it.effect(
    "gives the Master chat the standing rules, then its own instructions, autonomy and live view",
    () =>
      Effect.gen(function* () {
        const text = (yield* run(services(settings()), MASTER_CHAT_THREAD_ID)) ?? "";
        expect(text.startsWith(DEFAULT_STANDING_RULES)).toBe(true);
        expect(text).toContain("You are Isaac's Master chat");
        expect(text).toContain("Autonomy: act, ask before the irreversible");
        expect(text).toContain("Seller payouts export (townsquar, id t1)");
      }),
  );

  it.effect("uses Isaac's own standing rules when set", () =>
    Effect.gen(function* () {
      const text = yield* run(
        services(settings({ forkStandingRules: "Be brief." })),
        "some-thread",
      );
      expect(text).toBe("Be brief.");
    }),
  );

  it.effect("starts a thread without a prompt when settings can't be read", () =>
    Effect.gen(function* () {
      expect(yield* run(services("unreadable"), "some-thread")).toBeUndefined();
    }),
  );
});
