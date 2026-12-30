# Generator design and verification plan

At `8b8340f`, all 10 generator tests passed. Three temporary-app checks exposed gaps: `add shadcn` changed files before failing on a missing `project`, `add auth` appended a second `CLERK_SECRET_KEY` to an existing `.env`, and `create -y example` created `-y`.

## Where each decision belongs

1. **Project manifest.** Validate before enabling a feature. Without this module, `info`, `features`, `add` and README generation each have to interpret the same JSON. Preserve schema-v1 projects from before ports and database selection (5173, 3000, PostgreSQL), unknown extra metadata, and apps without the optional Railway directory. Reject corrupt or unsupported manifests rather than guessing how to upgrade them. Test all three commands and compare the whole app before and after a rejected add.
2. **Feature.** Use the same overlay, dependency and environment rules for creation and `add`. Otherwise each command has to know which workspaces each feature affects. Only fresh scaffolds get the base toolchain and database setup. Compare fresh and incremental results in both orders; check missing overlays, repeated additions, user-supplied keys and pinned dependencies. Starter files and generated READMEs can still be replaced as documented.
3. **Database provider.** Keep the choice of driver, schema, migration strategy, build settings, local defaults and guidance together. Without this seam a change to one provider requires coordinating unrelated steps in the scaffold. Keep dependency versions in `dependency-versions.js`. Check the generated files, commands and docs for both adapters. Verify the SQLite table after `db:migrate` and exercise features with SQLite. PostgreSQL scaffold checks must not assume Docker is running or claim to verify a live database.
4. **Create options.** Resolve flags and prompts together so no second parser has to know which tokens are positional. Preserve explicit and implicit creation, both yes flags, negated switches and interactive defaults. Exercise option order, missing values, validation and prompts through the same interface the CLI uses.

No schema change, feature removal or new runtime dependency is required. Revisit with the maintainer if a supported project needs a breaking migration.

## Integration checks

Run `node --test tests/*.test.mjs` and `node ./scripts/verify-generated-apps.mjs` from the root after syncing templates. Run `npm pack --dry-run --cache /tmp/mosskit-npm-cache` from `packages/create-mosskit` and check that the generator and its templates ship together.
