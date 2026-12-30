# MossKit

**Scaffold**: The generated Bun workspace, including the frontend, backend, shared package, and local development setup. The app belongs to its owner and does not depend on MossKit at runtime.

**Project manifest**: The root `mosskit.json` that records the scaffold's identity, generator and template versions, ports, database provider, and enabled features. Not a workspace's `package.json`.

**Feature**: An optional capability (`auth` or `shadcn`) enabled during creation or later with `add`. Enabling a feature includes its overlay, workspace dependencies, environment examples and setup guidance.

**Overlay**: Starter files copied over a scaffold. A feature overlay can replace files already edited by the app owner.

**Database provider**: The choice of PostgreSQL via Docker Compose or a local SQLite file for the scaffold. Unlike a feature, the provider is selected at creation, not installed with `add`.

**Create options**: The choices resolved from command-line arguments, prompts, and defaults before writing a scaffold. `--yes` and `-y` accept defaults for unanswered choices.
