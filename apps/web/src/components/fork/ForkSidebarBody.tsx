import { scopeProjectRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import { useLocation, useNavigate } from "@tanstack/react-router";
import { ArrowLeftIcon, ChevronRightIcon, MessagesSquareIcon, SquarePenIcon } from "lucide-react";
import { msg, T, useGT, useMessages } from "gt-react";
import { Schema } from "effect";
import { useState, type ReactNode } from "react";

import { ProjectFavicon } from "~/components/ProjectFavicon";
import { readIssueListPreferences } from "~/components/issue/issueListPreferences";
import { readPullRequestListPreferences } from "~/components/pullRequest/pullRequestListPreferences";
import { useNewThreadHandler } from "~/hooks/useHandleNewThread";
import { useLocalStorage } from "~/hooks/useLocalStorage";
import { useScratchProject } from "~/hooks/useScratchProject";
import { useSidebarProjectGroups } from "~/hooks/useSidebarProjectGroups";
import { cn } from "~/lib/utils";
import { useProjects, useVisibleThreadShells } from "~/state/entities";
import type { SidebarProjectSnapshot } from "~/sidebarProjectGrouping";

import {
  classifyFactoryThread,
  findMasterChat,
  type AttentionKind,
  type FactoryThread,
} from "./factoryData";

const CLASSIC_SIDEBAR_KEY = "t3code:fork:classic-sidebar";

/** The fork's sidebar is the default; T3's own layout stays one setting away. */
export function useClassicSidebar() {
  return useLocalStorage(CLASSIC_SIDEBAR_KEY, false, Schema.Boolean);
}

const ACTION_LABEL = {
  answer: msg("Answer"),
  approve: msg("Approve"),
  review: msg("Review"),
} satisfies Record<AttentionKind, unknown>;

function ago(iso: string, now: number) {
  const minutes = Math.max(0, Math.round((now - Date.parse(iso)) / 60_000));
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.round(minutes / 60);
  return hours < 24 ? `${hours}h` : `${Math.round(hours / 24)}d`;
}

const threadKey = (thread: EnvironmentThreadShell) => `${thread.environmentId}:${thread.id}`;

function SectionHeading(props: { children: ReactNode; count?: number; onClick?: () => void }) {
  const Comp = props.onClick ? "button" : "div";
  return (
    <Comp
      type={props.onClick ? "button" : undefined}
      onClick={props.onClick}
      className="flex w-full items-center gap-2 px-2 pt-3 pb-1 text-left font-medium text-muted-foreground text-xs"
    >
      <span>{props.children}</span>
      <span className="h-px flex-1 bg-border" />
      {props.count === undefined ? null : <span className="tabular-nums">{props.count}</span>}
    </Comp>
  );
}

function ThreadRow(props: {
  entry: FactoryThread;
  project: SidebarProjectSnapshot | null;
  projectName: string | null;
  active: boolean;
  now: number;
  onOpen: (thread: EnvironmentThreadShell) => void;
}) {
  const m = useMessages();
  const { thread, attention } = props.entry;
  const action = attention === null ? null : m(ACTION_LABEL[attention]);
  const time = ago(thread.updatedAt, props.now);
  return (
    <button
      type="button"
      aria-current={props.active ? "page" : undefined}
      className={cn(
        "flex w-full flex-col gap-0.5 rounded-md px-2 py-1.5 text-left hover:bg-accent",
        props.active && "bg-accent",
      )}
      onClick={() => props.onOpen(thread)}
    >
      {props.projectName === null ? null : (
        <span className="flex items-center gap-2 text-muted-foreground text-xs">
          {props.project ? <ProjectFavicon project={props.project} className="size-3.5" /> : null}
          <span className="min-w-0 flex-1 truncate">{props.projectName}</span>
          <span className="shrink-0 tabular-nums">
            {action === null ? null : <span className="text-foreground/80">{action} · </span>}
            {time}
          </span>
        </span>
      )}
      <span className="flex items-center gap-2">
        <span className="min-w-0 flex-1 truncate text-sm">{thread.title}</span>
        {props.projectName === null ? (
          <span className="shrink-0 text-muted-foreground text-xs tabular-nums">
            {action === null ? null : <span className="text-foreground/80">{action} · </span>}
            {time}
          </span>
        ) : null}
      </span>
    </button>
  );
}

/** Why a master chat can't start here, and what fixes it. */
export function MasterChatUnavailable() {
  return (
    <T>Can't start the master chat because this server keeps its data inside a git repository.</T>
  );
}

function projectRefKey(ref: { environmentId: string; projectId: string }) {
  return `${ref.environmentId}:${ref.projectId}`;
}

export function ForkSidebarBody() {
  const gt = useGT();
  const navigate = useNavigate();
  const handleNewThread = useNewThreadHandler();
  const { scratchEnvironmentId, startScratchThread } = useScratchProject();
  const threads = useVisibleThreadShells();
  const projects = useProjects();
  const groups = useSidebarProjectGroups().filter((group) => !group.archived);
  const [openProjectKey, setOpenProjectKey] = useState<string | null>(null);
  const [settledOpen, setSettledOpen] = useState(false);
  const [masterHelpOpen, setMasterHelpOpen] = useState(false);
  const [now] = useState(() => Date.now());
  const activeKey = useLocation({
    select: (location) => location.pathname.split("/").slice(1, 3).join(":"),
  });

  const groupByRef = new Map<string, SidebarProjectSnapshot>();
  for (const group of groups) {
    for (const ref of group.memberProjectRefs) groupByRef.set(projectRefKey(ref), group);
  }
  const live = threads.filter((thread) => thread.archivedAt === null && thread.deletedAt === null);
  const classified = live.map(classifyFactoryThread);
  const groupOf = (thread: EnvironmentThreadShell) => groupByRef.get(projectRefKey(thread));
  const openThread = (thread: EnvironmentThreadShell) =>
    void navigate({
      to: "/$environmentId/$threadId",
      params: { environmentId: thread.environmentId, threadId: thread.id },
    });
  const scratchKeys = new Set(
    projects
      .filter((project) => project.isScratch)
      .map((project) => `${project.environmentId}:${project.id}`),
  );
  const master = findMasterChat(threads, scratchKeys);
  const openProject = groups.find((group) => group.projectKey === openProjectKey) ?? null;

  if (openProject !== null) {
    const mine = classified.filter((entry) => groupOf(entry.thread) === openProject);
    const waiting = mine.filter((entry) => entry.attention !== null);
    const working = mine.filter((entry) => entry.working);
    const settled = mine.filter((entry) => entry.attention === null && !entry.working);
    const repo = openProject.repositoryIdentity;
    const repoLabel =
      repo?.owner && repo.name ? `${repo.owner}/${repo.name}` : (repo?.displayName ?? null);
    const firstRef = openProject.memberProjectRefs[0];
    return (
      <nav className="flex flex-col px-1" aria-label={gt("Project threads")}>
        <button
          type="button"
          className="flex items-center gap-1.5 rounded-md px-2 py-1.5 text-muted-foreground text-sm hover:bg-accent hover:text-foreground"
          onClick={() => setOpenProjectKey(null)}
        >
          <ArrowLeftIcon className="size-3.5" />
          <T>Projects</T>
        </button>
        <div className="flex items-center gap-2 px-2 pt-2 pb-1">
          <ProjectFavicon project={openProject} className="size-5" />
          <div className="flex min-w-0 flex-col">
            <span className="truncate font-medium text-sm">{openProject.displayName}</span>
            <span className="truncate font-mono text-muted-foreground text-xs">
              {repoLabel ?? gt("no repo")}
            </span>
          </div>
        </div>
        {firstRef ? (
          <button
            type="button"
            className="mx-1 mt-1 flex items-center gap-2 rounded-md border border-border px-2 py-1.5 text-sm hover:bg-accent"
            onClick={() =>
              void handleNewThread(scopeProjectRef(firstRef.environmentId, firstRef.projectId))
            }
          >
            <SquarePenIcon className="size-3.5" />
            <span className="truncate">
              <T>New thread in</T> {openProject.displayName}
            </span>
          </button>
        ) : null}
        {mine.length === 0 ? (
          <p className="px-2 pt-4 text-muted-foreground text-sm">
            <T>No threads yet.</T>
          </p>
        ) : null}
        {waiting.length > 0 ? (
          <>
            <SectionHeading count={waiting.length}>
              <T>Waiting</T>
            </SectionHeading>
            {waiting.map((entry) => (
              <ThreadRow
                key={threadKey(entry.thread)}
                entry={entry}
                project={null}
                projectName={null}
                active={threadKey(entry.thread) === activeKey}
                now={now}
                onOpen={openThread}
              />
            ))}
          </>
        ) : null}
        {working.length > 0 ? (
          <>
            <SectionHeading count={working.length}>
              <T>Working</T>
            </SectionHeading>
            {working.map((entry) => (
              <ThreadRow
                key={threadKey(entry.thread)}
                entry={entry}
                project={null}
                projectName={null}
                active={threadKey(entry.thread) === activeKey}
                now={now}
                onOpen={openThread}
              />
            ))}
          </>
        ) : null}
        {settled.length > 0 ? (
          <>
            <SectionHeading count={settled.length} onClick={() => setSettledOpen((open) => !open)}>
              <T>Settled</T>
            </SectionHeading>
            {settledOpen
              ? settled.map((entry) => (
                  <ThreadRow
                    key={threadKey(entry.thread)}
                    entry={entry}
                    project={null}
                    projectName={null}
                    active={threadKey(entry.thread) === activeKey}
                    now={now}
                    onOpen={openThread}
                  />
                ))
              : null}
          </>
        ) : null}
        <SectionHeading>
          <T>In this project</T>
        </SectionHeading>
        <button
          type="button"
          className="rounded-md px-2 py-1.5 text-left text-sm hover:bg-accent"
          onClick={() => void navigate({ to: "/issues", search: readIssueListPreferences() })}
        >
          <T>Issues</T>
        </button>
        <button
          type="button"
          className="rounded-md px-2 py-1.5 text-left text-sm hover:bg-accent"
          onClick={() =>
            void navigate({ to: "/pull-requests", search: readPullRequestListPreferences() })
          }
        >
          <T>Pull requests</T>
        </button>
        <button
          type="button"
          className="rounded-md px-2 py-1.5 text-left text-sm hover:bg-accent"
          onClick={() => void navigate({ to: "/layers" })}
        >
          <T>Life tasks</T>
        </button>
      </nav>
    );
  }

  const waiting = classified.filter((entry) => entry.attention !== null);
  const working = classified.filter((entry) => entry.working);
  const scratchTarget = scratchEnvironmentId(null);
  const nameOf = (thread: EnvironmentThreadShell) => groupOf(thread)?.displayName ?? "";
  return (
    <nav className="flex flex-col px-1" aria-label={gt("Threads")}>
      <button
        type="button"
        className={cn(
          "flex items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-accent",
          master !== undefined && threadKey(master) === activeKey && "bg-accent",
        )}
        onClick={() => {
          if (master) openThread(master);
          else if (scratchTarget !== null) void startScratchThread(scratchTarget);
          else setMasterHelpOpen((open) => !open);
        }}
      >
        <MessagesSquareIcon className="size-4 text-muted-foreground" />
        <span className="flex-1">
          <T>Master chat</T>
        </span>
        {master ? (
          <span className="text-muted-foreground text-xs tabular-nums">
            {ago(master.updatedAt, now)}
          </span>
        ) : null}
      </button>
      {masterHelpOpen && master === undefined && scratchTarget === null ? (
        <p role="status" className="px-2 pb-1 text-muted-foreground text-xs">
          <MasterChatUnavailable />
        </p>
      ) : null}
      {waiting.length > 0 ? (
        <>
          <SectionHeading count={waiting.length}>
            <T>Waiting</T>
          </SectionHeading>
          {waiting.map((entry) => (
            <ThreadRow
              key={threadKey(entry.thread)}
              entry={entry}
              project={groupOf(entry.thread) ?? null}
              projectName={nameOf(entry.thread)}
              active={threadKey(entry.thread) === activeKey}
              now={now}
              onOpen={openThread}
            />
          ))}
        </>
      ) : null}
      {working.length > 0 ? (
        <>
          <SectionHeading count={working.length}>
            <T>Working</T>
          </SectionHeading>
          {working.map((entry) => (
            <ThreadRow
              key={threadKey(entry.thread)}
              entry={entry}
              project={groupOf(entry.thread) ?? null}
              projectName={nameOf(entry.thread)}
              active={threadKey(entry.thread) === activeKey}
              now={now}
              onOpen={openThread}
            />
          ))}
        </>
      ) : null}
      <SectionHeading>
        <T>Projects</T>
      </SectionHeading>
      {groups.map((group) => {
        const waitingCount = waiting.filter((entry) => groupOf(entry.thread) === group).length;
        const hasThreads = classified.some((entry) => groupOf(entry.thread) === group);
        return (
          <button
            key={group.projectKey}
            type="button"
            className={cn(
              "group flex items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-accent",
              !hasThreads && "text-muted-foreground",
              classified.some(
                (entry) => groupOf(entry.thread) === group && threadKey(entry.thread) === activeKey,
              ) && "bg-accent",
            )}
            aria-label={
              waitingCount > 0
                ? gt("{project}, {count} waiting", {
                    project: group.displayName,
                    count: waitingCount,
                  })
                : group.displayName
            }
            onClick={() => setOpenProjectKey(group.projectKey)}
          >
            <ProjectFavicon project={group} className="size-4" />
            <span className="min-w-0 flex-1 truncate">{group.displayName}</span>
            {waitingCount > 0 ? (
              <span className="text-foreground/80 text-xs tabular-nums">{waitingCount}</span>
            ) : (
              <ChevronRightIcon className="size-3.5 opacity-0 group-hover:opacity-60" />
            )}
          </button>
        );
      })}
    </nav>
  );
}
