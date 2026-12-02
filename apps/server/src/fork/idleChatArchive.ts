import { CommandId } from "@t3tools/contracts";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Schedule from "effect/Schedule";

import * as Orchestrator from "../orchestration-v2/Orchestrator.ts";
import * as ProjectionStore from "../orchestration-v2/ProjectionStore.ts";
import * as ManagedProjectFolders from "../project/ManagedProjectFolders.ts";
import { forkParked } from "../serverActivation.ts";
import { MASTER_CHAT_PROJECT_ID, MASTER_CHAT_THREAD_ID } from "./masterChat.ts";

export const IDLE_CHAT_ARCHIVE_AFTER_MS = 24 * 60 * 60 * 1_000;
const SWEEP_EVERY = "15 minutes";

type Candidate = Pick<
  ProjectionStore.ProjectionSettlementCandidate,
  | "id"
  | "projectId"
  | "archivedAt"
  | "pinnedAt"
  | "snoozedUntil"
  | "status"
  | "pendingRuntimeRequest"
  | "pendingBackgroundTasks"
  | "pendingGuestMessageCount"
  | "lineage"
  | "createdAt"
  | "updatedAt"
  | "latestRunRequestedAt"
  | "latestRunStartedAt"
  | "latestRunCompletedAt"
  | "latestUserMessageAt"
>;

const ACTIVE_STATUSES = new Set(["preparing", "queued", "starting", "running", "waiting"]);

const millis = (value: DateTime.Utc | null | undefined) =>
  value == null ? 0 : DateTime.toEpochMillis(value);

/**
 * A finished quick chat: in the No project scratch space, settled (not working, nothing waiting on
 * the user), and idle for a day. Never the Master chat, a project's thread, a pinned or snoozed one.
 */
export function isIdleQuickChat(
  thread: Candidate,
  input: { readonly nowMs: number; readonly inScratchProject: boolean },
): boolean {
  if (!input.inScratchProject) return false;
  if (thread.id === MASTER_CHAT_THREAD_ID || thread.projectId === MASTER_CHAT_PROJECT_ID) {
    return false;
  }
  if (thread.archivedAt !== null || thread.pinnedAt != null) return false;
  if (thread.lineage.relationshipToParent === "subagent") return false;
  if (ACTIVE_STATUSES.has(thread.status)) return false;
  if (thread.pendingRuntimeRequest !== null) return false;
  if ((thread.pendingBackgroundTasks?.length ?? 0) > 0) return false;
  if ((thread.pendingGuestMessageCount ?? 0) > 0) return false;
  if (thread.snoozedUntil != null && millis(thread.snoozedUntil) > input.nowMs) return false;
  // updatedAt moves when the user reopens an archived chat, which restarts its day.
  const idleSince = Math.max(
    millis(thread.createdAt),
    millis(thread.updatedAt),
    millis(thread.latestRunRequestedAt),
    millis(thread.latestRunStartedAt),
    millis(thread.latestRunCompletedAt),
    millis(thread.latestUserMessageAt),
  );
  return input.nowMs - idleSince >= IDLE_CHAT_ARCHIVE_AFTER_MS;
}

export const archiveIdleQuickChats = Effect.gen(function* () {
  const store = yield* ProjectionStore.ProjectionStoreV2;
  const folders = yield* ManagedProjectFolders.ManagedProjectFolders;
  const orchestrator = yield* Orchestrator.OrchestratorV2;
  const nowMs = DateTime.toEpochMillis(yield* DateTime.now);
  const candidates = yield* store.getSettlementCandidates();
  const scratchByProject = new Map<string, boolean>();
  for (const thread of candidates) {
    if (thread.archivedAt !== null) continue;
    let inScratchProject = scratchByProject.get(thread.projectId);
    if (inScratchProject === undefined) {
      inScratchProject = yield* folders.isScratchProject(thread.projectId);
      scratchByProject.set(thread.projectId, inScratchProject);
    }
    if (!isIdleQuickChat(thread, { nowMs, inScratchProject })) continue;
    yield* (
      orchestrator
        .dispatch({
          type: "thread.archive",
          commandId: CommandId.make(`server:idle-archive:${thread.id}:${nowMs}`),
          threadId: thread.id,
        })
        // One thread failing to archive leaves the rest of the sweep running.
        .pipe(Effect.catchCause(() => Effect.void))
    );
  }
});

/** Server-side, so it runs whichever device is open. Archived chats stay searchable and can be reopened. */
export const layerIdleChatArchive = Layer.effectDiscard(
  forkParked(
    archiveIdleQuickChats.pipe(
      Effect.catchCause((cause) => Effect.logWarning("Idle quick-chat archive failed", cause)),
      Effect.repeat(Schedule.spaced(SWEEP_EVERY)),
      Effect.asVoid,
    ),
  ),
);
