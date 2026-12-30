import { fetchExampleStatus } from "./api";

test("fetchExampleStatus returns parsed data", async () => {
  vi.stubGlobal("fetch", async () =>
    Response.json({
      success: true,
      data: {
        message: "Backend reachable",
        database: {
          configured: true,
          connected: true
        }
      }
    })
  );

  await expect(fetchExampleStatus()).resolves.toEqual({
    message: "Backend reachable",
    database: {
      configured: true,
      connected: true
    }
  });
});
