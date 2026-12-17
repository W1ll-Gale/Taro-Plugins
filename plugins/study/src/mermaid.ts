// Zero-dependency, CSP-safe Mermaid SVG renderer for the Taro Study plugin.
// Renders flowchart/graph (LR, RL, TD, TB, BT), sequenceDiagram, stateDiagram(-v2),
// and classDiagram directly to clean theme-aware inline SVG with multi-line wrapping.

function esc(s: string): string {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function unquote(s: string): string {
  const t = s.trim();
  if ((t.startsWith('"') && t.endsWith('"')) || (t.startsWith("'") && t.endsWith("'"))) {
    return t.slice(1, -1).replace(/\\n/g, '\n').replace(/<br\s*\/?>/gi, '\n');
  }
  return t.replace(/\\n/g, '\n').replace(/<br\s*\/?>/gi, '\n');
}

function wrapLines(text: string, maxChars = 24): string[] {
  const rawLines = text.split('\n');
  const out: string[] = [];
  for (const raw of rawLines) {
    const words = raw.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) continue;
    let cur = '';
    for (const w of words) {
      if (!cur) {
        cur = w;
      } else if (cur.length + 1 + w.length <= maxChars) {
        cur += ' ' + w;
      } else {
        out.push(cur);
        cur = w;
      }
    }
    if (cur) out.push(cur);
  }
  return out.length > 0 ? out : [''];
}

let svgUid = 0;

// ---------------------------------------------------------------------------
// 1. Flowchart / Graph / StateDiagram renderer
// ---------------------------------------------------------------------------

type NodeShape = 'rect' | 'round' | 'stadium' | 'diamond' | 'circle' | 'subroutine' | 'cylinder' | 'start' | 'end';
type EdgeStyle = 'solid' | 'dotted' | 'thick';

interface GraphNode {
  id: string;
  label: string;
  shape: NodeShape;
  subgraph?: string;
}

interface GraphEdge {
  from: string;
  to: string;
  label?: string;
  style: EdgeStyle;
  arrowEnd: boolean;
  arrowStart: boolean;
}

interface SubgraphInfo {
  id: string;
  title: string;
  nodeIds: string[];
}

function parseNodeToken(token: string): { id: string; label?: string; shape?: NodeShape } | null {
  const t = token.trim();
  if (!t) return null;
  if (t === '[*]') return { id: '__star__', label: '', shape: 'start' };

  // Match id followed by shape delimiters
  const m = t.match(/^([A-Za-z0-9_.:-]+)\s*(.*)$/);
  if (!m) return null;
  const id = m[1];
  const rest = m[2].trim();
  if (!rest) return { id };

  if (rest.startsWith('([') && rest.endsWith('])')) {
    return { id, label: unquote(rest.slice(2, -2)), shape: 'stadium' };
  }
  if (rest.startsWith('((') && rest.endsWith('))')) {
    return { id, label: unquote(rest.slice(2, -2)), shape: 'circle' };
  }
  if (rest.startsWith('[[') && rest.endsWith(']]')) {
    return { id, label: unquote(rest.slice(2, -2)), shape: 'subroutine' };
  }
  if (rest.startsWith('[(') && rest.endsWith(')]')) {
    return { id, label: unquote(rest.slice(2, -2)), shape: 'cylinder' };
  }
  if (rest.startsWith('[') && rest.endsWith(']')) {
    return { id, label: unquote(rest.slice(1, -1)), shape: 'rect' };
  }
  if (rest.startsWith('(') && rest.endsWith(')')) {
    return { id, label: unquote(rest.slice(1, -1)), shape: 'round' };
  }
  if (rest.startsWith('{') && rest.endsWith('}')) {
    return { id, label: unquote(rest.slice(1, -1)), shape: 'diamond' };
  }
  return { id };
}

interface SplitEdgePart {
  style: EdgeStyle;
  arrowEnd: boolean;
  arrowStart: boolean;
  label?: string;
}

/**
 * Splits a flowchart statement like `A["Foo"] -->|yes| B["Bar"] --> C`
 * into alternating node-group strings and edge descriptors, respecting quotes/brackets.
 */
