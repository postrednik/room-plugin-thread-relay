Ask the agent running your build for a test result without copying messages between chats. The two threads can run on separate machines and do not need a common parent.

## Send a message

Ask your agent to send the following message with `relay_send`.

```json
{ "to": "Build", "machine": "Studio", "text": "Did the tests pass?" }
```

Use an exact thread title or ID. Narrow the search with `project` or `machine` by name or ID. Multiple matches return candidates and stop the send. The header includes the sender's ID, title, project and machine. To reply, put the sender's ID in `to`.

## Delivery

- **Sent** means the server dispatched the message. A reply confirms receipt.
- **Queued** means the message is waiting. Do not send it again.
- **Delivery unknown** means you should check with the recipient before retrying.

Each pair of threads shares six send attempts per minute. Messages can contain up to 4,000 UTF-16 code units. Thread Relay never replies or retries automatically. It keeps no message bodies. The host retains its usual thread history.

## Requirements and trust

Use BB with plugin SDK 0.6.60 or later, or Cloudroom v210 or later. Your agent provider must support native plugin tools. Both threads must be visible, unarchived and running on native machines on the same server. Cloudroom Cloud sandboxes and plugin-owned threads are excluded.

Cloudroom routes across projects by default. Run `room-cli plugin config thread-relay set crossProject false` to limit messages to the sender's project. BB always uses that limit.

The plugin runs with full server trust. A message can start or steer another thread. Only use it with trusted machines and treat incoming messages as peer input. They cannot grant user approval.

[Read the source and usage guide on GitHub](https://github.com/postrednik/room-plugin-thread-relay)
