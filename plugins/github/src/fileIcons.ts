import { escapeHtml } from './utils';

export interface FileIconDescriptor {
  kind: string;
  label: string;
  colour: string;
  /** Either a miniature monospace badge (1-2 chars) or a named vector glyph. */
  badge?: string;
  glyph?:
    | 'file'
    | 'code'
    | 'braces'
    | 'hash'
    | 'markdown'
    | 'terminal'
    | 'database'
    | 'image'
    | 'vector'
    | 'media'
    | 'font'
    | 'archive'
    | 'lock'
    | 'key'
    | 'git'
    | 'docker'
    | 'gear'
    | 'book'
    | 'scale'
    | 'table'
    | 'list'
    | 'text'
    | 'gem'
    | 'hex'
    | 'react'
    | 'vue'
    | 'pdf';
}

const SPECIAL_FILENAMES: Record<string, FileIconDescriptor> = {
  'package.json': { kind: 'package', label: 'Package manifest', colour: '#22c55e', glyph: 'braces' },
  'package-lock.json': { kind: 'lockfile', label: 'Lockfile', colour: '#94a3b8', glyph: 'lock' },
  'pnpm-lock.yaml': { kind: 'lockfile', label: 'Lockfile', colour: '#94a3b8', glyph: 'lock' },
  'yarn.lock': { kind: 'lockfile', label: 'Lockfile', colour: '#94a3b8', glyph: 'lock' },
  'bun.lock': { kind: 'lockfile', label: 'Lockfile', colour: '#94a3b8', glyph: 'lock' },
  'bun.lockb': { kind: 'lockfile', label: 'Lockfile', colour: '#94a3b8', glyph: 'lock' },
  'cargo.lock': { kind: 'lockfile', label: 'Lockfile', colour: '#94a3b8', glyph: 'lock' },
  'poetry.lock': { kind: 'lockfile', label: 'Lockfile', colour: '#94a3b8', glyph: 'lock' },
  'composer.lock': { kind: 'lockfile', label: 'Lockfile', colour: '#94a3b8', glyph: 'lock' },
  'gemfile.lock': { kind: 'lockfile', label: 'Lockfile', colour: '#94a3b8', glyph: 'lock' },
  'flake.lock': { kind: 'lockfile', label: 'Lockfile', colour: '#94a3b8', glyph: 'lock' },
  'go.sum': { kind: 'lockfile', label: 'Go checksums', colour: '#94a3b8', glyph: 'lock' },
  'go.mod': { kind: 'go', label: 'Go module', colour: '#06b6d4', badge: 'GO' },
  'cargo.toml': { kind: 'rust', label: 'Cargo manifest', colour: '#ea580c', badge: 'RS' },
  'pyproject.toml': { kind: 'python', label: 'Python project', colour: '#3b82f6', badge: 'PY' },
  'requirements.txt': { kind: 'python', label: 'Python requirements', colour: '#3b82f6', badge: 'PY' },
  dockerfile: { kind: 'docker', label: 'Dockerfile', colour: '#0ea5e9', glyph: 'docker' },
  'docker-compose.yml': { kind: 'docker', label: 'Docker Compose', colour: '#0ea5e9', glyph: 'docker' },
  'docker-compose.yaml': { kind: 'docker', label: 'Docker Compose', colour: '#0ea5e9', glyph: 'docker' },
  'compose.yml': { kind: 'docker', label: 'Docker Compose', colour: '#0ea5e9', glyph: 'docker' },
  'compose.yaml': { kind: 'docker', label: 'Docker Compose', colour: '#0ea5e9', glyph: 'docker' },
  '.dockerignore': { kind: 'docker', label: 'Docker ignore', colour: '#0ea5e9', glyph: 'docker' },
  '.gitignore': { kind: 'git', label: 'Git ignore', colour: '#f05032', glyph: 'git' },
  '.gitattributes': { kind: 'git', label: 'Git attributes', colour: '#f05032', glyph: 'git' },
  '.gitmodules': { kind: 'git', label: 'Git submodules', colour: '#f05032', glyph: 'git' },
  '.gitkeep': { kind: 'git', label: 'Git keep', colour: '#f05032', glyph: 'git' },
  '.editorconfig': { kind: 'config', label: 'EditorConfig', colour: '#94a3b8', glyph: 'gear' },
  '.npmrc': { kind: 'config', label: 'npm config', colour: '#94a3b8', glyph: 'gear' },
  '.nvmrc': { kind: 'config', label: 'Node version', colour: '#22c55e', glyph: 'gear' },
  '.node-version': { kind: 'config', label: 'Node version', colour: '#22c55e', glyph: 'gear' },
  makefile: { kind: 'build', label: 'Makefile', colour: '#f59e0b', glyph: 'gear' },
  'cmakelists.txt': { kind: 'build', label: 'CMake', colour: '#f59e0b', glyph: 'gear' },
  justfile: { kind: 'build', label: 'Justfile', colour: '#f59e0b', glyph: 'gear' },
  rakefile: { kind: 'ruby', label: 'Rakefile', colour: '#e11d48', glyph: 'gem' },
  gemfile: { kind: 'ruby', label: 'Gemfile', colour: '#e11d48', glyph: 'gem' },
  'wrangler.toml': { kind: 'config', label: 'Wrangler config', colour: '#f97316', glyph: 'gear' },
  'wrangler.jsonc': { kind: 'config', label: 'Wrangler config', colour: '#f97316', glyph: 'gear' },
  'vercel.json': { kind: 'config', label: 'Vercel config', colour: '#94a3b8', glyph: 'gear' },
  'netlify.toml': { kind: 'config', label: 'Netlify config', colour: '#14b8a6', glyph: 'gear' },
  _headers: { kind: 'config', label: 'HTTP headers', colour: '#94a3b8', glyph: 'gear' },
  _redirects: { kind: 'config', label: 'HTTP redirects', colour: '#94a3b8', glyph: 'gear' },
};