function tokenizeFlowStatement(line: string): { nodes: string[]; edges: SplitEdgePart[] } {
  const nodes: string[] = [];
  const edges: SplitEdgePart[] = [];
  let i = 0;
  let buf = '';
  let quote: string | null = null;
  let depth = 0;

  const tryMatchEdgeAt = (pos: number): { len: number; edge: SplitEdgePart } | null => {
    const sub = line.slice(pos);
    // Patterns with inline text: -- text -->, -. text .->, == text ==>
    const inlinePatterns: Array<{ re: RegExp; style: EdgeStyle; arrowEnd: boolean; arrowStart: boolean }> = [
      { re: /^<--\s+([^->]+?)\s+-->/, style: 'solid', arrowEnd: true, arrowStart: true },
      { re: /^--\s+([^->]+?)\s+-->/, style: 'solid', arrowEnd: true, arrowStart: false },
      { re: /^--\s+([^->]+?)\s+---/, style: 'solid', arrowEnd: false, arrowStart: false },
      { re: /^-\.\s+([^->]+?)\s+\.->/, style: 'dotted', arrowEnd: true, arrowStart: false },
      { re: /^==\s+([^=>]+?)\s+==>/, style: 'thick', arrowEnd: true, arrowStart: false },
    ];
    for (const p of inlinePatterns) {
      const m = sub.match(p.re);
      if (m) {
        return {
          len: m[0].length,
          edge: { style: p.style, arrowEnd: p.arrowEnd, arrowStart: p.arrowStart, label: unquote(m[1]) },
        };
      }
    }

    // Standard arrows optionally followed by |label|
    const arrowRe = /^(<-->|<-\.->|<==>|-->|---|-\.->|-\.-|==>|===|->)(?:\s*\|([^|]*)\|)?/;
    const m = sub.match(arrowRe);
    if (!m) return null;
    const raw = m[1];
    const label = m[2] !== undefined ? unquote(m[2]) : undefined;
    const style: EdgeStyle = raw.includes('.') ? 'dotted' : raw.includes('=') ? 'thick' : 'solid';
    const arrowEnd = raw.endsWith('>');
    const arrowStart = raw.startsWith('<');
    return { len: m[0].length, edge: { style, arrowEnd, arrowStart, label } };
  };

  while (i < line.length) {
    const ch = line[i];
    if (quote) {
      buf += ch;
      if (ch === quote && line[i - 1] !== '\\') quote = null;
      i += 1;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      buf += ch;
      i += 1;
      continue;
    }
    if (ch === '[' || ch === '(' || ch === '{') {
      depth += 1;
      buf += ch;
      i += 1;
      continue;
    }
    if ((ch === ']' || ch === ')' || ch === '}') && depth > 0) {
      depth -= 1;
      buf += ch;
      i += 1;
      continue;
    }
    if (depth === 0) {
      const match = tryMatchEdgeAt(i);
      if (match) {
        nodes.push(buf.trim());
        edges.push(match.edge);
        buf = '';
        i += match.len;
        continue;
      }
    }
    buf += ch;
    i += 1;
  }
  if (buf.trim()) nodes.push(buf.trim());
  return { nodes, edges };
}

