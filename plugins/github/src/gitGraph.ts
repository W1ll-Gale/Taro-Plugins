import type { GitHubBranch, GitHubCommit, GitHubTag } from './types';
import { escapeHtml } from './utils';

export interface GraphRefBadge {
  kind: 'head' | 'branch' | 'tag';
  name: string;
}

export interface GraphEdge {
  fromLane: number;
  toLane: number;
  color: string;
  /** 'top' connects previous row into this commit; 'bottom' connects this commit to next row; 'pass' continues through. */
  segment: 'top' | 'bottom' | 'pass';
}

export interface GraphRow {
  commit: GitHubCommit;
  lane: number;
  color: string;
  isMerge: boolean;
  refs: GraphRefBadge[];
  edges: GraphEdge[];
  maxLanes: number;
}

export const GRAPH_LANE_COLOURS = [
  '#159a5f',
  '#2563eb',
  '#d97706',
  '#9333ea',
  '#0891b2',
  '#e11d48',
  '#4f46e5',
  '#65a30d',
];

function commitTimestamp(c: GitHubCommit): number {
  const iso = c.commit?.committer?.date || c.commit?.author?.date || '';
  const ts = Date.parse(iso);
  return Number.isFinite(ts) ? ts : 0;
}

/**
 * Merges commit lists from multiple branches into a deduplicated, topologically
 * valid list (every commit appears before its parents, ties broken by newest timestamp).
 */
export function mergeBranchCommits(commitLists: GitHubCommit[][], maxCommits = 120): GitHubCommit[] {
  const bySha = new Map<string, GitHubCommit>();
  for (const list of commitLists) {
    for (const c of list) {
      if (c?.sha && !bySha.has(c.sha)) {
        bySha.set(c.sha, c);
      }
    }
  }
  const all = [...bySha.values()];
  if (all.length <= 1) return all;

  // Kahn's topological sort with max-timestamp priority so children always precede parents.
  const inDegree = new Map<string, number>();
  const childrenMap = new Map<string, string[]>();
  for (const c of all) {
    inDegree.set(c.sha, 0);
    childrenMap.set(c.sha, []);
  }
  for (const c of all) {
    for (const p of c.parents || []) {
      if (bySha.has(p.sha)) {
        inDegree.set(p.sha, (inDegree.get(p.sha) || 0) + 1);
        childrenMap.get(c.sha)!.push(p.sha);
      }
    }
  }

  const ready: GitHubCommit[] = [];
  for (const c of all) {
    if ((inDegree.get(c.sha) || 0) === 0) ready.push(c);
  }
  const sortReady = () => ready.sort((a, b) => commitTimestamp(b) - commitTimestamp(a));
  sortReady();

  const ordered: GitHubCommit[] = [];
  const visited = new Set<string>();
  while (ready.length > 0 && ordered.length < maxCommits) {
    const next = ready.shift()!;
    if (visited.has(next.sha)) continue;
    visited.add(next.sha);
    ordered.push(next);
    for (const parentSha of childrenMap.get(next.sha) || []) {
      const deg = (inDegree.get(parentSha) || 1) - 1;
      inDegree.set(parentSha, deg);
      if (deg === 0 && !visited.has(parentSha)) {
        const parent = bySha.get(parentSha);
        if (parent) {
          ready.push(parent);
          sortReady();
        }
      }
    }
  }

  // Append any leftover commits (in case of truncated history or clock skew) newest first.
  if (ordered.length < Math.min(all.length, maxCommits)) {
    const rest = all.filter((c) => !visited.has(c.sha)).sort((a, b) => commitTimestamp(b) - commitTimestamp(a));
    for (const c of rest) {
      if (ordered.length >= maxCommits) break;
      ordered.push(c);
    }
  }
  return ordered;
}

interface ActiveLane {
  sha: string;
  color: string;
}

/**
 * Allocates stable metro-rail swimlanes and per-row SVG edges for a git commit list.
 */
