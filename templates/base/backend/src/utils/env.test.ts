import { getBackendEnv } from "./env";

test("getBackendEnv applies defaults", () => {
  expect(getBackendEnv({})).toMatchObject({
    PORT: Number("__BACKEND_PORT__"),
    FRONTEND_URL: "http://localhost:__FRONTEND_PORT__",
    DATABASE_URL: "__DATABASE_URL__"
  });
});