function layoutAndRenderGraph(
  direction: 'LR' | 'RL' | 'TD' | 'BT',
  nodesMap: Map<string, GraphNode>,
  edges: GraphEdge[],
  subgraphs: SubgraphInfo[]
): string {
  const nodes = Array.from(nodesMap.values());
  if (nodes.length === 0) return '';

  const horizontal = direction === 'LR' || direction === 'RL';
  const reversed = direction === 'RL' || direction === 'BT';

  // Compute box dimensions for each node
  const dims = new Map<string, { w: number; h: number; lines: string[] }>();
  for (const n of nodes) {
    if (n.shape === 'start' || n.shape === 'end') {
      dims.set(n.id, { w: 26, h: 26, lines: [] });
      continue;
    }
    const lines = wrapLines(n.label, horizontal ? 22 : 28);
    const maxLen = Math.max(...lines.map((l) => l.length), 3);
    const charW = 7.4;
    const lineH = 17;
    let w = Math.max(84, Math.min(240, Math.round(maxLen * charW + 28)));
    let h = Math.max(40, lines.length * lineH + 20);
    if (n.shape === 'diamond') {
      w = Math.round(w * 1.25);
      h = Math.round(h * 1.45);
    } else if (n.shape === 'circle') {
      const d = Math.max(w, h, 56);
      w = d;
      h = d;
    }
    dims.set(n.id, { w, h, lines });
  }

  // Assign topological ranks (longest-path BFS with cycle guard)
  const rank = new Map<string, number>();
  const inDeg = new Map<string, number>();
  const adj = new Map<string, string[]>();
  for (const n of nodes) {
    rank.set(n.id, 0);
    inDeg.set(n.id, 0);
    adj.set(n.id, []);
  }
  for (const e of edges) {
    if (e.from === e.to) continue;
    adj.get(e.from)?.push(e.to);
    inDeg.set(e.to, (inDeg.get(e.to) || 0) + 1);
  }

  const queue: string[] = [];
  for (const n of nodes) {
    if ((inDeg.get(n.id) || 0) === 0) queue.push(n.id);
  }
  if (queue.length === 0 && nodes.length > 0) queue.push(nodes[0].id);

  const visitedCount = new Map<string, number>();
  const maxSteps = nodes.length * Math.max(2, edges.length + 1);
  let steps = 0;
  while (queue.length > 0 && steps < maxSteps) {
    steps += 1;
    const u = queue.shift()!;
    const uRank = rank.get(u) || 0;
    for (const v of adj.get(u) || []) {
      const vc = (visitedCount.get(v) || 0) + 1;
      if (vc > nodes.length) continue;
      visitedCount.set(v, vc);
      if (uRank + 1 > (rank.get(v) || 0)) {
        rank.set(v, uRank + 1);
        queue.push(v);
      }
    }
  }

  // Group nodes by rank
  const maxRank = Math.max(...Array.from(rank.values()), 0);
  const layers: GraphNode[][] = Array.from({ length: maxRank + 1 }, () => []);
  for (const n of nodes) {
    const r = reversed ? maxRank - (rank.get(n.id) || 0) : (rank.get(n.id) || 0);
    layers[r].push(n);
  }

  // Compute coordinates
  const pad = 28;
  const primaryGap = horizontal ? 56 : 48;
  const secondaryGap = horizontal ? 24 : 28;
  const pos = new Map<string, { x: number; y: number; w: number; h: number }>();

  const layerPrimarySize: number[] = [];
  const layerSecondaryTotal: number[] = [];

  for (let r = 0; r < layers.length; r++) {
    const layer = layers[r];
    let maxPrim = 0;
    let totalSec = 0;
    layer.forEach((n, idx) => {
      const d = dims.get(n.id)!;
      maxPrim = Math.max(maxPrim, horizontal ? d.w : d.h);
      totalSec += (horizontal ? d.h : d.w) + (idx > 0 ? secondaryGap : 0);
    });
    layerPrimarySize.push(maxPrim);
    layerSecondaryTotal.push(totalSec);
  }

  const maxSecondary = Math.max(...layerSecondaryTotal, 80);
  let cursorPrim = pad;

  for (let r = 0; r < layers.length; r++) {
    const layer = layers[r];
    const primSize = layerPrimarySize[r];
    const secTotal = layerSecondaryTotal[r];
    let cursorSec = pad + (maxSecondary - secTotal) / 2;

    for (const n of layer) {
      const d = dims.get(n.id)!;
      if (horizontal) {
        const x = cursorPrim + (primSize - d.w) / 2;
        const y = cursorSec;
        pos.set(n.id, { x, y, w: d.w, h: d.h });
        cursorSec += d.h + secondaryGap;
      } else {
        const x = cursorSec;
        const y = cursorPrim + (primSize - d.h) / 2;
        pos.set(n.id, { x, y, w: d.w, h: d.h });
        cursorSec += d.w + secondaryGap;
      }
    }
    cursorPrim += primSize + primaryGap;
  }

  const totalW = Math.ceil(horizontal ? cursorPrim - primaryGap + pad : maxSecondary + pad * 2);
  const totalH = Math.ceil(horizontal ? maxSecondary + pad * 2 : cursorPrim - primaryGap + pad);
  const uid = ++svgUid;

  const parts: string[] = [];
  parts.push(
    `<svg class="study-mermaid-svg" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalW} ${totalH}" width="${totalW}" height="${totalH}" role="img" aria-label="Mermaid diagram">`
  );
  parts.push(
    `<defs>` +
      `<marker id="sm-arrow-${uid}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">` +
      `<path d="M 0 1 L 10 5 L 0 9 z" class="sm-arrow-head" />` +
      `</marker>` +
      `</defs>`
  );

  // Subgraphs background boxes
  for (const sg of subgraphs) {
    const boxes = sg.nodeIds.map((id) => pos.get(id)).filter((b): b is NonNullable<typeof b> => Boolean(b));
    if (boxes.length === 0) continue;
    const minX = Math.min(...boxes.map((b) => b.x)) - 14;
    const minY = Math.min(...boxes.map((b) => b.y)) - 26;
    const maxX = Math.max(...boxes.map((b) => b.x + b.w)) + 14;
    const maxY = Math.max(...boxes.map((b) => b.y + b.h)) + 14;
    parts.push(
      `<g class="sm-subgraph">` +
        `<rect x="${minX}" y="${minY}" width="${maxX - minX}" height="${maxY - minY}" rx="10" class="sm-subgraph-box" />` +
        `<text x="${minX + 10}" y="${minY + 16}" class="sm-subgraph-title">${esc(sg.title)}</text>` +
        `</g>`
    );
  }

  // Edges
  for (const e of edges) {
    const a = pos.get(e.from);
    const b = pos.get(e.to);
    if (!a || !b) continue;

    let x1: number, y1: number, x2: number, y2: number, pathD: string, mx: number, my: number;
    if (e.from === e.to) {
      x1 = a.x + a.w;
      y1 = a.y + a.h * 0.35;
      x2 = a.x + a.w;
      y2 = a.y + a.h * 0.7;
      pathD = `M ${x1} ${y1} C ${x1 + 36} ${y1 - 18}, ${x2 + 36} ${y2 + 18}, ${x2} ${y2}`;
      mx = x1 + 30;
      my = (y1 + y2) / 2;
    } else if (horizontal) {
      const forward = b.x >= a.x;
      x1 = forward ? a.x + a.w : a.x;
      y1 = a.y + a.h / 2;
      x2 = forward ? b.x : b.x + b.w;
      y2 = b.y + b.h / 2;
      const dx = Math.max(24, Math.abs(x2 - x1) * 0.45);
      const cx1 = forward ? x1 + dx : x1 - dx;
      const cx2 = forward ? x2 - dx : x2 + dx;
      pathD = `M ${x1} ${y1} C ${cx1} ${y1}, ${cx2} ${y2}, ${x2} ${y2}`;
      mx = (x1 + x2) / 2;
      my = (y1 + y2) / 2;
    } else {
      const forward = b.y >= a.y;
      x1 = a.x + a.w / 2;
      y1 = forward ? a.y + a.h : a.y;
      x2 = b.x + b.w / 2;
      y2 = forward ? b.y : b.y + b.h;
      const dy = Math.max(20, Math.abs(y2 - y1) * 0.45);
      const cy1 = forward ? y1 + dy : y1 - dy;
      const cy2 = forward ? y2 - dy : y2 + dy;
      pathD = `M ${x1} ${y1} C ${x1} ${cy1}, ${x2} ${cy2}, ${x2} ${y2}`;
      mx = (x1 + x2) / 2;
      my = (y1 + y2) / 2;
    }

    const edgeCls = `sm-edge${e.style === 'dotted' ? ' is-dotted' : e.style === 'thick' ? ' is-thick' : ''}`;
    const markerEnd = e.arrowEnd ? ` marker-end="url(#sm-arrow-${uid})"` : '';
    const markerStart = e.arrowStart ? ` marker-start="url(#sm-arrow-${uid})"` : '';
    parts.push(`<path d="${pathD}" class="${edgeCls}" fill="none"${markerStart}${markerEnd} />`);

    if (e.label) {
      const lw = Math.max(28, e.label.length * 6.8 + 12);
      parts.push(
        `<g class="sm-edge-label">` +
          `<rect x="${(mx - lw / 2).toFixed(1)}" y="${(my - 10).toFixed(1)}" width="${lw.toFixed(1)}" height="20" rx="5" class="sm-edge-label-bg" />` +
          `<text x="${mx.toFixed(1)}" y="${(my + 4).toFixed(1)}" text-anchor="middle" class="sm-edge-label-text">${esc(e.label)}</text>` +
          `</g>`
      );
    }
  }

  // Nodes
  for (const n of nodes) {
    const box = pos.get(n.id)!;
    const d = dims.get(n.id)!;
    const cx = box.x + box.w / 2;
    const cy = box.y + box.h / 2;

    if (n.shape === 'start') {
      parts.push(`<circle cx="${cx}" cy="${cy}" r="9" class="sm-state-dot" />`);
      continue;
    }
    if (n.shape === 'end') {
      parts.push(
        `<circle cx="${cx}" cy="${cy}" r="11" class="sm-node-box" />` +
          `<circle cx="${cx}" cy="${cy}" r="6" class="sm-state-dot" />`
      );
      continue;
    }

    let shapeSvg = '';
    if (n.shape === 'diamond') {
      const pts = `${cx},${box.y} ${box.x + box.w},${cy} ${cx},${box.y + box.h} ${box.x},${cy}`;
      shapeSvg = `<polygon points="${pts}" class="sm-node-box is-diamond" />`;
    } else if (n.shape === 'circle') {
      shapeSvg = `<circle cx="${cx}" cy="${cy}" r="${box.w / 2}" class="sm-node-box" />`;
    } else if (n.shape === 'stadium') {
      shapeSvg = `<rect x="${box.x}" y="${box.y}" width="${box.w}" height="${box.h}" rx="${box.h / 2}" class="sm-node-box" />`;
    } else if (n.shape === 'subroutine') {
      shapeSvg =
        `<rect x="${box.x}" y="${box.y}" width="${box.w}" height="${box.h}" rx="6" class="sm-node-box" />` +
        `<line x1="${box.x + 8}" y1="${box.y}" x2="${box.x + 8}" y2="${box.y + box.h}" class="sm-node-inner-line" />` +
        `<line x1="${box.x + box.w - 8}" y1="${box.y}" x2="${box.x + box.w - 8}" y2="${box.y + box.h}" class="sm-node-inner-line" />`;
    } else if (n.shape === 'cylinder') {
      shapeSvg =
        `<rect x="${box.x}" y="${box.y + 5}" width="${box.w}" height="${box.h - 10}" rx="8" class="sm-node-box" />` +
        `<ellipse cx="${cx}" cy="${box.y + 7}" rx="${box.w / 2}" ry="6" class="sm-node-box" />`;
    } else {
      const rx = n.shape === 'round' ? 12 : 8;
      shapeSvg = `<rect x="${box.x}" y="${box.y}" width="${box.w}" height="${box.h}" rx="${rx}" class="sm-node-box" />`;
    }

    const lineH = 17;
    const startY = cy - ((d.lines.length - 1) * lineH) / 2 + 4.5;
    const tspans = d.lines
      .map((ln, idx) => `<tspan x="${cx.toFixed(1)}" y="${(startY + idx * lineH).toFixed(1)}">${esc(ln)}</tspan>`)
      .join('');

    parts.push(`<g class="sm-node">${shapeSvg}<text text-anchor="middle" class="sm-node-text">${tspans}</text></g>`);
  }

  parts.push(`</svg>`);
  return parts.join('');
}

