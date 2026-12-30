# @joelthompson/create-mosskit

Generate a Bun workspace with a Vite + React frontend, a Hono API, Drizzle + PostgreSQL, and shared TypeScript and Zod contracts.

With Bun, a current Node.js LTS, Git, and Docker Compose v2 installed:

```sh
bunx @joelthompson/create-mosskit my-app --yes
cd my-app
bun run db:start
bun run db:migrate
bun run dev
```

Open [localhost:5173](http://localhost:5173) to check the API and database connection. Omit `--yes` for interactive setup, or add `--auth` and `--shadcn` for Clerk and shadcn/ui.

See the [project guide](https://github.com/joel-thompson/mosskit#readme) for a screenshot, the SQLite option, and how to add features later.
