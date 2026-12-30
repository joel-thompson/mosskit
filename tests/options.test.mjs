import assert from "node:assert/strict";
import test from "node:test";
import { resolveAddOptions, resolveCreateOptions } from "../packages/create-mosskit/src/options.js";

function noPrompt(question) {
  assert.fail(`Unexpected prompt: ${question}`);
}

test("blank prompt answers and both yes flags resolve identical defaults", async () => {
  const expected = {
    destination: "demo",
    appDisplayName: "demo",
    frontendPort: 5173,
    backendPort: 3000,
    databaseProvider: "postgres",
    featureIds: [],
    install: true,
    git: true
  };
  const prompted = await resolveCreateOptions([], (question) =>
    question.startsWith("Project directory") ? "demo" : ""
  );
  assert.deepEqual(prompted, expected);
  for (const flag of ["--yes", "-y"]) {
    assert.deepEqual(await resolveCreateOptions([flag, "demo"], noPrompt), expected);
  }
});

test("explicit switches skip prompts and mix with interactive answers", async () => {
  const answers = ["8080", "yes", "Y", "no"];
  const mixed = await resolveCreateOptions(
    ["demo", "--frontend-port", "4000", "--no-shadcn", "--no-git"],
    () => answers.shift()
  );
  assert.equal(answers.length, 0);
  assert.deepEqual(mixed, await resolveCreateOptions([
    "demo", "-y", "--frontend-port", "4000", "--backend-port", "8080", "--sqlite", "--auth",
    "--no-install", "--no-git"
  ], noPrompt));
});

test("prompted and explicit ports have the same validation", async () => {
  for (const value of ["0", "65536", "1.5", "hello"]) {
    const message = /--frontend-port must be an integer between 1 and 65535/;
    await assert.rejects(resolveCreateOptions(["demo"], () => value), message);
    await assert.rejects(resolveCreateOptions(["demo", "-y", "--frontend-port", value], noPrompt), message);
  }
});

test("invalid argument shapes fail before prompting", async () => {
  await assert.rejects(resolveCreateOptions(["demo", "--backend-port"], noPrompt), /--backend-port/);
  await assert.rejects(resolveCreateOptions(["demo", "--backend-port", "bad"], noPrompt), /--backend-port must/);
  await assert.rejects(resolveCreateOptions(["--frontend-port", "0"], noPrompt), /--frontend-port must/);
  await assert.rejects(resolveCreateOptions(["demo", "--unknown"], noPrompt), /--unknown/);
  await assert.rejects(resolveCreateOptions(["first", "second"], noPrompt), /one project directory/);
  assert.throws(() => resolveAddOptions(["--install"]), /Missing feature id/);
  assert.throws(() => resolveAddOptions(["auth", "shadcn"]), /one feature id/);
});

test("the last explicit switch wins for create and add", async () => {
  const options = await resolveCreateOptions([
    "demo", "-y", "--sqlite", "--no-sqlite", "--auth", "--no-auth", "--no-git", "--git"
  ], noPrompt);
  assert.equal(options.databaseProvider, "postgres");
  assert.deepEqual(options.featureIds, []);
  assert.equal(options.git, true);
  assert.deepEqual(resolveAddOptions(["--install", "auth", "--no-install"]), {
    featureId: "auth", install: false
  });
});
