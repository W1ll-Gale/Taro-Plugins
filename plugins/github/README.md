# GitHub for Taro (`org.taro.github`)

Explore multiple GitHub repositories directly inside a Taro workspace with an interactive branch graph, commits, unified diffs, code browser, issues, pull requests, Actions CI, repository stats, Board embeds, Home inbox widget, Sprout AI tools, and native Task List / Calendar / Note / Board sync.

## Features

- **Multiple GitHub Repository items (`itemKind: repo`)**: add as many public or private repositories to a workspace as you want, and embed compact live cards onto Taro Boards.
- **Interactive Branch Graph & Commit Diffs**: multi-branch topological SVG rail graph with inline branch/tag badges, commit search, and syntax-highlighted unified diffs.
- **Overview & Stats**: stars, forks, language breakdown bar, 26-week commit pulse chart, weekday activity chart, top contributors, and offline-rendered README.
- **Branches, Compare, Milestones & Releases**: ahead/behind counts, ref-to-ref compare (`base...head`), one-click changelog Note drafting, and milestone/release browser.
- **Code Browser**: branch switcher, fuzzy file finder, syntax-highlighted code viewer, Markdown preview, and one-click "Save to Note".
- **Issues, Pull Requests & Actions CI**: read and comment inline, create/close issues, inspect PR changed files and CI check runs, expand Actions jobs/steps, and re-run failed jobs.
- **Home Widget**: personal Review Requests, Assigned to me, My open PRs, and live status across all GitHub repositories in the active workspace.
- **Sign in with GitHub (free OAuth Device Flow)**: uses Taro's host-mediated RFC 8628 Device Flow so raw OAuth tokens stay strictly on the host encrypted in your personal workspace. No backend server or manual API key required (a manual PAT is still supported as a fallback).

## Shared workspace privacy for private repositories

- Every workspace member authenticates with their own personal GitHub account. Tokens live encrypted in each member's personal workspace and are never shared.
- In a shared workspace, **private repository content** (descriptions, commits, issues, PRs, code, diffs, stats) is fetched live per viewer and is **never** written to shared Yjs (`item.setData`, `item.setSearchText`, `item.setSummary`, or `storage.workspace`).
- Members without GitHub access to a private repository see an access-denied prompt with zero leaked data.
- Syncing issues or milestones from a private repository into a shared workspace Task List, Calendar, or Board requires explicit confirmation or per-item opt-in.

## Sign in with GitHub

Click **Sign in with GitHub** in plugin settings or on any GitHub Repository item to connect using Taro's built-in OAuth Device Flow (no setup or manual API key required).

If you prefer to use your own GitHub OAuth App:

1. In GitHub, open **Settings > Developer settings > OAuth Apps > New OAuth App**.
2. Set Homepage URL and Authorisation callback URL to `https://plugins.taro.gay` (or your Taro instance URL).
3. Tick **Enable Device Flow** and save.
4. Paste the public **Client ID** (no client secret is needed) into **GitHub plugin settings > Sync options & advanced > Personal GitHub OAuth Client ID**. This override is stored strictly per user so workspace collaborators cannot alter your sign-in app.
