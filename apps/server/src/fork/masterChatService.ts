import {
  AuthOrchestrationOperateScope,
  CommandId,
  DEFAULT_PROVIDER_INTERACTION_MODE,
  type ModelSelection,
  ProjectId,
  ProviderInstanceId,
  ThreadId,
} from "@t3tools/contracts";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import * as Schema from "effect/Schema";
import { HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http";

import * as EnvironmentAuth from "../auth/EnvironmentAuth.ts";
import * as ServerConfig from "../config.ts";
import * as ThreadLaunch from "../orchestration-v2/ThreadLaunchService.ts";
import * as ThreadManagement from "../orchestration-v2/ThreadManagementService.ts";
import * as ManagedProjectFolders from "../project/ManagedProjectFolders.ts";
import * as ProjectService from "../project/ProjectService.ts";
import * as ServerSettings from "../serverSettings.ts";
import {
  MASTER_CHAT_FOLDER,
  MASTER_CHAT_PROJECT_ID,
  MASTER_CHAT_THREAD_ID,
  MASTER_CHAT_TITLE,
} from "./masterChat.ts";

/** Fails when the server's data folder sits inside a git repository (the same guard scratch uses). */
export const requireOutsideGit = (scratchRoot: Effect.Effect<Option.Option<string>>) =>
  scratchRoot.pipe(
    Effect.flatMap(
      Option.match({
        onNone: () => Effect.fail(new MasterChatFolderInGitError()),
        onSome: () => Effect.void,
      }),
    ),
  );

export class MasterChatFolderInGitError extends Schema.TaggedError<MasterChatFolderInGitError>()(
  "MasterChatFolderInGitError",
  {},
) {
  override get message(): string {
    return "The Master chat needs a data folder outside any git repository. Point T3CODE_HOME at a folder outside it.";
  }
}

const MASTER_CHAT_PATH = "/api/fork/master-chat";

// The Master chat starts on Sonnet; the project's default model keeps later threads there too.
const MASTER_CHAT_MODEL: ModelSelection = {
  instanceId: ProviderInstanceId.make("claudeAgent"),
  model: "claude-sonnet-5-5",
};

/**
 * Creates the Master chat project and thread if this server has none, and returns their ids.
 * The ids are fixed and the commands idempotent, so every client resolves the same thread.
 */
const ensureMasterChat = Effect.gen(function* () {
  const config = yield* ServerConfig.ServerConfig;
  const path = yield* Path.Path;
  const fileSystem = yield* FileSystem.FileSystem;
  const projects = yield* ProjectService.ProjectService;
  const threadLaunch = yield* ThreadLaunch.ThreadLaunchService;
  const threads = yield* ThreadManagement.ThreadManagementService;
  const serverSettings = yield* ServerSettings.ServerSettingsService;
  const managedFolders = yield* ManagedProjectFolders.ManagedProjectFolders;
  yield* requireOutsideGit(managedFolders.scratchRoot);
  const workspaceRoot = path.resolve(config.baseDir, MASTER_CHAT_FOLDER);
  yield* fileSystem.makeDirectory(workspaceRoot, { recursive: true });
  const projectId = ProjectId.make(MASTER_CHAT_PROJECT_ID);
  yield* projects
    .bootstrap({
      commandId: CommandId.make(MASTER_CHAT_PROJECT_ID),
      projectId,
      title: MASTER_CHAT_TITLE,
      workspaceRoot,
      defaultModelSelection: MASTER_CHAT_MODEL,
    })
    .pipe(
      // A racing first request returns the winner as a conflict; the project exists either way.
      Effect.catchTags({ ProjectConflictError: () => Effect.void }),
    );
  const threadId = ThreadId.make(MASTER_CHAT_THREAD_ID);
  // The thread keeps its fixed id for good; launch only runs the first time.
  if ((yield* threads.getThreadShell(threadId)) !== null) {
    return { projectId: MASTER_CHAT_PROJECT_ID, threadId: MASTER_CHAT_THREAD_ID };
  }
  const settings = yield* serverSettings.getSettings;
  yield* threadLaunch.launch({
    commandId: CommandId.make(MASTER_CHAT_THREAD_ID),
    threadId,
    projectId,
    title: MASTER_CHAT_TITLE,
    titleRenamed: true,
    modelSelection: MASTER_CHAT_MODEL,
    runtimeMode: settings.defaultRuntimeMode,
    interactionMode: DEFAULT_PROVIDER_INTERACTION_MODE,
    workspaceStrategy: { type: "root" },
    createdBy: "system",
    creationSource: "server",
  });
  return { projectId: MASTER_CHAT_PROJECT_ID, threadId: MASTER_CHAT_THREAD_ID };
});

const routeMasterChat = HttpRouter.add(
  "POST",
  MASTER_CHAT_PATH,
  Effect.gen(function* () {
    const request = yield* HttpServerRequest.HttpServerRequest;
    const auth = yield* EnvironmentAuth.EnvironmentAuth;
    const session = yield* auth.authenticateHttpRequest(request).pipe(Effect.option);
    if (session._tag === "None" || !session.value.scopes.includes(AuthOrchestrationOperateScope)) {
      return HttpServerResponse.text("Unauthorized", { status: 401 });
    }
    const ids = yield* ensureMasterChat.pipe(
      Effect.tapCause((cause) => Effect.logWarning("Could not start the Master chat", cause)),
      Effect.option,
    );
    return ids._tag === "None"
      ? HttpServerResponse.text("Could not start the Master chat.", { status: 500 })
      : HttpServerResponse.jsonUnsafe(ids.value);
  }),
);

export const layerMasterChat = Layer.mergeAll(routeMasterChat);
