import { render, screen, waitFor } from "@testing-library/react";
import { AppProviders } from "@/app/providers";
import { HomePage } from "./home-page";

test("renders the starter shell and backend status", async () => {
  vi.stubGlobal("fetch", async () =>
    Response.json({
      success: true,
      data: {
        message: "Backend reachable",
        database: {
          configured: true,
          connected: false
        }
      }
    })
  );

  render(
    <AppProviders>
      <HomePage />
    </AppProviders>
  );

  expect(screen.getByText("Minimal full-stack starter")).toBeInTheDocument();

  await waitFor(() => {
    expect(screen.getByText("Backend reachable")).toBeInTheDocument();
  });
});
