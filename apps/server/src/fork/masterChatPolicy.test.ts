import { it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import { describe, expect } from "vite-plus/test";

import {
  guardMasterChatCwd,
  isInMasterChatFolder,
  masterChatTerminalLaunch,
} from "./masterChatPolicy.ts";

const local = { hosted: false, homeDir: "/Users/someone" };
const hosted = { hosted: true, homeDir: "/home/t3" };

describe("Master chat terminal", () => {
  it.effect("opens in the home folder on the user's own computer", () =>
    Effect.gen(function* () {
      const input = { threadId: "master-chat", terminalId: "t1", cwd: "/data/master-chat" };
      const launch = yield* masterChatTerminalLaunch(input, local);
      expect(launch.cwd).toBe("/Users/someone");
      expect(launch.terminalId).toBe("t1");
    }),
  );

  it.effect("is refused on a hosted server", () =>
    Effect.gen(function* () {
      const error = yield* masterChatTerminalLaunch(
        { threadId: "master-chat", cwd: "/data/master-chat" },
        hosted,
      ).pipe(Effect.flip);
      expect(error._tag).toBe("EnvironmentAuthorizationError");
      expect(error.message).toContain("hosted");
    }),
  );

  it.effect("leaves every other thread's terminal alone, hosted or not", () =>
    Effect.gen(function* () {
      const input = { threadId: "thread-1", cwd: "/work/project" };
      expect(yield* masterChatTerminalLaunch(input, hosted)).toBe(input);
      expect(yield* masterChatTerminalLaunch(input, local)).toBe(input);
    }),
  );
});

describe("Master chat folder guard", () => {
  it("matches the folder and anything inside it, nothing beside it", () => {
    expect(isInMasterChatFolder("/data", "/data/master-chat")).toBe(true);
    expect(isInMasterChatFolder("/data", "/data/master-chat/notes/a.md")).toBe(true);
    expect(isInMasterChatFolder("/data", "/data/master-chat-other")).toBe(false);
    expect(isInMasterChatFolder("/data", "/data/scratch")).toBe(false);
    expect(isInMasterChatFolder("/data", "/data/master-chat/../scratch")).toBe(false);
  });

  it.effect("refuses file and git work there and passes it through elsewhere", () =>
    Effect.gen(function* () {
      const refused = yield* guardMasterChatCwd(
        "/data",
        "/data/master-chat",
        Effect.succeed("ok"),
      ).pipe(Effect.flip);
      expect(refused._tag).toBe("EnvironmentAuthorizationError");
      expect(yield* guardMasterChatCwd("/data", "/work/project", Effect.succeed("ok"))).toBe("ok");
    }),
  );
});