const EXTENSION_ICONS: Record<string, FileIconDescriptor> = {
  // TypeScript & JavaScript
  ts: { kind: 'typescript', label: 'TypeScript', colour: '#3b82f6', badge: 'TS' },
  mts: { kind: 'typescript', label: 'TypeScript', colour: '#3b82f6', badge: 'TS' },
  cts: { kind: 'typescript', label: 'TypeScript', colour: '#3b82f6', badge: 'TS' },
  tsx: { kind: 'tsx', label: 'TypeScript JSX', colour: '#38bdf8', glyph: 'react' },
  js: { kind: 'javascript', label: 'JavaScript', colour: '#eab308', badge: 'JS' },
  mjs: { kind: 'javascript', label: 'JavaScript', colour: '#eab308', badge: 'JS' },
  cjs: { kind: 'javascript', label: 'JavaScript', colour: '#eab308', badge: 'JS' },
  jsx: { kind: 'jsx', label: 'JavaScript JSX', colour: '#38bdf8', glyph: 'react' },

  // Web
  html: { kind: 'html', label: 'HTML', colour: '#f97316', glyph: 'code' },
  htm: { kind: 'html', label: 'HTML', colour: '#f97316', glyph: 'code' },
  css: { kind: 'css', label: 'CSS', colour: '#a855f7', glyph: 'hash' },
  scss: { kind: 'scss', label: 'SCSS', colour: '#ec4899', glyph: 'hash' },
  sass: { kind: 'sass', label: 'Sass', colour: '#ec4899', glyph: 'hash' },
  less: { kind: 'less', label: 'Less', colour: '#818cf8', glyph: 'hash' },
  vue: { kind: 'vue', label: 'Vue', colour: '#10b981', glyph: 'vue' },
  svelte: { kind: 'svelte', label: 'Svelte', colour: '#f97316', badge: 'SV' },
  astro: { kind: 'astro', label: 'Astro', colour: '#f97316', badge: 'AS' },

  // Backend & systems languages
  py: { kind: 'python', label: 'Python', colour: '#3b82f6', badge: 'PY' },
  pyi: { kind: 'python', label: 'Python stub', colour: '#3b82f6', badge: 'PY' },
  pyw: { kind: 'python', label: 'Python', colour: '#3b82f6', badge: 'PY' },
  ipynb: { kind: 'notebook', label: 'Jupyter Notebook', colour: '#f97316', badge: 'NB' },
  rs: { kind: 'rust', label: 'Rust', colour: '#ea580c', badge: 'RS' },
  go: { kind: 'go', label: 'Go', colour: '#06b6d4', badge: 'GO' },
  c: { kind: 'c', label: 'C', colour: '#64748b', badge: 'C' },
  h: { kind: 'c', label: 'C header', colour: '#8b5cf6', badge: 'H' },
  cpp: { kind: 'cpp', label: 'C++', colour: '#ec4899', badge: 'C+' },
  cc: { kind: 'cpp', label: 'C++', colour: '#ec4899', badge: 'C+' },
  cxx: { kind: 'cpp', label: 'C++', colour: '#ec4899', badge: 'C+' },
  hpp: { kind: 'cpp', label: 'C++ header', colour: '#ec4899', badge: 'H+' },
  hh: { kind: 'cpp', label: 'C++ header', colour: '#ec4899', badge: 'H+' },
  cs: { kind: 'csharp', label: 'C#', colour: '#22c55e', badge: 'C#' },
  java: { kind: 'java', label: 'Java', colour: '#f97316', badge: 'JV' },
  kt: { kind: 'kotlin', label: 'Kotlin', colour: '#a855f7', badge: 'KT' },
  kts: { kind: 'kotlin', label: 'Kotlin script', colour: '#a855f7', badge: 'KT' },
  swift: { kind: 'swift', label: 'Swift', colour: '#f97316', badge: 'SW' },
  rb: { kind: 'ruby', label: 'Ruby', colour: '#e11d48', glyph: 'gem' },
  erb: { kind: 'ruby', label: 'ERB template', colour: '#e11d48', glyph: 'gem' },
  php: { kind: 'php', label: 'PHP', colour: '#6366f1', badge: 'PH' },
  dart: { kind: 'dart', label: 'Dart', colour: '#06b6d4', badge: 'DT' },
  zig: { kind: 'zig', label: 'Zig', colour: '#f59e0b', badge: 'ZG' },
  lua: { kind: 'lua', label: 'Lua', colour: '#3b82f6', badge: 'LU' },
  r: { kind: 'r', label: 'R', colour: '#3b82f6', badge: 'R' },
  ex: { kind: 'elixir', label: 'Elixir', colour: '#a855f7', badge: 'EX' },
  exs: { kind: 'elixir', label: 'Elixir script', colour: '#a855f7', badge: 'EX' },
  scala: { kind: 'scala', label: 'Scala', colour: '#ef4444', badge: 'SC' },

  // Data, query & config
  json: { kind: 'json', label: 'JSON', colour: '#f59e0b', glyph: 'braces' },
  jsonc: { kind: 'json', label: 'JSON with Comments', colour: '#f59e0b', glyph: 'braces' },
  json5: { kind: 'json', label: 'JSON5', colour: '#f59e0b', glyph: 'braces' },
  yml: { kind: 'yaml', label: 'YAML', colour: '#ef4444', glyph: 'list' },
  yaml: { kind: 'yaml', label: 'YAML', colour: '#ef4444', glyph: 'list' },
  toml: { kind: 'toml', label: 'TOML', colour: '#94a3b8', glyph: 'gear' },
  ini: { kind: 'config', label: 'INI config', colour: '#94a3b8', glyph: 'gear' },
  conf: { kind: 'config', label: 'Config', colour: '#94a3b8', glyph: 'gear' },
  cfg: { kind: 'config', label: 'Config', colour: '#94a3b8', glyph: 'gear' },
  properties: { kind: 'config', label: 'Properties', colour: '#94a3b8', glyph: 'gear' },
  xml: { kind: 'xml', label: 'XML', colour: '#f97316', glyph: 'code' },
  plist: { kind: 'xml', label: 'Property list', colour: '#f97316', glyph: 'code' },
  sql: { kind: 'sql', label: 'SQL', colour: '#f59e0b', glyph: 'database' },
  sqlite: { kind: 'database', label: 'SQLite', colour: '#f59e0b', glyph: 'database' },
  db: { kind: 'database', label: 'Database', colour: '#f59e0b', glyph: 'database' },
  graphql: { kind: 'graphql', label: 'GraphQL', colour: '#ec4899', glyph: 'hex' },
  gql: { kind: 'graphql', label: 'GraphQL', colour: '#ec4899', glyph: 'hex' },
  prisma: { kind: 'prisma', label: 'Prisma schema', colour: '#14b8a6', glyph: 'database' },
  csv: { kind: 'csv', label: 'CSV', colour: '#22c55e', glyph: 'table' },
  tsv: { kind: 'tsv', label: 'TSV', colour: '#22c55e', glyph: 'table' },

  // Shell & scripts
  sh: { kind: 'shell', label: 'Shell script', colour: '#22c55e', glyph: 'terminal' },
  bash: { kind: 'shell', label: 'Bash script', colour: '#22c55e', glyph: 'terminal' },
  zsh: { kind: 'shell', label: 'Zsh script', colour: '#22c55e', glyph: 'terminal' },
  fish: { kind: 'shell', label: 'Fish script', colour: '#22c55e', glyph: 'terminal' },
  ps1: { kind: 'shell', label: 'PowerShell', colour: '#3b82f6', glyph: 'terminal' },
  bat: { kind: 'shell', label: 'Batch script', colour: '#22c55e', glyph: 'terminal' },
  cmd: { kind: 'shell', label: 'Command script', colour: '#22c55e', glyph: 'terminal' },

  // Docs & text
  md: { kind: 'markdown', label: 'Markdown', colour: '#38bdf8', glyph: 'markdown' },
  mdx: { kind: 'markdown', label: 'MDX', colour: '#38bdf8', glyph: 'markdown' },
  markdown: { kind: 'markdown', label: 'Markdown', colour: '#38bdf8', glyph: 'markdown' },
  txt: { kind: 'text', label: 'Plain text', colour: '#94a3b8', glyph: 'text' },
  log: { kind: 'text', label: 'Log file', colour: '#94a3b8', glyph: 'text' },
  rst: { kind: 'text', label: 'reStructuredText', colour: '#94a3b8', glyph: 'text' },
  adoc: { kind: 'text', label: 'AsciiDoc', colour: '#94a3b8', glyph: 'text' },
  pdf: { kind: 'pdf', label: 'PDF document', colour: '#ef4444', glyph: 'pdf' },

  // Images, media, fonts & archives
  png: { kind: 'image', label: 'PNG image', colour: '#10b981', glyph: 'image' },
  jpg: { kind: 'image', label: 'JPEG image', colour: '#10b981', glyph: 'image' },
  jpeg: { kind: 'image', label: 'JPEG image', colour: '#10b981', glyph: 'image' },
  gif: { kind: 'image', label: 'GIF image', colour: '#10b981', glyph: 'image' },
  webp: { kind: 'image', label: 'WebP image', colour: '#10b981', glyph: 'image' },
  ico: { kind: 'image', label: 'Icon', colour: '#10b981', glyph: 'image' },
  avif: { kind: 'image', label: 'AVIF image', colour: '#10b981', glyph: 'image' },
  bmp: { kind: 'image', label: 'Bitmap image', colour: '#10b981', glyph: 'image' },
  svg: { kind: 'svg', label: 'SVG vector', colour: '#f59e0b', glyph: 'vector' },
  mp4: { kind: 'media', label: 'Video', colour: '#a855f7', glyph: 'media' },
  webm: { kind: 'media', label: 'Video', colour: '#a855f7', glyph: 'media' },
  mov: { kind: 'media', label: 'Video', colour: '#a855f7', glyph: 'media' },
  mp3: { kind: 'media', label: 'Audio', colour: '#a855f7', glyph: 'media' },
  wav: { kind: 'media', label: 'Audio', colour: '#a855f7', glyph: 'media' },
  ogg: { kind: 'media', label: 'Audio', colour: '#a855f7', glyph: 'media' },
  woff: { kind: 'font', label: 'Web font', colour: '#ec4899', glyph: 'font' },
  woff2: { kind: 'font', label: 'Web font', colour: '#ec4899', glyph: 'font' },
  ttf: { kind: 'font', label: 'Font', colour: '#ec4899', glyph: 'font' },
  otf: { kind: 'font', label: 'Font', colour: '#ec4899', glyph: 'font' },
  eot: { kind: 'font', label: 'Font', colour: '#ec4899', glyph: 'font' },
  zip: { kind: 'archive', label: 'Archive', colour: '#f59e0b', glyph: 'archive' },
  tar: { kind: 'archive', label: 'Archive', colour: '#f59e0b', glyph: 'archive' },
  gz: { kind: 'archive', label: 'Archive', colour: '#f59e0b', glyph: 'archive' },
  tgz: { kind: 'archive', label: 'Archive', colour: '#f59e0b', glyph: 'archive' },
  '7z': { kind: 'archive', label: 'Archive', colour: '#f59e0b', glyph: 'archive' },
  rar: { kind: 'archive', label: 'Archive', colour: '#f59e0b', glyph: 'archive' },
  wasm: { kind: 'wasm', label: 'WebAssembly', colour: '#6366f1', glyph: 'archive' },
  lock: { kind: 'lockfile', label: 'Lockfile', colour: '#94a3b8', glyph: 'lock' },
};

