// @effect-diagnostics nodeBuiltinImport:off
import * as NodeOS from "node:os";
import * as NodePath from "node:path";
import { EnvironmentAuthorizationError } from "@t3tools/contracts";
import * as Effect from "effect/Effect";

import { MASTER_CHAT_FOLDER, MASTER_CHAT_THREAD_ID } from "./masterChat.ts";

/** Set in the hosted container's image. The server, not the client, decides where a shell would run. */
export const isHostedServer = process.env.T3CODE_HOSTED === "1";

export function isInMasterChatFolder(baseDir: string, cwd: string): boolean {
  const root = NodePath.resolve(baseDir, MASTER_CHAT_FOLDER);
  const target = NodePath.resolve(cwd);
  return target === root || target.startsWith(root + NodePath.sep);
}

const refused = (message: string, requiredScope: "terminal:operate" | "filesystem:read") =>
  new EnvironmentAuthorizationError({ message, requiredScope });

/**
 * The Master chat's terminal: refused on a hosted server, where the shell would sit beside the
 * database and credentials. On the user's own computer it opens in the home folder instead of the
 * empty Master chat folder.
 */
export const masterChatTerminalLaunch = <
  Input extends { readonly threadId: string; readonly cwd?: string | undefined },
>(
  input: Input,
  policy: { readonly hosted: boolean; readonly homeDir: string } = {
    hosted: isHostedServer,
    homeDir: NodeOS.homedir(),
  },
): Effect.Effect<Input, EnvironmentAuthorizationError> => {
  if (input.threadId !== MASTER_CHAT_THREAD_ID) return Effect.succeed(input);
  if (policy.hosted) {
    return Effect.fail(
      refused("The Master chat has no terminal on a hosted server.", "terminal:operate"),
    );
  }
  return Effect.succeed({ ...input, cwd: policy.homeDir });
};

/** Files, search and git init are panel actions the Master chat's folder never needs. */
export const guardMasterChatCwd = <A, E, R>(
  baseDir: string,
  cwd: string,
  effect: Effect.Effect<A, E, R>,
): Effect.Effect<A, E | EnvironmentAuthorizationError, R> =>
  isInMasterChatFolder(baseDir, cwd)
    ? Effect.fail(refused("The Master chat's folder is not a workspace.", "filesystem:read"))
    : effect;
