import type { GitHubCommit, GitHubContributorStat, GitHubWeeklyActivity } from './types';
import { escapeHtml, formatCompactNumber, languageColour, renderAvatarBadge } from './utils';

export function renderLanguageBar(languages: Record<string, number>): string {
  const entries = Object.entries(languages).filter(([, bytes]) => bytes > 0).sort((a, b) => b[1] - a[1]);
  const total = entries.reduce((sum, [, b]) => sum + b, 0);
  if (!entries.length || total <= 0) {
    return `<div class="taro-muted gh-small">No language breakdown reported.</div>`;
  }
  const top = entries.slice(0, 7);
  const otherBytes = entries.slice(7).reduce((sum, [, b]) => sum + b, 0);
  if (otherBytes > 0) top.push(['Other', otherBytes]);

  const segments = top
    .map(([lang, bytes]) => {
      const pct = (bytes / total) * 100;
      const col = lang === 'Other' ? 'var(--taro-muted)' : languageColour(lang);
      return `<span class="gh-lang-seg" style="width:${Math.max(1.2, pct).toFixed(2)}%;background:${col}" title="${escapeHtml(lang)}: ${pct.toFixed(1)}%"></span>`;
    })
    .join('');

  const legend = top
    .map(([lang, bytes]) => {
      const pct = ((bytes / total) * 100).toFixed(1);
      const col = lang === 'Other' ? 'var(--taro-muted)' : languageColour(lang);
      return `<span class="gh-lang-item"><span class="gh-dot" style="background:${col}"></span><span>${escapeHtml(lang)}</span><span class="taro-muted">${pct}%</span></span>`;
    })
    .join('');

  return `<div class="gh-lang-bar">${segments}</div><div class="gh-lang-legend">${legend}</div>`;
}

/**
 * Fallback weekly activity synthesis from recent commits when GitHub's
 * `/stats/commit_activity` endpoint returns 202 (computing).
 */
export function synthesizeWeeklyActivityFromCommits(commits: GitHubCommit[], weeksCount = 16, nowMs = Date.now()): GitHubWeeklyActivity[] {
  const weekMs = 7 * 86400 * 1000;
  const startOfCurrentWeek = Math.floor(nowMs / weekMs) * weekMs;
  const buckets: GitHubWeeklyActivity[] = [];
  for (let i = weeksCount - 1; i >= 0; i--) {
    buckets.push({
      week: Math.floor((startOfCurrentWeek - i * weekMs) / 1000),
      total: 0,
      days: [0, 0, 0, 0, 0, 0, 0],
    });
  }
  const firstWeekMs = buckets[0].week * 1000;
  for (const c of commits) {
    const ts = Date.parse(c.commit?.author?.date || c.commit?.committer?.date || '');
    if (!Number.isFinite(ts) || ts < firstWeekMs) continue;
    const idx = Math.floor((ts - firstWeekMs) / weekMs);
    if (idx >= 0 && idx < buckets.length) {
      buckets[idx].total++;
      const day = new Date(ts).getUTCDay();
      buckets[idx].days[day]++;
    }
  }
  return buckets;
}

