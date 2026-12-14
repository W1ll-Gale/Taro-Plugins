# Building external API integrations

Many workspace plugins pull data from external REST APIs where each user supplies their own API token and optionally a self-hosted or tenant-specific server URL.

This guide walks through the recommended pattern using a generic issue-tracker sync plugin (`com.example.issue-sync`) as a worked example.

## 1. Manifest setup

Key choices for an external API integration plugin:
- Allow either a fixed origin, a subdomain wildcard such as `"https://*.tracker.example.com"`, or a dynamic `"{{setting:api_host}}"` entry in `netDomains` (so self-hosted instances work too).
- Declare the user's API token with `"type": "secret", "scope": "user"`. Do **not** request `"secrets:read"`; use host-side `{{secret:api_token}}` injection instead so your plugin code never touches the raw token.
- Request `"net"` and, if the target API does not send CORS headers for browser origins, `"net:relay"`.
- Use `"type": "item"` settings so the user chooses which Task List or Calendar to sync into.

```json
{
  "apiVersion": 1,
  "id": "com.example.issue-sync",
  "name": "Issue Sync",
  "version": "1.0.0",
  "description": "Syncs open issues and due dates from an external tracker into a Taro task list.",
  "permissions": [
    "workspace:tree",
    "tasks:write",
    "calendar:write",
    "storage:user",
    "net",
    "net:relay",
    "sprout:tools"
  ],
  "netDomains": [
    "https://*.tracker.example.com",
    "{{setting:api_host}}"
  ],
  "settings": [
    {
      "key": "api_host",
      "label": "API base URL",
      "type": "url",
      "scope": "workspace",
      "placeholder": "https://api.example.com"
    },
    {
      "key": "target_tasklist",
      "label": "Target task list",
      "type": "item",
      "scope": "workspace",
      "itemKinds": ["tasklist"]
    },
    {
      "key": "target_calendar",
      "label": "Milestones calendar (optional)",
      "type": "item",
      "scope": "workspace",
      "itemKinds": ["calendar"]
    },
    {
      "key": "api_token",
      "label": "API access token",
      "description": "Stored encrypted in your personal workspace only and injected on the host side.",
      "type": "secret",
      "scope": "user",
      "required": true
    }
  ],
  "commands": [
    { "id": "sync_now", "title": "Sync issues now", "keywords": ["issues", "refresh"] }
  ],
  "schedules": [
    { "id": "periodic_sync", "label": "Background issue sync", "intervalMinutes": 30, "runOnOpen": true }
  ]
}
```

## 2. Paginated API requests with host-side secret injection

Taro's stateless relay forwards the `Link` response header so RFC 5988 pagination works cleanly:

```js
function parseNextLink(linkHeader) {
  if (!linkHeader) return null;
  for (const part of linkHeader.split(',')) {
    const match = /<([^>]+)>;\s*rel="next"/i.exec(part.trim());
    if (match) return match[1];
  }
  return null;
}

async function fetchAllPages(startUrl) {
  const rows = [];
  let url = startUrl;
  let pages = 0;
  while (url && pages < 10) {
    const res = await window.taro.net.fetch(url, {
      method: 'GET',
      headers: {
        Authorization: 'Bearer {{secret:api_token}}',
        Accept: 'application/json',
      },
      mode: 'auto',
    });
    if (!res.ok) throw new Error(`API answered ${res.status}`);
    const batch = JSON.parse(res.body);
    if (Array.isArray(batch)) rows.push(...batch);
    url = parseNextLink(res.headers.link);
    pages++;
  }
  return rows;
}
```

## 3. Idempotent sync & deduplication

Never create duplicate tasks on repeat syncs. Store an encrypted mapping `{ [externalId]: taroTaskId }` in `taro.storage.user` (or `taro.storage.workspace` for shared sync state):

```js
async function syncIssues() {
  const wsCfg = await window.taro.config.getWorkspace();
  const listId = wsCfg.target_tasklist;
  const host = String(wsCfg.api_host || '').replace(/\/+$/, '');
  if (!host || !listId) {
    await window.taro.ui.toast('Configure API URL and target task list in plugin settings first.', 'error');
    return;
  }

  const hasToken = await window.taro.config.hasSecret('api_token');
  if (!hasToken) {
    await window.taro.ui.toast('Add your API access token in plugin settings.', 'error');
    return;
  }

  const map = (await window.taro.storage.user.get('issueTaskMap')) || {};
  const projects = await fetchAllPages(`${host}/api/v1/projects?status=active&per_page=50`);

  let created = 0;
  let updated = 0;

  for (const project of projects) {
    const issues = await fetchAllPages(
      `${host}/api/v1/projects/${project.id}/issues?state=open&per_page=50`
    );
    for (const issue of issues) {
      const key = `${project.id}:${issue.id}`;
      const dueDate = issue.due_at ? issue.due_at.slice(0, 10) : undefined;
      if (!map[key]) {
        const res = await window.taro.workspace.tasks.add(listId, {
          title: issue.title,
          description: issue.web_url || '',
          dueDate,
          labels: [{ name: project.key || project.name, color: '#0ea5e9' }],
        });
        map[key] = res.id;
        created++;
      } else {
        await window.taro.workspace.tasks.update(listId, map[key], {
          title: issue.title,
          due_date: dueDate ?? null,
        });
        updated++;
      }
    }
  }

  await window.taro.storage.user.set('issueTaskMap', map);
  await window.taro.storage.user.set('lastSyncAt', new Date().toISOString());
  await window.taro.ui.toast(`Synced: ${created} added, ${updated} updated.`, 'success');
}
```

## 4. Handling users who do not want traffic touching Taro's relay

Users who prefer their API tokens never transit Taro's stateless relay can enter their own proxy URL (such as a personal Cloudflare Worker) in **Plugin settings > Personal CORS proxy URL**. Taro routes `taro.net.fetch` calls there automatically with no changes required in your plugin code.

## 5. Free OAuth sign-in without manual API keys (`taro.auth`)

For providers that support RFC 8628 OAuth Device Flow (such as GitHub), users can sign in with a short one-time code instead of generating manual API keys, with zero backend server and zero client secrets:

1. Declare your `secret` setting in `manifest.json` (`type: "secret", scope: "user"`) and add the provider's device-code and token URLs to `netDomains`.
2. Call `taro.auth.startDeviceFlow({ deviceCodeUrl, clientId, scope })`. Taro keeps `device_code` off-iframe on the host and returns `{ flowId, userCode, verificationUri }`.
3. Show `userCode` to the user and open `verificationUri` with `taro.ui.openExternal(...)`.
4. Poll `taro.auth.pollDeviceFlow({ flowId, tokenUrl, secretKey })` on the provider's interval. When authorised, Taro writes `access_token` directly into the user's encrypted personal secret `secretKey` and returns `{ status: 'authorized' }` without exposing the raw token to your plugin JavaScript.
5. Make subsequent API requests using `Authorization: Bearer {{secret:your_key}}`. Call `taro.auth.clearSecret(secretKey)` to sign out.
