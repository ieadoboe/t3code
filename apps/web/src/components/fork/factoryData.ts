import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";

import { resolveSidebarRowStatus } from "../Sidebar.logic";

export type AttentionKind = "answer" | "approve" | "review";

export interface FactoryThread {
  readonly thread: EnvironmentThreadShell;
  readonly attention: AttentionKind | null;
  readonly working: boolean;
}

/** What a thread needs from its owner, in the words the sidebar and Factory use. */
export function classifyFactoryThread(thread: EnvironmentThreadShell): FactoryThread {
  const status = resolveSidebarRowStatus(thread);
  const attention: AttentionKind | null =
    status === "approval"
      ? "approve"
      : status === "input" || status === "request"
        ? "answer"
        : status === "ready" && thread.pullRequests.some((link) => link.snapshot?.state === "open")
          ? "review"
          : null;
  const working =
    attention === null &&
    (status === "working" ||
      status === "preparing" ||
      (status === "waiting" && thread.runtime?.status === "running"));
  return { thread, attention, working };
}

export interface FactoryProject {
  readonly key: string;
  readonly name: string;
  readonly threads: ReadonlyArray<FactoryThread>;
}

export function groupFactoryProjects(
  threads: ReadonlyArray<EnvironmentThreadShell>,
  projectNameByKey: ReadonlyMap<string, string>,
): ReadonlyArray<FactoryProject> {
  const byName = new Map<string, FactoryThread[]>();
  for (const thread of threads) {
    if (thread.archivedAt !== null || thread.deletedAt !== null) continue;
    const classified = classifyFactoryThread(thread);
    if (classified.attention === null && !classified.working) continue;
    const name =
      projectNameByKey.get(`${thread.environmentId}:${thread.projectId}`) ??
      String(thread.projectId);
    byName.set(name, [...(byName.get(name) ?? []), classified]);
  }
  return [...byName.entries()]
    .map(([name, list]) => ({ key: name, name, threads: list }))
    .toSorted((a, b) => a.name.localeCompare(b.name));
}

/** The master chat: a thread titled "Master chat", else the newest thread without a project. */
export function findMasterChat(
  threads: ReadonlyArray<EnvironmentThreadShell>,
  scratchProjectKeys: ReadonlySet<string>,
): EnvironmentThreadShell | undefined {
  const live = threads.filter((thread) => thread.archivedAt === null && thread.deletedAt === null);
  return (
    live.find((thread) => thread.title.trim().toLowerCase() === "master chat") ??
    live
      .filter((thread) => scratchProjectKeys.has(`${thread.environmentId}:${thread.projectId}`))
      .toSorted((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0]
  );
}