function renderFlowchart(lines: string[], headerDir: string): string {
  const dirUpper = headerDir.toUpperCase();
  const direction: 'LR' | 'RL' | 'TD' | 'BT' =
    dirUpper === 'LR' ? 'LR' : dirUpper === 'RL' ? 'RL' : dirUpper === 'BT' ? 'BT' : 'TD';

  const nodesMap = new Map<string, GraphNode>();
  const edges: GraphEdge[] = [];
  const subgraphs: SubgraphInfo[] = [];
  const sgStack: SubgraphInfo[] = [];

  const ensureNode = (raw: string): string[] => {
    // Handle `A & B` fan-out
    const chunks = raw.split(/\s*&\s*/).map((s) => s.trim()).filter(Boolean);
    const ids: string[] = [];
    for (const chunk of chunks) {
      const parsed = parseNodeToken(chunk);
      if (!parsed) continue;
      const existing = nodesMap.get(parsed.id);
      if (!existing) {
        nodesMap.set(parsed.id, {
          id: parsed.id,
          label: parsed.label ?? parsed.id,
          shape: parsed.shape ?? 'rect',
          subgraph: sgStack[sgStack.length - 1]?.id,
        });
      } else {
        if (parsed.label !== undefined) existing.label = parsed.label;
        if (parsed.shape !== undefined) existing.shape = parsed.shape;
      }
      const curSg = sgStack[sgStack.length - 1];
      if (curSg && !curSg.nodeIds.includes(parsed.id)) {
        curSg.nodeIds.push(parsed.id);
      }
      ids.push(parsed.id);
    }
    return ids;
  };

  for (const rawLine of lines) {
    const line = rawLine.replace(/%%.*$/, '').trim().replace(/;$/, '').trim();
    if (!line) continue;
    if (/^(?:classDef|class|style|linkStyle|click|direction)\b/i.test(line)) continue;
    const sgMatch = line.match(/^subgraph\s+(.+)$/i);
    if (sgMatch) {
      const rawTitle = sgMatch[1].trim();
      const bracketTitle = rawTitle.match(/^([A-Za-z0-9_-]+)\s*\[(.+)\]$/);
      const sg: SubgraphInfo = {
        id: bracketTitle ? bracketTitle[1] : `sg_${subgraphs.length}`,
        title: unquote(bracketTitle ? bracketTitle[2] : rawTitle),
        nodeIds: [],
      };
      subgraphs.push(sg);
      sgStack.push(sg);
      continue;
    }
    if (/^end$/i.test(line)) {
      sgStack.pop();
      continue;
    }

    const { nodes: segs, edges: segEdges } = tokenizeFlowStatement(line);
    if (segs.length === 0) continue;
    if (segEdges.length === 0) {
      ensureNode(segs[0]);
      continue;
    }
    for (let i = 0; i < segEdges.length && i + 1 < segs.length; i++) {
      const leftIds = ensureNode(segs[i]);
      const rightIds = ensureNode(segs[i + 1]);
      const e = segEdges[i];
      for (const f of leftIds) {
        for (const t of rightIds) {
          edges.push({
            from: f,
            to: t,
            label: e.label,
            style: e.style,
            arrowEnd: e.arrowEnd,
            arrowStart: e.arrowStart,
          });
        }
      }
    }
  }

  return layoutAndRenderGraph(direction, nodesMap, edges, subgraphs);
}

