import { useLocation, useNavigate } from "@tanstack/react-router";
import { Schema } from "effect";
import { useEffect } from "react";

import { useLocalStorage } from "~/hooks/useLocalStorage";
import { useScratchProject } from "~/hooks/useScratchProject";
import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import { useRightPanelStore } from "~/rightPanelStore";
import { useProjects, useVisibleThreadShells } from "~/state/entities";

const MASTER_CHAT_KEY = "t3code:fork:master-chat";
const MASTER_CHAT_PENDING_KEY = "t3code:fork:master-chat-pending";

/**
 * The master chat is one thread without a project, remembered by key. Other threads without a
 * project stay ordinary threads. A missing or deleted master chat is started again on open.
 */
export function useMasterChat() {
  const navigate = useNavigate();
  const threads = useVisibleThreadShells();
  const projects = useProjects();
  const { scratchEnvironmentId, startScratchThread } = useScratchProject();
  const [storedKey, setStoredKey] = useLocalStorage(MASTER_CHAT_KEY, "", Schema.String);
  const [pending, setPending] = useLocalStorage(MASTER_CHAT_PENDING_KEY, false, Schema.Boolean);
  const pathname = useLocation({ select: (location) => location.pathname });
  const routeKey = pathname.split("/").slice(1, 3).join(":");
  const master = threads.find(
    (thread) =>
      `${thread.environmentId}:${thread.id}` === storedKey &&
      thread.archivedAt === null &&
      thread.deletedAt === null,
  );
  const scratchKeys = new Set(
    projects
      .filter((project) => project.isScratch)
      .map((project) => `${project.environmentId}:${project.id}`),
  );
  const routeScratchThread = pending
    ? threads.find(
        (thread) =>
          `${thread.environmentId}:${thread.id}` === routeKey &&
          scratchKeys.has(`${thread.environmentId}:${thread.projectId}`),
      )
    : undefined;
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- the draft becomes a server thread on first send; remember that thread in local storage once it exists
  useEffect(() => {
    if (routeScratchThread === undefined) return;
    setStoredKey(`${routeScratchThread.environmentId}:${routeScratchThread.id}`);
    setPending(false);
  }, [routeScratchThread, setStoredKey, setPending]);

  const scratchTarget = scratchEnvironmentId(null);
  // ponytail: any draft counts while a master chat is pending; track the draft id if that misleads.
  const draftOpen = master === undefined && pending && pathname.startsWith("/draft/");
  const active =
    draftOpen || (master !== undefined && `${master.environmentId}:${master.id}` === routeKey);
  const routeThread = threads.find((thread) => `${thread.environmentId}:${thread.id}` === routeKey);
  const open = (): "opened" | "docked" | "started" | "unavailable" => {
    if (
      master &&
      routeThread &&
      routeThread.id !== master.id &&
      routeThread.environmentId === master.environmentId
    ) {
      // Another thread is open: show the master chat beside it instead of leaving it.
      useRightPanelStore
        .getState()
        .openThread(scopeThreadRef(routeThread.environmentId, routeThread.id), master.id);
      return "docked";
    }
    if (active) {
      document.querySelector<HTMLElement>('[data-testid="composer-editor"]')?.focus();
      return "opened";
    }
    if (master) {
      void navigate({
        to: "/$environmentId/$threadId",
        params: { environmentId: master.environmentId, threadId: master.id },
      });
      return "opened";
    }
    if (scratchTarget === null) return "unavailable";
    setPending(true);
    void startScratchThread(scratchTarget);
    return "started";
  };
  return { master, open, active, draftOpen, canStart: scratchTarget !== null };
}
