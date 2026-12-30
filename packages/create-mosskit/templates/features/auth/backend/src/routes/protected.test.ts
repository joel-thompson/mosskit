import { app } from "../app";

afterEach(() => {
  vi.unstubAllEnvs();
});

test("protected routes stay closed with placeholder keys", async () => {
  vi.stubEnv("CLERK_PUBLISHABLE_KEY", "pk_test_replace_me");
  vi.stubEnv("CLERK_SECRET_KEY", "sk_test_replace_me");

  const response = await app.request("/api/v1/protected/me");
  expect(response.status).toBe(503);
  expect(await response.json()).toMatchObject({ error: { code: "AUTH_NOT_CONFIGURED" } });
});

test("Clerk rejects a request without a session", async () => {
  vi.stubEnv("CLERK_TELEMETRY_DISABLED", "1");
  vi.stubEnv("CLERK_PUBLISHABLE_KEY", "pk_test_" + btoa("example.clerk.accounts.dev$"));
  vi.stubEnv("CLERK_SECRET_KEY", "sk_test_example");

  const response = await app.request("/api/v1/protected/me");
  expect(response.status).toBe(401);
  expect(await response.json()).toMatchObject({ error: { code: "UNAUTHORIZED" } });
});
