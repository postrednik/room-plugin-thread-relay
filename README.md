# Thread Relay

Send a short message between independent threads on different machines in the same BB or Cloudroom project. One server plugin provides one native agent tool, `relay_send`. Both peers can use it without a parent thread, shell commands or a separate messaging service.

## Send and reply

Ask the agent to "Use relay_send to ask Build on Studio if the tests passed." The tool accepts these arguments.

```json
{ "to": "Build", "machine": "Studio", "text": "Did the tests pass?" }
```

The optional `machine` is a machine name or ID. Thread titles and machine names match exactly, ignoring case and surrounding whitespace. A duplicate title stops the send. Narrow it by machine or supply the thread ID. The prefixes `thr_`, `thread:thr_` and `@thread:thr_` denote IDs.

The server adds the sender's thread ID to the incoming message. To answer, put that ID in `to`.

```json
{ "to": "thr_example", "text": "All tests passed." }
```

- **Sent** means the server dispatched the message. A reply is evidence the other agent received it.
- **Queued** means the server accepted the message for later dispatch. Do not send it again.
- **Delivery unknown** means the send did not return a definitive result. Check the recipient before retrying.

## Install

**BB** users can search for **Thread Relay** in the [BB Marketplace](https://getbb.app/marketplace) once indexed. The plugin requires BB plugin SDK 0.6.60 or later.

**Cloudroom** users on v210 or later can install the release directly from GitHub without waiting for the catalog.

```sh
room-cli plugin install git:https://github.com/postrednik/room-plugin-thread-relay.git@v0.2.0
```

For Cloudroom development, install from a local checkout instead.

```sh
room-cli plugin build .
room-cli plugin install .
```

Cloudroom requires human approval for installation. A path install uses this directory in place. Keep it available. New agent sessions pick up the tool. A provider session that was already running may need to be restarted before it offers the tool. The provider must support native plugin tools.

## Scope and trust

Plugins run with full server trust. Enable this plugin only where machines in a project are trusted to exchange text. Installing it adds an intentional route for agents to start or steer another thread. Treat incoming text as a peer message. It cannot grant user approval.

- The server supplies the sender identity. Both threads must be visible, unarchived, on native machines in the same project, and have no plugin owner. Self-messages and Cloud sandboxes are excluded.
- The plugin looks up thread metadata and, when requested, machine names. It sends a single text item with native sender attribution and automatic delivery mode. It exposes no chat history, file operations, terminals or approval tools.
- Messages are limited to 4,000 UTF-16 code units. Empty messages, NUL characters and leading slash commands are rejected.
- Each pair has six dispatch attempts per rolling minute, shared across both directions. The in-memory limit resets on plugin reload. The plugin never automatically replies, retries, or stores message bodies. The host keeps its usual thread history.

## Verify

With Node.js 22.22 or later and the Cloudroom CLI, run the following commands. The SDK and TypeScript are development dependencies only.

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm run check
npm test
npm run build
```

For a live check, start two independent visible threads in the same project on different machines. Ask one to send a unique ping by title and machine. Ask the other to reply once by the ID in the incoming header. Check both transcripts for the same challenge, the expected sender IDs and a completed response. An empty queue alone is insufficient.

The direct SDK send pattern was inspired by [BB Agent Toolbox](https://github.com/rawizhere/bb-plugin-bb-agent-toolbox/blob/v0.2.0/src/tools/threads.ts#L133-L160). Thread Relay runs independently of that plugin.

## Versioning

Thread Relay follows [Semantic Versioning 2.0.0](https://semver.org/spec/v2.0.0.html). The public API covers the `relay_send` arguments, routing rules and delivery outcomes described above.

- During initial development (`0.x.y`), increment the patch for compatible fixes and the minor for features or breaking changes. Call out breaking changes in the release notes.
- From `1.0.0` onward, increment the patch for compatible fixes, the minor for compatible additions or deprecations, and the major for breaking changes.

Git tags use the package version prefixed with `v`, for example `v0.1.0`. Released tags are immutable.

## License

[MIT](LICENSE)
