import { z } from "zod";

const backendEnvSchema = z.object({
  PORT: z.coerce.number().int().positive().default(Number("__BACKEND_PORT__")),
  FRONTEND_URL: z.string().default("http://localhost:__FRONTEND_PORT__"),
  DATABASE_URL: z.string().default("__DATABASE_URL__"),
  CLERK_PUBLISHABLE_KEY: z.string().optional(),
  CLERK_SECRET_KEY: z.string().optional()
});

export function getBackendEnv(input: Record<string, string | undefined> = process.env) {
  return backendEnvSchema.parse(input);
}
