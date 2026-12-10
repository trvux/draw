# MCP adapter and named tokens (#42)

**Why:** one adapter that reaches every client that speaks MCP; the CLI stays the adapter for agents with a shell.

## Approaches
1. Remote MCP endpoint in the draw server that runs the CLI (chosen): one diagram compiler, users only paste a URL and token.
2. Local stdio MCP around the CLI: web clients cannot use it, and shell agents already have the CLI.
3. Compiler rewritten in TypeScript: two implementations to keep in step.

## Design
- `POST /mcp`, official SDK, stateless. Bearer token required.
- Two tools: `put(path, diagram, replace?)`, `get(path?)`. Each runs the `draw` binary with the caller's token.
- Up to 10 named tokens per user: list, create (shown once), revoke. Existing token keeps working.
- Docker image builds the CLI and bundles the server.

## Sign-in (#44)
OAuth 2.1 authorization code with PKCE: protected-resource and server metadata, dynamic client registration
(stateless: the client id is signed), an Allow page, one-time codes valid 60 s. The access token is an ordinary
named token, so it is listed and revocable in Connect apps. No expiry or refresh tokens.