const DEFAULT_FILE_ICON: FileIconDescriptor = {
  kind: 'file',
  label: 'File',
  colour: '#94a3b8',
  glyph: 'file',
};

const FOLDER_COLOURS: Record<string, string> = {
  '.github': '#8b5cf6',
  src: '#3b82f6',
  source: '#3b82f6',
  lib: '#3b82f6',
  packages: '#3b82f6',
  components: '#0ea5e9',
  test: '#10b981',
  tests: '#10b981',
  __tests__: '#10b981',
  spec: '#10b981',
  docs: '#38bdf8',
  doc: '#38bdf8',
  public: '#14b8a6',
  static: '#14b8a6',
  assets: '#14b8a6',
  images: '#14b8a6',
  scripts: '#22c55e',
  tools: '#22c55e',
  bin: '#22c55e',
  config: '#94a3b8',
  '.vscode': '#3b82f6',
  dist: '#f59e0b',
  build: '#f59e0b',
};

/** Resolves a file path or filename to a colour-coded icon descriptor. */
export function resolveFileIcon(filePath: string): FileIconDescriptor {
  const clean = String(filePath || '').trim();
  const base = (clean.split('/').pop() || clean).toLowerCase();
  if (!base) return DEFAULT_FILE_ICON;

  if (SPECIAL_FILENAMES[base]) return SPECIAL_FILENAMES[base];

  if (base === '.env' || base.startsWith('.env.')) {
    return { kind: 'env', label: 'Environment file', colour: '#eab308', glyph: 'key' };
  }
  if (base.startsWith('readme')) {
    return { kind: 'readme', label: 'README', colour: '#3b82f6', glyph: 'book' };
  }
  if (base.startsWith('license') || base.startsWith('licence') || base.startsWith('copying')) {
    return { kind: 'licence', label: 'Licence', colour: '#a855f7', glyph: 'scale' };
  }
  if (base.startsWith('changelog') || base === 'history.md') {
    return { kind: 'changelog', label: 'Changelog', colour: '#14b8a6', glyph: 'list' };
  }
  if (base.startsWith('dockerfile.')) {
    return { kind: 'docker', label: 'Dockerfile', colour: '#0ea5e9', glyph: 'docker' };
  }
  if (base.endsWith('.d.ts') || base.endsWith('.d.mts') || base.endsWith('.d.cts')) {
    return { kind: 'dts', label: 'TypeScript declarations', colour: '#60a5fa', badge: 'dT' };
  }
  if (base.startsWith('tsconfig') && base.endsWith('.json')) {
    return { kind: 'tsconfig', label: 'TypeScript config', colour: '#3b82f6', glyph: 'gear' };
  }
  if (base.startsWith('jsconfig') && base.endsWith('.json')) {
    return { kind: 'jsconfig', label: 'JavaScript config', colour: '#eab308', glyph: 'gear' };
  }
  if (
    /^(?:vite|vitest|webpack|rollup|esbuild|babel|postcss|tailwind|eslint|prettier|jest|playwright)\.config\./.test(base) ||
    base.startsWith('.eslintrc') ||
    base.startsWith('.prettierrc') ||
    base.startsWith('.babelrc')
  ) {
    return { kind: 'config', label: 'Tooling config', colour: '#94a3b8', glyph: 'gear' };
  }

  const dotIdx = base.lastIndexOf('.');
  if (dotIdx > 0 && dotIdx < base.length - 1) {
    const ext = base.slice(dotIdx + 1);
    if (EXTENSION_ICONS[ext]) return EXTENSION_ICONS[ext];
  }

  return DEFAULT_FILE_ICON;
}

