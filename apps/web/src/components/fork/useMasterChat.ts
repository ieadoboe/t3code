import { FORK_MASTER_CHAT_PROJECT_ID } from "@t3tools/contracts";
import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import { useLocation, useNavigate } from "@tanstack/react-router";
import { useState } from "react";

import { usePrimaryEnvironmentId } from "~/state/environments";
import { useRightPanelStore } from "~/rightPanelStore";
import { useVisibleThreadShells } from "~/state/entities";

/** Fixed on the server: every server has exactly one Master chat, in a project of its own. */
const MASTER_CHAT_THREAD_ID = "master-chat";

/** The Master chat's own project is not one of Isaac's projects, so lists leave it out. */
export const isMasterChatProject = (projectId: string) => projectId === FORK_MASTER_CHAT_PROJECT_ID;

/** Asks the server to create the Master chat if it has none. The server owns it. */
async function ensureMasterChat(): Promise<boolean> {
  try {
    const response = await fetch("/api/fork/master-chat", {
      method: "POST",
      credentials: "same-origin",
    });
    return response.ok;
  } catch {
    return false;
  }
}

/**
 * The server's Master chat: one coordinator thread, the same on every browser, desktop and phone.
 * Opening it beside another thread docks it in the right panel; otherwise it opens in place.
 */
export function useMasterChat() {
  const navigate = useNavigate();
  const threads = useVisibleThreadShells();
  const environmentId = usePrimaryEnvironmentId();
  const pathname = useLocation({ select: (location) => location.pathname });
  const [failed, setFailed] = useState(false);
  const routeKey = pathname.split("/").slice(1, 3).join(":");
  const master = threads.find(
    (thread) =>
      thread.id === MASTER_CHAT_THREAD_ID &&
      thread.environmentId === environmentId &&
      thread.archivedAt === null &&
      thread.deletedAt === null,
  );
  const active = master !== undefined && `${master.environmentId}:${master.id}` === routeKey;
  const routeThread = threads.find((thread) => `${thread.environmentId}:${thread.id}` === routeKey);

  const open = async (options?: {
    readonly replace?: boolean;
  }): Promise<"opened" | "docked" | "failed"> => {
    if (active) {
      document.querySelector<HTMLElement>('[data-testid="composer-editor"]')?.focus();
      return "opened";
    }
    if (master === undefined && !(await ensureMasterChat())) {
      setFailed(true);
      return "failed";
    }
    setFailed(false);
    const targetEnvironmentId = master?.environmentId ?? environmentId;
    if (targetEnvironmentId === null) return "failed";
    if (master && routeThread && routeThread.environmentId === master.environmentId) {
      // Another thread is open: show the Master chat beside it instead of leaving it.
      useRightPanelStore
        .getState()
        .openThread(scopeThreadRef(routeThread.environmentId, routeThread.id), master.id);
      return "docked";
    }
    void navigate({
      to: "/$environmentId/$threadId",
      params: { environmentId: targetEnvironmentId, threadId: MASTER_CHAT_THREAD_ID },
      replace: options?.replace === true,
    });
    return "opened";
  };
  return { master, open, active, failed };
}
