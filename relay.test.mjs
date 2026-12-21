import assert from "node:assert/strict";
import test from "node:test";
import manifest from "./package.json" with { type: "json" };
import lock from "./package-lock.json" with { type: "json" };
import plugin from "./server.ts";
import bbPlugin from "./bb.ts";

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
  assert.equal(lock.name, manifest.name);
  assert.equal(lock.packages[""].name, manifest.name);
  assert.deepEqual(lock.packages[""].engines, manifest.engines);
});

test("the BB and Cloudroom listings share an ID and use their own entry points", () => {
  assert.equal(manifest.name, "bb-plugin-thread-relay");
  assert.equal(manifest.bb.server, "./bb.ts");
  assert.equal(manifest.room.server, "./server.ts");
  assert.deepEqual(manifest.bb, { ...manifest.room, server: "./bb.ts" });
  assert.equal(manifest.bbMarketplace.category, "thread-management");
  assert.deepEqual(manifest.bbMarketplace, manifest.roomMarketplace);
});

const desk = {
  id: "thr_desk", title: "Desk", projectId: "project", environmentHostId: "host_desk",
  visibility: "visible", archivedAt: null, deletedAt: null, originPluginId: null,
};
const remote = { ...desk, id: "thr_remote", title: "Build", environmentHostId: "host_remote" };
const otherProject = { ...remote, projectId: "proj_studio", id: "thr_studio" };

function setup(rows = [desk, remote], dispatch = () => ({ delivery: "sent" }), entry = plugin) {
  const calls = [];
  const queries = [];
  const settings = {};
  let tool;
  entry({
    settings: {
      define(schema) {
        assert.deepEqual(Object.keys(schema), ["crossProject"]);
        assert.equal(schema.crossProject.type, "boolean");
        settings.crossProject = schema.crossProject.default;
        return { get: async () => ({ ...settings }) };
      },
    },
    agents: {
      registerTool(def) {
        assert.equal(tool, undefined);
        assert.equal(def.name, "relay_send");
        tool = def;
      },
    },
    sdk: {
      hosts: { list: async () => [{ id: "host_desk", name: "Desk" }, { id: "host_remote", name: "Studio" }] },
      projects: {
        list: async ({ includePersonal, hidden }) => hidden ? [{ id: "proj_hidden", name: "Annex" }] : [
          { id: "project", name: "Main" }, { id: "proj_studio", name: "Workshop" },
          ...(includePersonal ? [{ id: "proj_home", name: "Personal" }] : []),
        ],
      },
      threads: {
        async list({ projectId, archived, includeHidden, sort, beforeId, offset, limit }) {
          queries.push(projectId);
          const visible = rows.filter(row => !projectId || row.projectId === projectId);
          assert.equal(archived, false);
          assert.equal(includeHidden, false);
          if (entry === bbPlugin) {
            assert.equal(sort, undefined);
            assert.equal(beforeId, undefined);
            assert.ok(Number.isInteger(offset));
            return visible.slice(offset, offset + limit);
          }
          assert.equal(offset, undefined);
          assert.equal(sort, "id");
          const start = beforeId ? visible.findIndex(row => row.id === beforeId) + 1 : 0;
          return visible.slice(start, start + limit);
        },
        async send(args) {
          calls.push(args);
          return dispatch(args);
        },
      },
    },
  });
  const send = (input, sender = desk, signal = new AbortController().signal) =>
    tool.execute(input, { threadId: sender.id, projectId: sender.projectId, signal });
  return { calls, queries, settings, send };
}

const ping = { to: "build", text: "Ping?" };

test("one tool handles both directions and keeps native sender attribution", async () => {
  const { calls, send } = setup();
  assert.match(await send({ ...ping, machine: "studio" }), /Sent.*unconfirmed/);
  assert.match(await send({ to: "@thread:thr_desk", text: "Pong!" }, remote), /Sent/);
  assert.deepEqual(calls.map(({ threadId, senderThreadId }) => [threadId, senderThreadId]),
    [[remote.id, desk.id], [desk.id, remote.id]]);
  for (const [i, call] of calls.entries()) {
    assert.equal(call.mode, "auto");
    assert.equal(call.input.length, 1);
    assert.equal(call.input[0].type, "text");
    assert.deepEqual(call.input[0].mentions, []);
    assert.ok(call.input[0].text.endsWith(i ? "\n\nPong!" : "\n\nPing?"));
  }
});

test("Cloudroom sends across projects and machines in both directions with server metadata", async () => {
  const { calls, queries, settings, send } = setup([desk, otherProject]);
  assert.equal(settings.crossProject, true);
  assert.match(await send({ ...ping, project: " workshop ", machine: "Studio" }), /^Sent/);
  assert.match(await send({ to: desk.id, text: "Pong!" }, otherProject), /^Sent/);
  assert.deepEqual(queries, [undefined, undefined]);
  assert.deepEqual(calls.map(({ threadId, senderThreadId }) => [threadId, senderThreadId]),
    [[otherProject.id, desk.id], [desk.id, otherProject.id]]);
  for (const [call, sender, project, machine] of [
    [calls[0], desk, "Main", "Desk"], [calls[1], otherProject, "Workshop", "Studio"],
  ]) {
    const header = call.input[0].text.split("\n\n")[0];
    for (const field of [sender.id, sender.title, project, machine]) assert.ok(header.includes(field));
    assert.match(header, /peer.*approval/i);
  }
});