export function renderCommitPulseSvg(weeks: GitHubWeeklyActivity[], height = 84): string {
  if (!weeks.length) {
    return `<div class="taro-muted gh-small">No commit activity yet.</div>`;
  }
  const slice = weeks.slice(-26);
  const maxVal = Math.max(1, ...slice.map((w) => w.total));
  const barW = 10;
  const gap = 3;
  const width = slice.length * (barW + gap) + 4;
  const plotH = height - 18;
  const bars = slice
    .map((w, idx) => {
      const h = w.total > 0 ? Math.max(3, Math.round((w.total / maxVal) * plotH)) : 2;
      const x = 2 + idx * (barW + gap);
      const y = plotH - h + 4;
      const dateStr = new Date(w.week * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
      const opacity = w.total > 0 ? 0.9 : 0.2;
      return `<rect x="${x}" y="${y}" width="${barW}" height="${h}" rx="2" fill="var(--taro-accent)" fill-opacity="${opacity}"><title>Week of ${escapeHtml(dateStr)}: ${w.total} commit(s)</title></rect>`;
    })
    .join('');

  const totalCommits = slice.reduce((s, w) => s + w.total, 0);
  return `
    <div class="gh-chart-wrap">
      <svg class="gh-pulse-svg" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" role="img" aria-label="Commit activity pulse">
        ${bars}
      </svg>
      <div class="gh-chart-foot">
        <span class="taro-muted">Last ${slice.length} weeks</span>
        <span class="taro-muted">${formatCompactNumber(totalCommits)} commits · peak ${maxVal}/wk</span>
      </div>
    </div>
  `;
}

export function renderWeekdayHeatmap(weeks: GitHubWeeklyActivity[]): string {
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const totals = [0, 0, 0, 0, 0, 0, 0];
  for (const w of weeks.slice(-26)) {
    for (let d = 0; d < 7; d++) totals[d] += w.days?.[d] || 0;
  }
  const maxVal = Math.max(1, ...totals);
  return `
    <div class="gh-weekday-grid">
      ${days
        .map((label, idx) => {
          const val = totals[idx];
          const pct = Math.round((val / maxVal) * 100);
          return `
            <div class="gh-weekday-col" title="${label}: ${val} commit(s)">
              <div class="gh-weekday-track"><div class="gh-weekday-fill" style="height:${Math.max(4, pct)}%"></div></div>
              <span class="gh-weekday-label">${label}</span>
            </div>
          `;
        })
        .join('')}
    </div>
  `;
}

export function renderContributorsList(
  stats: GitHubContributorStat[],
  fallbackCommits: GitHubCommit[] = []
): string {
  let rows: Array<{ login: string; commits: number; additions: number; deletions: number }> = [];

  if (stats.length > 0) {
    rows = stats
      .filter((s) => s.author?.login)
      .map((s) => {
        let additions = 0;
        let deletions = 0;
        for (const w of s.weeks || []) {
          additions += w.a || 0;
          deletions += w.d || 0;
        }
        return {
          login: s.author!.login,
          commits: s.total || 0,
          additions,
          deletions,
        };
      })
      .sort((a, b) => b.commits - a.commits)
      .slice(0, 8);
  } else if (fallbackCommits.length > 0) {
    const counts = new Map<string, number>();
    for (const c of fallbackCommits) {
      const login = c.author?.login || c.commit?.author?.name || 'unknown';
      counts.set(login, (counts.get(login) || 0) + 1);
    }
    rows = [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([login, commits]) => ({ login, commits, additions: 0, deletions: 0 }));
  }

  if (!rows.length) {
    return `<div class="taro-muted gh-small">No contributor stats available yet.</div>`;
  }

  const maxCommits = Math.max(1, rows[0].commits);
  return `
    <div class="gh-contrib-list">
      ${rows
        .map((r) => {
          const pct = Math.max(4, Math.round((r.commits / maxCommits) * 100));
          const delta = r.additions || r.deletions
            ? `<span class="gh-add">+${formatCompactNumber(r.additions)}</span> <span class="gh-del">-${formatCompactNumber(r.deletions)}</span>`
            : '';
          return `
            <div class="gh-contrib-row">
              ${renderAvatarBadge(r.login, 22)}
              <div class="gh-contrib-main">
                <div class="gh-contrib-top">
                  <span class="gh-contrib-name">${escapeHtml(r.login)}</span>
                  <span class="gh-contrib-meta">${r.commits} commits ${delta}</span>
                </div>
                <div class="gh-contrib-bar"><span style="width:${pct}%"></span></div>
              </div>
            </div>
          `;
        })
        .join('')}
    </div>
  `;
}
