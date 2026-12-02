import { EnvironmentId, ProjectId, ThreadId } from "@t3tools/contracts";
import { describe, expect, it, vi } from "vite-plus/test";

import { render } from "../../test/render";
import { useAllEnvironmentShellsBootstrapped, useVisibleThreadShells } from "../state/entities";
import { makeThreadFixture } from "../test-fixtures";
import { IndexDraftLanding } from "./_chat.index";

vi.mock("../state/entities", { spy: true });
vi.mock("../state/environments", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../state/environments")>()),
  usePrimaryEnvironmentId: () => "local",
}));
vi.mock("../hooks/useHandleNewThread", () => ({ useNewThreadHandler: () => vi.fn() }));

const masterThread = () =>
  makeThreadFixture({
    environmentId: EnvironmentId.make("local"),
    id: ThreadId.make("master-chat"),
    projectId: ProjectId.make("master-chat-project"),
    title: "Master chat",
  });

describe("app home", () => {
  it("opens on the Master chat", async () => {
    vi.mocked(useAllEnvironmentShellsBootstrapped).mockReturnValue(true);
    vi.mocked(useVisibleThreadShells).mockReturnValue([masterThread()]);
    await using screen = await render(<IndexDraftLanding />, { router: "/" });
    await vi.waitFor(() =>
      expect(screen.router!.state.location.pathname).toBe("/local/master-chat"),
    );
  });

  it("asks the server to create the Master chat first when it is missing", async () => {
    vi.mocked(useAllEnvironmentShellsBootstrapped).mockReturnValue(true);
    vi.mocked(useVisibleThreadShells).mockReturnValue([]);
    const fetchSpy = vi.fn(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchSpy);
    await using screen = await render(<IndexDraftLanding />, { router: "/" });
    await vi.waitFor(() =>
      expect(screen.router!.state.location.pathname).toBe("/local/master-chat"),
    );
    expect(fetchSpy).toHaveBeenCalledOnce();
    vi.unstubAllGlobals();
  });
});