// ---------------------------------------------------------------------------
// 2. State Diagram renderer
// ---------------------------------------------------------------------------

function renderStateDiagram(lines: string[]): string {
  const nodesMap = new Map<string, GraphNode>();
  const edges: GraphEdge[] = [];
  let starCount = 0;

  const ensureState = (rawId: string, isEnd = false): string => {
    const id = rawId.trim();
    if (id === '[*]') {
      const uid = isEnd ? `__end_${++starCount}` : '__start';
      if (!nodesMap.has(uid)) {
        nodesMap.set(uid, { id: uid, label: '', shape: isEnd ? 'end' : 'start' });
      }
      return uid;
    }
    if (!nodesMap.has(id)) {
      nodesMap.set(id, { id, label: id, shape: 'round' });
    }
    return id;
  };

  for (const rawLine of lines) {
    const line = rawLine.replace(/%%.*$/, '').trim();
    if (!line || /^direction\b/i.test(line) || /^note\b/i.test(line)) continue;
    const aliasMatch = line.match(/^state\s+"([^"]+)"\s+as\s+([A-Za-z0-9_-]+)/i);
    if (aliasMatch) {
      nodesMap.set(aliasMatch[2], { id: aliasMatch[2], label: aliasMatch[1], shape: 'round' });
      continue;
    }
    const transMatch = line.match(/^(\[\*\]|[A-Za-z0-9_-]+)\s*-->\s*(\[\*\]|[A-Za-z0-9_-]+)(?:\s*:\s*(.+))?$/);
    if (transMatch) {
      const from = ensureState(transMatch[1], false);
      const to = ensureState(transMatch[2], true);
      edges.push({
        from,
        to,
        label: transMatch[3]?.trim(),
        style: 'solid',
        arrowEnd: true,
        arrowStart: false,
      });
    }
  }

  return layoutAndRenderGraph('TD', nodesMap, edges, []);
}