const GLYPH_PATHS: Record<NonNullable<FileIconDescriptor['glyph']>, string> = {
  file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/>',
  code: '<polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/><line x1="14" y1="4" x2="10" y2="20"/>',
  braces: '<path d="M8 3H7a2 2 0 0 0-2 2v5a2 2 0 0 1-2 2 2 2 0 0 1 2 2v5c0 1.1.9 2 2 2h1"/><path d="M16 21h1a2 2 0 0 0 2-2v-5c0-1.1.9-2 2-2a2 2 0 0 1-2-2V5a2 2 0 0 0-2-2h-1"/>',
  hash: '<line x1="4" y1="9" x2="20" y2="9"/><line x1="4" y1="15" x2="20" y2="15"/><line x1="10" y1="3" x2="8" y2="21"/><line x1="16" y1="3" x2="14" y2="21"/>',
  markdown: '<rect x="2.5" y="4.5" width="19" height="15" rx="2.5"/><path d="M6.5 15V9l2.75 3.25L12 9v6"/><path d="M16.5 9v6"/><polyline points="14.5 13 16.5 15 18.5 13"/>',
  terminal: '<rect x="2.5" y="4" width="19" height="16" rx="2.5"/><polyline points="7 10 10 12.5 7 15"/><line x1="12.5" y1="15" x2="16.5" y2="15"/>',
  database: '<ellipse cx="12" cy="5.5" rx="7.5" ry="3"/><path d="M4.5 5.5v13c0 1.66 3.36 3 7.5 3s7.5-1.34 7.5-3v-13"/><path d="M4.5 12c0 1.66 3.36 3 7.5 3s7.5-1.34 7.5-3"/>',
  image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9.5" r="1.5" fill="currentColor" stroke="none"/><path d="m21 15-4.5-4.5a2 2 0 0 0-2.83 0L6 18.2"/>',
  vector: '<polygon points="12 3 21 19 3 19"/><circle cx="12" cy="3" r="1.5" fill="currentColor" stroke="none"/><circle cx="21" cy="19" r="1.5" fill="currentColor" stroke="none"/><circle cx="3" cy="19" r="1.5" fill="currentColor" stroke="none"/>',
  media: '<rect x="3" y="4" width="18" height="16" rx="2.5"/><polygon points="10 8.5 16 12 10 15.5 10 8.5" fill="currentColor" stroke="none"/>',
  font: '<path d="M4 20 9.5 6 15 20"/><line x1="6" y1="15.5" x2="13" y2="15.5"/><path d="M17 12.5c1.5-1 3.5-.5 3.5 1.5V20"/><path d="M20.5 16.5c-2 0-3.5.7-3.5 2s1.2 1.8 2.3 1.5"/>',
  archive: '<rect x="3" y="4" width="18" height="5" rx="1.5"/><path d="M5 9v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9"/><line x1="10" y1="13.5" x2="14" y2="13.5"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  key: '<circle cx="8" cy="15" r="4"/><path d="m11 12 8.5-8.5"/><path d="m16 7 2.5 2.5"/><path d="m18.5 4.5 2 2"/>',
  git: '<circle cx="6" cy="6" r="2.5"/><circle cx="18" cy="6" r="2.5"/><circle cx="6" cy="18" r="2.5"/><line x1="6" y1="8.5" x2="6" y2="15.5"/><path d="M18 8.5c0 4-12 2.5-12 7"/>',
  docker: '<rect x="3" y="10" width="18" height="9" rx="2"/><rect x="6" y="5" width="4" height="5" rx="0.8"/><rect x="11" y="5" width="4" height="5" rx="0.8"/><line x1="8" y1="14.5" x2="16" y2="14.5"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2.5v2.2M12 19.3v2.2M4.9 4.9l1.6 1.6M17.5 17.5l1.6 1.6M2.5 12h2.2M19.3 12h2.2M4.9 19.1l1.6-1.6M17.5 6.5l1.6-1.6"/>',
  book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>',
  scale: '<path d="M12 3v18"/><path d="M5 7h14"/><path d="M3 14l2-7 2 7a2 2 0 0 1-4 0z"/><path d="M17 14l2-7 2 7a2 2 0 0 1-4 0z"/>',
  table: '<rect x="3" y="4" width="18" height="16" rx="2"/><line x1="3" y1="9.5" x2="21" y2="9.5"/><line x1="3" y1="14.5" x2="21" y2="14.5"/><line x1="9.5" y1="9.5" x2="9.5" y2="20"/>',
  list: '<line x1="8" y1="6.5" x2="20" y2="6.5"/><line x1="8" y1="12" x2="20" y2="12"/><line x1="8" y1="17.5" x2="20" y2="17.5"/><circle cx="4.5" cy="6.5" r="1" fill="currentColor" stroke="none"/><circle cx="4.5" cy="12" r="1" fill="currentColor" stroke="none"/><circle cx="4.5" cy="17.5" r="1" fill="currentColor" stroke="none"/>',
  text: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="8" y1="13" x2="16" y2="13"/><line x1="8" y1="17" x2="13" y2="17"/>',
  gem: '<polygon points="6 4 18 4 22 10 12 21 2 10"/><line x1="2" y1="10" x2="22" y2="10"/><polyline points="12 4 8.5 10 12 21 15.5 10 12 4"/>',
  hex: '<polygon points="12 2.5 20.5 7.25 20.5 16.75 12 21.5 3.5 16.75 3.5 7.25"/><circle cx="12" cy="12" r="2.2" fill="currentColor" stroke="none"/>',
  react: '<circle cx="12" cy="12" r="2.2" fill="currentColor" stroke="none"/><ellipse cx="12" cy="12" rx="9" ry="3.8"/><ellipse cx="12" cy="12" rx="9" ry="3.8" transform="rotate(60 12 12)"/><ellipse cx="12" cy="12" rx="9" ry="3.8" transform="rotate(120 12 12)"/>',
  vue: '<polygon points="2.5 4.5 12 20.5 21.5 4.5 17.5 4.5 12 13.8 6.5 4.5"/>',
  pdf: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><path d="M8 15.5h2.2a1.3 1.3 0 0 0 0-2.6H8v5"/>',
};