export function buildGitGraph(
  commits: GitHubCommit[],
  branches: GitHubBranch[] = [],
  tags: GitHubTag[] = [],
  defaultBranch = 'main'
): GraphRow[] {
  const refsBySha = new Map<string, GraphRefBadge[]>();
  const addRef = (sha: string, badge: GraphRefBadge) => {
    const arr = refsBySha.get(sha) || [];
    arr.push(badge);
    refsBySha.set(sha, arr);
  };

  for (const b of branches) {
    if (!b?.commit?.sha) continue;
    addRef(b.commit.sha, {
      kind: b.name === defaultBranch ? 'head' : 'branch',
      name: b.name,
    });
  }
  for (const t of tags) {
    if (!t?.commit?.sha) continue;
    addRef(t.commit.sha, { kind: 'tag', name: t.name });
  }

  let lanes: Array<ActiveLane | null> = [];
  let nextColorIdx = 0;
  const pickColor = () => GRAPH_LANE_COLOURS[(nextColorIdx++) % GRAPH_LANE_COLOURS.length];

  const firstEmptyLane = (arr: Array<ActiveLane | null>): number => {
    const idx = arr.findIndex((x) => x === null);
    return idx >= 0 ? idx : arr.length;
  };

  const rows: GraphRow[] = [];
  let globalMaxLanes = 1;

  for (const commit of commits) {
    const sha = commit.sha;
    const edges: GraphEdge[] = [];

    // Find all lanes currently expecting this commit.
    const matchingIndices: number[] = [];
    for (let i = 0; i < lanes.length; i++) {
      if (lanes[i]?.sha === sha) matchingIndices.push(i);
    }

    let lane: number;
    let color: string;
    if (matchingIndices.length > 0) {
      lane = matchingIndices[0];
      color = lanes[lane]!.color;
      // Incoming top segment for the primary lane + converging lanes.
      for (const idx of matchingIndices) {
        edges.push({ fromLane: idx, toLane: lane, color: lanes[idx]!.color, segment: 'top' });
      }
    } else {
      lane = firstEmptyLane(lanes);
      color = pickColor();
      if (lane === lanes.length) lanes.push({ sha, color });
      else lanes[lane] = { sha, color };
    }

    // Build next row's lanes.
    const nextLanes: Array<ActiveLane | null> = lanes.map((x) => (x ? { ...x } : null));

    // Free converging duplicate lanes.
    for (let k = 1; k < matchingIndices.length; k++) {
      nextLanes[matchingIndices[k]] = null;
    }

    // Pass-through lanes (lanes NOT matching this commit).
    for (let i = 0; i < lanes.length; i++) {
      if (lanes[i] && lanes[i]!.sha !== sha) {
        edges.push({ fromLane: i, toLane: i, color: lanes[i]!.color, segment: 'pass' });
      }
    }

    const parents = (commit.parents || []).map((p) => p.sha).filter(Boolean);
    if (parents.length === 0) {
      nextLanes[lane] = null;
    } else {
      // First parent continues down the commit's own lane unless another lane already tracks it.
      const firstParent = parents[0];
      const existingFirst = nextLanes.findIndex((l, idx) => idx !== lane && l?.sha === firstParent);
      if (existingFirst >= 0) {
        edges.push({ fromLane: lane, toLane: existingFirst, color, segment: 'bottom' });
        nextLanes[lane] = null;
      } else {
        nextLanes[lane] = { sha: firstParent, color };
        edges.push({ fromLane: lane, toLane: lane, color, segment: 'bottom' });
      }

      // Additional merge parents branch out into their existing lane or a fresh lane.
      for (let pIdx = 1; pIdx < parents.length; pIdx++) {
        const parentSha = parents[pIdx];
        const existing = nextLanes.findIndex((l) => l?.sha === parentSha);
        if (existing >= 0) {
          edges.push({ fromLane: lane, toLane: existing, color: nextLanes[existing]!.color, segment: 'bottom' });
        } else {
          const newLane = firstEmptyLane(nextLanes);
          const pColor = pickColor();
          if (newLane === nextLanes.length) nextLanes.push({ sha: parentSha, color: pColor });
          else nextLanes[newLane] = { sha: parentSha, color: pColor };
          edges.push({ fromLane: lane, toLane: newLane, color: pColor, segment: 'bottom' });
        }
      }
    }

    // Trim trailing null lanes so width stays compact.
    while (nextLanes.length > 0 && nextLanes[nextLanes.length - 1] === null) {
      nextLanes.pop();
    }

    const rowLanes = Math.max(lanes.length, nextLanes.length, lane + 1);
    if (rowLanes > globalMaxLanes) globalMaxLanes = rowLanes;

    rows.push({
      commit,
      lane,
      color,
      isMerge: parents.length > 1,
      refs: refsBySha.get(sha) || [],
      edges,
      maxLanes: rowLanes,
    });

    lanes = nextLanes;
  }

  // Normalise maxLanes across the visible graph (up to 14 lanes so >8 parallel branches never overlap onto lane 7).
  const capped = Math.min(globalMaxLanes, 14);
  for (const r of rows) {
    r.maxLanes = capped;
  }
  return rows;
}

