import { it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import { expect } from "vitest";

import { requireOutsideGit } from "./masterChatService.ts";

it.effect("allows the Master chat when the data folder is outside git", () =>
  Effect.gen(function* () {
    yield* requireOutsideGit(Effect.succeed(Option.some("/data/scratch")));
  }),
);

it.effect("refuses the Master chat when the data folder is inside a git repository", () =>
  Effect.gen(function* () {
    const error = yield* requireOutsideGit(Effect.succeed(Option.none())).pipe(Effect.flip);
    expect(error._tag).toBe("MasterChatFolderInGitError");
    expect(error.message).toContain("outside any git repository");
  }),
);