/** Renders a CSP-safe inline SVG icon for a repository file path. */
export function renderFileIcon(filePath: string, size = 15): string {
  const desc = resolveFileIcon(filePath);
  const title = escapeHtml(desc.label);
  if (desc.badge) {
    const fontSize = desc.badge.length === 1 ? 12 : 9.5;
    return (
      `<svg class="gh-ico gh-file-ico" width="${size}" height="${size}" viewBox="0 0 24 24" ` +
      `style="color:${desc.colour}" role="img" aria-label="${title}" data-file-kind="${escapeHtml(desc.kind)}">` +
      `<title>${title}</title>` +
      `<rect x="2.25" y="2.25" width="19.5" height="19.5" rx="4.5" fill="currentColor" fill-opacity="0.14" stroke="currentColor" stroke-width="1.6"/>` +
      `<text x="12" y="15.7" text-anchor="middle" fill="currentColor" stroke="none" font-family="ui-monospace,SFMono-Regular,Menlo,monospace" font-size="${fontSize}" font-weight="700">${escapeHtml(desc.badge)}</text>` +
      `</svg>`
    );
  }
  const paths = GLYPH_PATHS[desc.glyph || 'file'] || GLYPH_PATHS.file;
  return (
    `<svg class="gh-ico gh-file-ico" width="${size}" height="${size}" viewBox="0 0 24 24" ` +
    `fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" ` +
    `style="color:${desc.colour}" role="img" aria-label="${title}" data-file-kind="${escapeHtml(desc.kind)}">` +
    `<title>${title}</title>${paths}</svg>`
  );
}

/** Renders a colour-coded inline SVG folder icon for a directory name. */
export function renderFolderIcon(dirName: string, size = 15): string {
  const clean = String(dirName || '').trim().split('/').pop()?.toLowerCase() || '';
  const colour = FOLDER_COLOURS[clean] || '#60a5fa';
  return (
    `<svg class="gh-ico gh-folder-ico" width="${size}" height="${size}" viewBox="0 0 24 24" ` +
    `fill="currentColor" fill-opacity="0.16" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" ` +
    `style="color:${colour}" aria-hidden="true">` +
    `<path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>`
  );
}