/**
 * Renders the inline SVG rail cell for one commit row (height H, lane spacing STEP).
 */
export function renderGraphRowSvg(row: GraphRow, rowHeight = 40, laneStep = 14): string {
  const padX = 10;
  const maxIdx = Math.max(0, Math.min(row.maxLanes, 14) - 1);
  const width = Math.max(28, padX * 2 + maxIdx * laneStep);
  const midY = rowHeight / 2;
  const xOf = (l: number) => padX + Math.min(l, maxIdx) * laneStep;

  const paths: string[] = [];
  for (const e of row.edges) {
    const x1 = xOf(e.fromLane);
    const x2 = xOf(e.toLane);
    if (e.segment === 'pass') {
      paths.push(`<line x1="${x1}" y1="0" x2="${x2}" y2="${rowHeight}" stroke="${e.color}" stroke-width="2" stroke-opacity="0.85" />`);
    } else if (e.segment === 'top') {
      if (x1 === x2) {
        paths.push(`<line x1="${x1}" y1="0" x2="${x2}" y2="${midY}" stroke="${e.color}" stroke-width="2" />`);
      } else {
        paths.push(`<path d="M ${x1} 0 C ${x1} ${midY * 0.65}, ${x2} ${midY * 0.35}, ${x2} ${midY}" fill="none" stroke="${e.color}" stroke-width="2" />`);
      }
    } else if (e.segment === 'bottom') {
      if (x1 === x2) {
        paths.push(`<line x1="${x1}" y1="${midY}" x2="${x2}" y2="${rowHeight}" stroke="${e.color}" stroke-width="2" />`);
      } else {
        const yCtrl1 = midY + (rowHeight - midY) * 0.45;
        const yCtrl2 = midY + (rowHeight - midY) * 0.65;
        paths.push(`<path d="M ${x1} ${midY} C ${x1} ${yCtrl1}, ${x2} ${yCtrl2}, ${x2} ${rowHeight}" fill="none" stroke="${e.color}" stroke-width="2" />`);
      }
    }
  }

  const cx = xOf(row.lane);
  const node = row.isMerge
    ? `<circle cx="${cx}" cy="${midY}" r="4.5" fill="var(--taro-surface)" stroke="${row.color}" stroke-width="2.2" />`
    : `<circle cx="${cx}" cy="${midY}" r="3.8" fill="${row.color}" stroke="var(--taro-surface)" stroke-width="1.5" />`;

  return `<svg class="gh-graph-svg" width="${width}" height="${rowHeight}" viewBox="0 0 ${width} ${rowHeight}" preserveAspectRatio="xMidYMid meet" aria-hidden="true">${paths.join('')}${node}</svg>`;
}

export function renderRefBadges(refs: GraphRefBadge[]): string {
  if (!refs.length) return '';
  return refs
    .map((r) => {
      const cls = r.kind === 'head' ? 'gh-ref gh-ref-head' : r.kind === 'tag' ? 'gh-ref gh-ref-tag' : 'gh-ref gh-ref-branch';
      return `<span class="${cls}">${escapeHtml(r.name)}</span>`;
    })
    .join('');
}