test("a name is looked up again after replacement and filters apply even to IDs", async () => {
  const rows = [desk, otherProject];
  const { calls, send } = setup(rows);
  assert.match(await send(ping), /^Sent/);
  rows[1] = { ...otherProject, archivedAt: 123 };
  rows.push({ ...otherProject, id: "thr_new" });
  assert.match(await send({ ...ping, project: otherProject.projectId }), /^Sent/);
  for (const input of [
    { to: otherProject.id }, { to: "thr_missing" }, { to: "thr_new", project: "Main" },
    { to: "thr_new", machine: "Desk" }, { project: "unknown" }, { project: "work" },
  ]) assert.equal((await send({ ...ping, ...input })).isError, true);
  assert.deepEqual(calls.map(call => call.threadId), [otherProject.id, "thr_new"]);
});

test("duplicate titles across projects on different pages require disambiguation", async () => {
  const padding = Array.from({ length: 98 }, (_, i) => ({ ...desk, id: "thr_" + i }));
  const { calls, send } = setup([desk, remote, ...padding, otherProject]);
  const result = await send({ ...ping, machine: "host_remote" });
  assert.equal(result.isError, true);
  for (const field of ["Ambiguous", remote.id, otherProject.id, "Main", "Workshop", "Studio"]) {
    assert.ok(result.content[0].text.includes(field));
  }
  assert.equal(calls.length, 0);
  assert.match(await send({ ...ping, project: "Workshop" }), /^Sent/);
  assert.match(await send({ ...ping, to: remote.id }), /^Sent/);
  assert.deepEqual(calls.map(call => call.threadId), [otherProject.id, remote.id]);
});

test("switching off fleet routing limits lookup and delivery to the sender's project immediately", async () => {
  const { calls, queries, settings, send } = setup([desk, remote, otherProject]);
  settings.crossProject = false;
  assert.match(await send(ping), /^Sent/);
  assert.equal((await send({ ...ping, to: otherProject.id })).isError, true);
  assert.equal((await send({ ...ping, project: "Workshop" })).isError, true);
  assert.equal((await send({ ...ping, to: desk.id }, otherProject)).isError, true);
  assert.deepEqual(queries, [desk.projectId, desk.projectId, desk.projectId, otherProject.projectId]);
  settings.crossProject = true;
  assert.match(await send({ ...ping, to: desk.id }, otherProject), /^Sent/);
  assert.deepEqual(calls.map(call => call.threadId), [remote.id, desk.id]);
});

test("BB stays project-scoped and Cloudroom also resolves personal projects", async () => {
  const home = { ...otherProject, projectId: "proj_home" };
  const bb = setup([desk, home], undefined, bbPlugin);
  assert.equal((await bb.send(ping)).isError, true);
  assert.deepEqual(bb.queries, [desk.projectId]);
  assert.equal(bb.calls.length, 0);
  const { send } = setup([desk, home]);
  assert.match(await send({ ...ping, project: "Personal" }), /^Sent/);
});

test("a visible thread in a hidden project can send, and titles stay inside the header", async () => {
  const sender = { ...otherProject, title: 'Review "A"\nSecond line', projectId: "proj_hidden" };
  const { calls, send } = setup([desk, sender]);
  assert.match(await send({ ...ping, to: sender.id, project: "Annex" }), /^Sent/);
  assert.match(await send({ ...ping, to: desk.id }, sender), /^Sent/);
  const [header, body] = calls[1].input[0].text.split("\n\n");
  assert.match(header, /Annex/);
  assert.ok(header.includes(JSON.stringify(sender.title)));
  assert.ok(!header.includes("\n"));
  assert.equal(body, ping.text);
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

test("BB checks later pages for duplicate titles and resolves replies by ID", async () => {
  const other = { ...desk, id: "thr_other", title: "Build" };
  const padding = Array.from({ length: 99 }, (_, i) => ({ ...desk, id: "thr_" + i }));
  const { calls, send } = setup([remote, ...padding, other, desk], undefined, bbPlugin);
  assert.match((await send(ping)).content[0].text, /Ambiguous/);
  assert.match(await send({ ...ping, machine: "Studio" }), /^Sent/);
  assert.match(await send({ to: desk.id, text: "Pong" }, remote), /^Sent/);
  assert.deepEqual(calls.map(call => [call.senderThreadId, call.threadId]), [
    [desk.id, remote.id], [remote.id, desk.id],
  ]);
});

test("BB sends nothing when a changing list repeats a row across pages", async () => {
  const padding = Array.from({ length: 98 }, (_, i) => ({ ...desk, id: "thr_" + i }));
  const { calls, send } = setup([desk, remote, ...padding, padding[97]], undefined, bbPlugin);
  assert.match((await send(ping)).content[0].text, /changed/);
  assert.equal(calls.length, 0);
});

test("the sender must belong to the server context project, even in fleet mode", async () => {
  const { calls, send } = setup([{ ...desk, projectId: "proj_studio" }, remote]);
  assert.equal((await send(ping)).isError, true);
  assert.equal(calls.length, 0);
});

test("both endpoints must be visible, unarchived native threads", async () => {
  for (const change of [
    { visibility: "hidden" }, { archivedAt: 1 }, { deletedAt: 1 },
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
    { ...ping, text: "x\0" }, { ...ping, machine: 1 }, { ...ping, project: 1 },
    { ...ping, project: " " }, { ...ping, project: "x".repeat(257) },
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
  const { calls, send } = setup([desk, otherProject]);
  for (let i = 0; i < 3; i++) {
    await send(ping);
    await send({ to: desk.id, text: "Pong" }, otherProject);
  }
  assert.equal((await send(ping)).isError, true);
  assert.equal(calls.length, 6);
  t.mock.timers.tick(60_000);
  assert.match(await send(ping), /Sent/);
});
