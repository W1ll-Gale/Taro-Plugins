import type { PluginContext, TaroPluginSdk } from '../../../sdk/index';
import { mountGitHubAuthPanel } from './authUi';
import {
  renderCommitPulseSvg,
  renderContributorsList,
  renderLanguageBar,
  renderWeekdayHeatmap,
  synthesizeWeeklyActivityFromCommits,
} from './charts';
import { renderCodeViewerHtml, renderUnifiedDiffHtml } from './diffHighlight';
import {
  buildGitGraph,
  mergeBranchCommits,
  renderGraphRowSvg,
  renderRefBadges,
} from './gitGraph';
import { GitHubApiError, GitHubClient } from './githubApi';
import { renderMarkdown } from './markdown';
import {
  buildPrivateRepoFallbackSummary,
  buildSafeItemConfigPatch,
  buildSafeItemSearchText,
  buildSafeItemSummary,
  canPersistRepoContentInItemDoc,
} from './privacy';
import {
  draftChangelogNote,
  syncIssueToTaskList,
  syncMilestonesToCalendar,
  syncReposToTaskList,
} from './sync';
import type {
  EmbedLensId,
  GitHubBranch,
  GitHubCheckRun,
  GitHubComment,
  GitHubCommit,
  GitHubCompareResult,
  GitHubContributorStat,
  GitHubDiffFile,
  GitHubIssue,
  GitHubMilestone,
  GitHubPullRequest,
  GitHubRelease,
  GitHubRepo,
  GitHubTag,
  GitHubTreeEntry,
  GitHubUser,
  GitHubWeeklyActivity,
  GitHubWorkflowJob,
  GitHubWorkflowRun,
  RepoItemConfig,
  RepoTabId,
} from './types';
import {
  escapeHtml,
  firstLine,
  formatBytes,
  formatCompactNumber,
  formatDurationMs,
  formatKb,
  formatRateLimitDetails,
  formatShortDate,
  parseRepoSpec,
  relativeTime,
  renderAvatarBadge,
  renderGitHubMarkSvg,
  renderLabelPill,
  repoFullName,
  shortSha,
} from './utils';

interface RepoState {
  config: Partial<RepoItemConfig>;
  signedIn: boolean;
  viewer: GitHubUser | null;
  activeTab: RepoTabId;
  embedLens: EmbedLensId;
  configuring: boolean;
  pickerRepos: GitHubRepo[];
  pickerFilter: string;
  loadingPicker: boolean;

  repo: GitHubRepo | null;
  loadingRepo: boolean;
  repoError: string | null;
  noAccess: boolean;

  // Overview & stats
  languages: Record<string, number>;
  activityWeeks: GitHubWeeklyActivity[];
  activityComputing: boolean;
  contributors: GitHubContributorStat[];
  readme: string | null;
  readmeLoaded: boolean;
  showReadme: boolean;

  // Graph & commits
  branches: GitHubBranch[];
  tags: GitHubTag[];
  graphMode: 'all' | string; // 'all' or branch name
  graphCommits: GitHubCommit[];
  graphSearch: string;
  graphPage: number;
  loadingGraph: boolean;
  selectedCommitSha: string | null;
  selectedCommitDetail: GitHubCommit | null;
  loadingCommitDetail: boolean;

  // Branches & compare
  compareBase: string;
  compareHead: string;
  compareResult: GitHubCompareResult | null;
  loadingCompare: boolean;
  branchAheadBehind: Record<string, { ahead: number; behind: number }>;
  milestones: GitHubMilestone[];
  releases: GitHubRelease[];
  branchesLoaded: boolean;

  // Code browser
  codeRef: string;
  codeTree: GitHubTreeEntry[];
  codeTreeTruncated: boolean;
  codePath: string; // current folder path or ''
  codeFilter: string;
  selectedFile: string | null;
  selectedFileContent: string | null;
  loadingFile: boolean;
  renderMdPreview: boolean;
  codeLoadedRef: string | null;

  // Issues
  issueState: 'open' | 'closed' | 'all';
  issueSearch: string;
  issueLabelFilter: string;
  issues: GitHubIssue[];
  issuesLoaded: boolean;
  loadingIssues: boolean;
  showNewIssueForm: boolean;
  selectedIssueNum: number | null;
  selectedIssueComments: GitHubComment[];
  loadingIssueDetail: boolean;

  // Pull requests
  prState: 'open' | 'closed' | 'all';
  prSearch: string;
  prs: GitHubPullRequest[];
  prsLoaded: boolean;
  loadingPrs: boolean;
  selectedPrNum: number | null;
  selectedPrDetail: GitHubPullRequest | null;
  selectedPrSubTab: 'overview' | 'files' | 'checks';
  selectedPrComments: GitHubComment[];
  selectedPrFiles: GitHubDiffFile[];
  selectedPrChecks: GitHubCheckRun[];
  loadingPrDetail: boolean;

  // Actions CI
  runs: GitHubWorkflowRun[];
  runsBranch: string;
  runsLoaded: boolean;
  loadingRuns: boolean;
  expandedRunId: number | null;
  runJobs: Record<number, GitHubWorkflowJob[]>;
}

function ciStatusPill(status: string, conclusion: string | null): string {
  const val = conclusion || status || 'unknown';
  if (val === 'success') return `<span class="gh-pill gh-pill-ok">passed</span>`;
  if (val === 'failure' || val === 'timed_out') return `<span class="gh-pill gh-pill-fail">${escapeHtml(val)}</span>`;
  if (val === 'cancelled' || val === 'skipped' || val === 'neutral') return `<span class="gh-pill">${escapeHtml(val)}</span>`;
  return `<span class="gh-pill gh-pill-run">${escapeHtml(val.replace(/_/g, ' '))}</span>`;
}

