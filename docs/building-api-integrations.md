# Building external API integrations (Canvas LMS worked example)

One of the primary motivations for Taro's plugin platform is integrating personal external services such as **Canvas LMS**, Jira, GitHub, or Linear, where each user supplies their own personal API token and school/organisation URL.

This guide walks through the recommended architecture using **Canvas LMS** as a concrete example.

## 1. Manifest setup

Key choices for an API integration plugin:
- Allow both `https://*.instructure.com` and a dynamic `"{{setting:canvas_host}}"` entry in `netDomains` (so self-hosted university Canvas domains work too).
- Declare the user's personal API token with `"type": "secret", "scope": "user"`. Do **not** request `"secrets:read"`; use host-side `{{secret:canvas_token}}` injection instead.
- Request `"net"` and `"net:relay"` because Canvas LMS does not send CORS headers for browser origins.
- Use `"type": "item"` settings so the user picks which Task List and Calendar to sync into.

```json
{
  "apiVersion": 1,
  "id": "org.taro.canvas-lms",
  "name": "Canvas LMS",
  "version": "1.0.0",
  "description": "Syncs your Canvas courses, assignments and due dates into Taro.",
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
    "https://*.instructure.com",
    "{{setting:canvas_host}}"
  ],
  "settings": [
    {
      "key": "canvas_host",
      "label": "Canvas institution URL",
      "type": "url",
      "scope": "workspace",
      "placeholder": "https://canvas.university.edu"
    },
    {
      "key": "target_tasklist",
      "label": "Assignments task list",
      "type": "item",
      "scope": "workspace",
      "itemKinds": ["tasklist"]
    },
    {
      "key": "target_calendar",
      "label": "Deadlines calendar (optional)",
      "type": "item",
      "scope": "workspace",
      "itemKinds": ["calendar"]
    },
    {
      "key": "canvas_token",
      "label": "Personal Canvas access token",
      "description": "Generate in Canvas > Account > Settings > New Access Token. Stored encrypted in your personal workspace only.",
      "type": "secret",
      "scope": "user",
      "required": true
    }
  ],
  "commands": [
    { "id": "sync_now", "title": "Sync assignments now", "keywords": ["canvas", "refresh"] }
  ],
  "schedules": [
    { "id": "periodic_sync", "label": "Background Canvas sync", "intervalMinutes": 30, "runOnOpen": true }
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

async function fetchAllCanvasPages(startUrl) {
  const rows = [];
  let url = startUrl;
  let pages = 0;
  while (url && pages < 10) {
    const res = await window.taro.net.fetch(url, {
      method: 'GET',
      headers: {
        Authorization: 'Bearer {{secret:canvas_token}}',
        Accept: 'application/json',
      },
      mode: 'relay',
    });
    if (!res.ok) throw new Error(`Canvas API answered ${res.status}`);
    const batch = JSON.parse(res.body);
    if (Array.isArray(batch)) rows.push(...batch);
    url = parseNextLink(res.headers.link);
    pages++;
  }
  return rows;
}
```

## 3. Idempotent sync & deduplication

Never create duplicate tasks on repeat syncs. Store an encrypted mapping `{ [externalId]: taroTaskId }` in `taro.storage.user`:

```js
async function syncAssignments() {
  const wsCfg = await window.taro.config.getWorkspace();
  const listId = wsCfg.target_tasklist;
  const host = String(wsCfg.canvas_host || '').replace(/\/+$/, '');
  if (!host || !listId) {
    await window.taro.ui.toast('Configure Canvas URL and target task list in plugin settings first.', 'error');
    return;
  }

  const hasToken = await window.taro.config.hasSecret('canvas_token');
  if (!hasToken) {
    await window.taro.ui.toast('Add your personal Canvas access token in plugin settings.', 'error');
    return;
  }

  const map = (await window.taro.storage.user.get('assignmentTaskMap')) || {};
  const courses = await fetchAllCanvasPages(`${host}/api/v1/courses?enrollment_state=active&per_page=50`);

  let created = 0;
  let updated = 0;

  for (const course of courses) {
    const assignments = await fetchAllCanvasPages(
      `${host}/api/v1/courses/${course.id}/assignments?bucket=upcoming&per_page=50`
    );
    for (const a of assignments) {
      const key = `${course.id}:${a.id}`;
      const dueDate = a.due_at ? a.due_at.slice(0, 10) : undefined;
      if (!map[key]) {
        const res = await window.taro.workspace.tasks.add(listId, {
          title: a.name,
          description: a.html_url || '',
          dueDate,
          labels: [{ name: course.course_code || course.name, color: '#0ea5e9' }],
        });
        map[key] = res.id;
        created++;
      } else {
        await window.taro.workspace.tasks.update(listId, map[key], {
          title: a.name,
          due_date: dueDate ?? null,
        });
        updated++;
      }
    }
  }

  await window.taro.storage.user.set('assignmentTaskMap', map);
  await window.taro.storage.user.set('lastSyncAt', new Date().toISOString());
  await window.taro.ui.toast(`Canvas synced: ${created} added, ${updated} updated.`, 'success');
}
```

## 4. Handling users who do not want traffic touching Taro's relay

Users who prefer their API tokens never even transit Taro's stateless relay can enter their own Cloudflare Worker / proxy URL in **Plugin settings > Personal CORS proxy URL**. Taro automatically routes `taro.net.fetch` calls there with zero changes required in your plugin code.