// ---------------------------------------------------------------------------
// 3. Sequence Diagram renderer
// ---------------------------------------------------------------------------

function renderSequenceDiagram(lines: string[]): string {
  const participants: Array<{ id: string; label: string }> = [];
  const pIndex = new Map<string, number>();

  const ensureParticipant = (id: string, label?: string): number => {
    const clean = id.trim();
    const existing = pIndex.get(clean);
    if (existing !== undefined) {
      if (label) participants[existing].label = label;
      return existing;
    }
    const idx = participants.length;
    participants.push({ id: clean, label: label || clean });
    pIndex.set(clean, idx);
    return idx;
  };

  interface SeqStep {
    kind: 'msg' | 'note';
    from: number;
    to: number;
    text: string;
    dashed?: boolean;
  }
  const steps: SeqStep[] = [];

  for (const rawLine of lines) {
    const line = rawLine.replace(/%%.*$/, '').trim();
    if (!line || /^(?:autonumber|activate|deactivate|loop|alt|else|opt|end)\b/i.test(line)) continue;

    const pMatch = line.match(/^(?:participant|actor)\s+([A-Za-z0-9_-]+)(?:\s+as\s+(.+))?$/i);
    if (pMatch) {
      ensureParticipant(pMatch[1], pMatch[2] ? unquote(pMatch[2]) : undefined);
      continue;
    }

    const noteMatch = line.match(/^Note\s+(?:right of|left of|over)\s+([A-Za-z0-9_-]+)(?:,\s*([A-Za-z0-9_-]+))?\s*:\s*(.+)$/i);
    if (noteMatch) {
      const a = ensureParticipant(noteMatch[1]);
      const b = noteMatch[2] ? ensureParticipant(noteMatch[2]) : a;
      steps.push({ kind: 'note', from: a, to: b, text: noteMatch[3].trim() });
      continue;
    }

    const msgMatch = line.match(/^([A-Za-z0-9_-]+)\s*(-->>|->>|-->|->|--x|-x)\s*([A-Za-z0-9_-]+)\s*:\s*(.*)$/);
    if (msgMatch) {
      const from = ensureParticipant(msgMatch[1]);
      const to = ensureParticipant(msgMatch[3]);
      steps.push({
        kind: 'msg',
        from,
        to,
        text: msgMatch[4].trim(),
        dashed: msgMatch[2].startsWith('--'),
      });
    }
  }

  if (participants.length === 0) return '';

  const colW = 156;
  const padX = 24;
  const headerH = 38;
  const stepH = 46;
  const topY = 20;
  const uid = ++svgUid;
  const totalW = padX * 2 + participants.length * colW;
  const totalH = topY + headerH + 24 + Math.max(1, steps.length) * stepH + 30;
  const cxOf = (i: number) => padX + i * colW + colW / 2;

  const out: string[] = [];
  out.push(
    `<svg class="study-mermaid-svg" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalW} ${totalH}" width="${totalW}" height="${totalH}" role="img" aria-label="Sequence diagram">`
  );
  out.push(
    `<defs><marker id="sm-seq-${uid}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M 0 1 L 10 5 L 0 9 z" class="sm-arrow-head" /></marker></defs>`
  );

  // Lifelines + participant headers
  participants.forEach((p, idx) => {
    const cx = cxOf(idx);
    const boxW = Math.min(colW - 18, Math.max(82, p.label.length * 7.6 + 24));
    out.push(`<line x1="${cx}" y1="${topY + headerH}" x2="${cx}" y2="${totalH - 18}" class="sm-lifeline" />`);
    out.push(
      `<rect x="${cx - boxW / 2}" y="${topY}" width="${boxW}" height="${headerH}" rx="8" class="sm-node-box" />` +
        `<text x="${cx}" y="${topY + headerH / 2 + 4.5}" text-anchor="middle" class="sm-node-text">${esc(p.label)}</text>`
    );
  });

  // Messages & notes
  steps.forEach((s, idx) => {
    const y = topY + headerH + 34 + idx * stepH;
    const x1 = cxOf(s.from);
    const x2 = cxOf(s.to);
    if (s.kind === 'note') {
      const mx = (x1 + x2) / 2;
      const nw = Math.max(96, s.text.length * 6.8 + 20);
      out.push(
        `<rect x="${mx - nw / 2}" y="${y - 14}" width="${nw}" height="28" rx="6" class="sm-edge-label-bg" />` +
          `<text x="${mx}" y="${y + 4}" text-anchor="middle" class="sm-edge-label-text">${esc(s.text)}</text>`
      );
      return;
    }
    const cls = `sm-edge${s.dashed ? ' is-dotted' : ''}`;
    if (s.from === s.to) {
      out.push(
        `<path d="M ${x1} ${y - 6} H ${x1 + 42} V ${y + 12} H ${x1 + 2}" fill="none" class="${cls}" marker-end="url(#sm-seq-${uid})" />` +
          `<text x="${x1 + 48}" y="${y + 5}" class="sm-edge-label-text">${esc(s.text)}</text>`
      );
    } else {
      const mx = (x1 + x2) / 2;
      out.push(
        `<line x1="${x1}" y1="${y}" x2="${x2}" y2="${y}" class="${cls}" marker-end="url(#sm-seq-${uid})" />` +
          `<text x="${mx}" y="${y - 7}" text-anchor="middle" class="sm-edge-label-text">${esc(s.text)}</text>`
      );
    }
  });

  out.push(`</svg>`);
  return out.join('');
}