export async function mountRepoView(
  root: HTMLElement,
  context: PluginContext,
  taro: TaroPluginSdk,
  gh: GitHubClient
): Promise<void> {
  const isEmbedded = Boolean(context.embedded);
  const isPersonal = Boolean(context.isPersonalWorkspace);
  let cleanupAuth: (() => void) | null = null;
  let unmounted = false;
  let autoRefreshSec = 60;
  let autoRefreshTimer: ReturnType<typeof setInterval> | null = null;
  let silentRefreshing = false;
  let lastRefreshMs = Date.now();

  const initialData = (await taro.item.getData()) as Partial<RepoItemConfig>;
  const state: RepoState = {
    config: initialData || {},
    signedIn: await gh.hasToken(),
    viewer: null,
    activeTab: (initialData?.defaultTab as RepoTabId) || 'overview',
    embedLens: (initialData?.embedLens as EmbedLensId) || 'overview',
    configuring: !(initialData?.owner && initialData?.repo),
    pickerRepos: [],
    pickerFilter: '',
    loadingPicker: false,

    repo: null,
    loadingRepo: false,
    repoError: null,
    noAccess: false,

    languages: {},
    activityWeeks: [],
    activityComputing: false,
    contributors: [],
    readme: null,
    readmeLoaded: false,
    showReadme: true,

    branches: [],
    tags: [],
    graphMode: 'all',
    graphCommits: [],
    graphSearch: '',
    graphPage: 1,
    loadingGraph: false,
    selectedCommitSha: null,
    selectedCommitDetail: null,
    loadingCommitDetail: false,

    compareBase: '',
    compareHead: '',
    compareResult: null,
    loadingCompare: false,
    branchAheadBehind: {},
    milestones: [],
    releases: [],
    branchesLoaded: false,

    codeRef: '',
    codeTree: [],
    codeTreeTruncated: false,
    codePath: '',
    codeFilter: '',
    selectedFile: null,
    selectedFileContent: null,
    loadingFile: false,
    renderMdPreview: true,
    codeLoadedRef: null,

    issueState: 'open',
    issueSearch: '',
    issueLabelFilter: '',
    issues: [],
    issuesLoaded: false,
    loadingIssues: false,
    showNewIssueForm: false,
    selectedIssueNum: null,
    selectedIssueComments: [],
    loadingIssueDetail: false,

    prState: 'open',
    prSearch: '',
    prs: [],
    prsLoaded: false,
    loadingPrs: false,
    selectedPrNum: null,
    selectedPrDetail: null,
    selectedPrSubTab: 'overview',
    selectedPrComments: [],
    selectedPrFiles: [],
    selectedPrChecks: [],
    loadingPrDetail: false,

    runs: [],
    runsBranch: '',
    runsLoaded: false,
    loadingRuns: false,
    expandedRunId: null,
    runJobs: {},
  };

  const resetRepoTransientState = () => {
    state.repo = null;
    state.repoError = null;
    state.noAccess = false;
    state.languages = {};
    state.activityWeeks = [];
    state.activityComputing = false;
    state.contributors = [];
    state.readme = null;
    state.readmeLoaded = false;
    state.branches = [];
    state.tags = [];
    state.graphCommits = [];
    state.selectedCommitSha = null;
    state.selectedCommitDetail = null;
    state.compareResult = null;
    state.branchAheadBehind = {};
    state.milestones = [];
    state.releases = [];
    state.branchesLoaded = false;
    state.codeTree = [];
    state.codeLoadedRef = null;
    state.selectedFile = null;
    state.selectedFileContent = null;
    state.codePath = '';
    state.issues = [];
    state.issuesLoaded = false;
    state.selectedIssueNum = null;
    state.prs = [];
    state.prsLoaded = false;
    state.selectedPrNum = null;
    state.selectedPrDetail = null;
    state.runs = [];
    state.runsLoaded = false;
    state.expandedRunId = null;
    state.runJobs = {};
  };

  const loadPickerRepos = async () => {
    if (!state.signedIn) return;
    state.loadingPicker = true;
    render();
    try {
      state.pickerRepos = await gh.listUserRepos(1, 50);
    } catch {
      state.pickerRepos = [];
    } finally {
      state.loadingPicker = false;
      render();
    }
  };

  const persistSafeRepoMeta = async (repo: GitHubRepo, openPrCount?: number) => {
    if (!context.canEdit) return;
    const patch = buildSafeItemConfigPatch(repo, isPersonal);
    const summary = buildSafeItemSummary(repo, isPersonal, openPrCount);
    const searchText = buildSafeItemSearchText(repo, isPersonal, state.issues, state.graphCommits);
    await taro.item.setData(patch).catch(() => {});
    await taro.item.setSummary(summary).catch(() => {});
    await taro.item.setSearchText(searchText).catch(() => {});
  };

  const loadRepoCore = async (bypassCache = false) => {
    const owner = state.config.owner;
    const repoName = state.config.repo;
    if (!owner || !repoName) {
      state.configuring = true;
      render();
      return;
    }
    state.configuring = false;
    state.loadingRepo = true;
    state.repoError = null;
    state.noAccess = false;
    render();

    try {
      state.signedIn = await gh.hasToken();
      if (state.signedIn && !state.viewer) {
        state.viewer = await gh.getViewer().catch(() => null);
      }
      const repo = await gh.getRepo(owner, repoName, bypassCache);
      if (unmounted) return;
      state.repo = repo;
      if (!state.codeRef) state.codeRef = repo.default_branch;
      if (!state.compareBase) state.compareBase = repo.default_branch;

      // Update encrypted item summary & search text strictly obeying shared-workspace privacy.
      void persistSafeRepoMeta(repo);

      // Load initial overview + branches/commits in parallel.
      const [langs, branches, tags, commits, act, contribs, runs] = await Promise.all([
        gh.getLanguages(owner, repoName).catch(() => ({})),
        gh.listBranches(owner, repoName, 40).catch(() => []),
        gh.listTags(owner, repoName, 30).catch(() => []),
        gh.listCommits(owner, repoName, { sha: repo.default_branch, perPage: 35 }).catch(() => []),
        gh.getCommitActivity(owner, repoName).catch(() => ({ status: 0, weeks: [] })),
        gh.getContributorsStats(owner, repoName).catch(() => ({ status: 0, contributors: [] })),
        gh.listWorkflowRuns(owner, repoName, { perPage: 10 }).catch(() => []),
      ]);
      if (unmounted) return;

      state.languages = langs;
      state.branches = branches;
      state.tags = tags;
      state.graphCommits = commits;
      state.activityComputing = act.status === 202;
      state.activityWeeks = act.weeks.length > 0 ? act.weeks : synthesizeWeeklyActivityFromCommits(commits);
      state.contributors = contribs.contributors;
      state.runs = runs;
      state.runsLoaded = true;
      if (!state.compareHead && branches.length > 1) {
        const other = branches.find((b) => b.name !== repo.default_branch);
        if (other) state.compareHead = other.name;
      }

      if (!isEmbedded) {
        void loadReadme(owner, repoName, repo.default_branch);
        if (state.activeTab !== 'overview') {
          void ensureTabLoaded(state.activeTab);
        }
      } else {
        void ensureEmbedLensLoaded(state.embedLens);
      }
    } catch (err) {
      if (unmounted) return;
      if (err instanceof GitHubApiError && (err.isNotFound || err.isAuthError)) {
        state.noAccess = true;
        state.repoError = err.message;
        if (context.canEdit && state.config.isPrivateHint) {
          void taro.item.setSummary(buildPrivateRepoFallbackSummary(owner, repoName)).catch(() => {});
        }
      } else {
        state.repoError = err instanceof Error ? err.message : 'Could not load repository.';
      }
    } finally {
      lastRefreshMs = Date.now();
      state.loadingRepo = false;
      render();
    }
  };

  const loadReadme = async (owner: string, repoName: string, ref: string) => {
    try {
      state.readme = await gh.getReadme(owner, repoName, ref);
    } catch {
      state.readme = null;
    } finally {
      state.readmeLoaded = true;
      if (!unmounted) render();
    }
  };

  const loadGraphData = async () => {
    if (!state.repo) return;
    const owner = state.repo.owner.login;
    const repoName = state.repo.name;
    state.loadingGraph = true;
    render();
    try {
      if (state.graphMode === 'all') {
        const branchList = state.branches.length ? state.branches : await gh.listBranches(owner, repoName, 40);
        state.branches = branchList;
        // Default branch first, then up to 5 additional branches so multi-branch merges render cleanly.
        const sorted = [
          ...branchList.filter((b) => b.name === state.repo!.default_branch),
          ...branchList.filter((b) => b.name !== state.repo!.default_branch),
        ].slice(0, 6);
        const perBranch = sorted.length > 2 ? 25 : 40;
        const lists = await Promise.all(
          sorted.map((b) =>
            gh.listCommits(owner, repoName, { sha: b.name, perPage: perBranch, page: state.graphPage }).catch(() => [])
          )
        );
        const merged = mergeBranchCommits(
          state.graphPage > 1 ? [state.graphCommits, ...lists] : lists,
          state.graphPage * 90
        );
        state.graphCommits = merged;
      } else {
        const list = await gh.listCommits(owner, repoName, {
          sha: state.graphMode,
          perPage: 45,
          page: state.graphPage,
        });
        state.graphCommits =
          state.graphPage > 1 ? mergeBranchCommits([state.graphCommits, list], state.graphPage * 60) : list;
      }
    } catch (err) {
      await taro.ui.toast(err instanceof Error ? err.message : 'Could not load commit graph.', 'error');
    } finally {
      state.loadingGraph = false;
      render();
    }
  };

  const loadCommitDetail = async (sha: string) => {
    if (!state.repo) return;
    state.selectedCommitSha = sha;
    state.selectedCommitDetail = null;
    state.loadingCommitDetail = true;
    render();
    try {
      state.selectedCommitDetail = await gh.getCommit(state.repo.owner.login, state.repo.name, sha);
    } catch (err) {
      await taro.ui.toast(err instanceof Error ? err.message : 'Could not load commit diff.', 'error');
    } finally {
      state.loadingCommitDetail = false;
      render();
    }
  };

  const loadBranchesExtras = async () => {
    if (!state.repo) return;
    const owner = state.repo.owner.login;
    const repoName = state.repo.name;
    const [milestones, releases] = await Promise.all([
      gh.listMilestones(owner, repoName, 'all').catch(() => []),
      gh.listReleases(owner, repoName, 15).catch(() => []),
    ]);
    state.milestones = milestones;
    state.releases = releases;
    state.branchesLoaded = true;
    render();
    // Compute ahead/behind for top 6 non-default branches lazily.
    const others = state.branches.filter((b) => b.name !== state.repo!.default_branch).slice(0, 6);
    for (const b of others) {
      if (state.branchAheadBehind[b.name]) continue;
      try {
        const cmp = await gh.compareRefs(owner, repoName, state.repo!.default_branch, b.name);
        state.branchAheadBehind[b.name] = { ahead: cmp.ahead_by, behind: cmp.behind_by };
        if (!unmounted) render();
      } catch {
        // Ignore compare errors.
      }
    }
  };

  const runCompare = async () => {
    if (!state.repo || !state.compareBase || !state.compareHead) return;
    state.loadingCompare = true;
    state.compareResult = null;
    render();
    try {
      state.compareResult = await gh.compareRefs(
        state.repo.owner.login,
        state.repo.name,
        state.compareBase,
        state.compareHead
      );
    } catch (err) {
      await taro.ui.toast(err instanceof Error ? err.message : 'Compare failed.', 'error');
    } finally {
      state.loadingCompare = false;
      render();
    }
  };

  const loadCodeTree = async (ref: string) => {
    if (!state.repo) return;
    state.codeRef = ref;
    try {
      const res = await gh.getRepoTree(state.repo.owner.login, state.repo.name, ref);
      state.codeTree = res.tree;
      state.codeTreeTruncated = res.truncated;
      state.codeLoadedRef = ref;
    } catch (err) {
      await taro.ui.toast(err instanceof Error ? err.message : 'Could not load repository tree.', 'error');
    }
    render();
  };

  const loadCodeFile = async (filePath: string) => {
    if (!state.repo) return;
    state.selectedFile = filePath;
    state.selectedFileContent = null;
    state.loadingFile = true;
    render();
    try {
      state.selectedFileContent = await gh.getRawFile(
        state.repo.owner.login,
        state.repo.name,
        filePath,
        state.codeRef || state.repo.default_branch
      );
    } catch (err) {
      state.selectedFileContent = `Error loading file: ${err instanceof Error ? err.message : String(err)}`;
    } finally {
      state.loadingFile = false;
      render();
    }
  };

  const loadIssues = async () => {
    if (!state.repo) return;
    state.loadingIssues = true;
    render();
    try {
      const raw = await gh.listIssues(state.repo.owner.login, state.repo.name, {
        state: state.issueState,
        perPage: 60,
      });
      state.issues = raw.filter((it) => !it.pull_request);
      state.issuesLoaded = true;
      void persistSafeRepoMeta(state.repo);
    } catch (err) {
      await taro.ui.toast(err instanceof Error ? err.message : 'Could not load issues.', 'error');
    } finally {
      state.loadingIssues = false;
      render();
    }
  };

  const loadIssueDetail = async (num: number) => {
    if (!state.repo) return;
    state.selectedIssueNum = num;
    state.selectedIssueComments = [];
    state.loadingIssueDetail = true;
    render();
    try {
      state.selectedIssueComments = await gh.listIssueComments(state.repo.owner.login, state.repo.name, num);
    } catch {
      state.selectedIssueComments = [];
    } finally {
      state.loadingIssueDetail = false;
      render();
    }
  };

  const loadPrs = async () => {
    if (!state.repo) return;
    state.loadingPrs = true;
    render();
    try {
      state.prs = await gh.listPullRequests(state.repo.owner.login, state.repo.name, {
        state: state.prState,
        perPage: 40,
      });
      state.prsLoaded = true;
      if (state.prState === 'open') {
        void persistSafeRepoMeta(state.repo, state.prs.length);
      }
    } catch (err) {
      await taro.ui.toast(err instanceof Error ? err.message : 'Could not load pull requests.', 'error');
    } finally {
      state.loadingPrs = false;
      render();
    }
  };

  const loadPrDetail = async (num: number) => {
    if (!state.repo) return;
    const owner = state.repo.owner.login;
    const repoName = state.repo.name;
    state.selectedPrNum = num;
    state.selectedPrDetail = null;
    state.selectedPrComments = [];
    state.selectedPrFiles = [];
    state.selectedPrChecks = [];
    state.loadingPrDetail = true;
    render();
    try {
      const [detail, comments, files] = await Promise.all([
        gh.getPullRequest(owner, repoName, num),
        gh.listIssueComments(owner, repoName, num),
        gh.listPullRequestFiles(owner, repoName, num),
      ]);
      state.selectedPrDetail = detail;
      state.selectedPrComments = comments;
      state.selectedPrFiles = files;
      state.selectedPrChecks = await gh.listCheckRuns(owner, repoName, detail.head.sha);
    } catch (err) {
      await taro.ui.toast(err instanceof Error ? err.message : 'Could not load pull request.', 'error');
    } finally {
      state.loadingPrDetail = false;
      render();
    }
  };

  const loadRuns = async () => {
    if (!state.repo) return;
    state.loadingRuns = true;
    render();
    try {
      state.runs = await gh.listWorkflowRuns(state.repo.owner.login, state.repo.name, {
        branch: state.runsBranch || undefined,
        perPage: 25,
      });
      state.runsLoaded = true;
    } catch (err) {
      await taro.ui.toast(err instanceof Error ? err.message : 'Could not load workflow runs.', 'error');
    } finally {
      state.loadingRuns = false;
      render();
    }
  };

  const ensureTabLoaded = async (tab: RepoTabId) => {
    if (!state.repo) return;
    if (tab === 'graph') await loadGraphData();
    else if (tab === 'branches' && !state.branchesLoaded) await loadBranchesExtras();
    else if (tab === 'code' && state.codeLoadedRef !== (state.codeRef || state.repo.default_branch)) {
      await loadCodeTree(state.codeRef || state.repo.default_branch);
    } else if (tab === 'issues' && !state.issuesLoaded) await loadIssues();
    else if (tab === 'prs' && !state.prsLoaded) await loadPrs();
    else if (tab === 'actions' && !state.runsLoaded) await loadRuns();
  };

  const ensureEmbedLensLoaded = async (lens: EmbedLensId) => {
    if (!state.repo) return;
    if (lens === 'issues' && !state.issuesLoaded) await loadIssues();
    else if (lens === 'prs' && !state.prsLoaded) await loadPrs();
    else if (lens === 'actions' && !state.runsLoaded) await loadRuns();
  };

  // ---- Sub-renderers ----

  const renderSetupView = (): string => {
    const filtered = state.pickerRepos.filter((r) => {
      if (!state.pickerFilter.trim()) return true;
      const q = state.pickerFilter.trim().toLowerCase();
      return r.full_name.toLowerCase().includes(q) || (r.description || '').toLowerCase().includes(q);
    });
    return `
      <div class="gh-setup">
        <div class="taro-card">
          <h2 class="gh-h2 gh-row-inline">${renderGitHubMarkSvg(18)}<span>Connect a GitHub repository</span></h2>
          <p class="taro-muted gh-small">
            Link any public or private repository to explore its branch graph, commits, diffs, code, issues, PRs, Actions CI, and stats right inside Taro.
          </p>
          ${!isPersonal ? `
            <div class="gh-privacy-note">
              <strong>Shared workspace privacy:</strong> Private repositories are fetched live with each member's own GitHub sign-in and are never cached in shared workspace storage. Members without GitHub access to a private repo will see no private data.
            </div>
          ` : ''}
          <form id="gh-manual-repo-form" class="gh-row-inline gh-mt-10">
            <input id="gh-manual-repo-input" class="taro-input" placeholder="owner/repo or https://github.com/owner/repo" value="${state.config.owner && state.config.repo ? escapeHtml(repoFullName(state.config.owner, state.config.repo)) : ''}" />
            <button type="submit" class="taro-btn taro-btn-primary">Link repo</button>
          </form>
        </div>

        ${state.signedIn ? `
          <div class="taro-card gh-mt-10">
            <div class="gh-section-head">
              <h3 class="gh-section-title">Or pick from your GitHub repositories</h3>
              <button type="button" class="taro-btn gh-btn-xs" id="gh-reload-picker" ${state.loadingPicker ? 'disabled' : ''}>Refresh</button>
            </div>
            <input id="gh-picker-search" class="taro-input" placeholder="Filter repositories..." value="${escapeHtml(state.pickerFilter)}" />
            <div class="gh-picker-list">
              ${state.loadingPicker ? `<div class="gh-empty taro-muted">Loading repositories...</div>` : ''}
              ${!state.loadingPicker && !filtered.length ? `<div class="gh-empty taro-muted">No matching repositories found.</div>` : ''}
              ${filtered
                .slice(0, 20)
                .map((r) => `
                  <div class="gh-picker-row">
                    <div class="gh-picker-main">
                      <div class="gh-strong">
                        ${escapeHtml(r.full_name)}
                        ${r.private ? '<span class="gh-pill gh-pill-private">Private</span>' : '<span class="gh-pill">Public</span>'}
                      </div>
                      <div class="taro-muted gh-small">
                        ${r.description ? `${escapeHtml(r.description.slice(0, 90))} · ` : ''}${r.language ? `${escapeHtml(r.language)} · ` : ''}pushed ${relativeTime(r.pushed_at)}
                      </div>
                    </div>
                    <button type="button" class="taro-btn gh-btn-sm" data-pick-repo="${escapeHtml(r.full_name)}" data-private="${r.private ? '1' : '0'}">Select</button>
                  </div>
                `)
                .join('')}
            </div>
          </div>
        ` : `<div id="gh-setup-auth" class="gh-mt-10"></div>`}
      </div>
    `;
  };

  const renderNoAccessView = (): string => {
    const slug = repoFullName(state.config.owner || '', state.config.repo || '');
    return `
      <div class="gh-setup">
        <div class="taro-card">
          <div class="gh-strong gh-h2">${escapeHtml(slug)}</div>
          ${state.signedIn ? `
            <p class="taro-muted gh-small">
              GitHub did not grant access to <strong>${escapeHtml(slug)}</strong>${state.viewer ? ` for <code>@${escapeHtml(state.viewer.login)}</code>` : ''}.
              This repository may be private to another collaborator or may no longer exist. No private repository data is stored in this workspace.
            </p>
            <div class="gh-row-inline gh-mt-10">
              <button type="button" class="taro-btn taro-btn-primary gh-btn-sm" id="gh-retry-access">Retry</button>
              ${context.canEdit ? `<button type="button" class="taro-btn gh-btn-sm" id="gh-change-repo-btn">Change repository</button>` : ''}
            </div>
          ` : `
            <p class="taro-muted gh-small">
              This repository is private or requires GitHub authentication. Sign in with your own GitHub account to view it if you have access.
            </p>
          `}
        </div>
        ${!state.signedIn ? `<div id="gh-noaccess-auth" class="gh-mt-10"></div>` : ''}
      </div>
    `;
  };

  const renderEmbedCard = (): string => {
    const repo = state.repo;
    if (!repo) {
      if (state.noAccess) return renderNoAccessView();
      if (state.configuring) return renderSetupView();
      return `<div class="gh-empty taro-muted">${state.loadingRepo ? 'Loading repository...' : escapeHtml(state.repoError || 'Unavailable')}</div>`;
    }
    const latestRun = state.runs[0];
    const ciHtml = latestRun ? ciStatusPill(latestRun.status, latestRun.conclusion) : '';
    const lenses: Array<[EmbedLensId, string]> = [
      ['overview', 'Overview'],
      ['commits', 'Commits'],
      ['prs', 'PRs'],
      ['issues', 'Issues'],
      ['actions', 'CI'],
    ];

    let body = '';
    if (state.embedLens === 'overview') {
      body = `
        <div class="gh-kpi-mini">
          <span><strong>${formatCompactNumber(repo.stargazers_count)}</strong> stars</span>
          <span><strong>${formatCompactNumber(repo.forks_count)}</strong> forks</span>
          <span><strong>${repo.open_issues_count}</strong> open</span>
          <span><strong>${state.branches.length}</strong> branches</span>
        </div>
        ${renderLanguageBar(state.languages)}
        <div class="gh-mt-8">${renderCommitPulseSvg(state.activityWeeks, 56)}</div>
      `;
    } else if (state.embedLens === 'commits') {
      body = `
        <div class="gh-list">
          ${state.graphCommits
            .slice(0, 5)
            .map((c) => `
              <div class="gh-list-row">
                <div class="gh-list-main">
                  <button type="button" class="gh-row-title-btn" data-ext-url="${escapeHtml(c.html_url)}">
                    <code class="gh-sha">${shortSha(c.sha)}</code>
                    <span>${escapeHtml(firstLine(c.commit.message))}</span>
                  </button>
                  <div class="gh-row-sub taro-muted">${escapeHtml(c.author?.login || c.commit.author.name)} · ${relativeTime(c.commit.author.date)}</div>
                </div>
              </div>
            `)
            .join('')}
        </div>
      `;
    } else if (state.embedLens === 'prs') {
      body = state.loadingPrs
        ? '<div class="gh-empty taro-muted">Loading pull requests...</div>'
        : state.prs.length
          ? `<div class="gh-list">${state.prs
              .slice(0, 5)
              .map((pr) => `
                <div class="gh-list-row">
                  <div class="gh-list-main">
                    <button type="button" class="gh-row-title-btn" data-ext-url="${escapeHtml(pr.html_url)}">
                      <span class="gh-num">#${pr.number}</span>
                      <span>${escapeHtml(pr.title)}</span>
                    </button>
                    <div class="gh-row-sub taro-muted">${escapeHtml(pr.head.ref)} -> ${escapeHtml(pr.base.ref)} · ${relativeTime(pr.updated_at)}</div>
                  </div>
                </div>
              `)
              .join('')}</div>`
          : '<div class="gh-empty taro-muted">No open pull requests.</div>';
    } else if (state.embedLens === 'issues') {
      body = state.loadingIssues
        ? '<div class="gh-empty taro-muted">Loading issues...</div>'
        : state.issues.length
          ? `<div class="gh-list">${state.issues
              .slice(0, 5)
              .map((iss) => `
                <div class="gh-list-row">
                  <div class="gh-list-main">
                    <button type="button" class="gh-row-title-btn" data-ext-url="${escapeHtml(iss.html_url)}">
                      <span class="gh-num">#${iss.number}</span>
                      <span>${escapeHtml(iss.title)}</span>
                    </button>
                    <div class="gh-row-sub taro-muted">${iss.labels.slice(0, 3).map((l) => renderLabelPill(l.name, l.color)).join(' ')} ${relativeTime(iss.updated_at)}</div>
                  </div>
                </div>
              `)
              .join('')}</div>`
          : '<div class="gh-empty taro-muted">No open issues.</div>';
    } else {
      body = state.runs.length
        ? `<div class="gh-list">${state.runs
            .slice(0, 5)
            .map((r) => `
              <div class="gh-list-row">
                <div class="gh-list-main">
                  <button type="button" class="gh-row-title-btn" data-ext-url="${escapeHtml(r.html_url)}">
                    <span>${escapeHtml(r.display_title || r.name || 'Workflow')}</span>
                  </button>
                  <div class="gh-row-sub taro-muted">${escapeHtml(r.head_branch || '')} · ${relativeTime(r.created_at)}</div>
                </div>
                ${ciStatusPill(r.status, r.conclusion)}
              </div>
            `)
            .join('')}</div>`
        : '<div class="gh-empty taro-muted">No recent Actions runs.</div>';
    }

    return `
      <div class="gh-embed">
        <div class="gh-embed-head">
          <div class="gh-embed-title">
            ${renderGitHubMarkSvg(15)}
            <button type="button" class="gh-row-title-btn gh-strong" data-ext-url="${escapeHtml(repo.html_url)}">${escapeHtml(repo.full_name)}</button>
            ${repo.private ? '<span class="gh-pill gh-pill-private">Private</span>' : ''}
            ${ciHtml}
          </div>
          <div class="gh-tabs gh-tabs-compact">
            ${lenses.map(([id, label]) => `<button type="button" class="gh-tab ${state.embedLens === id ? 'is-active' : ''}" data-embed-lens="${id}">${label}</button>`).join('')}
          </div>
        </div>
        <div class="gh-embed-body">${body}</div>
      </div>
    `;
  };

  const renderOverviewTab = (repo: GitHubRepo): string => {
    const kpis = [
      { label: 'Stars', val: formatCompactNumber(repo.stargazers_count) },
      { label: 'Forks', val: formatCompactNumber(repo.forks_count) },
      { label: 'Open', val: formatCompactNumber(repo.open_issues_count) },
      { label: 'Branches', val: String(state.branches.length) },
      { label: 'Licence', val: repo.license?.spdx_id || 'None' },
      { label: 'Size', val: formatKb(repo.size) },
    ];
    return `
      <div class="gh-overview">
        <div class="taro-card gh-summary-card">
          ${repo.description ? `<p class="gh-repo-desc">${escapeHtml(repo.description)}</p>` : ''}
          ${repo.topics?.length ? `<div class="gh-topics">${repo.topics.map((t) => `<span class="gh-topic-pill">${escapeHtml(t)}</span>`).join('')}</div>` : ''}
          <div class="gh-kpi-strip">
            ${kpis.map((k) => `<div class="gh-kpi-cell"><span class="gh-kpi-val">${escapeHtml(k.val)}</span><span class="gh-kpi-label">${escapeHtml(k.label)}</span></div>`).join('')}
          </div>
        </div>

        <div class="gh-stats-grid">
          <div class="taro-card">
            <div class="gh-section-head">
              <h3 class="gh-section-title">Commit activity</h3>
              ${state.activityComputing ? `<button type="button" class="gh-link-btn" id="gh-retry-stats">Computing stats · Retry</button>` : ''}
            </div>
            ${renderCommitPulseSvg(state.activityWeeks, 92)}
          </div>
          <div class="taro-card">
            <h3 class="gh-section-title">Commits by weekday</h3>
            ${renderWeekdayHeatmap(state.activityWeeks)}
          </div>
        </div>

        <div class="gh-stats-grid">
          <div class="taro-card">
            <h3 class="gh-section-title">Languages</h3>
            ${renderLanguageBar(state.languages)}
          </div>
          <div class="taro-card">
            <h3 class="gh-section-title">Top contributors</h3>
            ${renderContributorsList(state.contributors, state.graphCommits)}
          </div>
        </div>

        <div class="taro-card gh-readme-card">
          <div class="gh-readme-head">
            <span class="gh-readme-label">README.md</span>
            <button type="button" class="taro-btn gh-btn-xs" id="gh-toggle-readme">${state.showReadme ? 'Collapse' : 'Expand'}</button>
          </div>
          ${state.showReadme
            ? `<div class="gh-readme-body">${
                state.readmeLoaded
                  ? (state.readme ? renderMarkdown(state.readme) : '<div class="taro-muted gh-small">No README found in default branch.</div>')
                  : '<div class="taro-muted gh-small">Loading README...</div>'
              }</div>`
            : ''}
        </div>
      </div>
    `;
  };

  const renderGraphTab = (repo: GitHubRepo): string => {
    const query = state.graphSearch.trim().toLowerCase();
    const visibleCommits = query
      ? state.graphCommits.filter((c) =>
          c.sha.toLowerCase().includes(query) ||
          c.commit.message.toLowerCase().includes(query) ||
          (c.author?.login || c.commit.author.name || '').toLowerCase().includes(query)
        )
      : state.graphCommits;
    const rows = buildGitGraph(visibleCommits, state.branches, state.tags, repo.default_branch);

    const detailHtml = state.selectedCommitSha
      ? renderCommitInspector(repo)
      : '';

    return `
      <div class="gh-toolbar">
        <select id="gh-graph-branch" class="taro-input gh-select-sm">
          <option value="all" ${state.graphMode === 'all' ? 'selected' : ''}>All active branches (merged graph)</option>
          ${state.branches
            .map((b) => `<option value="${escapeHtml(b.name)}" ${state.graphMode === b.name ? 'selected' : ''}>Branch: ${escapeHtml(b.name)}</option>`)
            .join('')}
        </select>
        <input id="gh-graph-search" class="taro-input gh-search-sm" placeholder="Filter by message, author, or SHA..." value="${escapeHtml(state.graphSearch)}" />
        <button type="button" class="taro-btn gh-btn-sm" id="gh-graph-reload" ${state.loadingGraph ? 'disabled' : ''}>
          ${state.loadingGraph ? 'Loading...' : 'Refresh graph'}
        </button>
      </div>

      <div class="gh-split ${state.selectedCommitSha ? 'has-detail' : ''}">
        <div class="taro-card gh-graph-card">
          ${rows.length === 0 ? `<div class="gh-empty taro-muted">${state.loadingGraph ? 'Building branch graph...' : 'No matching commits.'}</div>` : ''}
          <div class="gh-graph-list">
            ${rows
              .map((row) => {
                const c = row.commit;
                const selected = c.sha === state.selectedCommitSha;
                const author = c.author?.login || c.commit.author.name || 'unknown';
                return `
                  <div class="gh-graph-row ${selected ? 'is-selected' : ''}" data-commit-sha="${escapeHtml(c.sha)}">
                    <div class="gh-graph-rail">${renderGraphRowSvg(row, 42, 14)}</div>
                    <div class="gh-graph-body">
                      <div class="gh-graph-msg">
                        ${renderRefBadges(row.refs)}
                        <span class="gh-commit-subject">${escapeHtml(firstLine(c.commit.message))}</span>
                      </div>
                      <div class="gh-row-sub taro-muted">
                        ${renderAvatarBadge(author, 16)}
                        <span>${escapeHtml(author)}</span>
                        <code class="gh-sha">${shortSha(c.sha)}</code>
                        <span>${relativeTime(c.commit.author.date)}</span>
                        ${row.isMerge ? '<span class="gh-pill">merge</span>' : ''}
                      </div>
                    </div>
                  </div>
                `;
              })
              .join('')}
          </div>
          <div class="gh-graph-foot">
            <button type="button" class="taro-btn gh-btn-sm" id="gh-graph-more" ${state.loadingGraph ? 'disabled' : ''}>Load more commits</button>
          </div>
        </div>
        ${detailHtml}
      </div>
    `;
  };

  const renderCommitInspector = (repo: GitHubRepo): string => {
    if (state.loadingCommitDetail || !state.selectedCommitDetail) {
      return `<div class="taro-card gh-detail-pane"><div class="gh-empty taro-muted">Loading commit diff...</div></div>`;
    }
    const c = state.selectedCommitDetail;
    const author = c.author?.login || c.commit.author.name;
    const files = c.files || [];
    const verified = c.commit.verification?.verified;
    return `
      <div class="taro-card gh-detail-pane">
        <div class="gh-detail-head">
          <div>
            <div class="gh-strong">${escapeHtml(firstLine(c.commit.message))}</div>
            <div class="gh-row-sub taro-muted">
              ${renderAvatarBadge(author, 18)}
              <span>${escapeHtml(author)}</span>
              <code class="gh-sha">${shortSha(c.sha)}</code>
              <span>${formatShortDate(c.commit.author.date)}</span>
              ${verified ? '<span class="gh-pill gh-pill-ok">Verified</span>' : ''}
            </div>
          </div>
          <div class="gh-row-inline">
            <button type="button" class="taro-btn gh-btn-xs" id="gh-commit-to-note">Save Note</button>
            <button type="button" class="taro-btn gh-btn-xs" data-ext-url="${escapeHtml(c.html_url)}">GitHub</button>
            <button type="button" class="taro-btn gh-btn-xs" id="gh-close-commit">Close</button>
          </div>
        </div>
        ${c.commit.message.includes('\n') ? `<pre class="gh-commit-fullmsg">${escapeHtml(c.commit.message)}</pre>` : ''}
        <div class="gh-diff-stats">
          <span><strong>${files.length}</strong> file(s) changed</span>
          ${c.stats ? `<span class="gh-add">+${c.stats.additions}</span> <span class="gh-del">-${c.stats.deletions}</span>` : ''}
          <span class="taro-muted">Parents: ${c.parents.map((p) => shortSha(p.sha)).join(', ') || 'root'}</span>
        </div>
        <div class="gh-files-diff-list">
          ${files
            .slice(0, 30)
            .map((f, idx) => `
              <details class="gh-file-diff" ${idx < 4 ? 'open' : ''}>
                <summary class="gh-file-diff-head">
                  <span class="gh-file-status gh-st-${escapeHtml(f.status)}">${escapeHtml(f.status)}</span>
                  <code class="gh-file-name">${escapeHtml(f.filename)}</code>
                  <span class="gh-file-delta"><span class="gh-add">+${f.additions}</span> <span class="gh-del">-${f.deletions}</span></span>
                </summary>
                ${renderUnifiedDiffHtml(f.patch, f.filename, 180)}
              </details>
            `)
            .join('')}
        </div>
        <div class="taro-muted gh-small gh-mt-8">Repo: ${escapeHtml(repo.full_name)}</div>
      </div>
    `;
  };

  const renderBranchesTab = (repo: GitHubRepo): string => {
    const refOptions = [
      ...state.branches.map((b) => b.name),
      ...state.tags.slice(0, 15).map((t) => t.name),
    ];
    return `
      <div class="gh-branches-wrap">
        <div class="taro-card">
          <h3 class="gh-section-title">Compare branches or tags</h3>
          <div class="gh-toolbar">
            <select id="gh-cmp-base" class="taro-input gh-select-sm">
              ${refOptions.map((r) => `<option value="${escapeHtml(r)}" ${state.compareBase === r ? 'selected' : ''}>base: ${escapeHtml(r)}</option>`).join('')}
            </select>
            <span class="taro-muted">...</span>
            <select id="gh-cmp-head" class="taro-input gh-select-sm">
              ${refOptions.map((r) => `<option value="${escapeHtml(r)}" ${state.compareHead === r ? 'selected' : ''}>head: ${escapeHtml(r)}</option>`).join('')}
            </select>
            <button type="button" class="taro-btn taro-btn-primary gh-btn-sm" id="gh-run-compare" ${state.loadingCompare ? 'disabled' : ''}>
              ${state.loadingCompare ? 'Comparing...' : 'Compare'}
            </button>
            ${state.compareResult ? `<button type="button" class="taro-btn gh-btn-sm" id="gh-cmp-changelog">Draft changelog Note</button>` : ''}
          </div>
          ${state.compareResult ? `
            <div class="gh-compare-res">
              <div class="gh-row-sub">
                <span class="gh-pill">${escapeHtml(state.compareResult.status)}</span>
                <span><strong>${state.compareResult.ahead_by}</strong> ahead, <strong>${state.compareResult.behind_by}</strong> behind</span>
                <span><strong>${state.compareResult.total_commits}</strong> commit(s), <strong>${state.compareResult.files?.length ?? 0}</strong> file(s)</span>
                <button type="button" class="gh-link-btn" data-ext-url="${escapeHtml(state.compareResult.html_url)}">Open on GitHub</button>
              </div>
              <div class="gh-list gh-mt-8">
                ${state.compareResult.commits
                  .slice(0, 15)
                  .map((c) => `
                    <div class="gh-list-row">
                      <div class="gh-list-main">
                        <span class="gh-sha">${shortSha(c.sha)}</span>
                        <span>${escapeHtml(firstLine(c.commit.message))}</span>
                      </div>
                      <span class="taro-muted gh-small">${relativeTime(c.commit.author.date)}</span>
                    </div>
                  `)
                  .join('')}
              </div>
            </div>
          ` : ''}
        </div>

        <div class="gh-stats-grid">
          <div class="taro-card">
            <h3 class="gh-section-title">Branches (${state.branches.length})</h3>
            <div class="gh-list">
              ${state.branches
                .map((b) => {
                  const ab = state.branchAheadBehind[b.name];
                  const isDef = b.name === repo.default_branch;
                  return `
                    <div class="gh-list-row">
                      <div class="gh-list-main">
                        <div class="gh-row-inline">
                          <code class="gh-strong">${escapeHtml(b.name)}</code>
                          ${isDef ? '<span class="gh-pill gh-pill-ok">default</span>' : ''}
                          ${b.protected ? '<span class="gh-pill">protected</span>' : ''}
                        </div>
                        <div class="gh-row-sub taro-muted">
                          <code class="gh-sha">${shortSha(b.commit.sha)}</code>
                          ${ab ? `<span>+${ab.ahead} / -${ab.behind} vs ${escapeHtml(repo.default_branch)}</span>` : ''}
                        </div>
                      </div>
                      <div class="gh-row-inline">
                        <button type="button" class="taro-btn gh-btn-xs" data-branch-graph="${escapeHtml(b.name)}">Graph</button>
                        <button type="button" class="taro-btn gh-btn-xs" data-branch-code="${escapeHtml(b.name)}">Code</button>
                      </div>
                    </div>
                  `;
                })
                .join('')}
            </div>
          </div>

          <div class="taro-card">
            <div class="gh-section-head">
              <h3 class="gh-section-title">Milestones &amp; Releases</h3>
              <button type="button" class="taro-btn gh-btn-xs" id="gh-sync-ms-btn">Sync to Calendar</button>
            </div>
            ${state.milestones.length ? `
              <div class="gh-subhead">Milestones</div>
              <div class="gh-list">
                ${state.milestones
                  .slice(0, 8)
                  .map((m) => {
                    const total = m.open_issues + m.closed_issues;
                    const pct = total > 0 ? Math.round((m.closed_issues / total) * 100) : 0;
                    return `
                      <div class="gh-ms-row">
                        <div class="gh-ms-top">
                          <button type="button" class="gh-row-title-btn gh-strong" data-ext-url="${escapeHtml(m.html_url)}">${escapeHtml(m.title)}</button>
                          <span class="taro-muted gh-small">${pct}% (${m.closed_issues}/${total})</span>
                        </div>
                        <div class="gh-contrib-bar"><span style="width:${pct}%"></span></div>
                        <div class="taro-muted gh-small">${m.due_on ? `Due ${formatShortDate(m.due_on)}` : 'No due date'} · ${m.state}</div>
                      </div>
                    `;
                  })
                  .join('')}
              </div>
            ` : '<div class="taro-muted gh-small">No milestones.</div>'}

            ${state.releases.length ? `
              <div class="gh-subhead gh-mt-10">Releases</div>
              <div class="gh-list">
                ${state.releases
                  .slice(0, 8)
                  .map((rel) => `
                    <details class="gh-release-item">
                      <summary class="gh-list-row">
                        <div class="gh-list-main">
                          <span class="gh-strong">${escapeHtml(rel.name || rel.tag_name)}</span>
                          <span class="gh-pill">${escapeHtml(rel.tag_name)}</span>
                          ${rel.prerelease ? '<span class="gh-pill">pre</span>' : ''}
                        </div>
                        <span class="taro-muted gh-small">${formatShortDate(rel.published_at || rel.created_at)}</span>
                      </summary>
                      <div class="gh-release-body">
                        ${renderMarkdown(rel.body)}
                        <button type="button" class="gh-link-btn gh-mt-8" data-ext-url="${escapeHtml(rel.html_url)}">Open release on GitHub</button>
                      </div>
                    </details>
                  `)
                  .join('')}
              </div>
            ` : ''}
          </div>
        </div>
      </div>
    `;
  };

  const renderCodeTab = (repo: GitHubRepo): string => {
    const filter = state.codeFilter.trim().toLowerCase();
    const prefix = state.codePath ? `${state.codePath}/` : '';
    let entries: Array<{ name: string; fullPath: string; type: 'tree' | 'blob'; size?: number }> = [];

    if (filter) {
      entries = state.codeTree
        .filter((e) => e.type === 'blob' && e.path.toLowerCase().includes(filter))
        .slice(0, 80)
        .map((e) => ({ name: e.path, fullPath: e.path, type: 'blob', size: e.size }));
    } else {
      const seen = new Set<string>();
      for (const e of state.codeTree) {
        if (!e.path.startsWith(prefix)) continue;
        const rest = e.path.slice(prefix.length);
        const slash = rest.indexOf('/');
        if (slash === -1) {
          const type = e.type === 'tree' ? 'tree' : 'blob';
          if (!seen.has(e.path)) {
            seen.add(e.path);
            entries.push({ name: rest, fullPath: e.path, type, size: e.size });
          }
        } else {
          const dirName = rest.slice(0, slash);
          const dirFull = `${prefix}${dirName}`;
          if (!seen.has(dirFull)) {
            seen.add(dirFull);
            entries.push({ name: dirName, fullPath: dirFull, type: 'tree' });
          }
        }
      }
      entries.sort((a, b) => (a.type !== b.type ? (a.type === 'tree' ? -1 : 1) : a.name.localeCompare(b.name)));
    }

    const crumbs = state.codePath ? state.codePath.split('/') : [];
    const isMd = Boolean(state.selectedFile && /\.md$/i.test(state.selectedFile));

    return `
      <div class="gh-toolbar">
        <select id="gh-code-ref" class="taro-input gh-select-sm">
          ${state.branches
            .map((b) => `<option value="${escapeHtml(b.name)}" ${(state.codeRef || repo.default_branch) === b.name ? 'selected' : ''}>${escapeHtml(b.name)}</option>`)
            .join('')}
        </select>
        <input id="gh-code-filter" class="taro-input gh-search-sm" placeholder="Find file by path..." value="${escapeHtml(state.codeFilter)}" />
        ${state.codeTreeTruncated ? '<span class="taro-muted gh-small">Tree truncated by GitHub</span>' : ''}
      </div>

      <div class="gh-code-layout">
        <div class="taro-card gh-tree-pane">
          <div class="gh-breadcrumbs">
            <button type="button" class="gh-crumb" data-code-dir="">${escapeHtml(repo.name)}</button>
            ${crumbs
              .map((part, idx) => {
                const dir = crumbs.slice(0, idx + 1).join('/');
                return `<span>/</span><button type="button" class="gh-crumb" data-code-dir="${escapeHtml(dir)}">${escapeHtml(part)}</button>`;
              })
              .join('')}
          </div>
          <div class="gh-tree-list">
            ${state.codePath && !filter ? `<button type="button" class="gh-tree-item" data-code-dir="${escapeHtml(crumbs.slice(0, -1).join('/'))}">.. (up)</button>` : ''}
            ${entries
              .map((e) => `
                <button type="button" class="gh-tree-item ${state.selectedFile === e.fullPath ? 'is-selected' : ''}" data-code-type="${e.type}" data-code-path="${escapeHtml(e.fullPath)}">
                  <span class="gh-tree-kind">${e.type === 'tree' ? '📁' : '📄'}</span>
                  <span class="gh-tree-name">${escapeHtml(e.name)}</span>
                  ${e.size ? `<span class="taro-muted gh-small">${formatBytes(e.size)}</span>` : ''}
                </button>
              `)
              .join('')}
            ${!entries.length ? '<div class="gh-empty taro-muted">No files match.</div>' : ''}
          </div>
        </div>

        <div class="taro-card gh-file-pane">
          ${state.selectedFile ? `
            <div class="gh-detail-head">
              <code class="gh-strong">${escapeHtml(state.selectedFile)}</code>
              <div class="gh-row-inline">
                ${isMd ? `<button type="button" class="taro-btn gh-btn-xs" id="gh-toggle-md-view">${state.renderMdPreview ? 'Raw code' : 'Rendered'}</button>` : ''}
                <button type="button" class="taro-btn gh-btn-xs" id="gh-copy-file">Copy</button>
                <button type="button" class="taro-btn gh-btn-xs" id="gh-file-to-note">Save to Note</button>
              </div>
            </div>
            ${state.loadingFile
              ? '<div class="gh-empty taro-muted">Loading file...</div>'
              : isMd && state.renderMdPreview
                ? renderMarkdown(state.selectedFileContent)
                : renderCodeViewerHtml(state.selectedFileContent || '', state.selectedFile)}
          ` : '<div class="gh-empty taro-muted">Select a file from the repository tree to inspect its contents.</div>'}
        </div>
      </div>
    `;
  };

  const renderIssuesTab = (repo: GitHubRepo): string => {
    const allLabels = new Set<string>();
    for (const iss of state.issues) {
      for (const l of iss.labels) allLabels.add(l.name);
    }
    const q = state.issueSearch.trim().toLowerCase();
    const filtered = state.issues.filter((iss) => {
      if (state.issueLabelFilter && !iss.labels.some((l) => l.name === state.issueLabelFilter)) return false;
      if (q && !iss.title.toLowerCase().includes(q) && !String(iss.number).includes(q)) return false;
      return true;
    });

    const selected = state.selectedIssueNum ? state.issues.find((i) => i.number === state.selectedIssueNum) : null;

    return `
      <div class="gh-toolbar">
        <select id="gh-issue-state" class="taro-input gh-select-xs">
          <option value="open" ${state.issueState === 'open' ? 'selected' : ''}>Open</option>
          <option value="closed" ${state.issueState === 'closed' ? 'selected' : ''}>Closed</option>
          <option value="all" ${state.issueState === 'all' ? 'selected' : ''}>All</option>
        </select>
        <select id="gh-issue-label" class="taro-input gh-select-xs">
          <option value="">All labels</option>
          ${[...allLabels].sort().map((l) => `<option value="${escapeHtml(l)}" ${state.issueLabelFilter === l ? 'selected' : ''}>${escapeHtml(l)}</option>`).join('')}
        </select>
        <input id="gh-issue-search" class="taro-input gh-search-sm" placeholder="Filter issues..." value="${escapeHtml(state.issueSearch)}" />
        ${state.signedIn ? `<button type="button" class="taro-btn taro-btn-primary gh-btn-sm" id="gh-new-issue-toggle">${state.showNewIssueForm ? 'Cancel' : '+ New issue'}</button>` : ''}
      </div>

      ${state.showNewIssueForm ? `
        <form id="gh-new-issue-form" class="taro-card gh-form-card">
          <input id="gh-new-issue-title" class="taro-input" placeholder="Issue title" required />
          <textarea id="gh-new-issue-body" class="taro-input" rows="4" placeholder="Description in Markdown (optional)"></textarea>
          <div class="gh-row-inline">
            <input id="gh-new-issue-labels" class="taro-input" placeholder="Labels (comma-separated, optional)" />
            <button type="submit" class="taro-btn taro-btn-primary gh-btn-sm">Create issue</button>
          </div>
        </form>
      ` : ''}

      <div class="gh-split ${selected ? 'has-detail' : ''}">
        <div class="taro-card">
          ${state.loadingIssues ? '<div class="gh-empty taro-muted">Loading issues...</div>' : ''}
          ${!state.loadingIssues && !filtered.length ? '<div class="gh-empty taro-muted">No matching issues.</div>' : ''}
          <div class="gh-list">
            ${filtered
              .map((iss) => `
                <div class="gh-list-row ${iss.number === state.selectedIssueNum ? 'is-selected' : ''}" data-issue-num="${iss.number}">
                  <div class="gh-list-main">
                    <div class="gh-row-title">
                      <span class="gh-state-dot ${iss.state === 'open' ? 'is-open' : 'is-closed'}"></span>
                      <span class="gh-num">#${iss.number}</span>
                      <span class="gh-strong">${escapeHtml(iss.title)}</span>
                    </div>
                    <div class="gh-row-sub taro-muted">
                      ${iss.labels.slice(0, 4).map((l) => renderLabelPill(l.name, l.color)).join('')}
                      ${iss.milestone ? `<span class="gh-pill">${escapeHtml(iss.milestone.title)}</span>` : ''}
                      <span>${escapeHtml(iss.user?.login || '')} · ${relativeTime(iss.updated_at)}</span>
                      ${iss.comments ? `<span>${iss.comments} comments</span>` : ''}
                    </div>
                  </div>
                </div>
              `)
              .join('')}
          </div>
        </div>

        ${selected ? `
          <div class="taro-card gh-detail-pane">
            <div class="gh-detail-head">
              <div>
                <div class="gh-strong"><span class="gh-num">#${selected.number}</span> ${escapeHtml(selected.title)}</div>
                <div class="gh-row-sub taro-muted">
                  <span class="gh-pill ${selected.state === 'open' ? 'gh-pill-ok' : ''}">${selected.state}</span>
                  <span>Opened by ${escapeHtml(selected.user?.login || 'unknown')} · ${relativeTime(selected.created_at)}</span>
                </div>
              </div>
              <div class="gh-row-inline">
                <button type="button" class="taro-btn gh-btn-xs" id="gh-issue-to-task">+ Task</button>
                <button type="button" class="taro-btn gh-btn-xs" id="gh-issue-to-note">Note</button>
                ${state.signedIn ? `<button type="button" class="taro-btn gh-btn-xs" id="gh-issue-toggle-state">${selected.state === 'open' ? 'Close' : 'Reopen'}</button>` : ''}
                <button type="button" class="taro-btn gh-btn-xs" data-ext-url="${escapeHtml(selected.html_url)}">GitHub</button>
                <button type="button" class="taro-btn gh-btn-xs" id="gh-close-issue-pane">✕</button>
              </div>
            </div>
            ${selected.labels.length ? `<div class="gh-topics">${selected.labels.map((l) => renderLabelPill(l.name, l.color)).join('')}</div>` : ''}
            <div class="gh-detail-body">${renderMarkdown(selected.body)}</div>

            <div class="gh-subhead gh-mt-10">Comments (${state.selectedIssueComments.length})</div>
            ${state.loadingIssueDetail ? '<div class="taro-muted gh-small">Loading comments...</div>' : ''}
            <div class="gh-comments">
              ${state.selectedIssueComments
                .map((cm) => `
                  <div class="gh-comment">
                    <div class="gh-row-sub taro-muted">
                      ${renderAvatarBadge(cm.user?.login || 'user', 18)}
                      <span class="gh-strong">${escapeHtml(cm.user?.login || 'user')}</span>
                      <span>${relativeTime(cm.created_at)}</span>
                    </div>
                    ${renderMarkdown(cm.body)}
                  </div>
                `)
                .join('')}
            </div>

            ${state.signedIn ? `
              <form id="gh-issue-comment-form" class="gh-mt-10">
                <textarea id="gh-issue-comment-input" class="taro-input" rows="3" placeholder="Write a comment on ${escapeHtml(repo.full_name)}#${selected.number}..."></textarea>
                <div class="gh-row-inline gh-mt-8">
                  <button type="submit" class="taro-btn taro-btn-primary gh-btn-sm">Post comment</button>
                </div>
              </form>
            ` : ''}
          </div>
        ` : ''}
      </div>
    `;
  };

  const renderPrsTab = (): string => {
    const q = state.prSearch.trim().toLowerCase();
    const filtered = state.prs.filter((p) => {
      if (q && !p.title.toLowerCase().includes(q) && !String(p.number).includes(q) && !p.head.ref.toLowerCase().includes(q)) return false;
      return true;
    });
    const detail = state.selectedPrDetail;

    return `
      <div class="gh-toolbar">
        <select id="gh-pr-state" class="taro-input gh-select-xs">
          <option value="open" ${state.prState === 'open' ? 'selected' : ''}>Open</option>
          <option value="closed" ${state.prState === 'closed' ? 'selected' : ''}>Closed / Merged</option>
          <option value="all" ${state.prState === 'all' ? 'selected' : ''}>All</option>
        </select>
        <input id="gh-pr-search" class="taro-input gh-search-sm" placeholder="Filter pull requests or branches..." value="${escapeHtml(state.prSearch)}" />
      </div>

      <div class="gh-split ${state.selectedPrNum ? 'has-detail' : ''}">
        <div class="taro-card">
          ${state.loadingPrs ? '<div class="gh-empty taro-muted">Loading pull requests...</div>' : ''}
          ${!state.loadingPrs && !filtered.length ? '<div class="gh-empty taro-muted">No matching pull requests.</div>' : ''}
          <div class="gh-list">
            ${filtered
              .map((pr) => {
                const badge = pr.merged_at
                  ? '<span class="gh-pill gh-pill-merged">merged</span>'
                  : pr.draft
                    ? '<span class="gh-pill">draft</span>'
                    : pr.state === 'open'
                      ? '<span class="gh-pill gh-pill-ok">open</span>'
                      : '<span class="gh-pill">closed</span>';
                return `
                  <div class="gh-list-row ${pr.number === state.selectedPrNum ? 'is-selected' : ''}" data-pr-num="${pr.number}">
                    <div class="gh-list-main">
                      <div class="gh-row-title">
                        ${badge}
                        <span class="gh-num">#${pr.number}</span>
                        <span class="gh-strong">${escapeHtml(pr.title)}</span>
                      </div>
                      <div class="gh-row-sub taro-muted">
                        <code>${escapeHtml(pr.head.ref)}</code> → <code>${escapeHtml(pr.base.ref)}</code>
                        <span>· ${escapeHtml(pr.user?.login || '')} · ${relativeTime(pr.updated_at)}</span>
                      </div>
                    </div>
                  </div>
                `;
              })
              .join('')}
          </div>
        </div>

        ${state.selectedPrNum ? `
          <div class="taro-card gh-detail-pane">
            ${state.loadingPrDetail || !detail ? '<div class="gh-empty taro-muted">Loading pull request details...</div>' : `
              <div class="gh-detail-head">
                <div>
                  <div class="gh-strong"><span class="gh-num">#${detail.number}</span> ${escapeHtml(detail.title)}</div>
                  <div class="gh-row-sub taro-muted">
                    <code>${escapeHtml(detail.head.ref)}</code> → <code>${escapeHtml(detail.base.ref)}</code>
                    <span class="gh-add">+${detail.additions ?? 0}</span>
                    <span class="gh-del">-${detail.deletions ?? 0}</span>
                    <span>${detail.changed_files ?? state.selectedPrFiles.length} file(s)</span>
                  </div>
                </div>
                <div class="gh-row-inline">
                  <button type="button" class="taro-btn gh-btn-xs" id="gh-pr-to-task">+ Review task</button>
                  <button type="button" class="taro-btn gh-btn-xs" data-ext-url="${escapeHtml(detail.html_url)}">GitHub</button>
                  <button type="button" class="taro-btn gh-btn-xs" id="gh-close-pr-pane">✕</button>
                </div>
              </div>

              <div class="gh-tabs gh-tabs-compact gh-mt-8">
                <button type="button" class="gh-tab ${state.selectedPrSubTab === 'overview' ? 'is-active' : ''}" data-pr-sub="overview">Conversation (${state.selectedPrComments.length})</button>
                <button type="button" class="gh-tab ${state.selectedPrSubTab === 'files' ? 'is-active' : ''}" data-pr-sub="files">Files (${state.selectedPrFiles.length})</button>
                <button type="button" class="gh-tab ${state.selectedPrSubTab === 'checks' ? 'is-active' : ''}" data-pr-sub="checks">Checks (${state.selectedPrChecks.length})</button>
              </div>

              ${state.selectedPrSubTab === 'overview' ? `
                <div class="gh-detail-body gh-mt-8">${renderMarkdown(detail.body)}</div>
                <div class="gh-comments gh-mt-10">
                  ${state.selectedPrComments
                    .map((cm) => `
                      <div class="gh-comment">
                        <div class="gh-row-sub taro-muted">
                          ${renderAvatarBadge(cm.user?.login || 'user', 18)}
                          <span class="gh-strong">${escapeHtml(cm.user?.login || 'user')}</span>
                          <span>${relativeTime(cm.created_at)}</span>
                        </div>
                        ${renderMarkdown(cm.body)}
                      </div>
                    `)
                    .join('')}
                </div>
                ${state.signedIn ? `
                  <form id="gh-pr-comment-form" class="gh-mt-10">
                    <textarea id="gh-pr-comment-input" class="taro-input" rows="3" placeholder="Leave a review comment..."></textarea>
                    <button type="submit" class="taro-btn taro-btn-primary gh-btn-sm gh-mt-8">Post comment</button>
                  </form>
                ` : ''}
              ` : state.selectedPrSubTab === 'files' ? `
                <div class="gh-files-diff-list gh-mt-8">
                  ${state.selectedPrFiles
                    .slice(0, 30)
                    .map((f, idx) => `
                      <details class="gh-file-diff" ${idx < 3 ? 'open' : ''}>
                        <summary class="gh-file-diff-head">
                          <span class="gh-file-status gh-st-${escapeHtml(f.status)}">${escapeHtml(f.status)}</span>
                          <code class="gh-file-name">${escapeHtml(f.filename)}</code>
                          <span class="gh-file-delta"><span class="gh-add">+${f.additions}</span> <span class="gh-del">-${f.deletions}</span></span>
                        </summary>
                        ${renderUnifiedDiffHtml(f.patch, f.filename, 180)}
                      </details>
                    `)
                    .join('')}
                </div>
              ` : `
                <div class="gh-list gh-mt-8">
                  ${!state.selectedPrChecks.length ? '<div class="gh-empty taro-muted">No CI check runs reported for this commit.</div>' : ''}
                  ${state.selectedPrChecks
                    .map((ck) => `
                      <div class="gh-list-row">
                        <div class="gh-list-main">
                          <span class="gh-strong">${escapeHtml(ck.name)}</span>
                        </div>
                        <div class="gh-row-inline">
                          ${ciStatusPill(ck.status, ck.conclusion)}
                          ${ck.html_url ? `<button type="button" class="taro-btn gh-btn-xs" data-ext-url="${escapeHtml(ck.html_url)}">Logs</button>` : ''}
                        </div>
                      </div>
                    `)
                    .join('')}
                </div>
              `}
            `}
          </div>
        ` : ''}
      </div>
    `;
  };

  const renderActionsTab = (): string => {
    return `
      <div class="gh-toolbar">
        <select id="gh-runs-branch" class="taro-input gh-select-sm">
          <option value="">All branches</option>
          ${state.branches.map((b) => `<option value="${escapeHtml(b.name)}" ${state.runsBranch === b.name ? 'selected' : ''}>${escapeHtml(b.name)}</option>`).join('')}
        </select>
        <button type="button" class="taro-btn gh-btn-sm" id="gh-runs-reload" ${state.loadingRuns ? 'disabled' : ''}>
          ${state.loadingRuns ? 'Refreshing...' : 'Refresh runs'}
        </button>
      </div>
      <div class="taro-card">
        ${state.loadingRuns && !state.runs.length ? '<div class="gh-empty taro-muted">Loading Actions workflow runs...</div>' : ''}
        ${!state.loadingRuns && !state.runs.length ? '<div class="gh-empty taro-muted">No workflow runs found for this repository.</div>' : ''}
        <div class="gh-list">
          ${state.runs
            .map((run) => {
              const expanded = state.expandedRunId === run.id;
              const jobs = state.runJobs[run.id];
              const dur = formatDurationMs(run.run_started_at || run.created_at, run.updated_at);
              return `
                <div class="gh-run-item">
                  <div class="gh-list-row" data-run-id="${run.id}">
                    <div class="gh-list-main">
                      <div class="gh-row-title">
                        ${ciStatusPill(run.status, run.conclusion)}
                        <span class="gh-strong">${escapeHtml(run.display_title || run.name || 'Workflow')}</span>
                      </div>
                      <div class="gh-row-sub taro-muted">
                        <span>${escapeHtml(run.name || '')} #${run.run_number}</span>
                        ${run.head_branch ? `<code>${escapeHtml(run.head_branch)}</code>` : ''}
                        <code class="gh-sha">${shortSha(run.head_sha)}</code>
                        ${run.actor?.login ? `<span>by ${escapeHtml(run.actor.login)}</span>` : ''}
                        <span>${relativeTime(run.created_at)}${dur ? ` · ${dur}` : ''}</span>
                      </div>
                    </div>
                    <div class="gh-row-inline">
                      ${state.signedIn && run.conclusion === 'failure' ? `<button type="button" class="taro-btn gh-btn-xs" data-rerun-id="${run.id}">Re-run failed</button>` : ''}
                      <button type="button" class="taro-btn gh-btn-xs" data-ext-url="${escapeHtml(run.html_url)}">Logs</button>
                    </div>
                  </div>
                  ${expanded ? `
                    <div class="gh-run-jobs">
                      ${!jobs ? '<div class="taro-muted gh-small">Loading jobs...</div>' : jobs
                        .map((j) => `
                          <div class="gh-job-row">
                            <div class="gh-row-inline">
                              ${ciStatusPill(j.status, j.conclusion)}
                              <span class="gh-strong">${escapeHtml(j.name)}</span>
                              <span class="taro-muted gh-small">${formatDurationMs(j.started_at, j.completed_at)}</span>
                            </div>
                            ${j.steps?.length ? `
                              <div class="gh-job-steps">
                                ${j.steps
                                  .filter((st) => st.conclusion === 'failure' || st.status === 'in_progress')
                                  .slice(0, 6)
                                  .map((st) => `<div class="gh-step-row">${ciStatusPill(st.status, st.conclusion)} <span>${escapeHtml(st.name)}</span></div>`)
                                  .join('')}
                              </div>
                            ` : ''}
                          </div>
                        `)
                        .join('')}
                    </div>
                  ` : ''}
                </div>
              `;
            })
            .join('')}
        </div>
      </div>
    `;
  };

  // ---- Main Render ----

  const render = () => {
    if (unmounted) return;
    cleanupAuth?.();
    cleanupAuth = null;

    if (isEmbedded) {
      root.innerHTML = renderEmbedCard();
      bindEvents();
      return;
    }

    if (state.configuring) {
      root.innerHTML = renderSetupView();
      bindEvents();
      return;
    }

    if (state.noAccess) {
      root.innerHTML = renderNoAccessView();
      bindEvents();
      return;
    }

    const repo = state.repo;
    if (!repo) {
      root.innerHTML = `
        <div class="gh-shell">
          <div class="taro-card gh-empty">
            ${state.loadingRepo
              ? '<div class="gh-auth-waiting"><span class="gh-spinner"></span><span>Loading repository from GitHub...</span></div>'
              : `<div class="gh-alert gh-alert-danger">${escapeHtml(state.repoError || 'Could not load repository.')}</div>
                 <div class="gh-row-inline gh-mt-10">
                   <button type="button" class="taro-btn taro-btn-primary gh-btn-sm" id="gh-retry-access">Retry</button>
                   ${context.canEdit ? '<button type="button" class="taro-btn gh-btn-sm" id="gh-change-repo-btn">Change repository</button>' : ''}
                 </div>`}
          </div>
        </div>
      `;
      bindEvents();
      return;
    }

    const tabs: Array<[RepoTabId, string, number | null]> = [
      ['overview', 'Overview', null],
      ['graph', 'Branch Graph', null],
      ['branches', 'Branches', state.branches.length || null],
      ['code', 'Code', null],
      ['issues', 'Issues', state.issuesLoaded ? state.issues.length : null],
      ['prs', 'Pull Requests', state.prsLoaded ? state.prs.length : null],
      ['actions', 'Actions', state.runsLoaded ? state.runs.length : null],
    ];

    const rl = gh.getRateLimit();
    const rlInfo = rl ? formatRateLimitDetails(rl) : null;
    const isSharedPrivate = repo.private && !isPersonal;

    let tabBody = '';
    if (state.activeTab === 'overview') tabBody = renderOverviewTab(repo);
    else if (state.activeTab === 'graph') tabBody = renderGraphTab(repo);
    else if (state.activeTab === 'branches') tabBody = renderBranchesTab(repo);
    else if (state.activeTab === 'code') tabBody = renderCodeTab(repo);
    else if (state.activeTab === 'issues') tabBody = renderIssuesTab(repo);
    else if (state.activeTab === 'prs') tabBody = renderPrsTab();
    else tabBody = renderActionsTab();

    root.innerHTML = `
      <div class="gh-shell">
        <div class="gh-chrome">
          <header class="gh-header">
            <div class="gh-header-left">
              <div class="gh-title-row">
                ${renderGitHubMarkSvg(20)}
                <h1 class="gh-repo-title"><span class="gh-repo-owner">${escapeHtml(repo.owner.login)}</span><span class="gh-repo-slash">/</span><span>${escapeHtml(repo.name)}</span></h1>
                ${repo.private ? '<span class="gh-pill gh-pill-private">Private</span>' : '<span class="gh-pill">Public</span>'}
                ${repo.archived ? '<span class="gh-pill">Archived</span>' : ''}
                ${state.runs[0] ? ciStatusPill(state.runs[0].status, state.runs[0].conclusion) : ''}
              </div>
              <div class="gh-row-sub taro-muted">
                <span class="gh-branch-chip">${escapeHtml(repo.default_branch)}</span>
                <span>Updated ${relativeTime(repo.pushed_at)}</span>
                ${rlInfo ? `
                  <details class="gh-rl-pop">
                    <summary class="gh-rl-trigger" title="${escapeHtml(rlInfo.tooltip)}">· API ${escapeHtml(rlInfo.compact)}</summary>
                    <div class="gh-rl-card">
                      <div class="gh-strong">GitHub API rate limit</div>
                      <p class="gh-small taro-muted gh-m0">
                        <strong>${escapeHtml(rlInfo.short)}</strong> requests remaining for your GitHub account; ${escapeHtml(rlInfo.resetText)}.
                      </p>
                      <p class="gh-small taro-muted gh-m0">
                        GitHub allows 5,000 requests/hour when signed in (60/hour signed out). Unchanged cached refreshes (<code>304</code>) do not count towards this limit.
                      </p>
                    </div>
                  </details>
                ` : ''}
              </div>
            </div>
            <div class="gh-header-actions">
              <button type="button" class="taro-btn gh-btn-sm ${autoRefreshSec > 0 ? 'gh-btn-live' : ''}" id="gh-toggle-auto" title="Automatic ETag background refresh (304 unchanged checks cost 0 API requests)">
                <span class="gh-live-dot ${autoRefreshSec > 0 ? 'is-on' : ''}"></span>
                <span>${autoRefreshSec > 0 ? `Auto ${autoRefreshSec >= 60 ? `${Math.round(autoRefreshSec / 60)}m` : `${autoRefreshSec}s`}` : 'Auto off'}</span>
              </button>
              <button type="button" class="taro-btn gh-btn-sm" id="gh-sync-repo-tasks">Sync tasks</button>
              <button type="button" class="taro-btn gh-btn-sm" id="gh-refresh-all">Refresh</button>
              <button type="button" class="taro-btn gh-btn-sm" data-ext-url="${escapeHtml(repo.html_url)}">GitHub ↗</button>
              ${context.canEdit ? '<button type="button" class="taro-btn gh-btn-sm" id="gh-change-repo-btn">Switch repo</button>' : ''}
            </div>
          </header>

          ${isSharedPrivate ? `
            <div class="gh-privacy-bar">
              <span><strong>Private repository (live per-member view):</strong> content is fetched with your own GitHub sign-in and is not cached in shared workspace storage.</span>
              ${context.canEdit ? `
                <label class="gh-privacy-toggle">
                  <input type="checkbox" id="gh-allow-priv-sync" ${state.config.allowPrivateWorkspaceSync ? 'checked' : ''} />
                  <span>Allow syncing issues into shared Task List/Calendar</span>
                </label>
              ` : ''}
            </div>
          ` : ''}

          <nav class="gh-tabs gh-tabs-underline" role="tablist">
            ${tabs
              .map(([id, label, count]) => `<button type="button" role="tab" class="gh-tab ${state.activeTab === id ? 'is-active' : ''}" data-repo-tab="${id}"><span>${label}</span>${count !== null ? `<span class="gh-tab-count">${count}</span>` : ''}</button>`)
              .join('')}
          </nav>
        </div>

        <main class="gh-main">${tabBody}</main>
      </div>
    `;

    bindEvents();
    void hydrateRepoImages();
  };

  // Lazily fetch relative repository images (e.g. README logos) as CSP-safe data URLs.
  const hydrateRepoImages = async () => {
    if (!state.repo) return;
    const owner = state.repo.owner.login;
    const repoName = state.repo.name;
    const ref = state.activeTab === 'code' ? (state.codeRef || state.repo.default_branch) : state.repo.default_branch;
    const slots = Array.from(root.querySelectorAll<HTMLElement>('[data-repo-img]'));
    for (const slot of slots.slice(0, 12)) {
      const imgPath = slot.dataset.repoImg || '';
      if (!imgPath) continue;
      const dataUrl = await gh.getRepoImageDataUrl(owner, repoName, imgPath, ref);
      if (unmounted || !slot.isConnected) return;
      if (dataUrl) {
        const img = document.createElement('img');
        img.src = dataUrl;
        img.alt = slot.dataset.imgAlt || '';
        img.className = 'gh-md-img';
        const w = Number(slot.dataset.imgWidth);
        const h = Number(slot.dataset.imgHeight);
        if (Number.isFinite(w) && w > 0) img.style.width = `${w}px`;
        if (Number.isFinite(h) && h > 0) img.style.height = `${h}px`;
        slot.replaceWith(img);
      }
    }
  };

  // ---- Event Wiring ----

  const bindEvents = () => {
    // External links anywhere (including Markdown)
    root.querySelectorAll<HTMLElement>('[data-ext-url]').forEach((el) => {
      el.addEventListener('click', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        const url = el.dataset.extUrl;
        if (url) void taro.ui.openExternal(url);
      });
    });

    // Embedded auth mounts
    const authEl = root.querySelector<HTMLElement>('#gh-setup-auth, #gh-noaccess-auth');
    if (authEl) {
      cleanupAuth = mountGitHubAuthPanel({
        taro,
        gh,
        container: authEl,
        compact: isEmbedded,
        onAuthorized: async () => {
          state.signedIn = true;
          state.viewer = await gh.getViewer().catch(() => null);
          if (state.configuring) {
            await loadPickerRepos();
          } else {
            await loadRepoCore(true);
          }
        },
      });
    }

    // Setup view events
    root.querySelector('#gh-manual-repo-form')?.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const raw = root.querySelector<HTMLInputElement>('#gh-manual-repo-input')?.value || '';
      const spec = parseRepoSpec(raw);
      if (!spec) {
        await taro.ui.toast('Enter a repository in owner/repo format or a GitHub URL.', 'error');
        return;
      }
      state.config = { ...state.config, owner: spec.owner, repo: spec.repo, publicSnapshot: null };
      if (context.canEdit) {
        await taro.item.setData({ owner: spec.owner, repo: spec.repo, publicSnapshot: null });
      }
      resetRepoTransientState();
      await loadRepoCore(true);
    });

    const pickerSearch = root.querySelector<HTMLInputElement>('#gh-picker-search');
    pickerSearch?.addEventListener('input', () => {
      state.pickerFilter = pickerSearch.value;
      render();
      const restored = root.querySelector<HTMLInputElement>('#gh-picker-search');
      if (restored) {
        restored.focus();
        restored.setSelectionRange(state.pickerFilter.length, state.pickerFilter.length);
      }
    });

    root.querySelector('#gh-reload-picker')?.addEventListener('click', () => {
      gh.clearCache();
      void loadPickerRepos();
    });

    root.querySelectorAll<HTMLButtonElement>('[data-pick-repo]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const spec = parseRepoSpec(btn.dataset.pickRepo || '');
        if (!spec) return;
        const isPriv = btn.dataset.private === '1';
        state.config = {
          ...state.config,
          owner: spec.owner,
          repo: spec.repo,
          isPrivateHint: isPriv,
          publicSnapshot: null,
        };
        if (context.canEdit) {
          await taro.item.setData({
            owner: spec.owner,
            repo: spec.repo,
            isPrivateHint: isPriv,
            publicSnapshot: null,
          });
        }
        resetRepoTransientState();
        await loadRepoCore(true);
      });
    });

    // Header & global actions
    root.querySelector('#gh-retry-access')?.addEventListener('click', () => {
      gh.clearCache();
      void loadRepoCore(true);
    });

    root.querySelector('#gh-change-repo-btn')?.addEventListener('click', () => {
      state.configuring = true;
      render();
      if (state.signedIn && !state.pickerRepos.length) void loadPickerRepos();
    });

    root.querySelector('#gh-toggle-auto')?.addEventListener('click', async () => {
      const next = autoRefreshSec > 0 ? 0 : 60;
      autoRefreshSec = next;
      restartAutoRefreshTimer();
      await taro.config.setUser({ auto_refresh_sec: next }).catch(() => {});
      await taro.ui.toast(next > 0 ? `Auto-refresh enabled (every ${next}s).` : 'Auto-refresh paused.', 'info');
      render();
    });

    root.querySelector('#gh-refresh-all')?.addEventListener('click', () => {
      gh.clearCache();
      state.branchesLoaded = false;
      state.issuesLoaded = false;
      state.prsLoaded = false;
      state.runsLoaded = false;
      state.codeLoadedRef = null;
      void loadRepoCore(true);
    });

    root.querySelector('#gh-sync-repo-tasks')?.addEventListener('click', async () => {
      if (!state.repo) return;
      try {
        const res = await syncReposToTaskList(taro, gh, {
          onlyRepo: { owner: state.repo.owner.login, repo: state.repo.name },
          interactive: true,
        });
        if (res.skippedPrivate) {
          await taro.ui.toast('Sync cancelled for private repository.', 'info');
        } else {
          await taro.ui.toast(`Synced ${state.repo.full_name}: +${res.created} added, ${res.updated} updated.`, 'success');
        }
      } catch (err) {
        await taro.ui.toast(err instanceof Error ? err.message : 'Sync failed.', 'error');
      }
    });

    root.querySelector<HTMLInputElement>('#gh-allow-priv-sync')?.addEventListener('change', async (ev) => {
      const checked = (ev.target as HTMLInputElement).checked;
      state.config.allowPrivateWorkspaceSync = checked;
      if (context.canEdit) {
        await taro.item.setData({ allowPrivateWorkspaceSync: checked });
      }
    });

    // Embed lens switch
    root.querySelectorAll<HTMLButtonElement>('[data-embed-lens]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const lens = btn.dataset.embedLens as EmbedLensId;
        state.embedLens = lens;
        if (context.canEdit) void taro.item.setData({ embedLens: lens }).catch(() => {});
        render();
        await ensureEmbedLensLoaded(lens);
      });
    });

    // Main tab switch
    root.querySelectorAll<HTMLButtonElement>('[data-repo-tab]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const tab = btn.dataset.repoTab as RepoTabId;
        state.activeTab = tab;
        render();
        await ensureTabLoaded(tab);
      });
    });

    // Overview events
    root.querySelector('#gh-toggle-readme')?.addEventListener('click', () => {
      state.showReadme = !state.showReadme;
      render();
    });

    root.querySelector('#gh-retry-stats')?.addEventListener('click', async () => {
      if (!state.repo) return;
      const [act, contribs] = await Promise.all([
        gh.getCommitActivity(state.repo.owner.login, state.repo.name),
        gh.getContributorsStats(state.repo.owner.login, state.repo.name),
      ]);
      state.activityComputing = act.status === 202;
      if (act.weeks.length) state.activityWeeks = act.weeks;
      if (contribs.contributors.length) state.contributors = contribs.contributors;
      render();
    });

    // Graph & commits events
    root.querySelector<HTMLSelectElement>('#gh-graph-branch')?.addEventListener('change', (ev) => {
      state.graphMode = (ev.target as HTMLSelectElement).value;
      state.graphPage = 1;
      void loadGraphData();
    });

    const graphSearch = root.querySelector<HTMLInputElement>('#gh-graph-search');
    graphSearch?.addEventListener('input', () => {
      state.graphSearch = graphSearch.value;
      render();
      const restored = root.querySelector<HTMLInputElement>('#gh-graph-search');
      if (restored) {
        restored.focus();
        restored.setSelectionRange(state.graphSearch.length, state.graphSearch.length);
      }
    });

    root.querySelector('#gh-graph-reload')?.addEventListener('click', () => {
      gh.clearCache();
      state.graphPage = 1;
      void loadGraphData();
    });

    root.querySelector('#gh-graph-more')?.addEventListener('click', () => {
      state.graphPage++;
      void loadGraphData();
    });

    root.querySelectorAll<HTMLElement>('[data-commit-sha]').forEach((el) => {
      el.addEventListener('click', () => {
        const sha = el.dataset.commitSha;
        if (sha) void loadCommitDetail(sha);
      });
    });

    root.querySelector('#gh-close-commit')?.addEventListener('click', () => {
      state.selectedCommitSha = null;
      state.selectedCommitDetail = null;
      render();
    });

    root.querySelector('#gh-commit-to-note')?.addEventListener('click', async () => {
      if (!state.repo || !state.selectedCommitDetail) return;
      const c = state.selectedCommitDetail;
      const note = await taro.workspace.createItem({
        kind: 'note',
        title: `Commit ${shortSha(c.sha)}: ${firstLine(c.commit.message).slice(0, 60)}`,
      });
      const filesList = (c.files || []).map((f) => `- \`${f.filename}\` (+${f.additions} / -${f.deletions})`).join('\n');
      await taro.workspace.notes.replaceText(
        note.id,
        `# ${firstLine(c.commit.message)}\n\n- **Repo:** ${state.repo.full_name}\n- **Commit:** [${shortSha(c.sha)}](${c.html_url})\n- **Author:** ${c.author?.login || c.commit.author.name}\n\n${c.commit.message}\n\n## Changed files\n${filesList}`
      );
      await taro.ui.toast('Created Note from commit.', 'success');
      await taro.ui.openItem(note.id);
    });

    // Branches & compare events
    root.querySelector<HTMLSelectElement>('#gh-cmp-base')?.addEventListener('change', (ev) => {
      state.compareBase = (ev.target as HTMLSelectElement).value;
    });
    root.querySelector<HTMLSelectElement>('#gh-cmp-head')?.addEventListener('change', (ev) => {
      state.compareHead = (ev.target as HTMLSelectElement).value;
    });
    root.querySelector('#gh-run-compare')?.addEventListener('click', () => {
      void runCompare();
    });
    root.querySelector('#gh-cmp-changelog')?.addEventListener('click', async () => {
      if (!state.repo) return;
      await draftChangelogNote(
        taro,
        gh,
        { owner: state.repo.owner.login, repo: state.repo.name },
        { base: state.compareBase, head: state.compareHead }
      );
    });
    root.querySelectorAll<HTMLButtonElement>('[data-branch-graph]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.graphMode = btn.dataset.branchGraph || 'all';
        state.graphPage = 1;
        state.activeTab = 'graph';
        void loadGraphData();
      });
    });
    root.querySelectorAll<HTMLButtonElement>('[data-branch-code]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.codeRef = btn.dataset.branchCode || state.repo?.default_branch || 'main';
        state.codePath = '';
        state.selectedFile = null;
        state.activeTab = 'code';
        void loadCodeTree(state.codeRef);
      });
    });
    root.querySelector('#gh-sync-ms-btn')?.addEventListener('click', async () => {
      if (!state.repo) return;
      try {
        const res = await syncMilestonesToCalendar(taro, gh, {
          onlyRepo: { owner: state.repo.owner.login, repo: state.repo.name },
          interactive: true,
        });
        await taro.ui.toast(`Milestones synced: +${res.created} added, ${res.updated} updated.`, 'success');
      } catch (err) {
        await taro.ui.toast(err instanceof Error ? err.message : 'Milestone sync failed.', 'error');
      }
    });

    // Code browser events
    root.querySelector<HTMLSelectElement>('#gh-code-ref')?.addEventListener('change', (ev) => {
      state.codePath = '';
      state.selectedFile = null;
      void loadCodeTree((ev.target as HTMLSelectElement).value);
    });
    const codeFilter = root.querySelector<HTMLInputElement>('#gh-code-filter');
    codeFilter?.addEventListener('input', () => {
      state.codeFilter = codeFilter.value;
      render();
      const restored = root.querySelector<HTMLInputElement>('#gh-code-filter');
      if (restored) {
        restored.focus();
        restored.setSelectionRange(state.codeFilter.length, state.codeFilter.length);
      }
    });
    root.querySelectorAll<HTMLElement>('[data-code-dir]').forEach((el) => {
      el.addEventListener('click', () => {
        state.codePath = el.dataset.codeDir || '';
        state.codeFilter = '';
        render();
      });
    });
    root.querySelectorAll<HTMLElement>('[data-code-path]').forEach((el) => {
      el.addEventListener('click', () => {
        const p = el.dataset.codePath || '';
        if (el.dataset.codeType === 'tree') {
          state.codePath = p;
          state.codeFilter = '';
          render();
        } else {
          void loadCodeFile(p);
        }
      });
    });
    root.querySelector('#gh-toggle-md-view')?.addEventListener('click', () => {
      state.renderMdPreview = !state.renderMdPreview;
      render();
    });
    root.querySelector('#gh-copy-file')?.addEventListener('click', async () => {
      if (!state.selectedFileContent) return;
      try {
        if (typeof taro.ui.copyText === 'function') {
          const r = await taro.ui.copyText(state.selectedFileContent);
          if (r?.ok) {
            await taro.ui.toast('Copied file contents.', 'success');
            return;
          }
        }
        await navigator.clipboard.writeText(state.selectedFileContent);
        await taro.ui.toast('Copied file contents.', 'success');
      } catch {
        await taro.ui.toast('Clipboard unavailable in this browser context.', 'info');
      }
    });
    root.querySelector('#gh-file-to-note')?.addEventListener('click', async () => {
      if (!state.repo || !state.selectedFile || state.selectedFileContent === null) return;
      const created = await taro.workspace.createItem({ kind: 'note', title: state.selectedFile });
      const ext = state.selectedFile.split('.').pop() || '';
      const md = `# ${state.selectedFile}\n\nSource: \`${state.repo.full_name}\` (\`${state.codeRef}\`)\n\n\`\`\`${ext}\n${state.selectedFileContent.slice(0, 30_000)}\n\`\`\``;
      await taro.workspace.notes.replaceText(created.id, md);
      await taro.ui.toast('Saved file into a new Note.', 'success');
      await taro.ui.openItem(created.id);
    });

    // Issues events
    root.querySelector<HTMLSelectElement>('#gh-issue-state')?.addEventListener('change', (ev) => {
      state.issueState = (ev.target as HTMLSelectElement).value as 'open' | 'closed' | 'all';
      state.selectedIssueNum = null;
      void loadIssues();
    });
    root.querySelector<HTMLSelectElement>('#gh-issue-label')?.addEventListener('change', (ev) => {
      state.issueLabelFilter = (ev.target as HTMLSelectElement).value;
      render();
    });
    const issueSearch = root.querySelector<HTMLInputElement>('#gh-issue-search');
    issueSearch?.addEventListener('input', () => {
      state.issueSearch = issueSearch.value;
      render();
      const restored = root.querySelector<HTMLInputElement>('#gh-issue-search');
      if (restored) {
        restored.focus();
        restored.setSelectionRange(state.issueSearch.length, state.issueSearch.length);
      }
    });
    root.querySelector('#gh-new-issue-toggle')?.addEventListener('click', () => {
      state.showNewIssueForm = !state.showNewIssueForm;
      render();
    });
    root.querySelector('#gh-new-issue-form')?.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      if (!state.repo) return;
      const title = (root.querySelector<HTMLInputElement>('#gh-new-issue-title')?.value || '').trim();
      const body = root.querySelector<HTMLTextAreaElement>('#gh-new-issue-body')?.value || '';
      const labelsRaw = root.querySelector<HTMLInputElement>('#gh-new-issue-labels')?.value || '';
      const labels = labelsRaw.split(',').map((s) => s.trim()).filter(Boolean);
      if (!title) return;
      try {
        const created = await gh.createIssue(state.repo.owner.login, state.repo.name, { title, body, labels });
        state.showNewIssueForm = false;
        await taro.ui.toast(`Created issue #${created.number}.`, 'success');
        await loadIssues();
        await loadIssueDetail(created.number);
      } catch (err) {
        await taro.ui.toast(err instanceof Error ? err.message : 'Could not create issue.', 'error');
      }
    });
    root.querySelectorAll<HTMLElement>('[data-issue-num]').forEach((el) => {
      el.addEventListener('click', () => {
        const n = Number(el.dataset.issueNum);
        if (n) void loadIssueDetail(n);
      });
    });
    root.querySelector('#gh-close-issue-pane')?.addEventListener('click', () => {
      state.selectedIssueNum = null;
      render();
    });
    root.querySelector('#gh-issue-to-task')?.addEventListener('click', async () => {
      if (!state.repo || !state.selectedIssueNum) return;
      const iss = state.issues.find((i) => i.number === state.selectedIssueNum);
      if (!iss) return;
      const wsCfg = await taro.config.getWorkspace();
      const listId = typeof wsCfg.target_tasklist === 'string' ? wsCfg.target_tasklist : '';
      if (!listId) {
        await taro.ui.toast('Select a Target Task List in GitHub plugin settings first.', 'error');
        return;
      }
      await syncIssueToTaskList(taro, listId, state.repo.owner.login, state.repo.name, iss);
      await taro.ui.toast(`Synced #${iss.number} to your Task List.`, 'success');
    });
    root.querySelector('#gh-issue-to-note')?.addEventListener('click', async () => {
      if (!state.repo || !state.selectedIssueNum) return;
      const iss = state.issues.find((i) => i.number === state.selectedIssueNum);
      if (!iss) return;
      const note = await taro.workspace.createItem({ kind: 'note', title: `#${iss.number} ${iss.title}` });
      await taro.workspace.notes.replaceText(
        note.id,
        `# #${iss.number} ${iss.title}\n\n- **Repo:** ${state.repo.full_name}\n- **Link:** ${iss.html_url}\n- **State:** ${iss.state}\n\n${iss.body || ''}`
      );
      await taro.ui.openItem(note.id);
    });
    root.querySelector('#gh-issue-toggle-state')?.addEventListener('click', async () => {
      if (!state.repo || !state.selectedIssueNum) return;
      const iss = state.issues.find((i) => i.number === state.selectedIssueNum);
      if (!iss) return;
      const nextState = iss.state === 'open' ? 'closed' : 'open';
      try {
        await gh.updateIssueState(state.repo.owner.login, state.repo.name, iss.number, nextState);
        await taro.ui.toast(`Marked #${iss.number} as ${nextState}.`, 'success');
        await loadIssues();
      } catch (err) {
        await taro.ui.toast(err instanceof Error ? err.message : 'Could not update issue state.', 'error');
      }
    });
    root.querySelector('#gh-issue-comment-form')?.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      if (!state.repo || !state.selectedIssueNum) return;
      const body = (root.querySelector<HTMLTextAreaElement>('#gh-issue-comment-input')?.value || '').trim();
      if (!body) return;
      try {
        await gh.addComment(state.repo.owner.login, state.repo.name, state.selectedIssueNum, body);
        await taro.ui.toast('Comment posted.', 'success');
        await loadIssueDetail(state.selectedIssueNum);
      } catch (err) {
        await taro.ui.toast(err instanceof Error ? err.message : 'Could not post comment.', 'error');
      }
    });

    // Pull requests events
    root.querySelector<HTMLSelectElement>('#gh-pr-state')?.addEventListener('change', (ev) => {
      state.prState = (ev.target as HTMLSelectElement).value as 'open' | 'closed' | 'all';
      state.selectedPrNum = null;
      void loadPrs();
    });
    const prSearch = root.querySelector<HTMLInputElement>('#gh-pr-search');
    prSearch?.addEventListener('input', () => {
      state.prSearch = prSearch.value;
      render();
      const restored = root.querySelector<HTMLInputElement>('#gh-pr-search');
      if (restored) {
        restored.focus();
        restored.setSelectionRange(state.prSearch.length, state.prSearch.length);
      }
    });
    root.querySelectorAll<HTMLElement>('[data-pr-num]').forEach((el) => {
      el.addEventListener('click', () => {
        const n = Number(el.dataset.prNum);
        if (n) void loadPrDetail(n);
      });
    });
    root.querySelector('#gh-close-pr-pane')?.addEventListener('click', () => {
      state.selectedPrNum = null;
      state.selectedPrDetail = null;
      render();
    });
    root.querySelectorAll<HTMLButtonElement>('[data-pr-sub]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.selectedPrSubTab = btn.dataset.prSub as 'overview' | 'files' | 'checks';
        render();
      });
    });
    root.querySelector('#gh-pr-to-task')?.addEventListener('click', async () => {
      if (!state.repo || !state.selectedPrDetail) return;
      const wsCfg = await taro.config.getWorkspace();
      const listId = typeof wsCfg.target_tasklist === 'string' ? wsCfg.target_tasklist : '';
      if (!listId) {
        await taro.ui.toast('Select a Target Task List in GitHub plugin settings first.', 'error');
        return;
      }
      const pr = state.selectedPrDetail;
      const asIssue: GitHubIssue = {
        id: pr.id,
        number: pr.number,
        title: `Review: ${pr.title}`,
        body: pr.body,
        state: pr.state,
        html_url: pr.html_url,
        user: pr.user,
        labels: pr.labels,
        milestone: pr.milestone,
        comments: pr.comments || 0,
        created_at: pr.created_at,
        updated_at: pr.updated_at,
        pull_request: { html_url: pr.html_url, merged_at: pr.merged_at },
      };
      await syncIssueToTaskList(taro, listId, state.repo.owner.login, state.repo.name, asIssue);
      await taro.ui.toast(`Added review task for PR #${pr.number}.`, 'success');
    });
    root.querySelector('#gh-pr-comment-form')?.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      if (!state.repo || !state.selectedPrNum) return;
      const body = (root.querySelector<HTMLTextAreaElement>('#gh-pr-comment-input')?.value || '').trim();
      if (!body) return;
      try {
        await gh.addComment(state.repo.owner.login, state.repo.name, state.selectedPrNum, body);
        await taro.ui.toast('Comment posted on PR.', 'success');
        await loadPrDetail(state.selectedPrNum);
      } catch (err) {
        await taro.ui.toast(err instanceof Error ? err.message : 'Could not post comment.', 'error');
      }
    });

    // Actions CI events
    root.querySelector<HTMLSelectElement>('#gh-runs-branch')?.addEventListener('change', (ev) => {
      state.runsBranch = (ev.target as HTMLSelectElement).value;
      void loadRuns();
    });
    root.querySelector('#gh-runs-reload')?.addEventListener('click', () => {
      gh.clearCache();
      void loadRuns();
    });
    root.querySelectorAll<HTMLElement>('[data-run-id]').forEach((el) => {
      el.addEventListener('click', async () => {
        if (!state.repo) return;
        const id = Number(el.dataset.runId);
        if (!id) return;
        if (state.expandedRunId === id) {
          state.expandedRunId = null;
          render();
          return;
        }
        state.expandedRunId = id;
        render();
        if (!state.runJobs[id]) {
          state.runJobs[id] = await gh.listWorkflowRunJobs(state.repo.owner.login, state.repo.name, id).catch(() => []);
          render();
        }
      });
    });
    root.querySelectorAll<HTMLButtonElement>('[data-rerun-id]').forEach((btn) => {
      btn.addEventListener('click', async (ev) => {
        ev.stopPropagation();
        if (!state.repo) return;
        const id = Number(btn.dataset.rerunId);
        if (!id) return;
        try {
          await gh.rerunFailedJobs(state.repo.owner.login, state.repo.name, id);
          await taro.ui.toast('Triggered re-run of failed jobs.', 'success');
          await loadRuns();
        } catch (err) {
          await taro.ui.toast(err instanceof Error ? err.message : 'Could not re-run jobs.', 'error');
        }
      });
    });
  };

  // Live collaborator updates to repo pointer / embed lens
  taro.item.onDataChange((next) => {
    const incoming = (next || {}) as Partial<RepoItemConfig>;
    const repoChanged = incoming.owner !== state.config.owner || incoming.repo !== state.config.repo;
    state.config = incoming;
    if (incoming.embedLens) state.embedLens = incoming.embedLens;
    if (repoChanged) {
      resetRepoTransientState();
      void loadRepoCore(false);
    } else if (state.repo && canPersistRepoContentInItemDoc(state.repo, isPersonal)) {
      render();
    } else {
      render();
    }
  });

  const isUserTypingOrInspectingPopover = (): boolean => {
    const activeEl = document.activeElement;
    if (activeEl && (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA' || activeEl.tagName === 'SELECT')) {
      return true;
    }
    if (root.querySelector('.gh-rl-pop[open]')) return true;
    return false;
  };

  const silentRefresh = async () => {
    if (unmounted || silentRefreshing || state.loadingRepo || state.configuring || state.noAccess || !state.repo) return;
    if (document.visibilityState !== 'visible') return;
    if (isUserTypingOrInspectingPopover()) return;
    silentRefreshing = true;
    const owner = state.repo.owner.login;
    const repoName = state.repo.name;
    try {
      // Keep ETags intact while expiring TTL so unchanged endpoints return 304 (0 rate-limit cost).
      gh.expireTtl();
      const [repo, runs] = await Promise.all([
        gh.getRepo(owner, repoName),
        gh.listWorkflowRuns(owner, repoName, { branch: state.runsBranch || undefined, perPage: isEmbedded ? 5 : 25 }).catch(() => state.runs),
      ]);
      if (unmounted) return;
      state.repo = repo;
      state.runs = runs;
      state.runsLoaded = true;

      if (!isEmbedded) {
        if (state.activeTab === 'overview') {
          const [branches, commits] = await Promise.all([
            gh.listBranches(owner, repoName, 40).catch(() => state.branches),
            gh.listCommits(owner, repoName, { sha: repo.default_branch, perPage: 35 }).catch(() => state.graphCommits),
          ]);
          state.branches = branches;
          state.graphCommits = commits;
        } else if (state.activeTab === 'graph' && !state.selectedCommitSha) {
          const branches = await gh.listBranches(owner, repoName, 40).catch(() => state.branches);
          state.branches = branches;
          if (state.graphMode === 'all') {
            const sorted = [
              ...branches.filter((b) => b.name === repo.default_branch),
              ...branches.filter((b) => b.name !== repo.default_branch),
            ].slice(0, 6);
            const lists = await Promise.all(
              sorted.map((b) => gh.listCommits(owner, repoName, { sha: b.name, perPage: sorted.length > 2 ? 25 : 40 }).catch(() => []))
            );
            state.graphCommits = mergeBranchCommits(lists, 90);
          } else {
            state.graphCommits = await gh.listCommits(owner, repoName, { sha: state.graphMode, perPage: 45 }).catch(() => state.graphCommits);
          }
        } else if (state.activeTab === 'issues' && !state.showNewIssueForm) {
          const raw = await gh.listIssues(owner, repoName, { state: state.issueState, perPage: 60 }).catch(() => null);
          if (raw) state.issues = raw.filter((it) => !it.pull_request);
        } else if (state.activeTab === 'prs') {
          const prs = await gh.listPullRequests(owner, repoName, { state: state.prState, perPage: 40 }).catch(() => null);
          if (prs) state.prs = prs;
        }
      } else {
        if (state.embedLens === 'commits') {
          state.graphCommits = await gh.listCommits(owner, repoName, { sha: repo.default_branch, perPage: 10 }).catch(() => state.graphCommits);
        } else if (state.embedLens === 'issues') {
          const raw = await gh.listIssues(owner, repoName, { state: 'open', perPage: 15 }).catch(() => null);
          if (raw) state.issues = raw.filter((it) => !it.pull_request);
        } else if (state.embedLens === 'prs') {
          const prs = await gh.listPullRequests(owner, repoName, { state: 'open', perPage: 15 }).catch(() => null);
          if (prs) state.prs = prs;
        }
      }

      lastRefreshMs = Date.now();
      if (!unmounted && !isUserTypingOrInspectingPopover()) {
        render();
      }
    } catch {
      // Silent refresh swallows transient network blips quietly.
    } finally {
      silentRefreshing = false;
    }
  };

  const restartAutoRefreshTimer = () => {
    if (autoRefreshTimer) {
      clearInterval(autoRefreshTimer);
      autoRefreshTimer = null;
    }
    if (autoRefreshSec >= 15) {
      autoRefreshTimer = setInterval(() => {
        void silentRefresh();
      }, autoRefreshSec * 1000);
    }
  };

  const loadUserAutoRefreshSetting = async () => {
    try {
      const u = await taro.config.getUser();
      if (typeof u.auto_refresh_sec === 'number' && Number.isFinite(u.auto_refresh_sec)) {
        autoRefreshSec = Math.max(0, Math.min(900, Math.round(u.auto_refresh_sec)));
      }
    } catch {
      // Keep default 60s.
    }
    restartAutoRefreshTimer();
  };

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && autoRefreshSec > 0 && Date.now() - lastRefreshMs > Math.max(25_000, autoRefreshSec * 500)) {
      void silentRefresh();
    }
  });

  // Live re-fetch when user signs in/out or updates auto-refresh preference in Settings
  taro.config.onChange(async ({ scope }) => {
    if (scope === 'user') {
      await loadUserAutoRefreshSetting();
      const nextSignedIn = await gh.hasToken();
      if (nextSignedIn !== state.signedIn) {
        state.signedIn = nextSignedIn;
        state.viewer = null;
        gh.clearCache();
        if (state.configuring) {
          if (state.signedIn) await loadPickerRepos();
          else render();
        } else {
          await loadRepoCore(true);
        }
      } else {
        render();
      }
    }
  });

  await loadUserAutoRefreshSetting();

  if (state.configuring) {
    render();
    if (state.signedIn) void loadPickerRepos();
  } else {
    void loadRepoCore(false);
  }
}
