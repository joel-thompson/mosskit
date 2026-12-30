# MossKit

MossKit generates a full-stack TypeScript app in a Bun workspace. You get a React page that calls a Hono API, checks a real database connection, and validates the response with a shared Zod schema. The code is yours to edit; the app doesn't depend on MossKit at runtime.

## Run your first app

Install [Bun](https://bun.sh/), a current [Node.js LTS](https://nodejs.org/) (24.15+ recommended), and Git. The default PostgreSQL setup also needs [Docker Compose v2](https://docs.docker.com/compose/install/) with Docker running.

**SQLite (no Docker):** add `--sqlite` to the first command to use a local file. Skip `bun run db:start`, but still run `bun run db:migrate`.

```sh
bunx @joelthompson/create-mosskit my-app --yes
cd my-app
bun run db:start
bun run db:migrate
bun run dev
```

`--yes` accepts the defaults, installs dependencies, and initializes Git. Omit it for interactive setup.

Open [localhost:5173](http://localhost:5173). **Backend reachable** and **Database connected: Yes** confirm the round trip. You can also [inspect the JSON](http://localhost:3000/api/v1/example/status) directly.

![Generated MossKit home page showing the API reachable and PostgreSQL connected](docs/images/starter.png)

Stop the dev servers with Ctrl+C. If you chose PostgreSQL, run `bun run db:stop` to stop it without deleting its data.

## Follow a request

| Workspace | Start here |
| --- | --- |
| `frontend/` | [HomePage](templates/base/frontend/src/components/home-page.tsx) uses TanStack Query to load the status. Vite, TanStack Router, and Tailwind handle the app shell. |
| `backend/` | [The Hono handler](templates/base/backend/src/routes/example.ts) checks the database. Edit [the Drizzle schema](templates/base/backend/src/db/schema.ts) to add tables. |
| `shared/` | [Zod schemas](templates/base/shared/src/validation/index.ts) and [TypeScript types](templates/base/shared/src/types/index.ts) define the response both sides use. |

Run `bun run test`, `bun run typecheck`, `bun run lint`, or `bun run build` from the app root.

## Customize the scaffold

- **Clerk and shadcn/ui:** pass `--auth`, `--shadcn`, or both. For Clerk, fill in the keys in `frontend/.env` and `backend/.env`. Keep the secret key on the backend.
- **Custom ports:** pass `--frontend-port 5174 --backend-port 3001` if the defaults are busy.

To inspect or extend an existing app, run these from the directory containing `mosskit.json`. Commit your changes before using `add`: it replaces starter files and regenerates the README.

```sh
bunx @joelthompson/create-mosskit info
bunx @joelthompson/create-mosskit features
bunx @joelthompson/create-mosskit add auth --install
bunx @joelthompson/create-mosskit add shadcn --install
```

## Working on MossKit

The [CLI](packages/create-mosskit/src) copies [the base app](templates/base), applies the [database provider](templates/databases), then applies [feature overlays](templates/features). To try this checkout instead of the npm release, run `node packages/create-mosskit/src/index.js ../my-app --yes` from the repo root.

After editing templates, run `bun run sync:templates`. Run `bun run test` for generator tests or `bun run verify:generated-apps` to install, start, lint, typecheck, test, and build fresh apps.
