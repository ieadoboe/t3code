import type { ThreadRuntimeSummary } from "@t3tools/client-runtime/state/models";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import {
  EnvironmentId,
  ProjectId,
  ProviderInstanceId,
  ThreadId,
  type ThreadPullRequestLink,
} from "@t3tools/contracts";
import { describe, expect, it, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";

import { render } from "../../../test/render";
import { useSidebarProjectGroups } from "../../hooks/useSidebarProjectGroups";
import type { SidebarProjectSnapshot } from "../../sidebarProjectGrouping";
import { useRightPanelStore } from "../../rightPanelStore";
import { useVisibleThreadShells } from "../../state/entities";
import { makeThreadFixture } from "../../test-fixtures";
import { ForkSidebarBody, useClassicSidebar } from "./ForkSidebarBody";

vi.mock("../../state/entities", { spy: true });
vi.mock("../../hooks/useSidebarProjectGroups", { spy: true });
const scratch = vi.hoisted(() => ({
  target: null as string | null,
  start: (() => undefined) as (environmentId: string) => void,
}));
vi.mock("../../hooks/useScratchProject", () => ({
  useScratchProject: () => ({
    scratchEnvironmentId: () => scratch.target,
    startScratchThread: (environmentId: string) => scratch.start(environmentId),
  }),
}));
vi.mock("../../hooks/useHandleNewThread", () => ({ useNewThreadHandler: () => vi.fn() }));

const environmentId = EnvironmentId.make("local");

function group(id: string, name: string): SidebarProjectSnapshot {
  const fields: Partial<SidebarProjectSnapshot> = {
    id: ProjectId.make(id),
    environmentId,
    projectKey: id,
    title: name,
    workspaceRoot: `/projects/${id}`,
    displayName: name,
    memberProjects: [],
    archived: false,
    repositoryIdentity: null,
    memberProjectRefs: [{ environmentId, projectId: ProjectId.make(id) }],
  };
  return fields as SidebarProjectSnapshot;
}

function runtime(status: ThreadRuntimeSummary["status"]): ThreadRuntimeSummary {
  return {
    status,
    activeRunId: null,
    providerInstanceId: ProviderInstanceId.make("codex"),
    providerName: null,
    lastError: null,
    updatedAt: "2026-01-01T00:00:00.000Z",
  };
}

function thread(
  index: number,
  projectId: string,
  overrides: Partial<EnvironmentThreadShell> = {},
): EnvironmentThreadShell {
  return {
    ...makeThreadFixture({
      environmentId,
      id: ThreadId.make(`thread-${index}`),
      projectId: ProjectId.make(projectId),
      title: `Thread ${index}`,
    }),
    ...overrides,
  };
}

const openPullRequest = { snapshot: { state: "open" } } as unknown as ThreadPullRequestLink;

function seed() {
  vi.mocked(useSidebarProjectGroups).mockReturnValue([
    group("alpha", "Alpha"),
    group("beta", "Beta"),
  ]);
  vi.mocked(useVisibleThreadShells).mockReturnValue([
    thread(1, "alpha", { title: "Needs an answer", hasPendingUserInput: true }),
    thread(2, "alpha", { title: "Needs approval", hasPendingApprovals: true }),
    thread(3, "beta", { title: "PR to review", pullRequests: [openPullRequest] }),
    thread(4, "beta", { title: "Busy agent", runtime: runtime("running") }),
    thread(5, "alpha", { title: "Quiet thread" }),
  ]);
}

describe("ForkSidebarBody", () => {
  it("lists waiting and working threads across projects in plain words", async () => {
    seed();
    await using screen = await render(<ForkSidebarBody />);
    await expect.element(screen.getByText("Needs an answer")).toBeVisible();
    await expect.element(screen.getByText("Answer ·", { exact: false })).toBeVisible();
    await expect.element(screen.getByText("Approve ·", { exact: false })).toBeVisible();
    await expect.element(screen.getByText("Review ·", { exact: false })).toBeVisible();
    await expect.element(screen.getByText("Busy agent")).toBeVisible();
    expect(screen.container.textContent).not.toContain("Quiet thread");
  });

  it("shows a project's waiting count only when above zero", async () => {
    seed();
    await using screen = await render(<ForkSidebarBody />);
    await expect.element(screen.getByRole("button", { name: "Alpha, 2 waiting" })).toBeVisible();
    await expect.element(screen.getByRole("button", { name: "Beta, 1 waiting" })).toBeVisible();
    vi.mocked(useVisibleThreadShells).mockReturnValue([thread(9, "beta")]);
    await screen.rerender(<ForkSidebarBody />);
    const beta = screen.getByRole("button", { name: "Beta", exact: true });
    await expect.element(beta).toBeVisible();
    expect(beta.element().textContent).not.toMatch(/\d/);
  });

  it("opens a project into its sections and goes back", async () => {
    seed();
    await using screen = await render(<ForkSidebarBody />);
    await userEvent.click(screen.getByRole("button", { name: "Alpha, 2 waiting" }));
    await expect.element(screen.getByText("New thread in", { exact: false })).toBeVisible();
    await expect.element(screen.getByText("no repo")).toBeVisible();
    await expect.element(screen.getByText("Waiting")).toBeVisible();
    await expect.element(screen.getByText("Settled")).toBeVisible();
    expect(screen.container.textContent).not.toContain("Busy agent");
    await userEvent.click(screen.getByRole("button", { name: "Projects" }));
    await expect.element(screen.getByText("Busy agent")).toBeVisible();
  });
});

describe("Master chat row", () => {
  it("opens the remembered master chat", async () => {
    seed();
    vi.mocked(useVisibleThreadShells).mockReturnValue([thread(7, "alpha"), thread(8, "alpha")]);
    localStorage.setItem("t3code:fork:master-chat", JSON.stringify("local:thread-7"));
    await using screen = await render(<ForkSidebarBody />);
    await userEvent.click(screen.getByRole("button", { name: /^Master chat/ }));
    await vi.waitFor(() => expect(screen.router!.state.location.pathname).toBe("/local/thread-7"));
  });

  it("docks the master chat beside another open thread", async () => {
    seed();
    vi.mocked(useVisibleThreadShells).mockReturnValue([thread(7, "alpha"), thread(8, "alpha")]);
    localStorage.setItem("t3code:fork:master-chat", JSON.stringify("local:thread-7"));
    const openThread = vi.spyOn(useRightPanelStore.getState(), "openThread");
    await using screen = await render(<ForkSidebarBody />, { router: "/local/thread-8" });
    await userEvent.click(screen.getByRole("button", { name: /^Master chat/ }));
    expect(openThread).toHaveBeenCalledWith(
      { environmentId: "local", threadId: "thread-8" },
      "thread-7",
    );
    expect(screen.router!.state.location.pathname).toBe("/local/thread-8");
    openThread.mockRestore();
  });

  it("starts a thread without a project when none is remembered", async () => {
    seed();
    localStorage.removeItem("t3code:fork:master-chat");
    const start = vi.fn();
    scratch.target = "local";
    scratch.start = start;
    await using screen = await render(<ForkSidebarBody />);
    await userEvent.click(screen.getByRole("button", { name: /^Master chat/ }));
    expect(start).toHaveBeenCalledWith("local");
    scratch.target = null;
  });

  it("marks an unsent master chat draft as open and says how to start it", async () => {
    seed();
    localStorage.removeItem("t3code:fork:master-chat");
    localStorage.setItem("t3code:fork:master-chat-pending", "true");
    await using screen = await render(<ForkSidebarBody />, { router: "/draft/abc" });
    const row = screen.getByRole("button", { name: /^Master chat/ });
    await expect.element(row).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("status").element().textContent?.replace(/\s+/g, " ")).toContain(
      "Send a message to start your master chat",
    );
    localStorage.removeItem("t3code:fork:master-chat-pending");
  });

  it("explains when this server can't start one", async () => {
    seed();
    localStorage.removeItem("t3code:fork:master-chat");
    scratch.target = null;
    await using screen = await render(<ForkSidebarBody />);
    await userEvent.click(screen.getByRole("button", { name: /^Master chat/ }));
    const status = screen.getByRole("status");
    await expect.element(status).toBeVisible();
    expect(status.element().textContent?.replace(/\s+/g, " ")).toContain("start the master chat");
  });
});

function ClassicProbe() {
  const [classic, setClassic] = useClassicSidebar();
  return (
    <button type="button" onClick={() => setClassic(!classic)}>
      {classic ? "classic" : "fork"}
    </button>
  );
}

describe("useClassicSidebar", () => {
  it("defaults to the fork sidebar and switches back to T3's", async () => {
    localStorage.removeItem("t3code:fork:classic-sidebar");
    await using screen = await render(<ClassicProbe />);
    await expect.element(page.getByRole("button", { name: "fork" })).toBeVisible();
    await userEvent.click(screen.getByRole("button", { name: "fork" }));
    await expect.element(page.getByRole("button", { name: "classic" })).toBeVisible();
  });
});
