import assert from "node:assert/strict";
import test from "node:test";
import manifest from "./package.json" with { type: "json" };
import lock from "./package-lock.json" with { type: "json" };
import plugin from "./server.ts";

test("the manifest and lockfile share one SemVer version", () => {
  const number = "(?:0|[1-9][0-9]*)";
  const prerelease = `(?:${number}|[0-9]*[A-Za-z-][A-Za-z0-9-]*)`;
  const build = "[A-Za-z0-9-]+";
  const semver = new RegExp(
    `^${number}[.]${number}[.]${number}` +
    `(?:-${prerelease}(?:[.]${prerelease})*)?` +
    `(?:[+]${build}(?:[.]${build})*)?$`
  );
  assert.match(manifest.version, semver);
  assert.equal(lock.version, manifest.version);
  assert.equal(lock.packages[""].version, manifest.version);
});

const desk = {
  id: "thr_desk", title: "Desk", projectId: "project", environmentHostId: "host_desk",
  visibility: "visible", archivedAt: null, deletedAt: null, originPluginId: null,
};
const remote = { ...desk, id: "thr_remote", title: "Build", environmentHostId: "host_remote" };

function setup(rows = [desk, remote], dispatch = () => ({ delivery: "sent" })) {
  const calls = [];
  let tool;
  plugin({
    agents: {
      registerTool(def) {
        assert.equal(tool, undefined);
        assert.equal(def.name, "relay_send");
        tool = def;
      },
    },
    sdk: {
      hosts: { list: async () => [{ id: "host_desk", name: "Desk" }, { id: "host_remote", name: "Studio" }] },
      threads: {
        async list({ projectId, archived, includeHidden, sort, beforeId, limit }) {
          assert.equal(projectId, "project");
          assert.equal(archived, false);
          assert.equal(includeHidden, false);
          assert.equal(sort, "id");
          const start = beforeId ? rows.findIndex(row => row.id === beforeId) + 1 : 0;
          return rows.slice(start, start + limit);
        },
        async send(args) {
          calls.push(args);
          return dispatch(args);
        },
      },
    },
  });
  const send = (input, sender = desk, signal = new AbortController().signal) =>
    tool.execute(input, { threadId: sender.id, projectId: "project", signal });
  return { calls, send };
}

const ping = { to: "build", text: "Ping?" };

test("one tool handles both directions and keeps native sender attribution", async () => {
  const { calls, send } = setup();
  assert.match(await send({ ...ping, machine: "studio" }), /Sent.*unconfirmed/);
  assert.match(await send({ to: "@thread:thr_desk", text: "Pong!" }, remote), /Sent/);
  assert.deepEqual(calls, [
    { threadId: remote.id, senderThreadId: desk.id, mode: "auto", input: [{ type: "text", text: "Ping?", mentions: [] }] },
    { threadId: desk.id, senderThreadId: remote.id, mode: "auto", input: [{ type: "text", text: "Pong!", mentions: [] }] },
  ]);
});

test("a later duplicate blocks delivery until the machine or ID is specified", async () => {
  const other = { ...desk, title: null, titleFallback: "Build", id: "thr_other" };
  const padding = Array.from({ length: 98 }, (_, i) => ({ ...desk, id: "thr_" + i }));
  const { calls, send } = setup([desk, remote, ...padding, other]);
  assert.match((await send(ping)).content[0].text, /Ambiguous/);
  assert.equal((await send({ ...ping, machine: "missing" })).isError, true);
  assert.equal((await send({ ...ping, to: remote.id, machine: "desk" })).isError, true);
  await send({ ...ping, machine: "Desk" });
  await send({ ...ping, to: "thread:thr_remote" });
  assert.deepEqual(calls.map(call => call.threadId), [other.id, remote.id]);
});

test("both endpoints must be visible native project threads", async () => {
  for (const change of [
    { projectId: "elsewhere" }, { visibility: "hidden" }, { archivedAt: 1 }, { deletedAt: 1 },
    { executionTarget: "cloud" }, { environmentHostId: null }, { originPluginId: "director" },
  ]) {
    for (const pair of [[{ ...desk, ...change }, remote], [desk, { ...remote, ...change }]]) {
      const { calls, send } = setup(pair);
      assert.equal((await send(ping)).isError, true);
      assert.equal(calls.length, 0);
    }
  }
});

test("reject malformed calls, spoofed attribution, commands, self and cancellation", async () => {
  const { calls, send } = setup();
  for (const input of [
    null, [], {}, { ...ping, senderThreadId: remote.id }, { ...ping, text: " " },
    { ...ping, text: "x".repeat(4001) }, { ...ping, text: " /teleport" },
    { ...ping, text: "x\0" }, { ...ping, machine: 1 },
    { ...ping, to: "bui" }, { ...ping, to: desk.id }, { ...ping, to: "" },
  ]) assert.equal((await send(input)).isError, true);
  assert.equal((await send(ping, desk, AbortSignal.abort())).isError, true);
  assert.equal(calls.length, 0);
});

test("queueing is distinct from dispatch and errors never cause automatic retries", async () => {
  const queued = setup(undefined, () => ({ delivery: "queued" }));
  assert.match(await queued.send(ping), /^Queued/);
  assert.equal(queued.calls.length, 1);
  const failed = setup(undefined, () => { throw new Error("private diagnostic"); });
  const result = await failed.send(ping);
  assert.equal(result.isError, true);
  assert.match(result.content[0].text, /Delivery unknown/);
  assert.doesNotMatch(JSON.stringify(result), /private diagnostic/);
  assert.equal(failed.calls.length, 1);
});

test("the pair shares a rolling limit even when directions alternate", async t => {
  t.mock.timers.enable({ apis: ["Date"], now: 100_000 });
  const { calls, send } = setup();
  for (let i = 0; i < 3; i++) {
    await send(ping);
    await send({ to: desk.id, text: "Pong" }, remote);
  }
  assert.equal((await send(ping)).isError, true);
  assert.equal(calls.length, 6);
  t.mock.timers.tick(60_000);
  assert.match(await send(ping), /Sent/);
});
