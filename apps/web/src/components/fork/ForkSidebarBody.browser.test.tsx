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
vi.mock("../../state/environments", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../state/environments")>()),
  usePrimaryEnvironmentId: () => "local",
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

const masterThread = () => thread(0, "master-chat-project", { id: ThreadId.make("master-chat") });

describe("Master chat row", () => {
  it("opens the server's Master chat", async () => {
    seed();
    vi.mocked(useVisibleThreadShells).mockReturnValue([masterThread(), thread(8, "alpha")]);
    await using screen = await render(<ForkSidebarBody />);
    await userEvent.click(screen.getByRole("button", { name: /^Master chat/ }));
    await vi.waitFor(() =>
      expect(screen.router!.state.location.pathname).toBe("/local/master-chat"),
    );
  });

  it("docks the Master chat beside another open thread", async () => {
    seed();
    vi.mocked(useVisibleThreadShells).mockReturnValue([masterThread(), thread(8, "alpha")]);
    const openThread = vi.spyOn(useRightPanelStore.getState(), "openThread");
    await using screen = await render(<ForkSidebarBody />, { router: "/local/thread-8" });
    await userEvent.click(screen.getByRole("button", { name: /^Master chat/ }));
    await vi.waitFor(() =>
      expect(openThread).toHaveBeenCalledWith(
        { environmentId: "local", threadId: "thread-8" },
        "master-chat",
      ),
    );
    expect(screen.router!.state.location.pathname).toBe("/local/thread-8");
    openThread.mockRestore();
  });

  it("asks the server to create it when none exists, then opens it", async () => {
    seed();
    const fetchSpy = vi.fn(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchSpy);
    await using screen = await render(<ForkSidebarBody />);
    await userEvent.click(screen.getByRole("button", { name: /^Master chat/ }));
    await vi.waitFor(() =>
      expect(screen.router!.state.location.pathname).toBe("/local/master-chat"),
    );
    expect(fetchSpy).toHaveBeenCalledWith(
      "/api/fork/master-chat",
      expect.objectContaining({ method: "POST" }),
    );
    vi.unstubAllGlobals();
  });

  it("says so when the server can't start it", async () => {
    seed();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("no", { status: 500 })),
    );
    await using screen = await render(<ForkSidebarBody />);
    await userEvent.click(screen.getByRole("button", { name: /^Master chat/ }));
    await expect.element(screen.getByRole("status")).toBeVisible();
    expect(screen.getByRole("status").element().textContent).toContain("Couldn't start");
    vi.unstubAllGlobals();
  });

  it("keeps the Master chat's own project out of the Projects list", async () => {
    seed();
    vi.mocked(useSidebarProjectGroups).mockReturnValue([
      group("alpha", "Alpha"),
      group("master-chat-project", "Master chat"),
    ]);
    await using screen = await render(<ForkSidebarBody />);
    await expect.element(screen.getByRole("button", { name: "Alpha, 2 waiting" })).toBeVisible();
    expect(screen.getByRole("button", { name: /^Master chat/ }).elements()).toHaveLength(1);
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
