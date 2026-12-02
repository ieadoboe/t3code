import * as Effect from "effect/Effect";
import * as Option from "effect/Option";

import type * as ProjectionStore from "../orchestration-v2/ProjectionStore.ts";
import type * as ProjectService from "../project/ProjectService.ts";
import type * as ServerSettings from "../serverSettings.ts";
import {
  composeMasterChatPrompt,
  formatSnapshot,
  MASTER_CHAT_PROJECT_ID,
  MASTER_CHAT_THREAD_ID,
  standingRulesText,
} from "./masterChat.ts";

/**
 * What the server appends to a thread's system prompt each turn. Every thread gets the standing
 * rules; the Master chat also gets its coordinator instructions, autonomy and a live view of the
 * work. Takes the services as values so the session manager, which sits below thread management,
 * can call it. Undefined when the settings aren't readable.
 */
export const threadPromptFor =
  (services: {
    readonly serverSettings: Option.Option<ServerSettings.ServerSettingsService["Service"]>;
    readonly projectService: Option.Option<ProjectService.ProjectService["Service"]>;
    readonly projectionStore: ProjectionStore.ProjectionStoreV2["Service"];
  }) =>
  (threadId: string): Effect.Effect<string | undefined> =>
    Option.match(services.serverSettings, {
      onNone: () => Effect.succeed<string | undefined>(undefined),
      onSome: (serverSettings) =>
        Effect.gen(function* () {
          const settings = yield* serverSettings.getSettings;
          const standingRules = standingRulesText(settings.forkStandingRules);
          const projectService = Option.getOrUndefined(services.projectService);
          if (threadId !== MASTER_CHAT_THREAD_ID || projectService === undefined) {
            return standingRules;
          }
          const coordinator = yield* Effect.gen(function* () {
            const [projectShells, activeIndex] = yield* Effect.all([
              projectService.listShells(),
              services.projectionStore.listActiveShellIndex(),
            ]);
            const liveIds = activeIndex.flatMap((entry) => (entry.mayBeLive ? [entry.id] : []));
            const shells =
              liveIds.length === 0
                ? []
                : (yield* services.projectionStore.getShellSnapshot({
                    location: "active",
                    threadIds: liveIds,
                  })).threads;
            return composeMasterChatPrompt({
              instructions: settings.forkMasterChatInstructions,
              autonomy: settings.forkMasterChatAutonomy,
              snapshot: formatSnapshot({
                projects: projectShells
                  .filter((project) => project.id !== MASTER_CHAT_PROJECT_ID)
                  .map((project) => ({ id: project.id, title: project.title })),
                threads: shells
                  .filter((thread) => thread.id !== MASTER_CHAT_THREAD_ID)
                  .map((thread) => ({
                    id: thread.id,
                    projectId: thread.projectId,
                    title: thread.title,
                    status: thread.status,
                    waitingOnUser: thread.pendingRuntimeRequest !== null,
                  })),
              }),
            });
          }).pipe(
            // The Master chat keeps the standing rules even if the live view can't be read.
            Effect.catchCause(() => Effect.succeed("")),
          );
          return coordinator === "" ? standingRules : `${standingRules}\n\n${coordinator}`;
        }).pipe(
          // A thread still starts if the settings or the live view can't be read.
          Effect.catchCause(() => Effect.succeed<string | undefined>(undefined)),
        ),
    });
