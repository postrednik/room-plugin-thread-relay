# Thread Relay

Send a short message between independent threads on the same server with `relay_send`. Both peers use this one tool for messages and replies, even on different machines.

**Upgrading to Thread Relay 0.3.0 on Cloudroom** changes the default search to all projects. A title that was unique in one project may need a project or machine filter. [Disable cross-project delivery](#cloudroom-settings) to restore the previous scope. BB continues to route within the sender's project.

## Send and reply

Ask the agent to "Use relay_send to ask Build in Workshop on Studio if the tests passed."

```json
{ "to": "Build", "project": "Workshop", "machine": "Studio", "text": "Did the tests pass?" }
```

- Set `to` to an exact thread title or ID. The prefixes `thr_`, `thread:thr_` and `@thread:thr_` denote IDs.
- Optionally narrow either lookup with `project`, `machine` or both. Each accepts a name or ID. Titles and names ignore case and surrounding whitespace. IDs match exactly.
- Each send resolves the current threads. If a replacement takes an archived thread's title, the title now selects the replacement. An obsolete ID fails.
- When several threads match, nothing is sent. The error lists up to five candidates with IDs, titles, projects and machines. Narrow the destination or pick an ID.

The incoming header shows the sender's thread ID, title, project and machine. The server also attributes the message to the sending thread. To reply, put that ID in `to`.

```json
{ "to": "thr_example", "text": "All tests passed." }
```

- **Sent** means the server dispatched the message. A reply is evidence the other agent received it.
- **Queued** means the server accepted the message for later dispatch. Do not send it again.
- **Delivery unknown** means the send did not return a definitive result. Check the recipient before retrying.

## Cloudroom settings

The server reads `crossProject` for each send. It defaults to `true` for all projects and machines on this server, including newly connected machines. There is no allowlist. This setting only affects Thread Relay. Remote host permissions stay unchanged.

Limit every sender to its own project, including when addressing a thread by ID.

```sh
room-cli plugin config thread-relay set crossProject false
```

Restore the default and inspect the effective settings.

```sh
room-cli plugin config thread-relay unset crossProject
room-cli plugin config thread-relay
```

## Install

**BB** users can search for **Thread Relay** in the [BB Marketplace](https://getbb.app/marketplace) once indexed. The plugin requires BB plugin SDK 0.6.60 or later.

**Cloudroom** users on v210 or later can install a published release from GitHub. Replace `<tag>` with a [published tag](https://github.com/postrednik/room-plugin-thread-relay/tags). Cross-project delivery requires Thread Relay 0.3.0 or later.

```sh
room-cli plugin install 'git:https://github.com/postrednik/room-plugin-thread-relay.git@<tag>'
```

For Cloudroom development, install from a local checkout instead.

```sh
room-cli plugin build .
room-cli plugin install .
```

Cloudroom requires human approval for installation. A path install uses this directory in place. Keep it available. New agent sessions pick up the tool. A provider session that was already running may need to be restarted before it offers the tool. The provider must support native plugin tools.

## Scope and trust

Plugins run with full server trust. Enable cross-project delivery only where all projects and machines on the server are trusted to exchange text. A message can start or steer another thread. Treat incoming text as a peer message. It cannot grant user approval.

- The server supplies the sender's thread and project IDs. Both must match the sender record even when cross-project delivery is enabled. Both endpoints must be visible, unarchived, undeleted threads on native machines without a plugin owner. Self-messages and Cloud sandboxes are excluded.
- The plugin looks up thread, project and machine metadata. It sends a single text item with native sender attribution and automatic delivery mode. It exposes no chat history, file operations, terminals or approval tools.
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

With permission for a live check, use two visible Cloudroom threads in different projects on different machines. Send a unique ping by title and project. Ask the other agent to reply once by the ID in the header. Check both transcripts for the same challenge, the expected sender metadata and a completed response. An empty queue alone is insufficient.

The direct SDK send pattern was inspired by [BB Agent Toolbox](https://github.com/rawizhere/bb-plugin-bb-agent-toolbox/blob/v0.2.0/src/tools/threads.ts#L133-L160). Thread Relay runs independently of that plugin.

## Versioning

Thread Relay follows [Semantic Versioning 2.0.0](https://semver.org/spec/v2.0.0.html). The public API covers the `relay_send` arguments, routing rules and delivery outcomes described above.

- During initial development (`0.x.y`), increment the patch for compatible fixes and the minor for features or breaking changes. Call out breaking changes in the release notes.
- From `1.0.0` onward, increment the patch for compatible fixes, the minor for compatible additions or deprecations, and the major for breaking changes.

Git tags use the package version prefixed with `v`, for example `v0.1.0`. Released tags are immutable.

## License

[MIT](LICENSE)
