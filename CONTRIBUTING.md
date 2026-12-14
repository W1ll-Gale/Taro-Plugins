# Contributing to Taro Plugins

Contributions are welcome, whether you are improving the SDK types, expanding the local sandbox playground, improving documentation, or submitting a new plugin to `plugins/` or `registry.json`.

## Adding a plugin to this repository

1. Scaffold your plugin under `plugins/<short-name>/`:
   ```bash
   npm run new -- org.taro.my-plugin --dir plugins/my-plugin
   ```
2. Keep permissions minimal:
   - Only declare the exact permissions your plugin actually uses.
   - Never request `secrets:read` when host-side `{{secret:name}}` header substitution in `taro.net.fetch` is enough.
   - Always use `scope: "user"` (enforced automatically) for any personal API token or credential.
   - Never bundle or hardcode personal API keys or private credentials.
3. Follow Taro's UI design standards:
   - Use Taro's injected `--taro-*` CSS variables and `.taro-btn`, `.taro-card`, `.taro-input` classes so your plugin adapts cleanly to light mode, dark mode, and Workspace Theme Studio themes.
   - Keep inputs at least 16px on mobile (`font-size: 16px` below 640px) so iOS does not zoom.
   - Avoid AI sparkle icons, neon glows, or decorative gradients.
   - Use British English in user-facing copy where practical.
4. Test and validate before opening a pull request:
   ```bash
   npm run validate
   npm test
   npm run build:pages
   ```

## Submitting an externally hosted plugin to `registry.json`

If you host your plugin in your own repository (for example via GitHub Pages or GitHub Releases over HTTPS), add an entry to [`registry.json`](./registry.json) pointing to your `manifest.json` URL and run `npm run validate`.
