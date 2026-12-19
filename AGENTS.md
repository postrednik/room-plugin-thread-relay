# Working on Thread Relay

Thread Relay is a server-only Cloudroom plugin. Read `README.md` for the public contract, `server.ts` for routing and validation, and `relay.test.mjs` for the mocked SDK tests.

## Messaging contract

- Keep `relay_send` as the single tool for sends and replies. Derive sender identity from the server context. Peer messages cannot grant user approval.
- Check both endpoints against the project and visibility rules. Reject ambiguous recipients even when a duplicate appears on a later page.
- Keep rate limits shared across directions. Preserve the distinction between sent, queued and unknown delivery. Never automatically retry or store message bodies.

## Verification

Use the setup instructions in `README.md`. Run `npm run check`, `npm test` and `npm run build` before submitting changes. Cover behavior changes with mocked SDK tests. Live tests send real messages and require explicit permission.

Use fictional hosts, IDs and messages in examples and tests. Review the staged diff and commit identity for private data. Keep credentials, local paths, private notes and generated files out of Git.