// ---------------------------------------------------------------------------
// 4. Class Diagram renderer
// ---------------------------------------------------------------------------

function renderClassDiagram(lines: string[]): string {
  const nodesMap = new Map<string, GraphNode>();
  const members = new Map<string, string[]>();
  const edges: GraphEdge[] = [];
  let activeClass: string | null = null;

  const ensureClass = (name: string) => {
    if (!nodesMap.has(name)) {
      nodesMap.set(name, { id: name, label: name, shape: 'rect' });
      members.set(name, []);
    }
  };

  for (const rawLine of lines) {
    const line = rawLine.replace(/%%.*$/, '').trim();
    if (!line) continue;
    if (activeClass) {
      if (line === '}') {
        activeClass = null;
        continue;
      }
      members.get(activeClass)?.push(line);
      continue;
    }
    const classOpen = line.match(/^class\s+([A-Za-z0-9_]+)\s*\{$/);
    if (classOpen) {
      ensureClass(classOpen[1]);
      activeClass = classOpen[1];
      continue;
    }
    const classSingle = line.match(/^class\s+([A-Za-z0-9_]+)$/);
    if (classSingle) {
      ensureClass(classSingle[1]);
      continue;
    }
    const relMatch = line.match(
      /^([A-Za-z0-9_]+)\s*(<\|--|\*--|o--|-->|\.\.>|--\||--)\s*([A-Za-z0-9_]+)(?:\s*:\s*(.+))?$/
    );
    if (relMatch) {
      ensureClass(relMatch[1]);
      ensureClass(relMatch[3]);
      const op = relMatch[2];
      edges.push({
        from: relMatch[1],
        to: relMatch[3],
        label: relMatch[4]?.trim(),
        style: op.includes('..') ? 'dotted' : 'solid',
        arrowEnd: op.endsWith('>'),
        arrowStart: op.startsWith('<'),
      });
    }
  }

  for (const [name, list] of members.entries()) {
    const node = nodesMap.get(name);
    if (node && list.length > 0) {
      node.label = [name, '---', ...list.slice(0, 6)].join('\n');
    }
  }

  return layoutAndRenderGraph('TD', nodesMap, edges, []);
}

// ---------------------------------------------------------------------------
// Public entry point
// ---------------------------------------------------------------------------

/**
 * Renders supported Mermaid diagrams (`flowchart`, `graph`, `sequenceDiagram`,
 * `stateDiagram`, `stateDiagram-v2`, `classDiagram`) to clean inline SVG.
 * Returns `null` if the diagram type is unsupported or empty.
 */
export function renderMermaidSvg(source: string): string | null {
  const rawLines = String(source || '')
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('%%'));
  if (rawLines.length === 0) return null;

  const header = rawLines[0];
  const body = rawLines.slice(1);

  const flowMatch = header.match(/^(?:flowchart|graph)(?:\s+(LR|RL|TD|TB|BT))?\b/i);
  if (flowMatch) {
    const svg = renderFlowchart(body, flowMatch[1] || 'TD');
    return svg || null;
  }
  if (/^sequenceDiagram\b/i.test(header)) {
    const svg = renderSequenceDiagram(body);
    return svg || null;
  }
  if (/^stateDiagram(?:-v2)?\b/i.test(header)) {
    const svg = renderStateDiagram(body);
    return svg || null;
  }
  if (/^classDiagram\b/i.test(header)) {
    const svg = renderClassDiagram(body);
    return svg || null;
  }
  return null;
}
