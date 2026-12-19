Ask the agent running your build for a test result without copying messages between chats. The two threads can run on separate machines and do not need a common parent.

## Send a message

Ask your agent to send the following message with `relay_send`.

```json
{ "to": "Build", "machine": "Studio", "text": "Did the tests pass?" }
```

Use the exact thread title or its ID. If several threads share a title, specify the machine or use the ID. To reply, the receiving agent puts the sender's thread ID from the message header in `to`.

## Delivery

- **Sent** means the server dispatched the message. A reply confirms receipt.
- **Queued** means the message is waiting. Do not send it again.
- **Delivery unknown** means you should check with the recipient before retrying.

Each pair of threads shares six send attempts per minute. Messages can contain up to 4,000 UTF-16 code units. Thread Relay never replies or retries automatically. It keeps no message bodies. The host retains its usual thread history.

## Requirements and trust

Use BB with plugin SDK 0.6.60 or later, or Cloudroom v210 or later. Your agent provider must support native plugin tools. Both threads must be visible, unarchived and running on native machines in one project on the same server. Cloudroom Cloud sandboxes and plugin-owned threads are excluded.

The plugin runs with full server trust. A message can start or steer another thread. Only use it with trusted machines and treat incoming messages as peer input. They cannot grant user approval.

[Read the source and usage guide on GitHub](https://github.com/postrednik/room-plugin-thread-relay)
