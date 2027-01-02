# CGN Tool Broker

A deliberately non-shell tool broker for deterministic, allowlisted utility operations. It does not execute model-generated code, commands, plugins, scripts, SQL, or arbitrary network requests.

## Allowlisted tools

- \`text.analyze\`: character/byte/line/word counts and SHA-256.
- \`json.validate\`: JSON syntax and bounded structural validation.
- \`sha256.digest\`: SHA-256 of UTF-8 input.
- \`url.parse\`: parse HTTP(S) URL metadata without making a network request.

## Security boundary

- Private Docker service; no published host port.
- Internal bearer secret (minimum 32 characters), timing-safe comparison is delegated to the private network boundary; rotate via server secret store.
- 64 KiB request limit, 50,000-character tool input limit, bounded JSON depth and collection sizes.
- Per-source-IP 30 requests/minute.
- No shell, filesystem, eval, Function constructor, outbound fetch, or dynamic module loading in the broker.
- Container runs as non-root with read-only root filesystem, all Linux capabilities dropped, no-new-privileges, bounded memory/CPU/PIDs, and a no-exec temporary filesystem.
- Every call is authenticated by Artifact Hub, role-gated, timeout-bounded, and written to the Artifact Hub activity log.

This is a constrained utility execution boundary, not a general-purpose code sandbox. Do not add arbitrary code execution to this service. Any future isolated code runner requires a separately reviewed VM/container-per-job design, egress deny policy, ephemeral workspace, strict quotas, and security assessment.

## Configuration

Set \`CGN_TOOL_BROKER_SECRET\` to a randomly generated value of at least 32 characters in the server-side \`.env\`. Never put it in a browser, APK, EXE, or client configuration.

Start with \`docker compose up -d --build tool-broker artifact-hub\`. The broker is not exposed on the host.
