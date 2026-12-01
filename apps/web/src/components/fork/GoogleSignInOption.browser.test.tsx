import { describe, expect, it, vi } from "vite-plus/test";

import { render } from "../../../test/render";
import { GoogleSignInOption } from "./GoogleSignInOption";

const serve = (body: unknown) =>
  vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify(body)));

describe("GoogleSignInOption", () => {
  it("offers Sign in with Google when the server has it", async () => {
    using _fetch = serve({ google: true });
    await using screen = await render(<GoogleSignInOption />, { router: false });
    const link = screen.getByRole("link", { name: "Sign in with Google" });
    await expect.element(link).toBeVisible();
    expect(link.element().getAttribute("href")).toBe("/api/auth/google/start");
  });

  it("shows nothing when the server doesn't offer it", async () => {
    using fetchSpy = serve({ google: false });
    await using screen = await render(<GoogleSignInOption />, { router: false });
    await vi.waitFor(() => expect(fetchSpy).toHaveBeenCalled());
    expect(screen.container.textContent).toBe("");
  });
});
