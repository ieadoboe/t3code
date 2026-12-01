import { useNavigate } from "@tanstack/react-router";
import { msg, T, useMessages } from "gt-react";
import type { ReactNode } from "react";

import { useClientSettings } from "~/hooks/useSettings";
import { useSidebarProjectGroups } from "~/hooks/useSidebarProjectGroups";
import { useVisibleThreadShells } from "~/state/entities";

import { classifyFactoryThread, type AttentionKind } from "./factoryData";

const ACTION_LABEL = {
  answer: msg("Answer"),
  approve: msg("Approve"),
  review: msg("Review"),
} satisfies Record<AttentionKind, unknown>;

/** Threads stopped on the owner, then threads at work, across every project. */
export function SidebarWaitingSection() {
  // Without project folders T3 shows its own Working shelf, so this adds only Waiting.
  const showWorking = useClientSettings((settings) => settings.boringSidebarEnabled);
  const m = useMessages();
  const navigate = useNavigate();
  const threads = useVisibleThreadShells();
  const projectGroups = useSidebarProjectGroups();
  const nameByKey = new Map(
    projectGroups.flatMap((group) =>
      group.memberProjectRefs.map(
        (ref) => [`${ref.environmentId}:${ref.projectId}`, group.displayName] as const,
      ),
    ),
  );
  const classified = threads
    .filter((thread) => thread.archivedAt === null && thread.deletedAt === null)
    .map(classifyFactoryThread);
  const waiting = classified.filter((entry) => entry.attention !== null);
  const working = showWorking ? classified.filter((entry) => entry.working) : [];
  const row = ({ thread, attention }: (typeof classified)[number]) => (
    <button
      key={`${thread.environmentId}:${thread.id}`}
      type="button"
      className="flex flex-col gap-0.5 rounded-md px-2 py-1.5 text-left hover:bg-accent"
      onClick={() =>
        void navigate({
          to: "/$environmentId/$threadId",
          params: { environmentId: thread.environmentId, threadId: thread.id },
        })
      }
    >
      <span className="flex items-center gap-2 text-muted-foreground text-xs">
        <span className="min-w-0 flex-1 truncate">
          {nameByKey.get(`${thread.environmentId}:${thread.projectId}`) ?? ""}
        </span>
        {attention === null ? null : (
          <span className="shrink-0 text-foreground/80">{m(ACTION_LABEL[attention])}</span>
        )}
      </span>
      <span className="truncate text-sm">{thread.title}</span>
    </button>
  );
  return (
    <>
      {waiting.length > 0 ? (
        <section className="flex flex-col pb-2" aria-labelledby="sidebar-waiting-heading">
          <SectionHeading id="sidebar-waiting-heading" count={waiting.length}>
            <T>Waiting</T>
          </SectionHeading>
          {waiting.map(row)}
        </section>
      ) : null}
      {working.length > 0 ? (
        <section className="flex flex-col pb-2" aria-labelledby="sidebar-working-heading">
          <SectionHeading id="sidebar-working-heading" count={working.length}>
            <T>Working</T>
          </SectionHeading>
          {working.map(row)}
        </section>
      ) : null}
    </>
  );
}

function SectionHeading(props: { id: string; count: number; children: ReactNode }) {
  return (
    <div className="flex items-center gap-2 px-2 py-1.5 font-medium text-muted-foreground text-xs">
      <span id={props.id}>{props.children}</span>
      <div className="h-px flex-1 bg-border" />
      <span className="tabular-nums">{props.count}</span>
    </div>
  );
}
