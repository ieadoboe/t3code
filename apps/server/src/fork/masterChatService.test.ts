import { it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import { expect } from "vite-plus/test";

import { requireOutsideGit } from "./masterChatService.ts";

it.effect("allows the Master chat when the data folder is outside git", () =>
  requireOutsideGit(Effect.succeedSome("/data/scratch")),
);

it.effect("refuses the Master chat when the data folder is inside a git repository", () =>
  Effect.gen(function* () {
    const error = yield* requireOutsideGit(Effect.succeedNone).pipe(Effect.flip);
    expect(error._tag).toBe("MasterChatFolderInGitError");
    expect(error.message).toContain("outside any git repository");
  }),
);
