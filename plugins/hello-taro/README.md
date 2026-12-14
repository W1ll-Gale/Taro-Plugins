# Hello Taro (`org.taro.hello`)

Minimal reference plugin demonstrating every surface of Taro's Plugin API v1:

- **Custom item kind (`scratchpad`)**: collaborative encrypted counter and quick notes pad, searchable via `taro.item.setSearchText`, summarised for collapsed Board embeds via `taro.item.setSummary`, and live-synced across collaborators via `taro.item.onDataChange`.
- **Workspace Home widget (`summary`)**: displays workspace counts and last check-in time.
- **Command Palette action (`check_in`)**: runs from `Cmd/Ctrl+K` or Workspace Plugins > Quick actions.
- **Item context-menu action (`log_item`)**: adds an entry from any Note or Task List's `...` menu.
- **Reactive workspace event (`task.completed`)**: records the most recently completed task title in private user storage.
- **Periodic schedule (`heartbeat`)**: updates a personal timestamp while the workspace is open.
- **Sprout AI tool (`workspace_overview`)**: lets Sprout inspect the plugin's recorded check-in stats and workspace item counts.
- **Settings**: demonstrates both a shared workspace setting (`greeting`) and a personal setting (`show_timestamps`).

## Try it locally

```bash
npm run dev -- plugins/hello-taro
```

Open `http://localhost:4173/` for the standalone simulator, or paste `http://localhost:4173/manifest.json` into Taro under **Plugins > Install > Local developer URL**.
