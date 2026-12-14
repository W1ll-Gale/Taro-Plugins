# Architecture & security model

Taro is a **zero-knowledge end-to-end encrypted** workspace application. User content and decryption keys live only in the browser. The plugin platform is designed so third-party code can be powerful without ever weakening that guarantee.

## 1. Null-origin sandbox

Every plugin runs inside a double-isolated null-origin iframe stack: an outer guard frame (`/plugin-frame-guard.html`) that prevents top-level or nested navigation, hosting an inner `<iframe sandbox="allow-scripts">` loaded from `/plugin-sandbox.html` and initialised via a one-time `host_init` `postMessage` handshake (no inline `srcdoc` script injection). The inner sandbox enforces a locked-down Content Security Policy:

```http
default-src 'none';
script-src 'unsafe-inline';
style-src 'unsafe-inline';
img-src data: blob:;
font-src data: blob:;
connect-src 'none';
form-action 'none';
base-uri 'none'
```

Consequences:
- Plugins cannot read Taro's DOM, `localStorage`, IndexedDB, cookies, or unlocked encryption keys.
- `connect-src 'none'` prevents plugins from calling raw `fetch()`, `XMLHttpRequest`, or `WebSocket`. Every outbound request must go through `taro.net.fetch`, which enforces the user-approved domain allowlist and blocks Taro's own origin.
- Every `postMessage` frame between Taro and the iframe carries a random per-mount channel token.

## 2. Encrypted bundle pinning (offline & tamper-evident)

When a workspace Owner installs a plugin from a URL or file upload:

1. Taro fetches and validates the manifest and entry files.
2. Taro computes a canonical **SHA-256 hash** over sorted-key JSON of `{ manifest, code, styles }` (matching `tools/cli.mjs` byte-for-byte, and verifying the directory entry's `sha256` digest when installed from a registry).
3. Taro encrypts the bundle as a workspace asset and records `{ manifest, bundleAssetId, bundleHash }` inside the workspace's encrypted index document.

Because the bundle is pinned and encrypted:
- Plugins work **offline**.
- Taro's server never sees which plugins a workspace has installed.
- A compromised remote host cannot silently swap plugin code after approval. Updates require an explicit "Check updates" action that shows added permissions and added domains before pinning the new hash.

## 3. Shared workspaces & per-member approval

- **Personal workspaces**: installing a plugin approves it for your account in one step.
- **Shared workspaces**:
  - Only **Workspace Owners** can install, update, enable/disable, or uninstall plugins for the workspace.
  - Other members never auto-execute a plugin's code. They see a review banner and must approve the plugin's exact `bundleHash`, permissions, and domains once before it runs on their device.
  - If a plugin is updated to a new hash or requests additional permissions, every member must re-approve before the new version runs.
  - A plugin can never exceed the current user's workspace or item role (Viewers cannot trigger writes via plugins).
  - **Drive / Vault** and **Study** items are excluded from plugin access.

## 4. Per-user secrets & host-side injection

Personal credentials (such as a personal access token or API key) belong to one user, never to a shared workspace:

- Any setting with `"type": "secret"` is strictly **per-user** and stored encrypted in the user's **personal workspace** (syncing across their own devices, never visible to other members of a shared workspace).
- By default, plugin code **never sees raw secret values**. Instead, pass placeholders in `taro.net.fetch` headers:
  ```js
  await taro.net.fetch('https://api.example.com/v1/projects', {
    headers: { Authorization: 'Bearer {{secret:api_token}}' },
  });
  ```
- Taro substitutes `{{secret:api_token}}` on the host side only after verifying the target URL matches the plugin's approved `netDomains`.
- Only request `"secrets:read"` if your plugin genuinely needs the raw secret in JavaScript (for example to compute an HMAC signature).

## 5. Outbound HTTP and the stateless CORS relay

Many third-party REST APIs do not send CORS headers for browser origins.

When a plugin calls `taro.net.fetch(url, opts)`:
1. Taro checks the URL against the resolved `netDomains` allowlist (HTTPS only, no embedded credentials, strict subdomain matching).
2. In `mode: 'auto'` (default), Taro attempts a direct browser CORS `fetch` first.
3. If CORS blocks it (or `mode: 'relay'` is set):
   - If the user configured a **Personal CORS proxy URL** in that plugin's settings, Taro forwards the request there.
   - Otherwise, if the plugin has `"net:relay"` permission and the instance Admin has enabled the relay, Taro sends it through `POST /api/plugins/fetch`.
4. `/api/plugins/fetch` is stateless and SSRF-checked on every redirect hop, strips `Authorization` on cross-origin redirects, caps request (1 MB) and response (5 MB) sizes, forwards safe pagination headers (including `Link`), and stores or logs nothing. Just like Taro's calendar and data relays, it sees the request and response in transit.

## 6. Client-side lazy lifecycle

Because Taro is zero-knowledge, the server cannot decrypt workspace docs or run background sync while your browser is closed. All plugin code runs client-side while a workspace is open:

- Static manifest metadata registers UI contributions with zero iframes booted on startup.
- Background iframes boot lazily on demand (with a 12-second boot timeout) and sleep after 60 seconds of inactivity.
- Background handler invocations (`onCommand`, `onItemAction`, `onEvent`, `onSchedule`, `onSproutTool`) are time-bounded (30 seconds) so a hung plugin cannot block Taro.

## 7. Uninstall and fallback safety

Custom plugin items (`plugin:<pluginId>:<kindId>`) store their data inside standard encrypted workspace Yjs documents (`data` and `meta` maps). If a plugin is unapproved or uninstalled:

- Taro preserves the encrypted item document and renders a graceful fallback card with **Approve / Open Plugins** and **Export JSON** buttons.
- Uninstalling asks whether to keep custom items intact (default) or move them to the 30-day workspace bin.
- Read-only public links are disabled for custom plugin items in API v1.
