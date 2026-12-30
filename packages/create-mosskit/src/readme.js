import { featureRegistry } from "./features.js";

function hasFeature(features, featureId) {
  return features.includes(featureId);
}

export function buildProjectReadme({
  appName,
  features,
  stackDisplayName,
  frontendPort = 5173,
  backendPort = 3000,
  databaseProvider = "postgres"
}) {
  const selectedFeatures = [
    "Bun workspaces",
    "Vite + React",
    "Hono",
    databaseProvider === "sqlite" ? "Drizzle + SQLite" : "Drizzle + PostgreSQL",
    "shared TypeScript + Zod"
  ];

  for (const featureId of features) {
    const feature = featureRegistry[featureId];
    if (feature) {
      selectedFeatures.push(feature.readmeLabel);
    }
  }

  const setupNotes = features.flatMap((id) => featureRegistry[id]?.setupNotes ?? []);
  const postgres = databaseProvider === "postgres";

  return `# ${appName}

Generated with ${stackDisplayName}: ${selectedFeatures.join(", ")}.

## Run locally

Use Bun and a current Node.js LTS${postgres ? " with Docker Compose v2 running" : ""}. The CLI creates \`frontend/.env\` and \`backend/.env\`. After cloning, copy each workspace's \`.env.example\` to \`.env\` if missing.${setupNotes.length ? " " + setupNotes.join(" ") : ""}

\`\`\`sh
bun install
${postgres ? "bun run db:start\n" : ""}bun run db:migrate
bun run dev
\`\`\`

Open [the app](http://localhost:${frontendPort}) and check for **Backend reachable** and a connected database. [View the API response](http://localhost:${backendPort}/api/v1/example/status).

## Where to start

- \`frontend/src/components/home-page.tsx\` loads the starter status.
- \`backend/src/routes/example.ts\` handles the request. Edit \`backend/src/db/schema.ts\` to change the database schema.
- \`shared/src/validation/\` contains the Zod schemas used to validate responses.

## Commands

Run these from the app root:

- \`bun run test\`, \`bun run lint\`, \`bun run typecheck\` — check all workspaces.
- \`bun run build\` — build the API and frontend.
- \`bun run db:studio\` — inspect the database.${postgres ? "\n- `bun run db:stop` — stop PostgreSQL and keep its data." : ""}

MossKit reads \`mosskit.json\` for project settings. Run \`bunx @joelthompson/create-mosskit features\` to see available features. Commit changes before using \`add <feature> --install\`; it replaces starter files and regenerates this README.

${postgres ? "For an optional deployment example, see [Railway setup](deploy/railway/README.md)." : "The [Railway example](deploy/railway/README.md) assumes PostgreSQL, not this local SQLite setup."}
`;
}

export function buildRailwayDeploymentReadme({ appName, features, databaseProvider = "postgres" }) {
  const sqlite = databaseProvider === "sqlite";
  const authEnabled = hasFeature(features, "auth");

  const backendEnvLines = [
    "- `PORT`: runtime port for the backend service. Railway injects this automatically.",
    "- `DATABASE_URL`: runtime connection string from the attached Railway Postgres service.",
    "- `FRONTEND_URL`: runtime public URL for the frontend service, used by backend CORS."
  ];

  if (authEnabled) {
    backendEnvLines.push(
      "- `CLERK_SECRET_KEY`: runtime Clerk secret for the backend service.",
      "- `CLERK_PUBLISHABLE_KEY`: runtime Clerk publishable key exposed to backend auth middleware."
    );
  }

  const frontendEnvLines = [
    "- `VITE_API_URL`: build-time public URL for the backend service, for example `https://your-backend.railway.app`."
  ];

  if (authEnabled) {
    frontendEnvLines.push(
      "- `VITE_CLERK_PUBLISHABLE_KEY`: build-time Clerk publishable key for the frontend."
    );
  }

  const authNotes = authEnabled
    ? "\n## Auth Notes\n\n- Keep the Clerk frontend and backend keys in sync across both Railway services.\n- If the frontend or backend Railway URL changes, update the matching Clerk allowed origins and redirect URLs.\n"
    : "";

  return `# Railway Deployment for ${appName}

${sqlite
    ? "**This example requires PostgreSQL.** This app uses SQLite. To follow this example, first switch the database driver and Drizzle schema to PostgreSQL and prepare migrations. Changing `DATABASE_URL` alone is not enough."
    : "This directory contains optional Railway deployment examples for the generated MossKit app."}

The example assumes a split Railway topology:

- one Railway service for the backend API
- one Railway service for the frontend static site
- one Railway Postgres service attached to the backend

The Dockerfiles use the repository root as the build context. In Railway, keep the service root at the app root and point each service at the matching Dockerfile in \`deploy/railway/\`.

## Files

- \`deploy/railway/backend.Dockerfile\`: builds and runs the Bun backend service
- \`deploy/railway/frontend.Dockerfile\`: builds the Vite frontend and serves it with nginx
- \`deploy/railway/frontend.nginx.conf\`: nginx SPA fallback and static asset cache config

## Backend Service

Use \`deploy/railway/backend.Dockerfile\` for the backend service.

Runtime variables:

${backendEnvLines.join("\n")}

Notes:

- Attach a Railway Postgres service and map its connection string to \`DATABASE_URL\`.
- Set \`FRONTEND_URL\` to the public URL of the frontend Railway service so browser requests pass CORS checks.
- The backend image runs \`bun run start\`, which serves the bundled backend build from \`backend/dist\`.

## Frontend Service

Use \`deploy/railway/frontend.Dockerfile\` for the frontend service.

Build-time variables:

${frontendEnvLines.join("\n")}

Notes:

- These frontend variables are consumed during the Docker build, not at nginx runtime.
- After changing any frontend variable, trigger a new frontend deploy so Vite rebuilds the static assets.
- The generated nginx config serves \`index.html\` for non-file routes, so TanStack Router deep links continue to work.

## Suggested Railway Setup Order

1. Create the Railway Postgres service.
2. Create the backend service using \`deploy/railway/backend.Dockerfile\`.
3. Configure backend runtime variables, especially \`DATABASE_URL\` and \`FRONTEND_URL\`.
4. Create the frontend service using \`deploy/railway/frontend.Dockerfile\`.
5. Configure frontend build-time variables, especially \`VITE_API_URL\`.
6. Redeploy the frontend after any build-time variable changes.
${authNotes}
## Local Notes

- Local development uses \`bun run dev\` and ${sqlite ? "a local SQLite file" : "PostgreSQL via Docker Compose"}.
- These Railway files are examples only; they do not change MossKit's CLI, manifest, or local workflow.
`;
}
