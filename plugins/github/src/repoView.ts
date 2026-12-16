import type { PluginContext, TaroPluginSdk } from '../../../sdk/index';
import { mountGitHubAuthPanel } from './authUi';
import {
  renderCommitPulseSvg,
  renderContributorsList,
  renderLanguageBar,
  renderWeekdayHeatmap,
  synthesizeWeeklyActivityFromCommits,
} from './charts';
import {
  buildLocalUnifiedPatch,
  highlightCodeBlock,
  languageLabelFromPath,
  lineCommentPrefixForPath,
  renderCodeViewerHtml,
  renderSplitDiffHtml,
  renderUnifiedDiffHtml,
} from './diffHighlight';
import { renderFileIcon, renderFolderIcon } from './fileIcons';
import {
  buildGitGraph,
  mergeBranchCommits,
  renderGraphRowSvg,
  renderRefBadges,
} from './gitGraph';
import { GitHubApiError, GitHubClient } from './githubApi';
import { findFirstMatchingLine, renderJobLogsHtml } from './logFormat';
import { renderMarkdown } from './markdown';
import {
  buildPrivateRepoFallbackSummary,
  buildSafeItemConfigPatch,
  buildSafeItemSearchText,
  buildSafeItemSummary,
  canPersistRepoContentInItemDoc,
  confirmPrivateWorkspaceExport,
  getUserPrivateWorkspaceSyncOptIn,
  setUserPrivateWorkspaceSyncOptIn,
} from './privacy';
import {
  draftChangelogNote,
  exportRepoToSheet,
  loadWarmRepoCache,
  pinCardToBoard,
  saveWarmRepoCache,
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
  GitHubLabel,
  GitHubMilestone,
  GitHubPullRequest,
  GitHubPullRequestReview,
  GitHubPullRequestReviewComment,
  GitHubRelease,
  GitHubRepo,
  GitHubTag,
  GitHubTreeEntry,
  GitHubUser,
  GitHubWeeklyActivity,
  GitHubWorkflow,
  GitHubWorkflowJob,
  GitHubWorkflowRun,
  RepoItemConfig,
  RepoTabId,
} from './types';
import {
  copyTextViaHost,
  escapeHtml,
  firstLine,
  formatBytes,
  formatCompactNumber,
  formatDurationMs,
  formatKb,
  formatRateLimitDetails,
  formatShortDate,
  highlightSearchText,
  isSafeHttpsUrl,
  normalizeHexColor,
  parseRepoSpec,
  relativeTime,
  renderAvatarBadge,
  renderGitHubMarkSvg,
  renderLabelPill,
  repoFullName,
  runWithConcurrency,
  shortSha,
  uiIcon,
  type UiIconName,
} from './utils';

interface RepoState {
  config: Partial<RepoItemConfig>;
  signedIn: boolean;
  viewer: GitHubUser | null;
  activeTab: RepoTabId;
  embedLens: EmbedLensId;
  embedBranch: string;
  allowPrivateSync: boolean;
  configuring: boolean;
  pickerRepos: GitHubRepo[];
  pickerFilter: string;
  pickerSearchResults: GitHubRepo[];
  searchingPublicRepos: boolean;
  loadingPicker: boolean;

  // Repo-wide search
  repoSearchQuery: string;
  repoSearchScope: 'all' | 'code' | 'files' | 'commits' | 'issues';
  repoSearching: boolean;
  searchPendingCount: number;
  repoSearchError: string | null;
  searchCodeHits: Array<{ name: string; path: string; html_url: string; fragment: string }>;
  searchFileHits: GitHubTreeEntry[];
  searchCommitHits: GitHubCommit[];
  searchIssueHits: GitHubIssue[];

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
  graphCompareSha: string | null;
  graphCompareResult: GitHubCompareResult | null;
  loadingGraphCompare: boolean;

  // Branches & compare
  compareBase: string;
  compareHead: string;
  compareResult: GitHubCompareResult | null;
  loadingCompare: boolean;
  showCreatePrForm: boolean;
  creatingPr: boolean;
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
  selectedFileError: string | null;
  selectedFileImageUrl: string | null;
  selectedFileHighlightLine: number | null;
  editingFile: boolean;
  editingFileSha: string | null;
  editorDraft: string;
  editFileMsg: string;
  editorTab: 'edit' | 'diff';
  editorWrap: boolean;
  editorExpanded: boolean;
  editorFindOpen: boolean;
  editorFindQuery: string;
  editorReplaceQuery: string;
  editorFindCase: boolean;
  commitToNewBranch: boolean;
  newBranchName: string;
  creatingNewFile: boolean;
  newFileDraft: { path: string; content: string; msg: string };
  newPrDraft: { title: string; body: string; draft: boolean };
  dispatchInputsDraft: string;
  prCommentDraft: string;
  committingFile: boolean;
  showFileHistory: boolean;
  fileHistoryCommits: GitHubCommit[];
  loadingFileHistory: boolean;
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
  editingIssue: boolean;
  repoLabels: GitHubLabel[];
  repoAssignees: Array<{ login: string }>;
  triageMetaLoaded: boolean;
  selectedIssueNum: number | null;
  selectedIssueDetail: GitHubIssue | null;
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
  selectedPrReviews: GitHubPullRequestReview[];
  selectedPrReviewComments: GitHubPullRequestReviewComment[];
  replyingThreadId: number | null;
  draftLineComment: { path: string; line: number } | null;
  diffFileFilter: string;
  diffMode: 'unified' | 'split';
  showShortcuts: boolean;
  prActionBusy: boolean;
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
  openLogJobId: number | null;
  jobLogs: Record<number, string>;
  loadingJobLogId: number | null;
  workflows: GitHubWorkflow[];
  workflowsLoaded: boolean;
  showDispatchForm: boolean;
  dispatchingWorkflow: boolean;
}

function ciStatusPill(status: string, conclusion: string | null): string {
  const val = conclusion || status || 'unknown';
  if (val === 'success') return `<span class="gh-pill gh-pill-ok">passed</span>`;
  if (val === 'failure' || val === 'timed_out') return `<span class="gh-pill gh-pill-fail">${escapeHtml(val)}</span>`;
  if (val === 'cancelled' || val === 'skipped' || val === 'neutral') return `<span class="gh-pill">${escapeHtml(val)}</span>`;
  return `<span class="gh-pill gh-pill-run">${escapeHtml(val.replace(/_/g, ' '))}</span>`;
}

const CLEANUP_KEY = '__ghRepoCleanup';

export async function mountRepoView(
  root: HTMLElement,
  context: PluginContext,
  taro: TaroPluginSdk,
  gh: GitHubClient
): Promise<void> {
  const rootAny = root as HTMLElement & { [CLEANUP_KEY]?: () => void };
  rootAny[CLEANUP_KEY]?.();

  const isEmbedded = Boolean(context.embedded);
  const isPersonal = Boolean(context.isPersonalWorkspace);
  let cleanupAuth: (() => void) | null = null;
  let unmounted = false;
  let autoRefreshSec = 60;
  let autoRefreshTimer: ReturnType<typeof setInterval> | null = null;
  let silentRefreshing = false;
  let lastRefreshMs = Date.now();
  let repoLoadGen = 0;
  let searchGen = 0;
  let graphGen = 0;
  let commitGen = 0;
  let compareGen = 0;
  let codeTreeGen = 0;
  let codeFileGen = 0;
  let fileHistoryGen = 0;
  let issuesGen = 0;
  let issueDetailGen = 0;
  let prsGen = 0;
  let prDetailGen = 0;
  let runsGen = 0;
  let embedBranchGen = 0;
  let statsRetryTimer: ReturnType<typeof setTimeout> | null = null;
  let dispatchRefreshTimer: ReturnType<typeof setTimeout> | null = null;
  let pendingChordG = false;
  let chordTimer: ReturnType<typeof setTimeout> | null = null;
  const repoImgCache = new Map<string, string>();
  const MAX_REPO_IMG_CACHE = 40;
  const setRepoImgCache = (key: string, val: string) => {
    if (repoImgCache.has(key)) repoImgCache.delete(key);
    repoImgCache.set(key, val);
    while (repoImgCache.size > MAX_REPO_IMG_CACHE) {
      const oldest = repoImgCache.keys().next().value;
      if (!oldest) break;
      repoImgCache.delete(oldest);
    }
  };
  const embedBranchUserKey = context.itemId ? `github_embed_branch_v1:${context.itemId}` : '';

  const initialData = (await taro.item.getData()) as Partial<RepoItemConfig>;
  const savedUserEmbedBranch = embedBranchUserKey
    ? await taro.storage.user.get<string>(embedBranchUserKey).catch(() => null)
    : null;
  const state: RepoState = {
    config: initialData || {},
    signedIn: await gh.hasToken(),
    viewer: null,
    activeTab: (initialData?.defaultTab as RepoTabId) || 'overview',
    embedLens: (initialData?.embedLens as EmbedLensId) || 'overview',
    embedBranch: initialData?.embedBranch || savedUserEmbedBranch || '',
    allowPrivateSync: false,
    configuring: !(initialData?.owner && initialData?.repo),
    pickerRepos: [],
    pickerFilter: '',
    pickerSearchResults: [],
    searchingPublicRepos: false,
    loadingPicker: false,

    repoSearchQuery: '',
    repoSearchScope: 'all',
    repoSearching: false,
    searchPendingCount: 0,
    repoSearchError: null,
    searchCodeHits: [],
    searchFileHits: [],
    searchCommitHits: [],
    searchIssueHits: [],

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
    graphCompareSha: null,
    graphCompareResult: null,
    loadingGraphCompare: false,

    compareBase: '',
    compareHead: '',
    compareResult: null,
    loadingCompare: false,
    showCreatePrForm: false,
    creatingPr: false,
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
    selectedFileError: null,
    selectedFileImageUrl: null,
    selectedFileHighlightLine: null,
    editingFile: false,
    editingFileSha: null,
    editorDraft: '',
    editFileMsg: '',
    editorTab: 'edit',
    editorWrap: false,
    editorExpanded: false,
    editorFindOpen: false,
    editorFindQuery: '',
    editorReplaceQuery: '',
    editorFindCase: false,
    commitToNewBranch: false,
    newBranchName: '',
    creatingNewFile: false,
    newFileDraft: { path: '', content: '', msg: '' },
    newPrDraft: { title: '', body: '', draft: false },
    dispatchInputsDraft: '',
    prCommentDraft: '',
    committingFile: false,
    showFileHistory: false,
    fileHistoryCommits: [],
    loadingFileHistory: false,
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
    editingIssue: false,
    repoLabels: [],
    repoAssignees: [],
    triageMetaLoaded: false,
    selectedIssueNum: null,
    selectedIssueDetail: null,
    selectedIssueComments: [],
    loadingIssueDetail: false,

    prState: 'open',
    prSearch: '',
    prs: [],
    prsLoaded: false,
    loadingPrs: false,
    selectedPrNum: null,
    selectedPrDetail: null,
    selectedPrReviews: [],
    selectedPrReviewComments: [],
    replyingThreadId: null,
    draftLineComment: null,
    diffFileFilter: '',
    diffMode: 'unified',
    showShortcuts: false,
    prActionBusy: false,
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
    openLogJobId: null,
    jobLogs: {},
    loadingJobLogId: null,
    workflows: [],
    workflowsLoaded: false,
    showDispatchForm: false,
    dispatchingWorkflow: false,
  };

  const resetRepoTransientState = () => {
    repoLoadGen++;
    searchGen++;
    graphGen++;
    commitGen++;
    compareGen++;
    codeTreeGen++;
    codeFileGen++;
    fileHistoryGen++;
    issuesGen++;
    issueDetailGen++;
    prsGen++;
    prDetailGen++;
    runsGen++;
    embedBranchGen++;
    if (statsRetryTimer) {
      clearTimeout(statsRetryTimer);
      statsRetryTimer = null;
    }
    if (dispatchRefreshTimer) {
      clearTimeout(dispatchRefreshTimer);
      dispatchRefreshTimer = null;
    }
    repoImgCache.clear();
    state.repo = null;
    state.loadingRepo = false;
    state.repoError = null;
    state.noAccess = false;
    state.allowPrivateSync = false;
    state.repoSearching = false;
    state.searchPendingCount = 0;
    state.loadingGraph = false;
    state.loadingCommitDetail = false;
    state.loadingGraphCompare = false;
    state.loadingCompare = false;
    state.creatingPr = false;
    state.committingFile = false;
    state.loadingFileHistory = false;
    state.loadingFile = false;
    state.loadingIssues = false;
    state.loadingIssueDetail = false;
    state.loadingPrs = false;
    state.loadingPrDetail = false;
    state.prActionBusy = false;
    state.loadingRuns = false;
    state.loadingJobLogId = null;
    state.dispatchingWorkflow = false;
    state.languages = {};
    state.activityWeeks = [];
    state.activityComputing = false;
    state.contributors = [];
    state.readme = null;
    state.readmeLoaded = false;
    state.branches = [];
    state.tags = [];
    state.graphMode = 'all';
    state.graphCommits = [];
    state.graphSearch = '';
    state.graphPage = 1;
    state.selectedCommitSha = null;
    state.selectedCommitDetail = null;
    state.graphCompareSha = null;
    state.graphCompareResult = null;
    state.compareBase = '';
    state.compareHead = '';
    state.compareResult = null;
    state.showCreatePrForm = false;
    state.newPrDraft = { title: '', body: '', draft: false };
    state.branchAheadBehind = {};
    state.milestones = [];
    state.releases = [];
    state.branchesLoaded = false;
    state.codeRef = '';
    state.codeTree = [];
    state.codeTreeTruncated = false;
    state.codeLoadedRef = null;
    state.codeFilter = '';
    state.selectedFile = null;
    state.selectedFileContent = null;
    state.selectedFileError = null;
    state.selectedFileImageUrl = null;
    state.selectedFileHighlightLine = null;
    state.editingFile = false;
    state.editingFileSha = null;
    state.editorDraft = '';
    state.editFileMsg = '';
    state.commitToNewBranch = false;
    state.newBranchName = '';
    state.creatingNewFile = false;
    state.newFileDraft = { path: '', content: '', msg: '' };
    state.showFileHistory = false;
    state.fileHistoryCommits = [];
    state.codePath = '';
    state.repoSearchQuery = '';
    state.repoSearchError = null;
    state.searchCodeHits = [];
    state.searchFileHits = [];
    state.searchCommitHits = [];
    state.searchIssueHits = [];
    state.issues = [];
    state.issuesLoaded = false;
    state.showNewIssueForm = false;
    state.editingIssue = false;
    state.repoLabels = [];
    state.repoAssignees = [];
    state.triageMetaLoaded = false;
    state.selectedIssueNum = null;
    state.selectedIssueDetail = null;
    state.selectedIssueComments = [];
    state.prs = [];
    state.prsLoaded = false;
    state.selectedPrNum = null;
    state.selectedPrDetail = null;
    state.selectedPrReviews = [];
    state.selectedPrReviewComments = [];
    state.selectedPrComments = [];
    state.selectedPrFiles = [];
    state.selectedPrChecks = [];
    state.replyingThreadId = null;
    state.draftLineComment = null;
    state.diffFileFilter = '';
    state.prCommentDraft = '';
    state.runs = [];
    state.runsBranch = '';
    state.runsLoaded = false;
    state.expandedRunId = null;
    state.runJobs = {};
    state.openLogJobId = null;
    state.jobLogs = {};
    state.workflows = [];
    state.workflowsLoaded = false;
    state.showDispatchForm = false;
    state.dispatchInputsDraft = '';
    state.embedBranch = state.config.embedBranch || '';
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
    const gen = ++repoLoadGen;
    state.configuring = false;
    state.repoError = null;
    state.noAccess = false;

    // Hydrate instantly from encrypted per-user warm cache so reopening a repo paints immediately.
    if (!bypassCache && !state.repo) {
      const warm = await loadWarmRepoCache(taro, owner, repoName);
      if (warm && gen === repoLoadGen && !unmounted) {
        state.repo = warm.repo;
        if (warm.languages) state.languages = warm.languages;
        if (warm.branches?.length) state.branches = warm.branches;
        if (warm.runs?.length) {
          state.runs = warm.runs;
          state.runsLoaded = true;
        }
        if (warm.latestCommits?.length) {
          state.graphCommits = warm.latestCommits;
          state.activityWeeks = synthesizeWeeklyActivityFromCommits(warm.latestCommits);
        }
        if (warm.readme !== undefined) {
          state.readme = warm.readme;
          state.readmeLoaded = true;
        }
        if (!state.codeRef) state.codeRef = warm.repo.default_branch;
        if (!state.compareBase) state.compareBase = warm.repo.default_branch;
        // Seed ETags so the live revalidation below gets free 304 responses when unchanged.
        const repoPath = `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repoName)}`;
        gh.seedWarmEntry(repoPath, warm.repo, warm.etags?.[repoPath]);
        if (warm.languages) {
          const langPath = `${repoPath}/languages`;
          gh.seedWarmEntry(langPath, warm.languages, warm.etags?.[langPath]);
        }
        render();
      }
    }

    state.loadingRepo = !state.repo;
    if (state.loadingRepo) render();

    try {
      state.signedIn = await gh.hasToken();
      if (state.signedIn && !state.viewer) {
        state.viewer = await gh.getViewer().catch(() => null);
      }
      const repo = await gh.getRepo(owner, repoName, bypassCache);
      if (unmounted || gen !== repoLoadGen) return;
      state.repo = repo;
      state.allowPrivateSync = repo.private
        ? await getUserPrivateWorkspaceSyncOptIn(taro, repo.owner.login, repo.name)
        : false;
      if (unmounted || gen !== repoLoadGen) return;
      if (!state.codeRef) state.codeRef = repo.default_branch;
      if (!state.compareBase) state.compareBase = repo.default_branch;

      // Update encrypted item summary & search text strictly obeying shared-workspace privacy.
      void persistSafeRepoMeta(repo);

      const activeEmbedBranch = state.embedBranch || repo.default_branch;

      if (isEmbedded) {
        // Lightweight Board embed load: skip heavy stats, tags, and README.
        const [langs, branches, commits, runs] = await Promise.all([
          gh.getLanguages(owner, repoName).catch(() => state.languages),
          gh.listBranches(owner, repoName, 15).catch(() => state.branches),
          gh.listCommits(owner, repoName, { sha: activeEmbedBranch, perPage: 10 }).catch(() => state.graphCommits),
          gh.listWorkflowRuns(owner, repoName, { branch: state.embedBranch || undefined, perPage: 6 }).catch(() => state.runs),
        ]);
        if (unmounted || gen !== repoLoadGen) return;
        state.languages = langs;
        state.branches = branches;
        state.graphCommits = commits;
        state.activityWeeks = synthesizeWeeklyActivityFromCommits(commits);
        state.runs = runs;
        state.runsLoaded = true;
        void ensureEmbedLensLoaded(state.embedLens);
      } else {
        // Stage 1: paint core repo + README + latest commits + CI first.
        const [commits, runs, langs, branches] = await Promise.all([
          gh.listCommits(owner, repoName, { sha: repo.default_branch, perPage: 35 }).catch(() => state.graphCommits),
          gh.listWorkflowRuns(owner, repoName, { perPage: 10 }).catch(() => state.runs),
          gh.getLanguages(owner, repoName).catch(() => state.languages),
          gh.listBranches(owner, repoName, 40).catch(() => state.branches),
        ]);
        if (unmounted || gen !== repoLoadGen) return;
        state.graphCommits = commits;
        state.runs = runs;
        state.runsLoaded = true;
        state.languages = langs;
        state.branches = branches;
        if (!state.activityWeeks.length && commits.length) {
          state.activityWeeks = synthesizeWeeklyActivityFromCommits(commits);
        }
        if (!state.compareHead && branches.length > 1) {
          const other = branches.find((b) => b.name !== repo.default_branch);
          if (other) state.compareHead = other.name;
        }
        state.loadingRepo = false;
        render();

        // Stage 2: fetch README + secondary stats/tags + warm file tree after core is visible.
        const readmePromise = loadReadme(owner, repoName, repo.default_branch, gen);
        if (state.activeTab !== 'overview') {
          void ensureTabLoaded(state.activeTab);
        }
        // Quietly warm the default branch file tree so filename search and Code tab are instant.
        if (state.codeLoadedRef !== repo.default_branch && !state.codeTree.length) {
          void gh
            .getRepoTree(owner, repoName, repo.default_branch)
            .then((treeRes) => {
              if (!unmounted && gen === repoLoadGen && !state.codeTree.length) {
                state.codeTree = treeRes.tree;
                state.codeTreeTruncated = treeRes.truncated;
                state.codeLoadedRef = repo.default_branch;
              }
            })
            .catch(() => {});
        }

        const [tags, act, contribs] = await Promise.all([
          gh.listTags(owner, repoName, 30).catch(() => state.tags),
          gh.getCommitActivity(owner, repoName).catch(() => ({ status: 0, weeks: [] })),
          gh.getContributorsStats(owner, repoName).catch(() => ({ status: 0, contributors: [] })),
        ]);
        if (unmounted || gen !== repoLoadGen) return;
        state.tags = tags;
        state.activityComputing = act.status === 202;
        if (act.weeks.length > 0) state.activityWeeks = act.weeks;
        if (contribs.contributors.length > 0) state.contributors = contribs.contributors;

        // Auto-retry once after 2.5s if GitHub is computing stats (202 Accepted).
        if (state.activityComputing && !statsRetryTimer) {
          statsRetryTimer = setTimeout(async () => {
            statsRetryTimer = null;
            if (unmounted || gen !== repoLoadGen || !state.repo) return;
            const [act2, contribs2] = await Promise.all([
              gh.getCommitActivity(owner, repoName).catch(() => ({ status: 0, weeks: [] })),
              gh.getContributorsStats(owner, repoName).catch(() => ({ status: 0, contributors: [] })),
            ]);
            if (unmounted || gen !== repoLoadGen) return;
            state.activityComputing = act2.status === 202;
            if (act2.weeks.length > 0) state.activityWeeks = act2.weeks;
            if (contribs2.contributors.length > 0) state.contributors = contribs2.contributors;
            render();
          }, 2500);
        }

        await readmePromise;
        if (unmounted || gen !== repoLoadGen) return;

        // Persist compact per-user encrypted warm cache for fast next open.
        const repoPath = `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repoName)}`;
        void saveWarmRepoCache(taro, owner, repoName, {
          savedAt: Date.now(),
          repo,
          languages: state.languages,
          branches: state.branches,
          runs: state.runs,
          latestCommits: state.graphCommits,
          readme: state.readme,
          etags: gh.exportEtags([repoPath, `${repoPath}/languages`]),
        });
      }
    } catch (err) {
      if (unmounted || gen !== repoLoadGen) return;
      if (err instanceof GitHubApiError && (err.isNotFound || err.isAuthError || err.isForbidden)) {
        state.noAccess = true;
        state.repoError = err.message;
        if (context.canEdit && state.config.isPrivateHint) {
          void taro.item.setSummary(buildPrivateRepoFallbackSummary(owner, repoName)).catch(() => {});
        }
      } else {
        state.repoError = err instanceof Error ? err.message : 'Could not load repository.';
      }
    } finally {
      if (gen === repoLoadGen) {
        lastRefreshMs = Date.now();
        state.loadingRepo = false;
        render();
      }
    }
  };

  const loadReadme = async (owner: string, repoName: string, ref: string, gen = repoLoadGen) => {
    try {
      const next = await gh.getReadme(owner, repoName, ref);
      if (unmounted || gen !== repoLoadGen) return;
      state.readme = next;
    } catch {
      if (unmounted || gen !== repoLoadGen) return;
      if (!state.readmeLoaded) state.readme = null;
    } finally {
      if (!unmounted && gen === repoLoadGen) {
        state.readmeLoaded = true;
        render();
      }
    }
  };

  const loadGraphData = async () => {
    if (!state.repo) return;
    const gGen = ++graphGen;
    const rGen = repoLoadGen;
    const owner = state.repo.owner.login;
    const repoName = state.repo.name;
    const defaultBranch = state.repo.default_branch;
    state.loadingGraph = true;
    render();
    try {
      if (state.graphMode === 'all') {
        const branchList = state.branches.length ? state.branches : await gh.listBranches(owner, repoName, 40);
        if (unmounted || gGen !== graphGen || rGen !== repoLoadGen) return;
        state.branches = branchList;
        const sorted = [
          ...branchList.filter((b) => b.name === defaultBranch),
          ...branchList.filter((b) => b.name !== defaultBranch),
        ].slice(0, 6);
        const perBranch = sorted.length > 2 ? 25 : 40;
        const lists = await Promise.all(
          sorted.map((b) =>
            gh.listCommits(owner, repoName, { sha: b.name, perPage: perBranch, page: state.graphPage }).catch(() => [])
          )
        );
        if (unmounted || gGen !== graphGen || rGen !== repoLoadGen) return;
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
        if (unmounted || gGen !== graphGen || rGen !== repoLoadGen) return;
        state.graphCommits =
          state.graphPage > 1 ? mergeBranchCommits([state.graphCommits, list], state.graphPage * 60) : list;
      }
    } catch (err) {
      if (gGen === graphGen && rGen === repoLoadGen) {
        await taro.ui.toast(err instanceof Error ? err.message : 'Could not load commit graph.', 'error');
      }
    } finally {
      if (gGen === graphGen && rGen === repoLoadGen) {
        state.loadingGraph = false;
        render();
      }
    }
  };

  const loadCommitDetail = async (sha: string) => {
    if (!state.repo) return;
    const cGen = ++commitGen;
    const rGen = repoLoadGen;
    state.selectedCommitSha = sha;
    state.selectedCommitDetail = null;
    state.graphCompareSha = null;
    state.graphCompareResult = null;
    state.loadingCommitDetail = true;
    render();
    try {
      const detail = await gh.getCommit(state.repo.owner.login, state.repo.name, sha);
      if (unmounted || cGen !== commitGen || rGen !== repoLoadGen) return;
      state.selectedCommitDetail = detail;
    } catch (err) {
      if (cGen === commitGen && rGen === repoLoadGen) {
        await taro.ui.toast(err instanceof Error ? err.message : 'Could not load commit diff.', 'error');
      }
    } finally {
      if (cGen === commitGen && rGen === repoLoadGen) {
        state.loadingCommitDetail = false;
        render();
      }
    }
  };

  const loadCommitCompare = async (baseSha: string, headSha: string) => {
    if (!state.repo || baseSha === headSha) return;
    const cGen = ++commitGen;
    const rGen = repoLoadGen;
    // Store the comparison base SHA and ensure loadingCommitDetail is cleared.
    state.selectedCommitSha = headSha;
    state.loadingCommitDetail = false;
    state.graphCompareSha = baseSha;
    state.graphCompareResult = null;
    state.loadingGraphCompare = true;
    render();
    try {
      const cmp = await gh.compareRefs(state.repo.owner.login, state.repo.name, baseSha, headSha);
      if (unmounted || cGen !== commitGen || rGen !== repoLoadGen) return;
      state.graphCompareResult = cmp;
    } catch (err) {
      if (cGen === commitGen && rGen === repoLoadGen) {
        await taro.ui.toast(err instanceof Error ? err.message : 'Could not compare commits.', 'error');
      }
    } finally {
      if (cGen === commitGen && rGen === repoLoadGen) {
        state.loadingGraphCompare = false;
        render();
      }
    }
  };

  const loadBranchesExtras = async () => {
    if (!state.repo) return;
    const rGen = repoLoadGen;
    const owner = state.repo.owner.login;
    const repoName = state.repo.name;
    const defaultBranch = state.repo.default_branch;
    const [milestones, releases] = await Promise.all([
      gh.listMilestones(owner, repoName, 'all').catch(() => []),
      gh.listReleases(owner, repoName, 15).catch(() => []),
    ]);
    if (unmounted || rGen !== repoLoadGen) return;
    state.milestones = milestones;
    state.releases = releases;
    state.branchesLoaded = true;
    render();
    // Compute ahead/behind for top 6 non-default branches concurrently (bounded to 4).
    const others = state.branches.filter((b) => b.name !== defaultBranch && !state.branchAheadBehind[b.name]).slice(0, 6);
    if (!others.length) return;
    let updatedAny = false;
    await runWithConcurrency(others, 4, async (b) => {
      try {
        const cmp = await gh.compareRefs(owner, repoName, defaultBranch, b.name);
        if (unmounted || rGen !== repoLoadGen) return;
        state.branchAheadBehind[b.name] = { ahead: cmp.ahead_by, behind: cmp.behind_by };
        updatedAny = true;
      } catch {
        // Ignore compare errors.
      }
    });
    if (updatedAny && !unmounted && rGen === repoLoadGen && !isUserTypingOrInspectingPopover()) {
      render();
    }
  };

  const runCompare = async () => {
    if (!state.repo || !state.compareBase || !state.compareHead) return;
    const cGen = ++compareGen;
    const rGen = repoLoadGen;
    state.loadingCompare = true;
    state.compareResult = null;
    render();
    try {
      const res = await gh.compareRefs(
        state.repo.owner.login,
        state.repo.name,
        state.compareBase,
        state.compareHead
      );
      if (unmounted || cGen !== compareGen || rGen !== repoLoadGen) return;
      state.compareResult = res;
    } catch (err) {
      if (cGen === compareGen && rGen === repoLoadGen) {
        await taro.ui.toast(err instanceof Error ? err.message : 'Compare failed.', 'error');
      }
    } finally {
      if (cGen === compareGen && rGen === repoLoadGen) {
        state.loadingCompare = false;
        render();
      }
    }
  };

  const loadCodeTree = async (ref: string) => {
    if (!state.repo) return;
    const tGen = ++codeTreeGen;
    const rGen = repoLoadGen;
    state.codeRef = ref;
    try {
      const res = await gh.getRepoTree(state.repo.owner.login, state.repo.name, ref);
      if (unmounted || tGen !== codeTreeGen || rGen !== repoLoadGen) return;
      state.codeTree = res.tree;
      state.codeTreeTruncated = res.truncated;
      state.codeLoadedRef = ref;
    } catch (err) {
      if (tGen === codeTreeGen && rGen === repoLoadGen) {
        await taro.ui.toast(err instanceof Error ? err.message : 'Could not load repository tree.', 'error');
      }
    }
    if (!unmounted && tGen === codeTreeGen && rGen === repoLoadGen) render();
  };

  const isImageFile = (filePath: string): boolean => /\.(png|jpe?g|gif|webp|svg|ico)$/i.test(filePath);

  const loadCodeFile = async (filePath: string, highlightQuery?: string) => {
    if (!state.repo) return;
    const fGen = ++codeFileGen;
    const rGen = repoLoadGen;
    const owner = state.repo.owner.login;
    const repoName = state.repo.name;
    const ref = state.codeRef || state.repo.default_branch;
    state.selectedFile = filePath;
    state.selectedFileContent = null;
    state.selectedFileError = null;
    state.selectedFileImageUrl = null;
    state.selectedFileHighlightLine = null;
    state.editingFile = false;
    state.editingFileSha = null;
    state.showFileHistory = false;
    state.fileHistoryCommits = [];
    state.loadingFile = true;
    render();
    try {
      if (isImageFile(filePath)) {
        const cacheKey = `${owner}/${repoName}@${ref}:${filePath}`;
        const dataUrl = repoImgCache.get(cacheKey) || (await gh.getRepoImageDataUrl(owner, repoName, filePath, ref));
        if (unmounted || fGen !== codeFileGen || rGen !== repoLoadGen) return;
        if (dataUrl) {
          setRepoImgCache(cacheKey, dataUrl);
          state.selectedFileImageUrl = dataUrl;
        } else {
          state.selectedFileError = 'Image preview is unavailable (file may exceed 1 MB or contain unsupported SVG content).';
        }
      } else {
        const text = await gh.getRawFile(owner, repoName, filePath, ref);
        if (unmounted || fGen !== codeFileGen || rGen !== repoLoadGen) return;
        state.selectedFileContent = text;
        if (highlightQuery) {
          state.selectedFileHighlightLine = findFirstMatchingLine(text, highlightQuery);
        }
      }
    } catch (err) {
      if (unmounted || fGen !== codeFileGen || rGen !== repoLoadGen) return;
      state.selectedFileError = err instanceof Error ? err.message : String(err);
    } finally {
      if (fGen === codeFileGen && rGen === repoLoadGen) {
        state.loadingFile = false;
        render();
      }
    }
  };

  const loadFileHistory = async (filePath: string) => {
    if (!state.repo) return;
    const hGen = ++fileHistoryGen;
    const rGen = repoLoadGen;
    state.showFileHistory = true;
    state.loadingFileHistory = true;
    render();
    try {
      const list = await gh.listCommits(state.repo.owner.login, state.repo.name, {
        sha: state.codeRef || state.repo.default_branch,
        path: filePath,
        perPage: 20,
      });
      if (unmounted || hGen !== fileHistoryGen || rGen !== repoLoadGen) return;
      state.fileHistoryCommits = list;
    } catch (err) {
      if (hGen === fileHistoryGen && rGen === repoLoadGen) {
        await taro.ui.toast(err instanceof Error ? err.message : 'Could not load file history.', 'error');
      }
    } finally {
      if (hGen === fileHistoryGen && rGen === repoLoadGen) {
        state.loadingFileHistory = false;
        render();
      }
    }
  };

  const ensureTriageMeta = async () => {
    if (!state.repo || state.triageMetaLoaded) return;
    const rGen = repoLoadGen;
    const owner = state.repo.owner.login;
    const repoName = state.repo.name;
    const [labels, assignees, milestones] = await Promise.all([
      gh.listLabels(owner, repoName).catch(() => []),
      gh.listAssignees(owner, repoName).catch(() => []),
      state.milestones.length ? Promise.resolve(state.milestones) : gh.listMilestones(owner, repoName, 'open').catch(() => []),
    ]);
    if (unmounted || rGen !== repoLoadGen) return;
    state.repoLabels = labels;
    state.repoAssignees = assignees;
    if (!state.milestones.length) state.milestones = milestones;
    state.triageMetaLoaded = true;
    if (!isUserTypingOrInspectingPopover()) render();
  };

  const loadIssues = async () => {
    if (!state.repo) return;
    const iGen = ++issuesGen;
    const rGen = repoLoadGen;
    state.loadingIssues = true;
    render();
    try {
      const raw = await gh.listIssues(state.repo.owner.login, state.repo.name, {
        state: state.issueState,
        perPage: 60,
      });
      if (unmounted || iGen !== issuesGen || rGen !== repoLoadGen) return;
      state.issues = raw.filter((it) => !it.pull_request);
      state.issuesLoaded = true;
      void persistSafeRepoMeta(state.repo);
    } catch (err) {
      if (iGen === issuesGen && rGen === repoLoadGen) {
        await taro.ui.toast(err instanceof Error ? err.message : 'Could not load issues.', 'error');
      }
    } finally {
      if (iGen === issuesGen && rGen === repoLoadGen) {
        state.loadingIssues = false;
        render();
      }
    }
  };

  const loadIssueDetail = async (num: number) => {
    if (!state.repo) return;
    const dGen = ++issueDetailGen;
    const rGen = repoLoadGen;
    const owner = state.repo.owner.login;
    const repoName = state.repo.name;
    state.selectedIssueNum = num;
    state.selectedIssueDetail = state.issues.find((i) => i.number === num) || null;
    state.editingIssue = false;
    state.selectedIssueComments = [];
    state.loadingIssueDetail = true;
    render();
    try {
      const needFetchIssue = !state.selectedIssueDetail;
      const [fetchedIssue, comments] = await Promise.all([
        needFetchIssue ? gh.getIssue(owner, repoName, num).catch(() => null) : Promise.resolve(state.selectedIssueDetail),
        gh.listIssueComments(owner, repoName, num),
      ]);
      if (unmounted || dGen !== issueDetailGen || rGen !== repoLoadGen) return;
      if (fetchedIssue) state.selectedIssueDetail = fetchedIssue;
      state.selectedIssueComments = comments;
      if (state.signedIn && !state.triageMetaLoaded) {
        void ensureTriageMeta();
      }
    } catch {
      if (dGen === issueDetailGen && rGen === repoLoadGen) {
        state.selectedIssueComments = [];
      }
    } finally {
      if (dGen === issueDetailGen && rGen === repoLoadGen) {
        state.loadingIssueDetail = false;
        render();
      }
    }
  };

  const loadPrs = async () => {
    if (!state.repo) return;
    const pGen = ++prsGen;
    const rGen = repoLoadGen;
    state.loadingPrs = true;
    render();
    try {
      const list = await gh.listPullRequests(state.repo.owner.login, state.repo.name, {
        state: state.prState,
        perPage: 40,
      });
      if (unmounted || pGen !== prsGen || rGen !== repoLoadGen) return;
      state.prs = list;
      state.prsLoaded = true;
      if (state.prState === 'open') {
        void persistSafeRepoMeta(state.repo, state.prs.length);
      }
    } catch (err) {
      if (pGen === prsGen && rGen === repoLoadGen) {
        await taro.ui.toast(err instanceof Error ? err.message : 'Could not load pull requests.', 'error');
      }
    } finally {
      if (pGen === prsGen && rGen === repoLoadGen) {
        state.loadingPrs = false;
        render();
      }
    }
  };

  const loadPrDetail = async (num: number) => {
    if (!state.repo) return;
    const dGen = ++prDetailGen;
    const rGen = repoLoadGen;
    const owner = state.repo.owner.login;
    const repoName = state.repo.name;
    state.selectedPrNum = num;
    state.selectedPrDetail = null;
    state.selectedPrReviews = [];
    state.selectedPrReviewComments = [];
    state.replyingThreadId = null;
    state.draftLineComment = null;
    state.prCommentDraft = '';
    state.selectedPrComments = [];
    state.selectedPrFiles = [];
    state.selectedPrChecks = [];
    state.loadingPrDetail = true;
    render();
    try {
      const [detail, comments, files, reviews, reviewComments] = await Promise.all([
        gh.getPullRequest(owner, repoName, num),
        gh.listIssueComments(owner, repoName, num),
        gh.listPullRequestFiles(owner, repoName, num),
        gh.listPullRequestReviews(owner, repoName, num),
        gh.listPullRequestReviewComments(owner, repoName, num),
      ]);
      if (unmounted || dGen !== prDetailGen || rGen !== repoLoadGen) return;
      state.selectedPrDetail = detail;
      state.selectedPrComments = comments;
      state.selectedPrFiles = files;
      state.selectedPrReviews = reviews;
      state.selectedPrReviewComments = reviewComments;
      const checks = await gh.listCheckRuns(owner, repoName, detail.head.sha);
      if (unmounted || dGen !== prDetailGen || rGen !== repoLoadGen) return;
      state.selectedPrChecks = checks;
    } catch (err) {
      if (dGen === prDetailGen && rGen === repoLoadGen) {
        await taro.ui.toast(err instanceof Error ? err.message : 'Could not load pull request.', 'error');
      }
    } finally {
      if (dGen === prDetailGen && rGen === repoLoadGen) {
        state.loadingPrDetail = false;
        render();
      }
    }
  };

  const loadJobLogs = async (jobId: number) => {
    if (!state.repo) return;
    if (state.openLogJobId === jobId) {
      state.openLogJobId = null;
      render();
      return;
    }
    const rGen = repoLoadGen;
    state.openLogJobId = jobId;
    if (state.jobLogs[jobId]) {
      render();
      return;
    }
    state.loadingJobLogId = jobId;
    render();
    try {
      const rawLog = await gh.getWorkflowJobLogs(state.repo.owner.login, state.repo.name, jobId);
      if (unmounted || rGen !== repoLoadGen) return;
      // Cap stored raw log in memory to prevent multi-MB retention.
      state.jobLogs[jobId] = rawLog.length > 750_000 ? rawLog.slice(-750_000) : rawLog;
    } catch (err) {
      if (unmounted || rGen !== repoLoadGen) return;
      state.jobLogs[jobId] = `Could not fetch job logs: ${err instanceof Error ? err.message : String(err)}`;
    } finally {
      if (rGen === repoLoadGen) {
        state.loadingJobLogId = null;
        render();
      }
    }
  };

  const loadWorkflows = async () => {
    if (!state.repo || state.workflowsLoaded) return;
    const rGen = repoLoadGen;
    const wfs = await gh.listWorkflows(state.repo.owner.login, state.repo.name);
    if (unmounted || rGen !== repoLoadGen) return;
    state.workflows = wfs;
    state.workflowsLoaded = true;
    render();
  };

  const loadRuns = async () => {
    if (!state.repo) return;
    const aGen = ++runsGen;
    const rGen = repoLoadGen;
    state.loadingRuns = true;
    render();
    try {
      const runs = await gh.listWorkflowRuns(state.repo.owner.login, state.repo.name, {
        branch: state.runsBranch || undefined,
        perPage: 25,
      });
      if (unmounted || aGen !== runsGen || rGen !== repoLoadGen) return;
      state.runs = runs;
      state.runsLoaded = true;
    } catch (err) {
      if (aGen === runsGen && rGen === repoLoadGen) {
        await taro.ui.toast(err instanceof Error ? err.message : 'Could not load workflow runs.', 'error');
      }
    } finally {
      if (aGen === runsGen && rGen === repoLoadGen) {
        state.loadingRuns = false;
        render();
      }
    }
  };

  const computeLocalSearchHits = (q: string) => {
    const lower = q.toLowerCase();
    state.searchFileHits = state.codeTree
      .filter((e) => e.type === 'blob' && e.path.toLowerCase().includes(lower))
      .slice(0, 40);
    state.searchCommitHits = state.graphCommits
      .filter(
        (c) =>
          c.sha.toLowerCase().includes(lower) ||
          c.commit.message.toLowerCase().includes(lower) ||
          (c.author?.login || c.commit.author.name || '').toLowerCase().includes(lower)
      )
      .slice(0, 20);
    const localIssues: GitHubIssue[] = state.issues.filter(
      (i) => i.title.toLowerCase().includes(lower) || String(i.number) === lower
    );
    state.searchIssueHits = localIssues.slice(0, 20);
  };

  const runRepoSearch = async (rawQuery: string) => {
    if (!state.repo) return;
    const q = rawQuery.trim();
    const sGen = ++searchGen;
    state.repoSearchQuery = q;
    state.repoSearchError = null;
    if (!q) {
      state.searchCodeHits = [];
      state.searchFileHits = [];
      state.searchCommitHits = [];
      state.searchIssueHits = [];
      state.repoSearching = false;
      state.searchPendingCount = 0;
      render();
      return;
    }

    state.activeTab = 'search';
    state.searchCodeHits = [];
    // Instant local matches (0ms wait) from already-warmed file tree, commits, and issues.
    computeLocalSearchHits(q);

    const owner = state.repo.owner.login;
    const repoName = state.repo.name;
    const ref = state.codeRef || state.repo.default_branch;
    const scope = state.repoSearchScope;

    const tasks: Array<Promise<void>> = [];
    const wantFiles = scope === 'all' || scope === 'files';
    const wantCode = scope === 'all' || scope === 'code';
    const wantCommits = scope === 'all' || scope === 'commits';
    const wantIssues = scope === 'all' || scope === 'issues';

    const finishOne = () => {
      if (unmounted || sGen !== searchGen) return;
      state.searchPendingCount = Math.max(0, state.searchPendingCount - 1);
      if (state.searchPendingCount === 0) state.repoSearching = false;
      render();
    };

    if (wantFiles && state.codeLoadedRef !== ref && !state.codeTree.length) {
      tasks.push(
        gh
          .getRepoTree(owner, repoName, ref)
          .then((res) => {
            if (unmounted || sGen !== searchGen) return;
            state.codeTree = res.tree;
            state.codeTreeTruncated = res.truncated;
            state.codeLoadedRef = ref;
            const lower = q.toLowerCase();
            state.searchFileHits = state.codeTree
              .filter((e) => e.type === 'blob' && e.path.toLowerCase().includes(lower))
              .slice(0, 40);
          })
          .catch(() => {})
          .finally(finishOne)
      );
    }

    if (wantCode) {
      tasks.push(
        gh
          .searchCode(owner, repoName, q, 20)
          .then((res) => {
            if (unmounted || sGen !== searchGen) return;
            state.searchCodeHits = res.items.map((hit) => ({
              name: hit.name,
              path: hit.path,
              html_url: hit.html_url,
              fragment: hit.text_matches?.[0]?.fragment || '',
            }));
          })
          .catch(() => {
            if (unmounted || sGen !== searchGen) return;
            if (!state.signedIn) {
              state.repoSearchError =
                'GitHub requires sign-in for code content search. File names, commits, issues and PRs are shown below.';
            }
          })
          .finally(finishOne)
      );
    }

    if (wantCommits) {
      tasks.push(
        gh
          .searchCommits(owner, repoName, q, 20)
          .then((res) => {
            if (unmounted || sGen !== searchGen) return;
            if (res.items.length) state.searchCommitHits = res.items;
          })
          .catch(() => {})
          .finally(finishOne)
      );
    }

    if (wantIssues) {
      tasks.push(
        gh
          .searchIssues(`repo:${owner}/${repoName} ${q}`, 20)
          .then((res) => {
            if (unmounted || sGen !== searchGen) return;
            state.searchIssueHits = res.items;
          })
          .catch(() => {})
          .finally(finishOne)
      );
    }

    state.searchPendingCount = tasks.length;
    state.repoSearching = tasks.length > 0;
    render();
    if (tasks.length) {
      await Promise.allSettled(tasks);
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
          <div id="gh-manual-repo-form" class="gh-row-inline gh-mt-10" role="search">
            <input id="gh-manual-repo-input" class="taro-input" placeholder="owner/repo, GitHub URL, or search query..." value="${state.config.owner && state.config.repo ? escapeHtml(repoFullName(state.config.owner, state.config.repo)) : ''}" />
            <button type="button" id="gh-manual-repo-submit" class="taro-btn taro-btn-primary">Link or search</button>
          </div>
          ${state.searchingPublicRepos ? '<div class="gh-empty taro-muted gh-small">Searching GitHub repositories...</div>' : ''}
          ${state.pickerSearchResults.length ? `
            <div class="gh-picker-list gh-mt-8">
              ${state.pickerSearchResults
                .slice(0, 10)
                .map((r) => `
                  <div class="gh-picker-row">
                    <div class="gh-picker-main">
                      <div class="gh-strong">${escapeHtml(r.full_name)} ${r.private ? '<span class="gh-pill gh-pill-private">Private</span>' : ''}</div>
                      <div class="taro-muted gh-small">${r.description ? `${escapeHtml(r.description.slice(0, 95))} · ` : ''}${r.language ? `${escapeHtml(r.language)} · ` : ''}${formatCompactNumber(r.stargazers_count)} stars</div>
                    </div>
                    <button type="button" class="taro-btn gh-btn-sm" data-pick-repo="${escapeHtml(r.full_name)}" data-private="${r.private ? '1' : '0'}">Select</button>
                  </div>
                `)
                .join('')}
            </div>
          ` : ''}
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
    const latestCommit = state.graphCommits[0];
    const ciDot =
      latestRun?.conclusion === 'success'
        ? '<span class="gh-ci-dot is-ok" title="Latest CI passed"></span>'
        : latestRun?.conclusion === 'failure'
          ? '<span class="gh-ci-dot is-fail" title="Latest CI failed"></span>'
          : latestRun
            ? '<span class="gh-ci-dot is-run" title="CI running"></span>'
            : '';
    const lenses: Array<[EmbedLensId, string]> = [
      ['overview', 'Summary'],
      ['commits', 'Commits'],
      ['prs', 'PRs'],
      ['issues', 'Issues'],
      ['actions', 'CI'],
    ];

    let body = '';
    if (state.embedLens === 'overview') {
      body = `
        <div class="gh-embed-summary">
          ${repo.description ? `<p class="gh-embed-desc">${escapeHtml(repo.description)}</p>` : ''}
          <div class="gh-embed-stats">
            <div class="gh-embed-stat"><span class="gh-embed-stat-v">${formatCompactNumber(repo.stargazers_count)}</span><span class="gh-embed-stat-k">Stars</span></div>
            <div class="gh-embed-stat"><span class="gh-embed-stat-v">${formatCompactNumber(repo.forks_count)}</span><span class="gh-embed-stat-k">Forks</span></div>
            <div class="gh-embed-stat"><span class="gh-embed-stat-v">${repo.open_issues_count}</span><span class="gh-embed-stat-k">Open</span></div>
            <div class="gh-embed-stat"><span class="gh-embed-stat-v">${state.branches.length}</span><span class="gh-embed-stat-k">Branches</span></div>
          </div>
          ${renderLanguageBar(state.languages)}
          <div class="gh-embed-pulse">${renderCommitPulseSvg(state.activityWeeks, 54)}</div>
          ${latestCommit ? `
            <button type="button" class="gh-embed-latest" data-ext-url="${escapeHtml(latestCommit.html_url)}">
              <code class="gh-sha">${shortSha(latestCommit.sha)}</code>
              <span class="gh-embed-latest-msg">${escapeHtml(firstLine(latestCommit.commit.message))}</span>
              <span class="taro-muted gh-small">${relativeTime(latestCommit.commit.author.date)}</span>
            </button>
          ` : ''}
        </div>
      `;
    } else if (state.embedLens === 'commits') {
      body = state.graphCommits.length
        ? `<div class="gh-embed-list">
            ${state.graphCommits
              .slice(0, 8)
              .map((c) => `
                <button type="button" class="gh-embed-row" data-ext-url="${escapeHtml(c.html_url)}">
                  <span class="gh-embed-bullet"></span>
                  <div class="gh-embed-row-main">
                    <div class="gh-embed-row-title">${escapeHtml(firstLine(c.commit.message))}</div>
                    <div class="gh-embed-row-sub"><code class="gh-sha">${shortSha(c.sha)}</code><span>${escapeHtml(c.author?.login || c.commit.author.name)}</span><span>· ${relativeTime(c.commit.author.date)}</span></div>
                  </div>
                </button>
              `)
              .join('')}
          </div>`
        : '<div class="gh-empty taro-muted">No recent commits.</div>';
    } else if (state.embedLens === 'prs') {
      body = state.loadingPrs
        ? '<div class="gh-empty taro-muted">Loading pull requests...</div>'
        : state.prs.length
          ? `<div class="gh-embed-list">${state.prs
              .slice(0, 8)
              .map((pr) => `
                <button type="button" class="gh-embed-row" data-ext-url="${escapeHtml(pr.html_url)}">
                  <span class="gh-state-dot ${pr.state === 'open' ? 'is-open' : 'is-closed'}"></span>
                  <div class="gh-embed-row-main">
                    <div class="gh-embed-row-title"><span class="gh-num">#${pr.number}</span> ${escapeHtml(pr.title)}</div>
                    <div class="gh-embed-row-sub"><code>${escapeHtml(pr.head.ref)} → ${escapeHtml(pr.base.ref)}</code><span>· ${relativeTime(pr.updated_at)}</span></div>
                  </div>
                </button>
              `)
              .join('')}</div>`
          : '<div class="gh-empty taro-muted">No open pull requests.</div>';
    } else if (state.embedLens === 'issues') {
      body = state.loadingIssues
        ? '<div class="gh-empty taro-muted">Loading issues...</div>'
        : state.issues.length
          ? `<div class="gh-embed-list">${state.issues
              .slice(0, 8)
              .map((iss) => `
                <button type="button" class="gh-embed-row" data-ext-url="${escapeHtml(iss.html_url)}">
                  <span class="gh-state-dot ${iss.state === 'open' ? 'is-open' : 'is-closed'}"></span>
                  <div class="gh-embed-row-main">
                    <div class="gh-embed-row-title"><span class="gh-num">#${iss.number}</span> ${escapeHtml(iss.title)}</div>
                    <div class="gh-embed-row-sub">${iss.labels.slice(0, 2).map((l) => renderLabelPill(l.name, l.color)).join('')}<span>${relativeTime(iss.updated_at)}</span></div>
                  </div>
                </button>
              `)
              .join('')}</div>`
          : '<div class="gh-empty taro-muted">No open issues.</div>';
    } else {
      body = state.runs.length
        ? `<div class="gh-embed-list">${state.runs
            .slice(0, 8)
            .map((r) => `
              <button type="button" class="gh-embed-row" data-ext-url="${escapeHtml(r.html_url)}">
                <div class="gh-embed-row-main">
                  <div class="gh-embed-row-title">${escapeHtml(r.display_title || r.name || 'Workflow')}</div>
                  <div class="gh-embed-row-sub"><code>${escapeHtml(r.head_branch || '')}</code><span>· ${relativeTime(r.created_at)}</span></div>
                </div>
                ${ciStatusPill(r.status, r.conclusion)}
              </button>
            `)
            .join('')}</div>`
        : '<div class="gh-empty taro-muted">No recent Actions runs.</div>';
    }

    return `
      <div class="gh-embed">
        <div class="gh-embed-head">
          <div class="gh-embed-title">
            ${renderGitHubMarkSvg(16)}
            <button type="button" class="gh-embed-repo-btn" data-ext-url="${escapeHtml(repo.html_url)}">
              <span class="gh-repo-owner">${escapeHtml(repo.owner.login)}/</span><span>${escapeHtml(repo.name)}</span>
            </button>
            ${repo.private ? `<span class="gh-embed-lock" title="Private repository">${uiIcon('lock', 12)}</span>` : ''}
            ${ciDot}
          </div>
          <div class="gh-row-inline">
            ${context.itemId ? `<button type="button" class="gh-icon-btn" id="gh-embed-open-full" title="Open full repository view">${uiIcon('external', 13)}</button>` : ''}
            <button type="button" class="gh-icon-btn" id="gh-refresh-all" title="Refresh">${uiIcon('refresh', 13)}</button>
          </div>
        </div>
        <div class="gh-embed-lenses">
          ${lenses.map(([id, label]) => `<button type="button" class="gh-embed-lens ${state.embedLens === id ? 'is-active' : ''}" data-embed-lens="${id}">${label}</button>`).join('')}
        </div>
        <div class="gh-embed-body">${body}</div>
        <div class="gh-embed-foot">
          ${state.branches.length > 1
            ? `<select id="gh-embed-branch" class="gh-embed-branch-sel" aria-label="Pinned branch">
                <option value="" ${!state.embedBranch ? 'selected' : ''}>${escapeHtml(repo.default_branch)}</option>
                ${state.branches
                  .filter((b) => b.name !== repo.default_branch)
                  .slice(0, 15)
                  .map((b) => `<option value="${escapeHtml(b.name)}" ${state.embedBranch === b.name ? 'selected' : ''}>${escapeHtml(b.name)}</option>`)
                  .join('')}
              </select>`
            : `<span class="gh-branch-chip">${escapeHtml(state.embedBranch || repo.default_branch)}</span>`}
          <span class="taro-muted gh-small">Last push <span data-rel-time="${escapeHtml(repo.pushed_at)}">${relativeTime(repo.pushed_at)}</span></span>
        </div>
      </div>
    `;
  };

  const renderOverviewTab = (repo: GitHubRepo): string => {
    const latestCommit = state.graphCommits[0];
    const latestRun = state.runs[0];
    const rl = gh.getRateLimit();
    const rlInfo = rl ? formatRateLimitDetails(rl) : null;

    return `
      <div class="gh-overview-grid">
        <div class="gh-overview-main">
          ${latestCommit ? `
            <div class="taro-card gh-latest-strip">
              <div class="gh-latest-left">
                ${renderAvatarBadge(latestCommit.author?.login || latestCommit.commit.author.name || 'user', 20)}
                <span class="gh-strong gh-small">${escapeHtml(latestCommit.author?.login || latestCommit.commit.author.name)}</span>
                <button type="button" class="gh-latest-msg" data-jump-commit="${escapeHtml(latestCommit.sha)}">${escapeHtml(firstLine(latestCommit.commit.message))}</button>
              </div>
              <div class="gh-latest-right">
                <code class="gh-sha">${shortSha(latestCommit.sha)}</code>
                <span class="taro-muted gh-small">${relativeTime(latestCommit.commit.author.date)}</span>
                <button type="button" class="gh-link-btn" data-repo-tab="graph">Graph →</button>
              </div>
            </div>
          ` : ''}

          <div class="taro-card gh-readme-card">
            <div class="gh-readme-head">
              <span class="gh-readme-label gh-row-inline">${uiIcon('book', 14)}<span>README.md</span></span>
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

          <div class="gh-stats-grid">
            <div class="taro-card">
              <div class="gh-section-head">
                <h3 class="gh-section-title">Commit activity</h3>
                ${state.activityComputing ? `<button type="button" class="gh-link-btn" id="gh-retry-stats">Computing · Retry</button>` : ''}
              </div>
              ${renderCommitPulseSvg(state.activityWeeks, 86)}
            </div>
            <div class="taro-card">
              <h3 class="gh-section-title">Commits by weekday</h3>
              ${renderWeekdayHeatmap(state.activityWeeks)}
            </div>
          </div>
        </div>

        <aside class="gh-overview-side">
          <div class="taro-card gh-side-card">
            <h3 class="gh-section-title">About</h3>
            ${repo.description ? `<p class="gh-repo-desc">${escapeHtml(repo.description)}</p>` : '<p class="taro-muted gh-small gh-m0">No description provided.</p>'}
            ${repo.homepage && /^https?:\/\//i.test(repo.homepage) ? `
              <button type="button" class="gh-side-link" data-ext-url="${escapeHtml(repo.homepage)}">
                ${uiIcon('link', 13)}<span>${escapeHtml(repo.homepage.replace(/^https?:\/\//i, ''))}</span>
              </button>
            ` : ''}
            ${repo.topics?.length ? `<div class="gh-topics">${repo.topics.map((t) => `<span class="gh-topic-pill">${escapeHtml(t)}</span>`).join('')}</div>` : ''}
            <div class="gh-about-stats">
              <div class="gh-about-row"><span>${uiIcon('star', 13)} Stars</span><strong>${formatCompactNumber(repo.stargazers_count)}</strong></div>
              <div class="gh-about-row"><span>${uiIcon('fork', 13)} Forks</span><strong>${formatCompactNumber(repo.forks_count)}</strong></div>
              <div class="gh-about-row"><span>${uiIcon('issue', 13)} Open issues &amp; PRs</span><strong>${formatCompactNumber(repo.open_issues_count)}</strong></div>
              <div class="gh-about-row"><span>${uiIcon('git-branch', 13)} Branches</span><strong>${state.branches.length}</strong></div>
              <div class="gh-about-row"><span>${uiIcon('scale', 13)} Licence</span><strong>${escapeHtml(repo.license?.spdx_id || 'None')}</strong></div>
              <div class="gh-about-row"><span>${uiIcon('code', 13)} Size</span><strong>${formatKb(repo.size)}</strong></div>
            </div>
            ${rlInfo ? `
              <details class="gh-rl-side">
                <summary class="gh-rl-trigger" title="${escapeHtml(rlInfo.tooltip)}">API ${escapeHtml(rlInfo.compact)} · ${escapeHtml(rlInfo.resetText)}</summary>
                <p class="gh-small taro-muted gh-m0 gh-mt-8">
                  GitHub allows 5,000 requests/hour signed in (60/hour signed out). Unchanged cached refreshes (<code>304</code>) cost 0 requests.
                </p>
              </details>
            ` : ''}
            ${context.canEdit ? `
              <div class="gh-side-actions">
                <button type="button" class="gh-link-btn" id="gh-export-sheet-btn">Export report to Sheet →</button>
              </div>
            ` : ''}
          </div>

          <div class="taro-card gh-side-card">
            <h3 class="gh-section-title">Languages</h3>
            ${renderLanguageBar(state.languages)}
          </div>

          <div class="taro-card gh-side-card">
            <h3 class="gh-section-title">Top contributors</h3>
            ${renderContributorsList(state.contributors, state.graphCommits)}
          </div>

          ${latestRun ? `
            <div class="taro-card gh-side-card">
              <div class="gh-section-head">
                <h3 class="gh-section-title">Latest CI run</h3>
                ${ciStatusPill(latestRun.status, latestRun.conclusion)}
              </div>
              <div class="gh-small gh-strong">${escapeHtml(latestRun.display_title || latestRun.name || 'Workflow')}</div>
              <div class="taro-muted gh-small">${escapeHtml(latestRun.head_branch || '')} · ${relativeTime(latestRun.created_at)}</div>
              <button type="button" class="gh-link-btn gh-mt-8" data-repo-tab="actions">View all runs →</button>
            </div>
          ` : ''}
        </aside>
      </div>
    `;
  };

  const renderSearchTab = (repo: GitHubRepo): string => {
    const q = state.repoSearchQuery.trim();
    const scopes: Array<['all' | 'code' | 'files' | 'commits' | 'issues', string, number]> = [
      ['all', 'All', state.searchCodeHits.length + state.searchFileHits.length + state.searchCommitHits.length + state.searchIssueHits.length],
      ['files', 'Files', state.searchFileHits.length],
      ['code', 'Code', state.searchCodeHits.length],
      ['commits', 'Commits', state.searchCommitHits.length],
      ['issues', 'Issues & PRs', state.searchIssueHits.length],
    ];
    const show = (s: 'files' | 'code' | 'commits' | 'issues') => state.repoSearchScope === 'all' || state.repoSearchScope === s;

    return `
      <div class="gh-search-page">
        <div id="gh-search-page-form" class="gh-toolbar" role="search">
          <input id="gh-search-page-input" class="taro-input gh-search-sm" value="${escapeHtml(state.repoSearchQuery)}" placeholder="Search code, filenames, commits, issues and PRs in ${escapeHtml(repo.full_name)}..." />
          <button type="button" id="gh-search-page-submit" class="taro-btn taro-btn-primary gh-btn-sm" ${state.repoSearching ? 'disabled' : ''}>${state.repoSearching ? 'Searching...' : 'Search'}</button>
        </div>

        <div class="gh-search-scopes">
          ${scopes
            .map(([id, label, count]) => `<button type="button" class="gh-scope-pill ${state.repoSearchScope === id ? 'is-active' : ''}" data-search-scope="${id}"><span>${label}</span><span class="gh-tab-count">${count}</span></button>`)
            .join('')}
        </div>

        ${state.repoSearchError ? `<div class="gh-alert gh-alert-danger">${escapeHtml(state.repoSearchError)}</div>` : ''}
        ${!q ? '<div class="taro-card gh-empty taro-muted">Enter a search term above (or press <code>/</code> anywhere) to search files, code, commits, issues, and pull requests across this repository.</div>' : ''}
        ${q && state.repoSearching ? `
          <div class="gh-search-progress taro-muted gh-small">
            <span class="gh-spinner"></span>
            <span>Searching GitHub (${state.searchPendingCount} source${state.searchPendingCount === 1 ? '' : 's'} remaining)... local matches shown below</span>
          </div>
        ` : ''}

        ${q ? `
          ${show('files') && state.searchFileHits.length ? `
            <div class="taro-card">
              <h3 class="gh-section-title">Matching files (${state.searchFileHits.length})</h3>
              <div class="gh-list">
                ${state.searchFileHits
                  .slice(0, 25)
                  .map((f) => `
                    <div class="gh-list-row" role="button" tabindex="0" data-jump-file="${escapeHtml(f.path)}">
                      <div class="gh-list-main gh-row-inline">
                        ${renderFileIcon(f.path, 15)}
                        <code class="gh-strong gh-small">${highlightSearchText(f.path, q)}</code>
                      </div>
                      ${f.size ? `<span class="taro-muted gh-small">${formatBytes(f.size)}</span>` : ''}
                    </div>
                  `)
                  .join('')}
              </div>
            </div>
          ` : ''}

          ${show('code') && state.searchCodeHits.length ? `
            <div class="taro-card">
              <h3 class="gh-section-title">Code matches (${state.searchCodeHits.length})</h3>
              <div class="gh-list">
                ${state.searchCodeHits
                  .map((hit) => `
                    <div class="gh-list-row gh-search-code-row" role="button" tabindex="0" data-jump-file="${escapeHtml(hit.path)}">
                      <div class="gh-list-main">
                        <div class="gh-row-inline">${renderFileIcon(hit.path, 14)}<code class="gh-strong gh-small">${highlightSearchText(hit.path, q)}</code></div>
                        ${hit.fragment ? `<pre class="gh-search-snippet">${highlightSearchText(hit.fragment.slice(0, 240), q)}</pre>` : ''}
                      </div>
                    </div>
                  `)
                  .join('')}
              </div>
            </div>
          ` : ''}

          ${show('commits') && state.searchCommitHits.length ? `
            <div class="taro-card">
              <h3 class="gh-section-title">Commits (${state.searchCommitHits.length})</h3>
              <div class="gh-list">
                ${state.searchCommitHits
                  .map((c) => `
                    <div class="gh-list-row" role="button" tabindex="0" data-jump-commit="${escapeHtml(c.sha)}">
                      <div class="gh-list-main">
                        <div class="gh-strong gh-small">${highlightSearchText(firstLine(c.commit.message), q)}</div>
                        <div class="gh-row-sub taro-muted"><code class="gh-sha">${shortSha(c.sha)}</code><span>${escapeHtml(c.author?.login || c.commit.author.name)}</span><span>· ${relativeTime(c.commit.author.date)}</span></div>
                      </div>
                    </div>
                  `)
                  .join('')}
              </div>
            </div>
          ` : ''}

          ${show('issues') && state.searchIssueHits.length ? `
            <div class="taro-card">
              <h3 class="gh-section-title">Issues &amp; Pull Requests (${state.searchIssueHits.length})</h3>
              <div class="gh-list">
                ${state.searchIssueHits
                  .map((it) => `
                    <div class="gh-list-row" role="button" tabindex="0" data-jump-issue="${it.number}" data-jump-is-pr="${it.pull_request ? '1' : '0'}">
                      <div class="gh-list-main">
                        <div class="gh-row-title">
                          <span class="gh-state-dot ${it.state === 'open' ? 'is-open' : 'is-closed'}"></span>
                          <span class="gh-num">#${it.number}</span>
                          <span class="gh-strong">${highlightSearchText(it.title, q)}</span>
                          ${it.pull_request ? '<span class="gh-pill">PR</span>' : ''}
                        </div>
                        <div class="gh-row-sub taro-muted">
                          ${it.labels.slice(0, 3).map((l) => renderLabelPill(l.name, l.color)).join('')}
                          <span>${escapeHtml(it.user?.login || '')} · ${relativeTime(it.updated_at)}</span>
                        </div>
                      </div>
                    </div>
                  `)
                  .join('')}
              </div>
            </div>
          ` : ''}

          ${!state.repoSearching && state.searchCodeHits.length + state.searchFileHits.length + state.searchCommitHits.length + state.searchIssueHits.length === 0
            ? `<div class="taro-card gh-empty taro-muted">No matches found for "${escapeHtml(q)}" in ${escapeHtml(repo.full_name)}.</div>`
            : ''}
        ` : ''}
      </div>
    `;
  };

  const renderGraphTab = (repo: GitHubRepo): string => {
    const query = state.graphSearch.trim().toLowerCase();
    // Build the metro-rail DAG on all loaded commits first so filtering never breaks parent chains into dangling lanes.
    const allRows = buildGitGraph(state.graphCommits, state.branches, state.tags, repo.default_branch);
    const rows = query
      ? allRows.filter(({ commit: c }) =>
          c.sha.toLowerCase().includes(query) ||
          c.commit.message.toLowerCase().includes(query) ||
          (c.author?.login || c.commit.author.name || '').toLowerCase().includes(query)
        )
      : allRows;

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
                const compared = c.sha === state.graphCompareSha;
                const author = c.author?.login || c.commit.author.name || 'unknown';
                return `
                  <div class="gh-graph-row ${selected ? 'is-selected' : ''} ${compared ? 'is-compared' : ''}" role="button" tabindex="0" data-commit-sha="${escapeHtml(c.sha)}" title="Click to inspect · Shift+click another commit to compare">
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
                        ${compared ? '<span class="gh-pill gh-pill-ok">compare target</span>' : ''}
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
    if (state.graphCompareSha && state.selectedCommitSha) {
      if (state.loadingGraphCompare || !state.graphCompareResult) {
        return `<div class="taro-card gh-detail-pane"><div class="gh-empty taro-muted">Comparing ${shortSha(state.graphCompareSha)}...${shortSha(state.selectedCommitSha)}...</div></div>`;
      }
      const cmp = state.graphCompareResult;
      const files = cmp.files || [];
      return `
        <div class="taro-card gh-detail-pane">
          <div class="gh-detail-head">
            <div>
              <div class="gh-strong">Compare <code class="gh-sha">${shortSha(state.graphCompareSha)}</code> … <code class="gh-sha">${shortSha(state.selectedCommitSha)}</code></div>
              <div class="gh-row-sub taro-muted">
                <span>${escapeHtml(cmp.status)}</span>
                <span>· ${cmp.total_commits} commit(s)</span>
                <span>· ${files.length} file(s) changed</span>
              </div>
            </div>
            <div class="gh-row-inline">
              <button type="button" class="taro-btn gh-btn-xs" id="gh-toggle-diff-mode">${state.diffMode === 'split' ? 'Unified diff' : 'Split diff'}</button>
              <button type="button" class="taro-btn gh-btn-xs" data-ext-url="${escapeHtml(cmp.html_url)}">GitHub</button>
              <button type="button" class="taro-btn gh-btn-xs" id="gh-clear-graph-compare">Back to commit</button>
            </div>
          </div>
          <div class="gh-files-diff-list">
            ${files
              .slice(0, 30)
              .map((f, idx) => `
                <details class="gh-file-diff" ${idx < 4 ? 'open' : ''}>
                  <summary class="gh-file-diff-head">
                    <span class="gh-file-status gh-st-${escapeHtml(f.status)}">${escapeHtml(f.status)}</span>
                    ${renderFileIcon(f.filename, 14)}
                    <code class="gh-file-name">${escapeHtml(f.filename)}</code>
                    <span class="gh-file-delta"><span class="gh-add">+${f.additions}</span> <span class="gh-del">-${f.deletions}</span></span>
                  </summary>
                  ${state.diffMode === 'split' ? renderSplitDiffHtml(f.patch, f.filename, 180) : renderUnifiedDiffHtml(f.patch, f.filename, 180)}
                </details>
              `)
              .join('')}
          </div>
        </div>
      `;
    }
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
            <button type="button" class="taro-btn gh-btn-xs" id="gh-toggle-diff-mode">${state.diffMode === 'split' ? 'Unified' : 'Split'}</button>
            ${context.canEdit ? '<button type="button" class="taro-btn gh-btn-xs" id="gh-commit-to-board">Pin to Board</button>' : ''}
            ${context.canEdit ? '<button type="button" class="taro-btn gh-btn-xs" id="gh-commit-to-note">Save Note</button>' : ''}
            <button type="button" class="taro-btn gh-btn-xs" data-ext-url="${escapeHtml(c.html_url)}">GitHub</button>
            <button type="button" class="taro-btn gh-btn-xs" id="gh-close-commit">Close</button>
          </div>
        </div>
        <div class="taro-muted gh-small">Tip: Shift+click any other commit in the graph to compare the range.</div>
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
                  ${renderFileIcon(f.filename, 14)}
                  <code class="gh-file-name">${escapeHtml(f.filename)}</code>
                  <span class="gh-file-delta"><span class="gh-add">+${f.additions}</span> <span class="gh-del">-${f.deletions}</span></span>
                </summary>
                ${state.diffMode === 'split' ? renderSplitDiffHtml(f.patch, f.filename, 180) : renderUnifiedDiffHtml(f.patch, f.filename, 180)}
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
            ${state.compareResult && state.compareResult.ahead_by > 0 && state.signedIn && state.compareBase !== state.compareHead
              ? `<button type="button" class="taro-btn taro-btn-primary gh-btn-sm" id="gh-cmp-open-pr-toggle">${state.showCreatePrForm ? 'Cancel PR' : 'Open Pull Request'}</button>`
              : ''}
          </div>
          ${state.showCreatePrForm && state.compareResult ? `
            <div class="gh-form-card gh-mt-8">
              <div class="gh-small gh-strong">Create Pull Request: <code>${escapeHtml(state.compareHead)}</code> → <code>${escapeHtml(state.compareBase)}</code></div>
              <input id="gh-new-pr-title" class="taro-input" value="${escapeHtml(state.newPrDraft.title || (state.compareResult.commits[0] ? firstLine(state.compareResult.commits[state.compareResult.commits.length - 1].commit.message) : `Merge ${state.compareHead} into ${state.compareBase}`))}" placeholder="Pull request title" />
              <textarea id="gh-new-pr-body" class="taro-input" rows="4" placeholder="Description in Markdown (optional)">${escapeHtml(state.newPrDraft.body)}</textarea>
              <div class="gh-row-inline">
                <label class="gh-privacy-toggle">
                  <input type="checkbox" id="gh-new-pr-draft" ${state.newPrDraft.draft ? 'checked' : ''} />
                  <span>Open as draft</span>
                </label>
                <button type="button" class="taro-btn taro-btn-primary gh-btn-sm" id="gh-new-pr-submit" ${state.creatingPr ? 'disabled' : ''}>${state.creatingPr ? 'Creating...' : 'Create Pull Request'}</button>
              </div>
            </div>
          ` : ''}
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
                        <div class="taro-muted gh-small">${m.due_on ? `Due ${formatShortDate(m.due_on)}` : 'No due date'} · ${escapeHtml(m.state)}</div>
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
    const currentCodeRef = state.codeRef || repo.default_branch;
    const branchNames = state.branches.map((b) => b.name);
    if (currentCodeRef && !branchNames.includes(currentCodeRef)) {
      branchNames.unshift(currentCodeRef);
    }
    const isSelImg = Boolean(state.selectedFile && isImageFile(state.selectedFile));
    const canOperateOnTextFile = !isSelImg && !state.selectedFileError && state.selectedFileContent !== null && !state.loadingFile;

    return `
      <div class="gh-toolbar">
        <select id="gh-code-ref" class="taro-input gh-select-sm" aria-label="Code branch">
          ${branchNames
            .map((name) => `<option value="${escapeHtml(name)}" ${currentCodeRef === name ? 'selected' : ''}>${escapeHtml(name)}</option>`)
            .join('')}
        </select>
        <input id="gh-code-filter" class="taro-input gh-search-sm" placeholder="Find file by path..." value="${escapeHtml(state.codeFilter)}" />
        ${state.signedIn ? `<button type="button" class="taro-btn gh-btn-sm" id="gh-new-file-toggle">${state.creatingNewFile ? 'Cancel' : '+ New file'}</button>` : ''}
        ${state.codeTreeTruncated ? '<span class="taro-muted gh-small">Tree truncated by GitHub</span>' : ''}
      </div>

      ${state.creatingNewFile ? `
        <div class="taro-card gh-form-card">
          <div class="gh-small gh-strong">Create new file on <code>${escapeHtml(currentCodeRef)}</code></div>
          <input id="gh-new-file-path" class="taro-input" value="${escapeHtml(state.newFileDraft.path || (state.codePath ? `${state.codePath}/` : ''))}" placeholder="path/to/file.md" />
          <textarea id="gh-new-file-content" class="taro-input gh-code-editor" rows="8" spellcheck="false" placeholder="File contents...">${escapeHtml(state.newFileDraft.content)}</textarea>
          <div class="gh-row-inline">
            <input id="gh-new-file-msg" class="taro-input gh-search-sm" value="${escapeHtml(state.newFileDraft.msg)}" placeholder="Commit message (e.g. Add docs/guide.md)" />
            <button type="button" class="taro-btn taro-btn-primary gh-btn-sm" id="gh-new-file-commit" ${state.committingFile ? 'disabled' : ''}>${state.committingFile ? 'Creating...' : 'Commit new file'}</button>
          </div>
        </div>
      ` : ''}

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
                  <span class="gh-tree-kind">${e.type === 'tree' ? renderFolderIcon(e.name, 15) : renderFileIcon(e.fullPath, 15)}</span>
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
              <span class="gh-row-inline gh-file-title">${renderFileIcon(state.selectedFile, 15)}<code class="gh-strong">${escapeHtml(state.selectedFile)}</code></span>
              <div class="gh-row-inline">
                ${isMd && canOperateOnTextFile && !state.editingFile ? `<button type="button" class="taro-btn gh-btn-xs" id="gh-toggle-md-view">${state.renderMdPreview ? 'Raw code' : 'Rendered'}</button>` : ''}
                ${state.signedIn && canOperateOnTextFile ? `<button type="button" class="taro-btn gh-btn-xs ${state.editingFile ? 'taro-btn-primary' : ''}" id="gh-edit-file-toggle">${state.editingFile ? 'Cancel edit' : 'Edit'}</button>` : ''}
                ${state.signedIn && !state.editingFile && !state.loadingFile && !state.selectedFileError ? `<button type="button" class="taro-btn gh-btn-xs gh-btn-danger" id="gh-delete-file-btn">Delete</button>` : ''}
                <button type="button" class="taro-btn gh-btn-xs ${state.showFileHistory ? 'taro-btn-primary' : ''}" id="gh-toggle-file-history">History</button>
                ${canOperateOnTextFile && !state.editingFile ? `<button type="button" class="taro-btn gh-btn-xs" id="gh-copy-file">Copy</button>` : ''}
                ${context.canEdit && canOperateOnTextFile && !state.editingFile ? `<button type="button" class="taro-btn gh-btn-xs" id="gh-file-to-note">Save to Note</button>` : ''}
              </div>
            </div>
            ${state.editingFile ? (() => {
              const lineCount = state.editorDraft.split('\n').length;
              const gutterNums = Array.from({ length: Math.min(lineCount, 4000) }, (_, idx) => idx + 1).join('\n');
              const isDirty = state.editorDraft !== (state.selectedFileContent || '');
              const activeBranch = state.codeRef || repo.default_branch;
              const langLabel = languageLabelFromPath(state.selectedFile);
              const previewPatch = state.editorTab === 'diff' ? buildLocalUnifiedPatch(state.selectedFileContent || '', state.editorDraft) : '';
              const highlightedHtml = state.editorTab === 'edit' ? highlightCodeBlock(state.editorDraft, state.selectedFile) : '';
              return `
                <div class="gh-editor-box ${state.editorExpanded ? 'is-expanded' : ''}">
                  <div class="gh-editor-bar">
                    <div class="gh-row-inline">
                      <button type="button" class="gh-tab ${state.editorTab === 'edit' ? 'is-active' : ''}" data-editor-tab="edit">Edit</button>
                      <button type="button" class="gh-tab ${state.editorTab === 'diff' ? 'is-active' : ''}" data-editor-tab="diff">Preview diff${isDirty ? ' •' : ''}</button>
                    </div>
                    <div class="gh-row-inline gh-editor-tools">
                      ${state.editorTab === 'edit' ? `
                        <button type="button" class="taro-btn gh-btn-xs ${state.editorFindOpen ? 'taro-btn-primary' : ''}" id="gh-editor-find-toggle" title="Find &amp; replace (Ctrl+F)">Find</button>
                        <button type="button" class="taro-btn gh-btn-xs ${state.editorWrap ? 'taro-btn-primary' : ''}" id="gh-editor-wrap-toggle" title="Toggle word wrap">Wrap</button>
                        <button type="button" class="taro-btn gh-btn-xs ${state.editorExpanded ? 'taro-btn-primary' : ''}" id="gh-editor-expand-toggle" title="Toggle tall editor">${state.editorExpanded ? 'Compact' : 'Expand'}</button>
                      ` : ''}
                      <span class="gh-editor-lang">${escapeHtml(langLabel)}</span>
                      <span class="taro-muted gh-small" id="gh-editor-status">Ln 1, Col 1 · ${lineCount} lines</span>
                    </div>
                  </div>
                  ${state.editorTab === 'edit' && state.editorFindOpen ? `
                    <div class="gh-editor-find" id="gh-editor-find-bar">
                      <input id="gh-editor-find-input" class="taro-input gh-search-sm" value="${escapeHtml(state.editorFindQuery)}" placeholder="Find in file..." />
                      <button type="button" class="taro-btn gh-btn-xs ${state.editorFindCase ? 'taro-btn-primary' : ''}" id="gh-editor-find-case" title="Match case">Aa</button>
                      <span class="taro-muted gh-small gh-editor-find-count" id="gh-editor-find-count"></span>
                      <button type="button" class="taro-btn gh-btn-xs" id="gh-editor-find-prev" title="Previous match (Shift+Enter)">↑</button>
                      <button type="button" class="taro-btn gh-btn-xs" id="gh-editor-find-next" title="Next match (Enter)">↓</button>
                      <input id="gh-editor-replace-input" class="taro-input gh-search-sm" value="${escapeHtml(state.editorReplaceQuery)}" placeholder="Replace with..." />
                      <button type="button" class="taro-btn gh-btn-xs" id="gh-editor-replace-one">Replace</button>
                      <button type="button" class="taro-btn gh-btn-xs" id="gh-editor-replace-all">All</button>
                      <button type="button" class="taro-btn gh-btn-xs" id="gh-editor-find-close" aria-label="Close find">✕</button>
                    </div>
                  ` : ''}
                  ${state.editorTab === 'edit' ? `
                    <div class="gh-editor-surface ${state.editorWrap ? 'is-wrap' : ''} ${state.editorExpanded ? 'is-expanded' : ''}">
                      <pre class="gh-editor-gutter" id="gh-edit-gutter" aria-hidden="true">${gutterNums}</pre>
                      <div class="gh-editor-stage">
                        <div class="gh-editor-active-line" id="gh-edit-active-line" aria-hidden="true"></div>
                        <pre class="gh-editor-highlight" id="gh-edit-highlight" aria-hidden="true"><code id="gh-edit-highlight-code">${highlightedHtml}</code></pre>
                        <textarea id="gh-edit-file-content" class="gh-code-editor-ta" spellcheck="false" wrap="${state.editorWrap ? 'soft' : 'off'}" autocomplete="off" autocorrect="off" autocapitalize="off">${escapeHtml(state.editorDraft)}</textarea>
                      </div>
                    </div>
                  ` : `
                    <div class="gh-editor-preview">
                      ${isDirty
                        ? renderUnifiedDiffHtml(previewPatch, state.selectedFile, 400)
                        : '<div class="gh-empty taro-muted gh-small">No unsaved changes yet.</div>'}
                    </div>
                  `}
                  <div class="gh-editor-commit-box">
                    <div class="gh-row-inline">
                      <label class="gh-privacy-toggle">
                        <input type="checkbox" id="gh-commit-new-branch" ${state.commitToNewBranch ? 'checked' : ''} />
                        <span>Create new branch &amp; open Pull Request</span>
                      </label>
                      ${state.commitToNewBranch ? `<input id="gh-new-branch-input" class="taro-input gh-select-sm" value="${escapeHtml(state.newBranchName)}" placeholder="patch-branch-name" />` : ''}
                    </div>
                    <div class="gh-row-inline">
                      <input id="gh-edit-file-msg" class="taro-input gh-search-sm" value="${escapeHtml(state.editFileMsg || `Update ${state.selectedFile.split('/').pop() || state.selectedFile}`)}" placeholder="Commit message" />
                      <button type="button" class="taro-btn taro-btn-primary gh-btn-sm" id="gh-edit-file-commit" ${state.committingFile || !isDirty ? 'disabled' : ''}>
                        ${state.committingFile ? 'Committing...' : state.commitToNewBranch ? 'Propose changes (PR)' : `Commit to ${escapeHtml(activeBranch)}`}
                      </button>
                    </div>
                  </div>
                </div>
              `;
            })() : state.showFileHistory ? `
              <div class="gh-file-history">
                <div class="gh-subhead">Commit history for ${escapeHtml(state.selectedFile)}</div>
                ${state.loadingFileHistory ? '<div class="taro-muted gh-small">Loading file history...</div>' : ''}
                ${!state.loadingFileHistory && !state.fileHistoryCommits.length ? '<div class="taro-muted gh-small">No commits found.</div>' : ''}
                <div class="gh-list">
                  ${state.fileHistoryCommits
                    .map((c) => `
                      <div class="gh-list-row" role="button" tabindex="0" data-jump-commit="${escapeHtml(c.sha)}">
                        <div class="gh-list-main">
                          <div class="gh-strong gh-small">${escapeHtml(firstLine(c.commit.message))}</div>
                          <div class="gh-row-sub taro-muted"><code class="gh-sha">${shortSha(c.sha)}</code><span>${escapeHtml(c.author?.login || c.commit.author.name)}</span><span>· ${relativeTime(c.commit.author.date)}</span></div>
                        </div>
                      </div>
                    `)
                    .join('')}
                </div>
              </div>
            ` : state.loadingFile
              ? '<div class="gh-empty taro-muted">Loading file...</div>'
              : state.selectedFileError
                ? `<div class="gh-alert gh-alert-danger gh-mt-8">${escapeHtml(state.selectedFileError)}</div>`
                : state.selectedFileImageUrl
                  ? `<div class="gh-code-img-wrap"><img src="${escapeHtml(state.selectedFileImageUrl)}" alt="${escapeHtml(state.selectedFile)}" class="gh-code-img" /></div>`
                  : isMd && state.renderMdPreview
                    ? renderMarkdown(state.selectedFileContent)
                    : renderCodeViewerHtml(state.selectedFileContent || '', state.selectedFile, 1200, state.selectedFileHighlightLine)}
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

    const selected = state.selectedIssueNum
      ? (state.issues.find((i) => i.number === state.selectedIssueNum) ||
          (state.selectedIssueDetail?.number === state.selectedIssueNum ? state.selectedIssueDetail : null))
      : null;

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
        <div id="gh-new-issue-form" class="taro-card gh-form-card">
          <input id="gh-new-issue-title" class="taro-input" placeholder="Issue title" />
          <textarea id="gh-new-issue-body" class="taro-input" rows="4" placeholder="Description in Markdown (optional)"></textarea>
          <div class="gh-row-inline">
            <input id="gh-new-issue-labels" class="taro-input" placeholder="Labels (comma-separated, optional)" />
            <button type="button" id="gh-new-issue-submit" class="taro-btn taro-btn-primary gh-btn-sm">Create issue</button>
          </div>
        </div>
      ` : ''}

      <div class="gh-split ${selected ? 'has-detail' : ''}">
        <div class="taro-card">
          ${state.loadingIssues ? '<div class="gh-empty taro-muted">Loading issues...</div>' : ''}
          ${!state.loadingIssues && !filtered.length ? '<div class="gh-empty taro-muted">No matching issues.</div>' : ''}
          <div class="gh-list">
            ${filtered
              .map((iss) => `
                <div class="gh-list-row ${iss.number === state.selectedIssueNum ? 'is-selected' : ''}" role="button" tabindex="0" data-issue-num="${iss.number}">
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
                  <span class="gh-pill ${selected.state === 'open' ? 'gh-pill-ok' : ''}">${escapeHtml(selected.state)}</span>
                  <span>Opened by ${escapeHtml(selected.user?.login || 'unknown')} · ${relativeTime(selected.created_at)}</span>
                </div>
              </div>
              <div class="gh-row-inline">
                ${context.canEdit ? '<button type="button" class="taro-btn gh-btn-xs" id="gh-issue-to-task">+ Task</button>' : ''}
                ${context.canEdit ? '<button type="button" class="taro-btn gh-btn-xs" id="gh-issue-to-board">Pin to Board</button>' : ''}
                ${context.canEdit ? '<button type="button" class="taro-btn gh-btn-xs" id="gh-issue-to-note">Note</button>' : ''}
                ${state.signedIn ? `<button type="button" class="taro-btn gh-btn-xs" id="gh-issue-edit-toggle">${state.editingIssue ? 'Cancel' : 'Edit'}</button>` : ''}
                ${state.signedIn ? `<button type="button" class="taro-btn gh-btn-xs" id="gh-issue-toggle-state">${selected.state === 'open' ? 'Close' : 'Reopen'}</button>` : ''}
                <button type="button" class="taro-btn gh-btn-xs" data-ext-url="${escapeHtml(selected.html_url)}">GitHub</button>
                <button type="button" class="taro-btn gh-btn-xs" id="gh-close-issue-pane" aria-label="Close issue detail">✕</button>
              </div>
            </div>
            ${selected.labels.length ? `<div class="gh-topics">${selected.labels.map((l) => renderLabelPill(l.name, l.color)).join('')}</div>` : ''}
            ${state.editingIssue ? `
              <div class="gh-form-card">
                <input id="gh-edit-issue-title" class="taro-input" value="${escapeHtml(selected.title)}" />
                <textarea id="gh-edit-issue-body" class="taro-input" rows="5">${escapeHtml(selected.body || '')}</textarea>
                <div class="gh-row-inline">
                  <button type="button" class="taro-btn taro-btn-primary gh-btn-sm" id="gh-edit-issue-save">Save changes</button>
                  <button type="button" class="taro-btn gh-btn-sm" id="gh-issue-edit-cancel">Cancel</button>
                </div>
              </div>
            ` : `<div class="gh-detail-body">${renderMarkdown(selected.body)}</div>`}

            ${state.signedIn ? `
              <details class="gh-triage-box">
                <summary class="gh-triage-summary">
                  <span>Triage (labels, assignees, milestone)</span>
                  <span class="taro-muted gh-small">${selected.assignees?.map((a) => `@${escapeHtml(a.login)}`).join(', ') || 'Unassigned'}${selected.milestone ? ` · ${escapeHtml(selected.milestone.title)}` : ''}</span>
                </summary>
                <div class="gh-triage-body">
                  ${state.repoLabels.length ? `
                    <div class="gh-triage-section">
                      <span class="gh-small gh-strong">Labels</span>
                      <div class="gh-topics">
                        ${state.repoLabels.slice(0, 24).map((l) => {
                          const active = selected.labels.some((sl) => sl.name === l.name);
                          return `<button type="button" class="gh-triage-chip ${active ? 'is-on' : ''}" data-triage-label="${escapeHtml(l.name)}" style="--lbl:${normalizeHexColor(l.color, '#64748b')}">${active ? '✓ ' : ''}${escapeHtml(l.name)}</button>`;
                        }).join('')}
                      </div>
                    </div>
                  ` : ''}
                  ${state.repoAssignees.length ? `
                    <div class="gh-triage-section">
                      <span class="gh-small gh-strong">Assignees</span>
                      <div class="gh-topics">
                        ${state.repoAssignees.slice(0, 14).map((a) => {
                          const active = Boolean(selected.assignees?.some((sa) => sa.login === a.login));
                          return `<button type="button" class="gh-triage-chip ${active ? 'is-on' : ''}" data-triage-assignee="${escapeHtml(a.login)}">${active ? '✓ ' : ''}@${escapeHtml(a.login)}</button>`;
                        }).join('')}
                      </div>
                    </div>
                  ` : ''}
                  <div class="gh-triage-section">
                    <span class="gh-small gh-strong">Milestone</span>
                    <select id="gh-triage-milestone" class="taro-input gh-select-sm">
                      <option value="">No milestone</option>
                      ${state.milestones.map((m) => `<option value="${m.number}" ${selected.milestone?.number === m.number ? 'selected' : ''}>${escapeHtml(m.title)}</option>`).join('')}
                    </select>
                  </div>
                </div>
              </details>
            ` : ''}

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
              <div id="gh-issue-comment-form" class="gh-mt-10">
                <textarea id="gh-issue-comment-input" class="taro-input" rows="3" placeholder="Write a comment on ${escapeHtml(repo.full_name)}#${selected.number}..."></textarea>
                <div class="gh-row-inline gh-mt-8">
                  <button type="button" id="gh-issue-comment-submit" class="taro-btn taro-btn-primary gh-btn-sm">Post comment</button>
                </div>
              </div>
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
                  <div class="gh-list-row ${pr.number === state.selectedPrNum ? 'is-selected' : ''}" role="button" tabindex="0" data-pr-num="${pr.number}">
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
                  ${context.canEdit ? '<button type="button" class="taro-btn gh-btn-xs" id="gh-pr-to-task">+ Review task</button>' : ''}
                  ${context.canEdit ? '<button type="button" class="taro-btn gh-btn-xs" id="gh-pr-to-board">Pin to Board</button>' : ''}
                  <button type="button" class="taro-btn gh-btn-xs" data-ext-url="${escapeHtml(detail.html_url)}">GitHub</button>
                  <button type="button" class="taro-btn gh-btn-xs" id="gh-close-pr-pane">✕</button>
                </div>
              </div>

              ${state.selectedPrReviews.length ? `
                <div class="gh-topics">
                  ${state.selectedPrReviews
                    .filter((r) => r.state === 'APPROVED' || r.state === 'CHANGES_REQUESTED')
                    .slice(-6)
                    .map((r) => `<span class="gh-pill ${r.state === 'APPROVED' ? 'gh-pill-ok' : 'gh-pill-fail'}">${escapeHtml(r.user?.login || 'reviewer')}: ${r.state === 'APPROVED' ? 'approved' : 'changes requested'}</span>`)
                    .join('')}
                </div>
              ` : ''}

              ${state.signedIn && detail.state === 'open' && !detail.merged ? `
                <div class="gh-pr-actions-bar">
                  <div class="gh-row-inline">
                    <select id="gh-pr-merge-method" class="taro-input gh-select-xs">
                      <option value="squash">Squash &amp; merge</option>
                      <option value="merge">Create merge commit</option>
                      <option value="rebase">Rebase &amp; merge</option>
                    </select>
                    <button type="button" class="taro-btn taro-btn-primary gh-btn-xs" id="gh-pr-merge-btn" ${state.prActionBusy || detail.draft ? 'disabled' : ''}>${detail.draft ? 'Draft PR' : 'Merge PR'}</button>
                  </div>
                  <div class="gh-row-inline">
                    <button type="button" class="taro-btn gh-btn-xs" id="gh-pr-approve-btn" ${state.prActionBusy ? 'disabled' : ''}>Approve</button>
                    <button type="button" class="taro-btn gh-btn-xs gh-btn-danger" id="gh-pr-reqchanges-btn" ${state.prActionBusy ? 'disabled' : ''}>Request changes</button>
                  </div>
                </div>
              ` : ''}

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
                  <div id="gh-pr-comment-form" class="gh-mt-10">
                    <textarea id="gh-pr-comment-input" class="taro-input" rows="3" placeholder="Leave a review comment...">${escapeHtml(state.prCommentDraft)}</textarea>
                    <button type="button" id="gh-pr-comment-submit" class="taro-btn taro-btn-primary gh-btn-sm gh-mt-8">Post comment</button>
                  </div>
                ` : ''}
              ` : state.selectedPrSubTab === 'files' ? (() => {
                const df = state.diffFileFilter.trim().toLowerCase();
                const shownFiles = df
                  ? state.selectedPrFiles.filter((f) => f.filename.toLowerCase().includes(df))
                  : state.selectedPrFiles;
                return `
                <div class="gh-toolbar gh-mt-8">
                  <input id="gh-diff-file-filter" class="taro-input gh-search-sm" value="${escapeHtml(state.diffFileFilter)}" placeholder="Filter ${state.selectedPrFiles.length} changed files..." />
                  <button type="button" class="taro-btn gh-btn-xs" id="gh-diff-expand-all">Expand all</button>
                  <button type="button" class="taro-btn gh-btn-xs" id="gh-diff-collapse-all">Collapse all</button>
                  <button type="button" class="taro-btn gh-btn-xs" id="gh-toggle-diff-mode">${state.diffMode === 'split' ? 'Unified' : 'Split'}</button>
                </div>
                <div class="gh-files-diff-list">
                  ${shownFiles
                    .slice(0, 35)
                    .map((f, idx) => {
                      const fileComments = state.selectedPrReviewComments.filter((rc) => rc.path === f.filename);
                      const roots = fileComments.filter((rc) => !rc.in_reply_to_id);
                      const repliesByRoot = new Map<number, GitHubPullRequestReviewComment[]>();
                      for (const rc of fileComments) {
                        if (rc.in_reply_to_id) {
                          const arr = repliesByRoot.get(rc.in_reply_to_id) || [];
                          arr.push(rc);
                          repliesByRoot.set(rc.in_reply_to_id, arr);
                        }
                      }
                      const draftingHere = state.draftLineComment?.path === f.filename ? state.draftLineComment : null;
                      return `
                        <details class="gh-file-diff" ${idx < 3 || fileComments.length > 0 || Boolean(draftingHere) ? 'open' : ''}>
                          <summary class="gh-file-diff-head">
                            <span class="gh-file-status gh-st-${escapeHtml(f.status)}">${escapeHtml(f.status)}</span>
                            ${renderFileIcon(f.filename, 14)}
                            <code class="gh-file-name">${escapeHtml(f.filename)}</code>
                            ${fileComments.length ? `<span class="gh-pill">${fileComments.length} comment${fileComments.length > 1 ? 's' : ''}</span>` : ''}
                            <span class="gh-file-delta"><span class="gh-add">+${f.additions}</span> <span class="gh-del">-${f.deletions}</span></span>
                          </summary>
                          ${state.diffMode === 'split'
                            ? renderSplitDiffHtml(f.patch, f.filename, 180, { allowLineComment: state.signedIn })
                            : renderUnifiedDiffHtml(f.patch, f.filename, 180, { allowLineComment: state.signedIn })}
                          ${draftingHere ? `
                            <div class="gh-inline-composer">
                              <div class="gh-small gh-strong">Comment on <code>${escapeHtml(f.filename)}</code> line ${draftingHere.line}</div>
                              <textarea id="gh-line-comment-input" class="taro-input" rows="2" placeholder="Write an inline review comment..."></textarea>
                              <div class="gh-row-inline">
                                <button type="button" class="taro-btn taro-btn-primary gh-btn-xs" id="gh-line-comment-send">Post line comment</button>
                                <button type="button" class="taro-btn gh-btn-xs" id="gh-line-comment-cancel">Cancel</button>
                              </div>
                            </div>
                          ` : ''}
                          ${roots.length ? `
                            <div class="gh-inline-threads">
                              ${roots
                                .map((rc) => {
                                  const replies = repliesByRoot.get(rc.id) || [];
                                  const ln = rc.line ?? rc.original_line;
                                  const isReplying = state.replyingThreadId === rc.id;
                                  return `
                                    <div class="gh-inline-thread">
                                      <div class="gh-row-sub taro-muted">
                                        ${renderAvatarBadge(rc.user?.login || 'reviewer', 16)}
                                        <span class="gh-strong">${escapeHtml(rc.user?.login || 'reviewer')}</span>
                                        ${ln ? `<code class="gh-sha">L${ln}</code>` : ''}
                                        <span>${relativeTime(rc.created_at)}</span>
                                      </div>
                                      <div class="gh-inline-thread-body">${renderMarkdown(rc.body)}</div>
                                      ${replies.map((rep) => `
                                        <div class="gh-inline-reply">
                                          <div class="gh-row-sub taro-muted">
                                            ${renderAvatarBadge(rep.user?.login || 'user', 15)}
                                            <span class="gh-strong">${escapeHtml(rep.user?.login || 'user')}</span>
                                            <span>${relativeTime(rep.created_at)}</span>
                                          </div>
                                          ${renderMarkdown(rep.body)}
                                        </div>
                                      `).join('')}
                                      ${state.signedIn ? (isReplying ? `
                                        <div class="gh-row-inline gh-mt-8">
                                          <input class="taro-input gh-search-sm" data-thread-reply-input="${rc.id}" placeholder="Write a reply..." />
                                          <button type="button" class="taro-btn taro-btn-primary gh-btn-xs" data-thread-reply-send="${rc.id}">Reply</button>
                                          <button type="button" class="taro-btn gh-btn-xs" data-thread-reply-cancel="${rc.id}">Cancel</button>
                                        </div>
                                      ` : `<button type="button" class="gh-link-btn gh-mt-8" data-thread-reply-open="${rc.id}">Reply</button>`) : ''}
                                    </div>
                                  `;
                                })
                                .join('')}
                            </div>
                          ` : ''}
                        </details>
                      `;
                    })
                    .join('')}
                </div>
              `;
              })() : `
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
        ${state.signedIn ? `<button type="button" class="taro-btn taro-btn-primary gh-btn-sm" id="gh-dispatch-toggle">${state.showDispatchForm ? 'Cancel' : 'Run workflow'}</button>` : ''}
      </div>

      ${state.showDispatchForm ? `
        <div class="taro-card gh-form-card">
          <div class="gh-strong gh-small">Trigger workflow_dispatch run</div>
          ${!state.workflowsLoaded ? '<div class="taro-muted gh-small">Loading workflows...</div>' : !state.workflows.length ? '<div class="taro-muted gh-small">No active workflows found.</div>' : `
            <div class="gh-row-inline">
              <select id="gh-dispatch-wf" class="taro-input gh-select-sm">
                ${state.workflows.map((w) => `<option value="${w.id}">${escapeHtml(w.name)} (${escapeHtml(w.path.split('/').pop() || w.path)})</option>`).join('')}
              </select>
              <select id="gh-dispatch-ref" class="taro-input gh-select-xs">
                ${state.branches.map((b) => `<option value="${escapeHtml(b.name)}" ${b.name === state.repo?.default_branch ? 'selected' : ''}>${escapeHtml(b.name)}</option>`).join('')}
              </select>
              <button type="button" class="taro-btn taro-btn-primary gh-btn-sm" id="gh-dispatch-submit" ${state.dispatchingWorkflow ? 'disabled' : ''}>${state.dispatchingWorkflow ? 'Starting...' : 'Run'}</button>
            </div>
            <input id="gh-dispatch-inputs" class="taro-input" value="${escapeHtml(state.dispatchInputsDraft)}" placeholder='Optional JSON inputs, e.g. {"environment":"staging"}' />
          `}
        </div>
      ` : ''}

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
                  <div class="gh-list-row" role="button" tabindex="0" data-run-id="${run.id}">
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
                      <button type="button" class="taro-btn gh-btn-xs" data-ext-url="${escapeHtml(run.html_url)}">GitHub</button>
                    </div>
                  </div>
                  ${expanded ? `
                    <div class="gh-run-jobs">
                      ${!jobs ? '<div class="taro-muted gh-small">Loading jobs...</div>' : jobs
                        .map((j) => {
                          const logOpen = state.openLogJobId === j.id;
                          const logLoading = state.loadingJobLogId === j.id;
                          return `
                            <div class="gh-job-row">
                              <div class="gh-job-head">
                                <div class="gh-row-inline">
                                  ${ciStatusPill(j.status, j.conclusion)}
                                  <span class="gh-strong">${escapeHtml(j.name)}</span>
                                  <span class="taro-muted gh-small">${formatDurationMs(j.started_at, j.completed_at)}</span>
                                </div>
                                <div class="gh-row-inline">
                                  <button type="button" class="taro-btn gh-btn-xs" data-view-job-log="${j.id}">${logOpen ? 'Hide log' : 'View log'}</button>
                                </div>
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
                              ${logOpen ? (logLoading ? '<div class="taro-muted gh-small gh-mt-8">Fetching job log...</div>' : renderJobLogsHtml(state.jobLogs[j.id] || '', j.id)) : ''}
                            </div>
                          `;
                        })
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

  // ---- Main Render (scroll-preserving) ----

  const SCROLL_SELECTORS = ['.gh-tree-list', '.gh-embed-body', '.gh-log-scroll'];

  const render = () => {
    if (unmounted) return;
    cleanupAuth?.();
    cleanupAuth = null;

    // Snapshot scroll offsets before updating DOM so list/tree clicks never jump.
    const docScrollY = window.scrollY;
    const savedScrolls = new Map<string, number>();
    for (const sel of SCROLL_SELECTORS) {
      const node = root.querySelector<HTMLElement>(sel);
      if (node && node.scrollTop > 0) savedScrolls.set(sel, node.scrollTop);
    }

    const finishRender = () => {
      bindEvents();
      if (!isEmbedded && docScrollY > 0) {
        window.scrollTo(0, docScrollY);
      }
      for (const [sel, top] of savedScrolls) {
        const node = root.querySelector<HTMLElement>(sel);
        if (node) node.scrollTop = top;
      }
      if (state.activeTab === 'code' && state.selectedFileHighlightLine) {
        const hlRow = root.querySelector<HTMLElement>(`[data-code-line="${state.selectedFileHighlightLine}"]`);
        hlRow?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      }
    };

    if (isEmbedded) {
      root.innerHTML = renderEmbedCard();
      finishRender();
      return;
    }

    if (state.configuring) {
      root.innerHTML = renderSetupView();
      finishRender();
      return;
    }

    if (state.noAccess) {
      root.innerHTML = renderNoAccessView();
      finishRender();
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
      finishRender();
      return;
    }

    const tabs: Array<[RepoTabId, string, UiIconName, number | null]> = [
      ['overview', 'Overview', 'book', null],
      ['graph', 'Branch Graph', 'git-graph', null],
      ['branches', 'Branches', 'git-branch', state.branches.length || null],
      ['code', 'Code', 'code', null],
      ['issues', 'Issues', 'issue', state.issuesLoaded ? state.issues.length : null],
      ['prs', 'Pull Requests', 'pr', state.prsLoaded ? state.prs.length : null],
      ['actions', 'Actions', 'play', state.runsLoaded ? state.runs.length : null],
      ['search', 'Search', 'search', null],
    ];

    const isSharedPrivate = repo.private && !isPersonal;
    const rl = gh.getRateLimit();
    const lowRateLimit = rl && rl.remaining < 100 ? formatRateLimitDetails(rl) : null;

    let tabBody = '';
    if (state.activeTab === 'overview') tabBody = renderOverviewTab(repo);
    else if (state.activeTab === 'graph') tabBody = renderGraphTab(repo);
    else if (state.activeTab === 'branches') tabBody = renderBranchesTab(repo);
    else if (state.activeTab === 'code') tabBody = renderCodeTab(repo);
    else if (state.activeTab === 'issues') tabBody = renderIssuesTab(repo);
    else if (state.activeTab === 'prs') tabBody = renderPrsTab();
    else if (state.activeTab === 'actions') tabBody = renderActionsTab();
    else tabBody = renderSearchTab(repo);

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
                <span>Last push <span data-rel-time="${escapeHtml(repo.pushed_at)}">${relativeTime(repo.pushed_at)}</span></span>
              </div>
            </div>
            <div class="gh-header-actions">
              <div id="gh-top-search-form" class="gh-header-search" role="search">
                ${uiIcon('search', 13)}
                <input id="gh-top-search-input" type="search" value="${escapeHtml(state.repoSearchQuery)}" placeholder="Search repo..." aria-label="Search repository" />
                <kbd class="gh-kbd-hint">/</kbd>
              </div>
              ${context.canEdit ? '<button type="button" class="taro-btn gh-btn-sm" id="gh-sync-repo-tasks">Sync tasks</button>' : ''}
              <button type="button" class="taro-btn gh-btn-sm gh-btn-icon" id="gh-refresh-all" title="Refresh from GitHub" aria-label="Refresh from GitHub">${uiIcon('refresh', 14)}</button>
              <button type="button" class="taro-btn gh-btn-sm gh-btn-icon" id="gh-shortcuts-btn" title="Keyboard shortcuts (?)" aria-label="Keyboard shortcuts">?</button>
              <button type="button" class="taro-btn gh-btn-sm" data-ext-url="${escapeHtml(repo.html_url)}">GitHub ${uiIcon('external', 12)}</button>
              ${context.canEdit ? '<button type="button" class="taro-btn gh-btn-sm" id="gh-change-repo-btn">Switch</button>' : ''}
            </div>
          </header>

          ${lowRateLimit ? `
            <div class="gh-alert gh-alert-warn">
              <strong>GitHub API rate limit running low:</strong> ${escapeHtml(lowRateLimit.short)} requests remaining (${escapeHtml(lowRateLimit.resetText)}). Unchanged cached checks (<code>304</code>) do not consume requests.
            </div>
          ` : ''}

          ${isSharedPrivate ? `
            <div class="gh-privacy-bar">
              <span><strong>Private repository (live per-member view):</strong> content is fetched with your own GitHub sign-in and is not cached in shared workspace storage.</span>
              ${context.canEdit ? `
                <label class="gh-privacy-toggle">
                  <input type="checkbox" id="gh-allow-priv-sync" ${state.allowPrivateSync ? 'checked' : ''} />
                  <span>Allow my account to sync issues into shared Task List/Calendar</span>
                </label>
              ` : ''}
            </div>
          ` : ''}

          <nav class="gh-tabs gh-tabs-underline" role="tablist">
            ${tabs
              .map(([id, label, icon, count]) => `<button type="button" role="tab" aria-selected="${state.activeTab === id}" class="gh-tab ${state.activeTab === id ? 'is-active' : ''}" data-repo-tab="${id}">${uiIcon(icon, 14)}<span>${label}</span>${count !== null ? `<span class="gh-tab-count">${count}</span>` : ''}</button>`)
              .join('')}
          </nav>
        </div>

        <main class="gh-main">${tabBody}</main>

        ${state.showShortcuts ? `
          <div class="gh-modal-backdrop" id="gh-shortcuts-backdrop" role="dialog" aria-modal="true" aria-label="Keyboard shortcuts">
            <div class="taro-card gh-shortcuts-modal">
              <div class="gh-section-head">
                <h3 class="gh-section-title">Keyboard shortcuts</h3>
                <button type="button" class="taro-btn gh-btn-xs" id="gh-shortcuts-close">Close</button>
              </div>
              <div class="gh-shortcuts-grid">
                <div class="gh-shortcut-row"><span>Search repository</span><kbd class="gh-kbd-hint">/</kbd></div>
                <div class="gh-shortcut-row"><span>Close inspector / modal</span><kbd class="gh-kbd-hint">Esc</kbd></div>
                <div class="gh-shortcut-row"><span>Next / previous item</span><span><kbd class="gh-kbd-hint">j</kbd> / <kbd class="gh-kbd-hint">k</kbd></span></div>
                <div class="gh-shortcut-row"><span>Compare commit range</span><kbd class="gh-kbd-hint">Shift + Click</kbd></div>
                <div class="gh-shortcut-row"><span>Toggle this sheet</span><kbd class="gh-kbd-hint">?</kbd></div>
                <div class="gh-shortcut-row"><span>Go to Overview</span><span><kbd class="gh-kbd-hint">g</kbd> <kbd class="gh-kbd-hint">o</kbd></span></div>
                <div class="gh-shortcut-row"><span>Go to Branch Graph</span><span><kbd class="gh-kbd-hint">g</kbd> <kbd class="gh-kbd-hint">g</kbd></span></div>
                <div class="gh-shortcut-row"><span>Go to Branches</span><span><kbd class="gh-kbd-hint">g</kbd> <kbd class="gh-kbd-hint">b</kbd></span></div>
                <div class="gh-shortcut-row"><span>Go to Code</span><span><kbd class="gh-kbd-hint">g</kbd> <kbd class="gh-kbd-hint">c</kbd></span></div>
                <div class="gh-shortcut-row"><span>Go to Issues</span><span><kbd class="gh-kbd-hint">g</kbd> <kbd class="gh-kbd-hint">i</kbd></span></div>
                <div class="gh-shortcut-row"><span>Go to Pull Requests</span><span><kbd class="gh-kbd-hint">g</kbd> <kbd class="gh-kbd-hint">p</kbd></span></div>
                <div class="gh-shortcut-row"><span>Go to Actions</span><span><kbd class="gh-kbd-hint">g</kbd> <kbd class="gh-kbd-hint">a</kbd></span></div>
                <div class="gh-shortcut-row"><span>Go to Search</span><span><kbd class="gh-kbd-hint">g</kbd> <kbd class="gh-kbd-hint">s</kbd></span></div>
              </div>
            </div>
          </div>
        ` : ''}
      </div>
    `;

    finishRender();
    void hydrateRepoImages();
  };

  // Lazily fetch relative repository images (e.g. README logos) as CSP-safe data URLs.
  const hydrateRepoImages = async () => {
    if (!state.repo) return;
    const owner = state.repo.owner.login;
    const repoName = state.repo.name;
    const ref = state.activeTab === 'code' ? (state.codeRef || state.repo.default_branch) : state.repo.default_branch;
    const baseDir =
      state.activeTab === 'code' && state.selectedFile && state.selectedFile.includes('/')
        ? state.selectedFile.slice(0, state.selectedFile.lastIndexOf('/'))
        : undefined;
    const slots = Array.from(root.querySelectorAll<HTMLElement>('[data-repo-img]'));
    for (const slot of slots.slice(0, 12)) {
      const imgPath = slot.dataset.repoImg || '';
      if (!imgPath) continue;
      const cacheKey = `${owner}/${repoName}@${ref}:${baseDir || ''}:${imgPath}`;
      let dataUrl: string | null | undefined = repoImgCache.get(cacheKey);
      if (dataUrl === undefined) {
        dataUrl = await gh.getRepoImageDataUrl(owner, repoName, imgPath, ref, baseDir);
        if (dataUrl) setRepoImgCache(cacheKey, dataUrl);
      }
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
        if (url && isSafeHttpsUrl(url)) void taro.ui.openExternal(url);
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

    // Setup view events (link owner/repo directly OR search public GitHub repos)
    const submitManualRepo = async () => {
      const raw = (root.querySelector<HTMLInputElement>('#gh-manual-repo-input')?.value || '').trim();
      if (!raw) return;
      const spec = parseRepoSpec(raw);
      if (!spec) {
        state.searchingPublicRepos = true;
        state.pickerSearchResults = [];
        render();
        try {
          state.pickerSearchResults = await gh.searchRepositories(raw, 10);
          if (!state.pickerSearchResults.length) {
            await taro.ui.toast(`No GitHub repositories found for "${raw}".`, 'info');
          }
        } catch (err) {
          await taro.ui.toast(err instanceof Error ? err.message : 'Repository search failed.', 'error');
        } finally {
          state.searchingPublicRepos = false;
          render();
        }
        return;
      }
      state.pickerSearchResults = [];
      state.config = { ...state.config, owner: spec.owner, repo: spec.repo, isPrivateHint: undefined, publicSnapshot: null };
      if (context.canEdit) {
        await taro.item.setData({ owner: spec.owner, repo: spec.repo, isPrivateHint: undefined, publicSnapshot: null });
        void taro.item.setSummary(buildPrivateRepoFallbackSummary(spec.owner, spec.repo)).catch(() => {});
        void taro.item.setSearchText(`github repository ${spec.owner}/${spec.repo}`).catch(() => {});
      }
      resetRepoTransientState();
      await loadRepoCore(true);
    };
    root.querySelector('#gh-manual-repo-submit')?.addEventListener('click', () => {
      void submitManualRepo();
    });
    root.querySelector<HTMLInputElement>('#gh-manual-repo-input')?.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter') {
        ev.preventDefault();
        void submitManualRepo();
      }
    });

    const restoreInputFocus = (selector: string, start: number | null, end: number | null) => {
      const restored = root.querySelector<HTMLInputElement>(selector);
      if (restored) {
        restored.focus();
        const s = start ?? restored.value.length;
        const e = end ?? s;
        try {
          restored.setSelectionRange(s, e);
        } catch {
          // Ignore on input types without selection range support.
        }
      }
    };

    const pickerSearch = root.querySelector<HTMLInputElement>('#gh-picker-search');
    pickerSearch?.addEventListener('input', (ev) => {
      if ((ev as InputEvent).isComposing) return;
      const start = pickerSearch.selectionStart;
      const end = pickerSearch.selectionEnd;
      state.pickerFilter = pickerSearch.value;
      render();
      restoreInputFocus('#gh-picker-search', start, end);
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
          void taro.item.setSummary(buildPrivateRepoFallbackSummary(spec.owner, spec.repo)).catch(() => {});
          void taro.item.setSearchText(`github repository ${spec.owner}/${spec.repo}`).catch(() => {});
        }
        resetRepoTransientState();
        await loadRepoCore(true);
      });
    });

    // Header search & global actions
    root.querySelector<HTMLInputElement>('#gh-top-search-input')?.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter') {
        ev.preventDefault();
        const q = (ev.target as HTMLInputElement).value || '';
        void runRepoSearch(q);
      }
    });

    const submitPageSearch = () => {
      const q = root.querySelector<HTMLInputElement>('#gh-search-page-input')?.value || '';
      void runRepoSearch(q);
    };
    root.querySelector('#gh-search-page-submit')?.addEventListener('click', submitPageSearch);
    const searchPageInput = root.querySelector<HTMLInputElement>('#gh-search-page-input');
    searchPageInput?.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter') {
        ev.preventDefault();
        submitPageSearch();
      }
    });
    // Live local filename/commit/issue filtering as you type (zero API calls until Enter/Search)
    searchPageInput?.addEventListener('input', (ev) => {
      if ((ev as InputEvent).isComposing) return;
      const start = searchPageInput.selectionStart;
      const end = searchPageInput.selectionEnd;
      const val = searchPageInput.value;
      state.repoSearchQuery = val;
      if (val.trim()) {
        computeLocalSearchHits(val.trim());
      } else {
        state.searchFileHits = [];
        state.searchCodeHits = [];
        state.searchCommitHits = [];
        state.searchIssueHits = [];
      }
      render();
      restoreInputFocus('#gh-search-page-input', start, end);
    });

    root.querySelectorAll<HTMLButtonElement>('[data-search-scope]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const scope = btn.dataset.searchScope as RepoState['repoSearchScope'];
        if (scope) {
          state.repoSearchScope = scope;
          render();
        }
      });
    });

    root.querySelectorAll<HTMLElement>('[data-jump-file]').forEach((el) => {
      el.addEventListener('click', async () => {
        const filePath = el.dataset.jumpFile;
        if (!filePath || !state.repo) return;
        const ref = state.codeRef || state.repo.default_branch;
        const queryHint = state.repoSearchQuery.trim() || undefined;
        state.activeTab = 'code';
        const parts = filePath.split('/');
        parts.pop();
        state.codePath = parts.join('/');
        render();
        if (state.codeLoadedRef !== ref) {
          await loadCodeTree(ref);
        }
        await loadCodeFile(filePath, queryHint);
      });
    });

    root.querySelectorAll<HTMLElement>('[data-jump-commit]').forEach((el) => {
      el.addEventListener('click', async () => {
        const sha = el.dataset.jumpCommit;
        if (!sha) return;
        state.activeTab = 'graph';
        render();
        if (!state.graphCommits.length) {
          await loadGraphData();
        }
        await loadCommitDetail(sha);
      });
    });

    root.querySelectorAll<HTMLElement>('[data-jump-issue]').forEach((el) => {
      el.addEventListener('click', async () => {
        const num = Number(el.dataset.jumpIssue);
        const isPr = el.dataset.jumpIsPr === '1';
        if (!num) return;
        if (isPr) {
          state.activeTab = 'prs';
          render();
          if (!state.prsLoaded) await loadPrs();
          await loadPrDetail(num);
        } else {
          state.activeTab = 'issues';
          render();
          if (!state.issuesLoaded) await loadIssues();
          await loadIssueDetail(num);
        }
      });
    });

    root.querySelector('#gh-retry-access')?.addEventListener('click', () => {
      gh.clearCache();
      void loadRepoCore(true);
    });

    root.querySelector('#gh-change-repo-btn')?.addEventListener('click', () => {
      state.configuring = true;
      render();
      if (state.signedIn && !state.pickerRepos.length) void loadPickerRepos();
    });

    root.querySelector('#gh-shortcuts-btn')?.addEventListener('click', () => {
      state.showShortcuts = !state.showShortcuts;
      render();
    });
    root.querySelector('#gh-shortcuts-close')?.addEventListener('click', () => {
      state.showShortcuts = false;
      render();
    });
    root.querySelector('#gh-shortcuts-backdrop')?.addEventListener('click', (ev) => {
      if ((ev.target as HTMLElement).id === 'gh-shortcuts-backdrop') {
        state.showShortcuts = false;
        render();
      }
    });
    root.querySelector('#gh-export-sheet-btn')?.addEventListener('click', async () => {
      if (!state.repo) return;
      try {
        const res = await exportRepoToSheet(taro, gh, {
          owner: state.repo.owner.login,
          repo: state.repo.name,
        });
        if (res) {
          await taro.ui.toast(`Exported ${state.repo.name} report (${res.rowCount} rows) to a new Sheet.`, 'success');
        }
      } catch (err) {
        await taro.ui.toast(err instanceof Error ? err.message : 'Could not export to Sheet.', 'error');
      }
    });
    root.querySelector('#gh-toggle-diff-mode')?.addEventListener('click', () => {
      state.diffMode = state.diffMode === 'split' ? 'unified' : 'split';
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
      if (!state.repo) return;
      const checked = (ev.target as HTMLInputElement).checked;
      state.allowPrivateSync = checked;
      await setUserPrivateWorkspaceSyncOptIn(taro, state.repo.owner.login, state.repo.name, checked);
    });

    // Embed lens switch, pinned branch & open full repo
    root.querySelector('#gh-embed-open-full')?.addEventListener('click', () => {
      if (context.itemId) void taro.ui.openItem(context.itemId);
    });
    root.querySelector<HTMLSelectElement>('#gh-embed-branch')?.addEventListener('change', async (ev) => {
      const nextBranch = (ev.target as HTMLSelectElement).value;
      const eGen = ++embedBranchGen;
      const rGen = repoLoadGen;
      state.embedBranch = nextBranch;
      if (state.repo && canPersistRepoContentInItemDoc(state.repo, isPersonal)) {
        if (context.canEdit) void taro.item.setData({ embedBranch: nextBranch || undefined }).catch(() => {});
      } else if (embedBranchUserKey) {
        if (nextBranch) void taro.storage.user.set(embedBranchUserKey, nextBranch).catch(() => {});
        else void taro.storage.user.delete(embedBranchUserKey).catch(() => {});
      }
      if (state.repo) {
        const owner = state.repo.owner.login;
        const repoName = state.repo.name;
        const [commits, runs] = await Promise.all([
          gh.listCommits(owner, repoName, { sha: nextBranch || state.repo.default_branch, perPage: 10 }).catch(() => state.graphCommits),
          gh.listWorkflowRuns(owner, repoName, { branch: nextBranch || undefined, perPage: 6 }).catch(() => state.runs),
        ]);
        if (unmounted || eGen !== embedBranchGen || rGen !== repoLoadGen) return;
        state.graphCommits = commits;
        state.activityWeeks = synthesizeWeeklyActivityFromCommits(commits);
        state.runs = runs;
        render();
      }
    });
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
      const rGen = repoLoadGen;
      const [act, contribs] = await Promise.all([
        gh.getCommitActivity(state.repo.owner.login, state.repo.name),
        gh.getContributorsStats(state.repo.owner.login, state.repo.name),
      ]);
      if (unmounted || rGen !== repoLoadGen) return;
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
    graphSearch?.addEventListener('input', (ev) => {
      if ((ev as InputEvent).isComposing) return;
      const start = graphSearch.selectionStart;
      const end = graphSearch.selectionEnd;
      state.graphSearch = graphSearch.value;
      render();
      restoreInputFocus('#gh-graph-search', start, end);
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
      el.addEventListener('click', (ev) => {
        const sha = el.dataset.commitSha;
        if (!sha) return;
        if (ev.shiftKey && state.selectedCommitSha && state.selectedCommitSha !== sha) {
          // Order base -> head chronologically using graphCommits (newest first: larger index is older).
          const idxA = state.graphCommits.findIndex((c) => c.sha === state.selectedCommitSha);
          const idxB = state.graphCommits.findIndex((c) => c.sha === sha);
          const [baseSha, headSha] =
            idxA >= 0 && idxB >= 0 && idxA > idxB
              ? [state.selectedCommitSha, sha]
              : [sha, state.selectedCommitSha];
          void loadCommitCompare(baseSha, headSha);
          return;
        }
        void loadCommitDetail(sha);
      });
    });

    root.querySelector('#gh-clear-graph-compare')?.addEventListener('click', () => {
      state.graphCompareSha = null;
      state.graphCompareResult = null;
      if (state.selectedCommitSha && (!state.selectedCommitDetail || state.selectedCommitDetail.sha !== state.selectedCommitSha)) {
        void loadCommitDetail(state.selectedCommitSha);
        return;
      }
      render();
    });

    root.querySelector('#gh-close-commit')?.addEventListener('click', () => {
      state.selectedCommitSha = null;
      state.selectedCommitDetail = null;
      state.graphCompareSha = null;
      state.graphCompareResult = null;
      render();
    });

    root.querySelector('#gh-commit-to-board')?.addEventListener('click', async () => {
      if (!state.repo || !state.selectedCommitDetail) return;
      const c = state.selectedCommitDetail;
      try {
        const pinned = await pinCardToBoard(taro, {
          repoFullName: state.repo.full_name,
          isPrivate: state.repo.private,
          heading: `${state.repo.name} · ${shortSha(c.sha)}`,
          details: `${firstLine(c.commit.message)}\nBy ${c.author?.login || c.commit.author.name}${c.stats ? ` (+${c.stats.additions} / -${c.stats.deletions})` : ''}`,
          url: c.html_url,
          color: '#f1f5f9',
        });
        if (pinned) await taro.ui.toast(`Pinned commit to "${pinned.boardTitle}".`, 'success');
      } catch (err) {
        await taro.ui.toast(err instanceof Error ? err.message : 'Could not pin to Board.', 'error');
      }
    });

    root.querySelector('#gh-commit-to-note')?.addEventListener('click', async () => {
      if (!state.repo || !state.selectedCommitDetail) return;
      const ok = await confirmPrivateWorkspaceExport(taro, {
        isPrivate: state.repo.private,
        fullName: state.repo.full_name,
        targetLabel: 'Note',
        interactive: true,
      });
      if (!ok) return;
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
    root.querySelector('#gh-cmp-open-pr-toggle')?.addEventListener('click', () => {
      state.showCreatePrForm = !state.showCreatePrForm;
      render();
    });
    root.querySelector<HTMLInputElement>('#gh-new-pr-title')?.addEventListener('input', (ev) => {
      state.newPrDraft.title = (ev.target as HTMLInputElement).value;
    });
    root.querySelector<HTMLTextAreaElement>('#gh-new-pr-body')?.addEventListener('input', (ev) => {
      state.newPrDraft.body = (ev.target as HTMLTextAreaElement).value;
    });
    root.querySelector<HTMLInputElement>('#gh-new-pr-draft')?.addEventListener('change', (ev) => {
      state.newPrDraft.draft = (ev.target as HTMLInputElement).checked;
    });
    root.querySelector('#gh-new-pr-submit')?.addEventListener('click', async () => {
      if (!state.repo || !state.compareBase || !state.compareHead) return;
      const title = (root.querySelector<HTMLInputElement>('#gh-new-pr-title')?.value || '').trim();
      const body = root.querySelector<HTMLTextAreaElement>('#gh-new-pr-body')?.value || '';
      const draft = Boolean(root.querySelector<HTMLInputElement>('#gh-new-pr-draft')?.checked);
      state.newPrDraft = { title, body, draft };
      if (!title) {
        await taro.ui.toast('Enter a title for the pull request.', 'error');
        return;
      }
      state.creatingPr = true;
      render();
      try {
        const created = await gh.createPullRequest(state.repo.owner.login, state.repo.name, {
          title,
          head: state.compareHead,
          base: state.compareBase,
          body,
          draft,
        });
        state.showCreatePrForm = false;
        state.newPrDraft = { title: '', body: '', draft: false };
        await taro.ui.toast(`Opened PR #${created.number}.`, 'success');
        state.activeTab = 'prs';
        await loadPrs();
        await loadPrDetail(created.number);
      } catch (err) {
        await taro.ui.toast(err instanceof Error ? err.message : 'Could not open pull request.', 'error');
      } finally {
        state.creatingPr = false;
        render();
      }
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
    codeFilter?.addEventListener('input', (ev) => {
      if ((ev as InputEvent).isComposing) return;
      const start = codeFilter.selectionStart;
      const end = codeFilter.selectionEnd;
      state.codeFilter = codeFilter.value;
      render();
      restoreInputFocus('#gh-code-filter', start, end);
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
    root.querySelector('#gh-new-file-toggle')?.addEventListener('click', () => {
      state.creatingNewFile = !state.creatingNewFile;
      render();
      if (state.creatingNewFile) {
        root.querySelector<HTMLInputElement>('#gh-new-file-path')?.focus();
      }
    });
    root.querySelector<HTMLInputElement>('#gh-new-file-path')?.addEventListener('input', (ev) => {
      state.newFileDraft.path = (ev.target as HTMLInputElement).value;
    });
    root.querySelector<HTMLTextAreaElement>('#gh-new-file-content')?.addEventListener('input', (ev) => {
      state.newFileDraft.content = (ev.target as HTMLTextAreaElement).value;
    });
    root.querySelector<HTMLInputElement>('#gh-new-file-msg')?.addEventListener('input', (ev) => {
      state.newFileDraft.msg = (ev.target as HTMLInputElement).value;
    });
    root.querySelector('#gh-new-file-commit')?.addEventListener('click', async () => {
      if (!state.repo) return;
      const filePath = (root.querySelector<HTMLInputElement>('#gh-new-file-path')?.value || '').trim().replace(/^\/+/, '');
      const content = root.querySelector<HTMLTextAreaElement>('#gh-new-file-content')?.value ?? '';
      const rawMsg = (root.querySelector<HTMLInputElement>('#gh-new-file-msg')?.value || '').trim();
      const message = rawMsg || `Create ${filePath}`;
      state.newFileDraft = { path: filePath, content, msg: rawMsg };
      if (!filePath || filePath.endsWith('/')) {
        await taro.ui.toast('Enter a file path (e.g. docs/notes.md).', 'error');
        return;
      }
      const branch = state.codeRef || state.repo.default_branch;
      state.committingFile = true;
      render();
      try {
        await gh.updateFileContent(state.repo.owner.login, state.repo.name, filePath, {
          content,
          sha: '',
          message,
          branch,
        });
        state.creatingNewFile = false;
        state.newFileDraft = { path: '', content: '', msg: '' };
        await taro.ui.toast(`Created ${filePath} on ${branch}.`, 'success');
        await loadCodeTree(branch);
        await loadCodeFile(filePath);
      } catch (err) {
        await taro.ui.toast(err instanceof Error ? err.message : 'Could not create file.', 'error');
      } finally {
        state.committingFile = false;
        render();
      }
    });
    root.querySelector('#gh-delete-file-btn')?.addEventListener('click', async () => {
      if (!state.repo || !state.selectedFile) return;
      const branch = state.codeRef || state.repo.default_branch;
      const ok = await taro.ui.confirm(`Delete "${state.selectedFile}" from branch "${branch}"?`);
      if (!ok) return;
      try {
        const fresh = await gh.getFileWithSha(state.repo.owner.login, state.repo.name, state.selectedFile, branch);
        await gh.deleteFileContent(state.repo.owner.login, state.repo.name, state.selectedFile, {
          sha: fresh.sha,
          message: `Delete ${state.selectedFile}`,
          branch,
        });
        const deletedPath = state.selectedFile;
        state.selectedFile = null;
        state.selectedFileContent = null;
        await taro.ui.toast(`Deleted ${deletedPath} from ${branch}.`, 'success');
        await loadCodeTree(branch);
      } catch (err) {
        await taro.ui.toast(err instanceof Error ? err.message : 'Could not delete file.', 'error');
      }
    });
    root.querySelector('#gh-edit-file-toggle')?.addEventListener('click', async () => {
      if (!state.repo || !state.selectedFile) return;
      if (state.editingFile) {
        if (state.editorDraft !== (state.selectedFileContent || '')) {
          const ok = await taro.ui.confirm('Discard unsaved edits to this file?');
          if (!ok) return;
        }
        state.editingFile = false;
        render();
        return;
      }
      const rGen = repoLoadGen;
      const targetFile = state.selectedFile;
      try {
        const ref = state.codeRef || state.repo.default_branch;
        const fresh = await gh.getFileWithSha(state.repo.owner.login, state.repo.name, targetFile, ref);
        if (unmounted || rGen !== repoLoadGen || state.selectedFile !== targetFile) return;
        state.selectedFileContent = fresh.content;
        state.editorDraft = fresh.content;
        state.editFileMsg = `Update ${targetFile.split('/').pop() || targetFile}`;
        state.editorTab = 'edit';
        state.commitToNewBranch = false;
        state.newBranchName = `patch-${targetFile.split('/').pop()?.replace(/[^a-z0-9]+/gi, '-').toLowerCase() || 'edit'}-${Date.now().toString(36).slice(-4)}`;
        state.editingFileSha = fresh.sha;
        state.editingFile = true;
        state.showFileHistory = false;
        render();
      } catch (err) {
        if (rGen === repoLoadGen && state.selectedFile === targetFile) {
          await taro.ui.toast(err instanceof Error ? err.message : 'Could not open file for editing.', 'error');
        }
      }
    });
    root.querySelectorAll<HTMLButtonElement>('[data-editor-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const ta = root.querySelector<HTMLTextAreaElement>('#gh-edit-file-content');
        if (ta) state.editorDraft = ta.value;
        const msgInp = root.querySelector<HTMLInputElement>('#gh-edit-file-msg');
        if (msgInp) state.editFileMsg = msgInp.value;
        state.editorTab = (btn.dataset.editorTab as 'edit' | 'diff') || 'edit';
        render();
      });
    });
    root.querySelector<HTMLInputElement>('#gh-commit-new-branch')?.addEventListener('change', (ev) => {
      const ta = root.querySelector<HTMLTextAreaElement>('#gh-edit-file-content');
      if (ta) state.editorDraft = ta.value;
      const msgInp = root.querySelector<HTMLInputElement>('#gh-edit-file-msg');
      if (msgInp) state.editFileMsg = msgInp.value;
      state.commitToNewBranch = (ev.target as HTMLInputElement).checked;
      render();
    });
    root.querySelector<HTMLInputElement>('#gh-edit-file-msg')?.addEventListener('input', (ev) => {
      state.editFileMsg = (ev.target as HTMLInputElement).value;
    });
    root.querySelector<HTMLInputElement>('#gh-new-branch-input')?.addEventListener('input', (ev) => {
      state.newBranchName = (ev.target as HTMLInputElement).value;
    });
    const editorTa = root.querySelector<HTMLTextAreaElement>('#gh-edit-file-content');
    const editorGutter = root.querySelector<HTMLElement>('#gh-edit-gutter');
    const editorHighlight = root.querySelector<HTMLElement>('#gh-edit-highlight');
    const editorHighlightCode = root.querySelector<HTMLElement>('#gh-edit-highlight-code');
    const editorActiveLine = root.querySelector<HTMLElement>('#gh-edit-active-line');
    const editorStatus = root.querySelector<HTMLElement>('#gh-editor-status');

    const snapshotEditorInputs = () => {
      const ta = root.querySelector<HTMLTextAreaElement>('#gh-edit-file-content');
      if (ta) state.editorDraft = ta.value;
      const msgInp = root.querySelector<HTMLInputElement>('#gh-edit-file-msg');
      if (msgInp) state.editFileMsg = msgInp.value;
    };

    root.querySelector('#gh-editor-wrap-toggle')?.addEventListener('click', () => {
      snapshotEditorInputs();
      state.editorWrap = !state.editorWrap;
      render();
    });
    root.querySelector('#gh-editor-expand-toggle')?.addEventListener('click', () => {
      snapshotEditorInputs();
      state.editorExpanded = !state.editorExpanded;
      render();
    });
    root.querySelector('#gh-editor-find-toggle')?.addEventListener('click', () => {
      snapshotEditorInputs();
      state.editorFindOpen = !state.editorFindOpen;
      render();
      if (state.editorFindOpen) {
        const inp = root.querySelector<HTMLInputElement>('#gh-editor-find-input');
        inp?.focus();
        inp?.select();
      }
    });
    root.querySelector('#gh-editor-find-close')?.addEventListener('click', () => {
      snapshotEditorInputs();
      state.editorFindOpen = false;
      render();
      root.querySelector<HTMLTextAreaElement>('#gh-edit-file-content')?.focus();
    });
    root.querySelector('#gh-editor-find-case')?.addEventListener('click', () => {
      snapshotEditorInputs();
      state.editorFindCase = !state.editorFindCase;
      render();
      root.querySelector<HTMLInputElement>('#gh-editor-find-input')?.focus();
    });

    if (editorTa) {
      const editingFilename = state.selectedFile || '';
      const commentPrefix = lineCommentPrefixForPath(editingFilename);
      const PAIRS: Record<string, string> = { '(': ')', '[': ']', '{': '}', '"': '"', "'": "'", '`': '`' };
      const CLOSERS = new Set(Object.values(PAIRS));
      let hlRaf = 0;

      const replaceRangeUndoable = (start: number, end: number, replacement: string, selStart: number, selEnd: number) => {
        editorTa.focus();
        editorTa.setSelectionRange(start, end);
        let applied = false;
        try {
          applied = document.execCommand('insertText', false, replacement);
        } catch {
          applied = false;
        }
        if (!applied) {
          editorTa.setRangeText(replacement, start, end, 'end');
        }
        editorTa.setSelectionRange(selStart, selEnd);
      };

      const syncScroll = () => {
        if (editorGutter) editorGutter.scrollTop = editorTa.scrollTop;
        if (editorHighlight) {
          editorHighlight.scrollTop = editorTa.scrollTop;
          editorHighlight.scrollLeft = editorTa.scrollLeft;
        }
        syncActiveLine();
      };

      const syncActiveLine = () => {
        if (!editorActiveLine || state.editorWrap) {
          if (editorActiveLine) editorActiveLine.style.display = 'none';
          return;
        }
        const before = editorTa.value.slice(0, editorTa.selectionStart);
        const curLine = before.split('\n').length;
        const cs = window.getComputedStyle(editorTa);
        const lineH = parseFloat(cs.lineHeight) || 18.6;
        const padTop = parseFloat(cs.paddingTop) || 10;
        const topPx = padTop + (curLine - 1) * lineH - editorTa.scrollTop;
        editorActiveLine.style.display = 'block';
        editorActiveLine.style.height = `${lineH}px`;
        editorActiveLine.style.transform = `translateY(${topPx}px)`;
      };

      const paintHighlightNow = () => {
        hlRaf = 0;
        if (editorHighlightCode) {
          editorHighlightCode.innerHTML = highlightCodeBlock(editorTa.value, editingFilename);
        }
      };

      const syncEditorChrome = (rehighlight = true) => {
        state.editorDraft = editorTa.value;
        const lines = editorTa.value.split('\n').length;
        if (editorGutter) {
          editorGutter.textContent = Array.from({ length: Math.min(lines, 4000) }, (_, idx) => idx + 1).join('\n');
        }
        const before = editorTa.value.slice(0, editorTa.selectionStart);
        const curLine = before.split('\n').length;
        const curCol = before.length - before.lastIndexOf('\n');
        if (editorStatus) {
          editorStatus.textContent = `Ln ${curLine}, Col ${curCol} · ${lines} lines`;
        }
        const commitBtn = root.querySelector<HTMLButtonElement>('#gh-edit-file-commit');
        if (commitBtn && !state.committingFile) {
          commitBtn.disabled = state.editorDraft === (state.selectedFileContent || '');
        }
        if (rehighlight && editorHighlightCode) {
          if (editorTa.value.length > 80_000) {
            if (!hlRaf) hlRaf = window.requestAnimationFrame(paintHighlightNow);
          } else {
            paintHighlightNow();
          }
        }
        syncActiveLine();
      };

      // Find & Replace helpers bound to the active textarea
      const findMatches = (query: string): number[] => {
        if (!query) return [];
        const hay = state.editorFindCase ? editorTa.value : editorTa.value.toLowerCase();
        const needle = state.editorFindCase ? query : query.toLowerCase();
        const out: number[] = [];
        let pos = 0;
        while (pos <= hay.length - needle.length) {
          const idx = hay.indexOf(needle, pos);
          if (idx === -1) break;
          out.push(idx);
          pos = idx + Math.max(1, needle.length);
        }
        return out;
      };

      const updateFindCount = (activeIdx = -1) => {
        const countEl = root.querySelector<HTMLElement>('#gh-editor-find-count');
        if (!countEl) return;
        const q = state.editorFindQuery;
        if (!q) {
          countEl.textContent = '';
          return;
        }
        const matches = findMatches(q);
        if (!matches.length) {
          countEl.textContent = '0 matches';
        } else if (activeIdx >= 0) {
          countEl.textContent = `${activeIdx + 1} of ${matches.length}`;
        } else {
          countEl.textContent = `${matches.length} ${matches.length === 1 ? 'match' : 'matches'}`;
        }
      };

      const jumpToMatch = (dir: 1 | -1) => {
        const q = state.editorFindQuery;
        const matches = findMatches(q);
        if (!matches.length) {
          updateFindCount();
          return;
        }
        const curStart = editorTa.selectionStart;
        const curEnd = editorTa.selectionEnd;
        let nextIdx = 0;
        if (dir === 1) {
          nextIdx = matches.findIndex((m) => m >= curEnd);
          if (nextIdx === -1) nextIdx = 0;
        } else {
          for (let i = matches.length - 1; i >= 0; i--) {
            if (matches[i] < curStart) { nextIdx = i; break; }
            if (i === 0) nextIdx = matches.length - 1;
          }
        }
        const pos = matches[nextIdx];
        editorTa.focus();
        editorTa.setSelectionRange(pos, pos + q.length);
        // Scroll the matched line into view cleanly.
        const lineNum = editorTa.value.slice(0, pos).split('\n').length;
        const cs = window.getComputedStyle(editorTa);
        const lineH = parseFloat(cs.lineHeight) || 18.6;
        const targetTop = Math.max(0, (lineNum - 4) * lineH);
        editorTa.scrollTop = targetTop;
        syncScroll();
        updateFindCount(nextIdx);
      };

      const findInp = root.querySelector<HTMLInputElement>('#gh-editor-find-input');
      const replaceInp = root.querySelector<HTMLInputElement>('#gh-editor-replace-input');
      findInp?.addEventListener('input', () => {
        state.editorFindQuery = findInp.value;
        updateFindCount();
      });
      findInp?.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter') {
          ev.preventDefault();
          jumpToMatch(ev.shiftKey ? -1 : 1);
        } else if (ev.key === 'Escape') {
          ev.preventDefault();
          state.editorFindOpen = false;
          render();
          root.querySelector<HTMLTextAreaElement>('#gh-edit-file-content')?.focus();
        }
      });
      replaceInp?.addEventListener('input', () => {
        state.editorReplaceQuery = replaceInp.value;
      });
      root.querySelector('#gh-editor-find-next')?.addEventListener('click', () => jumpToMatch(1));
      root.querySelector('#gh-editor-find-prev')?.addEventListener('click', () => jumpToMatch(-1));
      root.querySelector('#gh-editor-replace-one')?.addEventListener('click', () => {
        const q = state.editorFindQuery;
        if (!q) return;
        const sel = editorTa.value.slice(editorTa.selectionStart, editorTa.selectionEnd);
        const matchesSel = state.editorFindCase ? sel === q : sel.toLowerCase() === q.toLowerCase();
        if (matchesSel) {
          const s = editorTa.selectionStart;
          const rep = state.editorReplaceQuery;
          replaceRangeUndoable(s, editorTa.selectionEnd, rep, s, s + rep.length);
          syncEditorChrome(true);
        }
        jumpToMatch(1);
      });
      root.querySelector('#gh-editor-replace-all')?.addEventListener('click', () => {
        const q = state.editorFindQuery;
        if (!q) return;
        const matches = findMatches(q);
        if (!matches.length) return;
        const rep = state.editorReplaceQuery;
        const src = editorTa.value;
        let out = '';
        let cursor = 0;
        for (const m of matches) {
          out += src.slice(cursor, m) + rep;
          cursor = m + q.length;
        }
        out += src.slice(cursor);
        replaceRangeUndoable(0, src.length, out, 0, 0);
        syncEditorChrome(true);
        updateFindCount();
        void taro.ui.toast(`Replaced ${matches.length} ${matches.length === 1 ? 'occurrence' : 'occurrences'}.`, 'info');
      });
      updateFindCount();

      editorTa.addEventListener('input', () => syncEditorChrome(true));
      editorTa.addEventListener('keyup', () => syncEditorChrome(false));
      editorTa.addEventListener('click', () => syncEditorChrome(false));
      editorTa.addEventListener('select', () => syncActiveLine());
      editorTa.addEventListener('focus', () => syncActiveLine());
      editorTa.addEventListener('scroll', syncScroll);
      syncActiveLine();

      editorTa.addEventListener('keydown', (ev) => {
        const mod = ev.ctrlKey || ev.metaKey;
        const val = editorTa.value;
        const start = editorTa.selectionStart;
        const end = editorTa.selectionEnd;

        // Ctrl+F / Cmd+F: open inline Find & Replace
        if (mod && ev.key.toLowerCase() === 'f') {
          ev.preventDefault();
          const selected = val.slice(start, end);
          if (selected && !selected.includes('\n') && selected.length <= 120) {
            state.editorFindQuery = selected;
          }
          snapshotEditorInputs();
          state.editorFindOpen = true;
          render();
          const inp = root.querySelector<HTMLInputElement>('#gh-editor-find-input');
          inp?.focus();
          inp?.select();
          return;
        }

        // Ctrl+S / Cmd+S: focus commit message
        if (mod && ev.key.toLowerCase() === 's') {
          ev.preventDefault();
          root.querySelector<HTMLInputElement>('#gh-edit-file-msg')?.focus();
          return;
        }

        // Ctrl+/ / Cmd+/: toggle line comments
        if (mod && ev.key === '/') {
          ev.preventDefault();
          const blockStart = val.lastIndexOf('\n', start - 1) + 1;
          const endLineBreak = val.indexOf('\n', end);
          const blockEnd = endLineBreak === -1 ? val.length : endLineBreak;
          const block = val.slice(blockStart, blockEnd);
          const lines = block.split('\n');
          const trimmedPrefix = commentPrefix.trim();
          const allCommented = lines.every((l) => !l.trim() || l.trimStart().startsWith(trimmedPrefix));
          const updated = lines
            .map((l) => {
              if (!l.trim()) return l;
              if (allCommented) {
                const idx = l.indexOf(commentPrefix);
                if (idx >= 0) return l.slice(0, idx) + l.slice(idx + commentPrefix.length);
                const tIdx = l.indexOf(trimmedPrefix);
                return tIdx >= 0 ? l.slice(0, tIdx) + l.slice(tIdx + trimmedPrefix.length) : l;
              }
              const indent = /^(\s*)/.exec(l)?.[1] || '';
              return `${indent}${commentPrefix}${l.slice(indent.length)}`;
            })
            .join('\n');
          replaceRangeUndoable(blockStart, blockEnd, updated, blockStart, blockStart + updated.length);
          syncEditorChrome(true);
          return;
        }

        // Ctrl+Shift+D: duplicate current line or selection
        if (mod && ev.shiftKey && ev.key.toLowerCase() === 'd') {
          ev.preventDefault();
          const lineStart = val.lastIndexOf('\n', start - 1) + 1;
          const lineEndIdx = val.indexOf('\n', end);
          const lineEnd = lineEndIdx === -1 ? val.length : lineEndIdx;
          const chunk = val.slice(lineStart, lineEnd);
          const insertPos = lineEnd;
          replaceRangeUndoable(insertPos, insertPos, `\n${chunk}`, insertPos + 1, insertPos + 1 + chunk.length);
          syncEditorChrome(true);
          return;
        }

        // Alt+ArrowUp / Alt+ArrowDown: move line(s) up/down
        if (ev.altKey && !mod && (ev.key === 'ArrowUp' || ev.key === 'ArrowDown')) {
          ev.preventDefault();
          const blockStart = val.lastIndexOf('\n', start - 1) + 1;
          const endNl = val.indexOf('\n', end);
          const blockEnd = endNl === -1 ? val.length : endNl;
          if (ev.key === 'ArrowUp' && blockStart > 0) {
            const prevStart = val.lastIndexOf('\n', blockStart - 2) + 1;
            const prevLine = val.slice(prevStart, blockStart - 1);
            const curBlock = val.slice(blockStart, blockEnd);
            const swapped = `${curBlock}\n${prevLine}`;
            const delta = prevLine.length + 1;
            replaceRangeUndoable(prevStart, blockEnd, swapped, start - delta, end - delta);
            syncEditorChrome(true);
          } else if (ev.key === 'ArrowDown' && blockEnd < val.length) {
            const nextEndNl = val.indexOf('\n', blockEnd + 1);
            const nextEnd = nextEndNl === -1 ? val.length : nextEndNl;
            const curBlock = val.slice(blockStart, blockEnd);
            const nextLine = val.slice(blockEnd + 1, nextEnd);
            const swapped = `${nextLine}\n${curBlock}`;
            const delta = nextLine.length + 1;
            replaceRangeUndoable(blockStart, nextEnd, swapped, start + delta, end + delta);
            syncEditorChrome(true);
          }
          return;
        }

        // Tab / Shift+Tab: single-line or multi-line indent/outdent
        if (ev.key === 'Tab') {
          ev.preventDefault();
          if (start !== end && val.slice(start, end).includes('\n')) {
            const blockStart = val.lastIndexOf('\n', start - 1) + 1;
            const endNl = val.indexOf('\n', end);
            const blockEnd = endNl === -1 ? val.length : endNl;
            const lines = val.slice(blockStart, blockEnd).split('\n');
            const updated = lines
              .map((l) => {
                if (!ev.shiftKey) return `  ${l}`;
                if (l.startsWith('  ')) return l.slice(2);
                if (l.startsWith('\t') || l.startsWith(' ')) return l.slice(1);
                return l;
              })
              .join('\n');
            replaceRangeUndoable(blockStart, blockEnd, updated, blockStart, blockStart + updated.length);
          } else if (!ev.shiftKey) {
            replaceRangeUndoable(start, end, '  ', start + 2, start + 2);
          } else {
            const lineStart = val.lastIndexOf('\n', start - 1) + 1;
            if (val.slice(lineStart, lineStart + 2) === '  ') {
              replaceRangeUndoable(lineStart, lineStart + 2, '', Math.max(lineStart, start - 2), Math.max(lineStart, end - 2));
            } else if (val[lineStart] === ' ' || val[lineStart] === '\t') {
              replaceRangeUndoable(lineStart, lineStart + 1, '', Math.max(lineStart, start - 1), Math.max(lineStart, end - 1));
            }
          }
          syncEditorChrome(true);
          return;
        }

        // Enter: auto-indent (and expand between matching brackets)
        if (ev.key === 'Enter' && !mod && !ev.altKey) {
          ev.preventDefault();
          const lineStart = val.lastIndexOf('\n', start - 1) + 1;
          const lineBefore = val.slice(lineStart, start);
          const indent = /^(\s*)/.exec(lineBefore)?.[1] || '';
          const prevChar = lineBefore.trimEnd().slice(-1);
          const nextChar = val[end] || '';
          const opensBlock = prevChar === '{' || prevChar === '[' || prevChar === '(' || prevChar === ':';
          const betweenBrackets =
            (prevChar === '{' && nextChar === '}') ||
            (prevChar === '[' && nextChar === ']') ||
            (prevChar === '(' && nextChar === ')');
          if (betweenBrackets) {
            const ins = `\n${indent}  \n${indent}`;
            const caret = start + 1 + indent.length + 2;
            replaceRangeUndoable(start, end, ins, caret, caret);
          } else {
            const nextIndent = opensBlock ? `${indent}  ` : indent;
            const ins = `\n${nextIndent}`;
            const caret = start + ins.length;
            replaceRangeUndoable(start, end, ins, caret, caret);
          }
          syncEditorChrome(true);
          return;
        }

        // Backspace between empty auto-closed pair deletes both characters
        if (ev.key === 'Backspace' && start === end && start > 0) {
          const prev = val[start - 1];
          const next = val[start];
          if (PAIRS[prev] && PAIRS[prev] === next) {
            ev.preventDefault();
            replaceRangeUndoable(start - 1, start + 1, '', start - 1, start - 1);
            syncEditorChrome(true);
            return;
          }
        }

        // Skip over closing bracket/quote when typing it immediately before itself
        if (!mod && !ev.altKey && start === end && CLOSERS.has(ev.key) && val[start] === ev.key) {
          ev.preventDefault();
          editorTa.setSelectionRange(start + 1, start + 1);
          syncEditorChrome(false);
          return;
        }

        // Auto-close brackets & quotes (or wrap current selection)
        if (!mod && !ev.altKey && PAIRS[ev.key]) {
          const close = PAIRS[ev.key];
          if (start !== end) {
            ev.preventDefault();
            const wrapped = `${ev.key}${val.slice(start, end)}${close}`;
            replaceRangeUndoable(start, end, wrapped, start + 1, end + 1);
            syncEditorChrome(true);
            return;
          }
          const nextCh = val[start] || '';
          const canAutoClose = !nextCh || /[\s)\]}.,;:]/.test(nextCh);
          if (canAutoClose) {
            ev.preventDefault();
            replaceRangeUndoable(start, end, `${ev.key}${close}`, start + 1, start + 1);
            syncEditorChrome(true);
          }
        }
      });
    }
    root.querySelector('#gh-edit-file-commit')?.addEventListener('click', async () => {
      if (!state.repo || !state.selectedFile || !state.editingFileSha) return;
      const ta = root.querySelector<HTMLTextAreaElement>('#gh-edit-file-content');
      const content = ta ? ta.value : state.editorDraft;
      const message = (root.querySelector<HTMLInputElement>('#gh-edit-file-msg')?.value || '').trim();
      if (!message) {
        await taro.ui.toast('Enter a commit message.', 'error');
        return;
      }
      const baseBranch = state.codeRef || state.repo.default_branch;
      let targetBranch = baseBranch;
      state.committingFile = true;
      render();
      try {
        if (state.commitToNewBranch) {
          const cleanBranch = state.newBranchName.trim().replace(/[^a-zA-Z0-9._/-]+/g, '-');
          if (!cleanBranch) throw new Error('Enter a name for the new branch.');
          const baseObj = state.branches.find((b) => b.name === baseBranch);
          if (!baseObj?.commit?.sha) throw new Error(`Could not resolve base SHA for ${baseBranch}.`);
          await gh.createBranch(state.repo.owner.login, state.repo.name, cleanBranch, baseObj.commit.sha);
          targetBranch = cleanBranch;
        }
        const res = await gh.updateFileContent(state.repo.owner.login, state.repo.name, state.selectedFile, {
          content,
          sha: state.editingFileSha,
          message,
          branch: targetBranch,
        });
        state.selectedFileContent = content;
        state.editorDraft = content;
        state.editingFileSha = res.newBlobSha;
        state.editingFile = false;

        if (state.commitToNewBranch) {
          const pr = await gh.createPullRequest(state.repo.owner.login, state.repo.name, {
            title: message,
            head: targetBranch,
            base: baseBranch,
            body: `Updated \`${state.selectedFile}\` from Taro.`,
          });
          await taro.ui.toast(`Opened PR #${pr.number} on branch ${targetBranch}.`, 'success');
          state.activeTab = 'prs';
          await loadPrs();
          await loadPrDetail(pr.number);
        } else {
          await taro.ui.toast(`Committed ${state.selectedFile} to ${targetBranch} (${shortSha(res.commitSha)}).`, 'success');
        }
      } catch (err) {
        await taro.ui.toast(err instanceof Error ? err.message : 'Commit failed.', 'error');
      } finally {
        state.committingFile = false;
        render();
      }
    });
    root.querySelector('#gh-toggle-file-history')?.addEventListener('click', () => {
      if (!state.selectedFile) return;
      if (state.showFileHistory) {
        state.showFileHistory = false;
        render();
      } else {
        void loadFileHistory(state.selectedFile);
      }
    });
    root.querySelector('#gh-copy-file')?.addEventListener('click', async () => {
      if (!state.selectedFileContent) return;
      const copied = await copyTextViaHost(taro.ui, state.selectedFileContent);
      if (copied) {
        await taro.ui.toast('Copied file contents.', 'success');
      } else {
        await taro.ui.toast('Clipboard unavailable in this browser context.', 'info');
      }
    });
    root.querySelector('#gh-file-to-note')?.addEventListener('click', async () => {
      if (!state.repo || !state.selectedFile || state.selectedFileContent === null) return;
      const ok = await confirmPrivateWorkspaceExport(taro, {
        isPrivate: state.repo.private,
        fullName: state.repo.full_name,
        targetLabel: 'Note',
        interactive: true,
      });
      if (!ok) return;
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
    issueSearch?.addEventListener('input', (ev) => {
      if ((ev as InputEvent).isComposing) return;
      const start = issueSearch.selectionStart;
      const end = issueSearch.selectionEnd;
      state.issueSearch = issueSearch.value;
      render();
      restoreInputFocus('#gh-issue-search', start, end);
    });
    root.querySelector('#gh-new-issue-toggle')?.addEventListener('click', () => {
      state.showNewIssueForm = !state.showNewIssueForm;
      render();
    });
    const submitNewIssue = async () => {
      if (!state.repo) return;
      const title = (root.querySelector<HTMLInputElement>('#gh-new-issue-title')?.value || '').trim();
      const body = root.querySelector<HTMLTextAreaElement>('#gh-new-issue-body')?.value || '';
      const labelsRaw = root.querySelector<HTMLInputElement>('#gh-new-issue-labels')?.value || '';
      const labels = labelsRaw.split(',').map((s) => s.trim()).filter(Boolean);
      if (!title) {
        await taro.ui.toast('Please enter an issue title.', 'error');
        return;
      }
      try {
        const created = await gh.createIssue(state.repo.owner.login, state.repo.name, { title, body, labels });
        state.showNewIssueForm = false;
        await taro.ui.toast(`Created issue #${created.number}.`, 'success');
        await loadIssues();
        await loadIssueDetail(created.number);
      } catch (err) {
        await taro.ui.toast(err instanceof Error ? err.message : 'Could not create issue.', 'error');
      }
    };
    root.querySelector('#gh-new-issue-submit')?.addEventListener('click', () => {
      void submitNewIssue();
    });
    root.querySelector<HTMLInputElement>('#gh-new-issue-title')?.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter') {
        ev.preventDefault();
        void submitNewIssue();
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
      const iss = state.issues.find((i) => i.number === state.selectedIssueNum) || state.selectedIssueDetail;
      if (!iss) return;
      const ok = await confirmPrivateWorkspaceExport(taro, {
        isPrivate: state.repo.private,
        fullName: state.repo.full_name,
        targetLabel: 'Task List',
        allowOptIn: state.allowPrivateSync,
        interactive: true,
      });
      if (!ok) return;
      const wsCfg = await taro.config.getWorkspace();
      const listId = typeof wsCfg.target_tasklist === 'string' ? wsCfg.target_tasklist : '';
      if (!listId) {
        await taro.ui.toast('Select a Target Task List in GitHub plugin settings first.', 'error');
        return;
      }
      await syncIssueToTaskList(taro, listId, state.repo.owner.login, state.repo.name, iss);
      await taro.ui.toast(`Synced #${iss.number} to your Task List.`, 'success');
    });
    root.querySelector('#gh-issue-to-board')?.addEventListener('click', async () => {
      if (!state.repo || !state.selectedIssueNum) return;
      const iss = state.issues.find((i) => i.number === state.selectedIssueNum) || state.selectedIssueDetail;
      if (!iss) return;
      try {
        const lbls = iss.labels.length ? `\nLabels: ${iss.labels.map((l) => l.name).join(', ')}` : '';
        const pinned = await pinCardToBoard(taro, {
          repoFullName: state.repo.full_name,
          isPrivate: state.repo.private,
          heading: `#${iss.number} ${iss.title}`,
          details: `${state.repo.full_name} (${iss.state})${lbls}`,
          url: iss.html_url,
          color: '#fef9c3',
        });
        if (pinned) await taro.ui.toast(`Pinned #${iss.number} to "${pinned.boardTitle}".`, 'success');
      } catch (err) {
        await taro.ui.toast(err instanceof Error ? err.message : 'Could not pin to Board.', 'error');
      }
    });
    root.querySelector('#gh-issue-edit-toggle')?.addEventListener('click', () => {
      state.editingIssue = !state.editingIssue;
      render();
    });
    root.querySelector('#gh-issue-edit-cancel')?.addEventListener('click', () => {
      state.editingIssue = false;
      render();
    });
    root.querySelector('#gh-edit-issue-save')?.addEventListener('click', async () => {
      if (!state.repo || !state.selectedIssueNum) return;
      const title = (root.querySelector<HTMLInputElement>('#gh-edit-issue-title')?.value || '').trim();
      const body = root.querySelector<HTMLTextAreaElement>('#gh-edit-issue-body')?.value || '';
      if (!title) {
        await taro.ui.toast('Issue title cannot be empty.', 'error');
        return;
      }
      try {
        const updated = await gh.updateIssue(state.repo.owner.login, state.repo.name, state.selectedIssueNum, { title, body });
        state.issues = state.issues.map((i) => (i.number === updated.number ? updated : i));
        state.selectedIssueDetail = updated;
        state.editingIssue = false;
        await taro.ui.toast(`Updated issue #${updated.number}.`, 'success');
        render();
      } catch (err) {
        await taro.ui.toast(err instanceof Error ? err.message : 'Could not update issue.', 'error');
      }
    });
    root.querySelectorAll<HTMLButtonElement>('[data-triage-label]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (!state.repo || !state.selectedIssueNum) return;
        const iss = state.issues.find((i) => i.number === state.selectedIssueNum) || state.selectedIssueDetail;
        const label = btn.dataset.triageLabel;
        if (!iss || !label) return;
        const cur = iss.labels.map((l) => l.name);
        const next = cur.includes(label) ? cur.filter((x) => x !== label) : [...cur, label];
        try {
          const updated = await gh.updateIssue(state.repo.owner.login, state.repo.name, iss.number, { labels: next });
          state.issues = state.issues.map((i) => (i.number === updated.number ? updated : i));
          state.selectedIssueDetail = updated;
          render();
        } catch (err) {
          await taro.ui.toast(err instanceof Error ? err.message : 'Could not update labels.', 'error');
        }
      });
    });
    root.querySelectorAll<HTMLButtonElement>('[data-triage-assignee]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (!state.repo || !state.selectedIssueNum) return;
        const iss = state.issues.find((i) => i.number === state.selectedIssueNum) || state.selectedIssueDetail;
        const login = btn.dataset.triageAssignee;
        if (!iss || !login) return;
        const cur = (iss.assignees || []).map((a) => a.login);
        const next = cur.includes(login) ? cur.filter((x) => x !== login) : [...cur, login];
        try {
          const updated = await gh.updateIssue(state.repo.owner.login, state.repo.name, iss.number, { assignees: next });
          state.issues = state.issues.map((i) => (i.number === updated.number ? updated : i));
          state.selectedIssueDetail = updated;
          render();
        } catch (err) {
          await taro.ui.toast(err instanceof Error ? err.message : 'Could not update assignees.', 'error');
        }
      });
    });
    root.querySelector<HTMLSelectElement>('#gh-triage-milestone')?.addEventListener('change', async (ev) => {
      if (!state.repo || !state.selectedIssueNum) return;
      const val = (ev.target as HTMLSelectElement).value;
      const milestone = val ? Number(val) : null;
      try {
        const updated = await gh.updateIssue(state.repo.owner.login, state.repo.name, state.selectedIssueNum, { milestone });
        state.issues = state.issues.map((i) => (i.number === updated.number ? updated : i));
        state.selectedIssueDetail = updated;
        await taro.ui.toast(milestone ? 'Milestone assigned.' : 'Milestone cleared.', 'success');
        render();
      } catch (err) {
        await taro.ui.toast(err instanceof Error ? err.message : 'Could not update milestone.', 'error');
      }
    });
    root.querySelector('#gh-issue-to-note')?.addEventListener('click', async () => {
      if (!state.repo || !state.selectedIssueNum) return;
      const iss = state.issues.find((i) => i.number === state.selectedIssueNum) || state.selectedIssueDetail;
      if (!iss) return;
      const ok = await confirmPrivateWorkspaceExport(taro, {
        isPrivate: state.repo.private,
        fullName: state.repo.full_name,
        targetLabel: 'Note',
        interactive: true,
      });
      if (!ok) return;
      const note = await taro.workspace.createItem({ kind: 'note', title: `#${iss.number} ${iss.title}` });
      await taro.workspace.notes.replaceText(
        note.id,
        `# #${iss.number} ${iss.title}\n\n- **Repo:** ${state.repo.full_name}\n- **Link:** ${iss.html_url}\n- **State:** ${iss.state}\n\n${iss.body || ''}`
      );
      await taro.ui.openItem(note.id);
    });
    root.querySelector('#gh-issue-toggle-state')?.addEventListener('click', async () => {
      if (!state.repo || !state.selectedIssueNum) return;
      const iss = state.issues.find((i) => i.number === state.selectedIssueNum) || state.selectedIssueDetail;
      if (!iss) return;
      const nextState = iss.state === 'open' ? 'closed' : 'open';
      try {
        await gh.updateIssueState(state.repo.owner.login, state.repo.name, iss.number, nextState);
        if (state.selectedIssueDetail && state.selectedIssueDetail.number === iss.number) {
          state.selectedIssueDetail = { ...state.selectedIssueDetail, state: nextState };
        }
        await taro.ui.toast(`Marked #${iss.number} as ${nextState}.`, 'success');
        await loadIssues();
      } catch (err) {
        await taro.ui.toast(err instanceof Error ? err.message : 'Could not update issue state.', 'error');
      }
    });
    const submitIssueComment = async () => {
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
    };
    root.querySelector('#gh-issue-comment-submit')?.addEventListener('click', () => {
      void submitIssueComment();
    });
    root.querySelector<HTMLTextAreaElement>('#gh-issue-comment-input')?.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey)) {
        ev.preventDefault();
        void submitIssueComment();
      }
    });

    // Pull requests events
    root.querySelector<HTMLSelectElement>('#gh-pr-state')?.addEventListener('change', (ev) => {
      state.prState = (ev.target as HTMLSelectElement).value as 'open' | 'closed' | 'all';
      state.selectedPrNum = null;
      void loadPrs();
    });
    const prSearch = root.querySelector<HTMLInputElement>('#gh-pr-search');
    prSearch?.addEventListener('input', (ev) => {
      if ((ev as InputEvent).isComposing) return;
      const start = prSearch.selectionStart;
      const end = prSearch.selectionEnd;
      state.prSearch = prSearch.value;
      render();
      restoreInputFocus('#gh-pr-search', start, end);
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
    const diffFilter = root.querySelector<HTMLInputElement>('#gh-diff-file-filter');
    diffFilter?.addEventListener('input', (ev) => {
      if ((ev as InputEvent).isComposing) return;
      const start = diffFilter.selectionStart;
      const end = diffFilter.selectionEnd;
      state.diffFileFilter = diffFilter.value;
      render();
      restoreInputFocus('#gh-diff-file-filter', start, end);
    });
    root.querySelector('#gh-diff-expand-all')?.addEventListener('click', () => {
      root.querySelectorAll<HTMLDetailsElement>('.gh-file-diff').forEach((d) => {
        d.open = true;
      });
    });
    root.querySelector('#gh-diff-collapse-all')?.addEventListener('click', () => {
      root.querySelectorAll<HTMLDetailsElement>('.gh-file-diff').forEach((d) => {
        d.open = false;
      });
    });
    root.querySelectorAll<HTMLButtonElement>('[data-diff-comment-line]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const path = btn.dataset.diffCommentFile || '';
        const line = Number(btn.dataset.diffCommentLine || 0);
        if (!path || !line) return;
        state.draftLineComment = { path, line };
        render();
        root.querySelector<HTMLTextAreaElement>('#gh-line-comment-input')?.focus();
      });
    });
    root.querySelector('#gh-line-comment-cancel')?.addEventListener('click', () => {
      state.draftLineComment = null;
      render();
    });
    root.querySelector('#gh-line-comment-send')?.addEventListener('click', async () => {
      if (!state.repo || !state.selectedPrDetail || !state.draftLineComment) return;
      const body = (root.querySelector<HTMLTextAreaElement>('#gh-line-comment-input')?.value || '').trim();
      if (!body) return;
      try {
        await gh.createPullRequestReviewComment(state.repo.owner.login, state.repo.name, state.selectedPrDetail.number, {
          body,
          commitId: state.selectedPrDetail.head.sha,
          path: state.draftLineComment.path,
          line: state.draftLineComment.line,
          side: 'RIGHT',
        });
        state.draftLineComment = null;
        await taro.ui.toast('Posted inline review comment.', 'success');
        await loadPrDetail(state.selectedPrDetail.number);
      } catch (err) {
        await taro.ui.toast(err instanceof Error ? err.message : 'Could not post line comment.', 'error');
      }
    });
    root.querySelectorAll<HTMLButtonElement>('[data-thread-reply-open]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.replyingThreadId = Number(btn.dataset.threadReplyOpen) || null;
        render();
        const inp = root.querySelector<HTMLInputElement>(`[data-thread-reply-input="${state.replyingThreadId}"]`);
        inp?.focus();
      });
    });
    root.querySelectorAll<HTMLButtonElement>('[data-thread-reply-cancel]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.replyingThreadId = null;
        render();
      });
    });
    const sendThreadReply = async (commentId: number) => {
      if (!state.repo || !state.selectedPrNum) return;
      const body = (root.querySelector<HTMLInputElement>(`[data-thread-reply-input="${commentId}"]`)?.value || '').trim();
      if (!body) return;
      try {
        await gh.replyToPullRequestReviewComment(state.repo.owner.login, state.repo.name, state.selectedPrNum, commentId, body);
        state.replyingThreadId = null;
        await taro.ui.toast('Replied to review thread.', 'success');
        await loadPrDetail(state.selectedPrNum);
      } catch (err) {
        await taro.ui.toast(err instanceof Error ? err.message : 'Could not post reply.', 'error');
      }
    };
    root.querySelectorAll<HTMLButtonElement>('[data-thread-reply-send]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const cid = Number(btn.dataset.threadReplySend);
        if (cid) void sendThreadReply(cid);
      });
    });
    root.querySelectorAll<HTMLInputElement>('[data-thread-reply-input]').forEach((inp) => {
      inp.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter') {
          ev.preventDefault();
          const cid = Number(inp.dataset.threadReplyInput);
          if (cid) void sendThreadReply(cid);
        }
      });
    });
    root.querySelector('#gh-pr-to-board')?.addEventListener('click', async () => {
      if (!state.repo || !state.selectedPrDetail) return;
      const pr = state.selectedPrDetail;
      try {
        const pinned = await pinCardToBoard(taro, {
          repoFullName: state.repo.full_name,
          isPrivate: state.repo.private,
          heading: `PR #${pr.number}: ${pr.title}`,
          details: `${pr.head.ref} → ${pr.base.ref} (+${pr.additions ?? 0} / -${pr.deletions ?? 0})`,
          url: pr.html_url,
          color: '#e0e7ff',
        });
        if (pinned) await taro.ui.toast(`Pinned PR #${pr.number} to "${pinned.boardTitle}".`, 'success');
      } catch (err) {
        await taro.ui.toast(err instanceof Error ? err.message : 'Could not pin PR to Board.', 'error');
      }
    });
    root.querySelector('#gh-pr-approve-btn')?.addEventListener('click', async () => {
      if (!state.repo || !state.selectedPrNum) return;
      const body = (root.querySelector<HTMLTextAreaElement>('#gh-pr-comment-input')?.value || '').trim();
      state.prCommentDraft = body;
      state.prActionBusy = true;
      render();
      try {
        await gh.submitPullRequestReview(state.repo.owner.login, state.repo.name, state.selectedPrNum, {
          event: 'APPROVE',
          body,
        });
        state.prCommentDraft = '';
        await taro.ui.toast(`Approved PR #${state.selectedPrNum}.`, 'success');
        await loadPrDetail(state.selectedPrNum);
      } catch (err) {
        await taro.ui.toast(err instanceof Error ? err.message : 'Could not approve PR.', 'error');
      } finally {
        state.prActionBusy = false;
        render();
      }
    });
    root.querySelector('#gh-pr-reqchanges-btn')?.addEventListener('click', async () => {
      if (!state.repo || !state.selectedPrNum) return;
      const body = (root.querySelector<HTMLTextAreaElement>('#gh-pr-comment-input')?.value || '').trim();
      state.prCommentDraft = body;
      if (!body) {
        await taro.ui.toast('Write a note in the comment box first before requesting changes.', 'info');
        root.querySelector<HTMLTextAreaElement>('#gh-pr-comment-input')?.focus();
        return;
      }
      state.prActionBusy = true;
      render();
      try {
        await gh.submitPullRequestReview(state.repo.owner.login, state.repo.name, state.selectedPrNum, {
          event: 'REQUEST_CHANGES',
          body,
        });
        state.prCommentDraft = '';
        await taro.ui.toast(`Requested changes on PR #${state.selectedPrNum}.`, 'success');
        await loadPrDetail(state.selectedPrNum);
      } catch (err) {
        await taro.ui.toast(err instanceof Error ? err.message : 'Could not submit review.', 'error');
      } finally {
        state.prActionBusy = false;
        render();
      }
    });
    root.querySelector('#gh-pr-merge-btn')?.addEventListener('click', async () => {
      if (!state.repo || !state.selectedPrDetail) return;
      const pr = state.selectedPrDetail;
      const method = (root.querySelector<HTMLSelectElement>('#gh-pr-merge-method')?.value || 'squash') as 'merge' | 'squash' | 'rebase';
      const ok = await taro.ui.confirm(`Merge PR #${pr.number} ("${pr.title}") into ${pr.base.ref} using ${method}?`);
      if (!ok) return;
      state.prActionBusy = true;
      render();
      try {
        await gh.mergePullRequest(state.repo.owner.login, state.repo.name, pr.number, { mergeMethod: method });
        await taro.ui.toast(`Merged PR #${pr.number}.`, 'success');
        await loadPrs();
        await loadPrDetail(pr.number);
      } catch (err) {
        await taro.ui.toast(err instanceof Error ? err.message : 'Merge failed.', 'error');
      } finally {
        state.prActionBusy = false;
        render();
      }
    });
    root.querySelector('#gh-pr-to-task')?.addEventListener('click', async () => {
      if (!state.repo || !state.selectedPrDetail) return;
      const ok = await confirmPrivateWorkspaceExport(taro, {
        isPrivate: state.repo.private,
        fullName: state.repo.full_name,
        targetLabel: 'Task List',
        allowOptIn: state.allowPrivateSync,
        interactive: true,
      });
      if (!ok) return;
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
    const submitPrComment = async () => {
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
    };
    root.querySelector('#gh-pr-comment-submit')?.addEventListener('click', () => {
      void submitPrComment();
    });
    root.querySelector<HTMLTextAreaElement>('#gh-pr-comment-input')?.addEventListener('input', (ev) => {
      state.prCommentDraft = (ev.target as HTMLTextAreaElement).value;
    });
    root.querySelector<HTMLTextAreaElement>('#gh-pr-comment-input')?.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey)) {
        ev.preventDefault();
        void submitPrComment();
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
        const rGen = repoLoadGen;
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
          const jobs = await gh.listWorkflowRunJobs(state.repo.owner.login, state.repo.name, id).catch(() => []);
          if (unmounted || rGen !== repoLoadGen) return;
          state.runJobs[id] = jobs;
          render();
        }
      });
    });
    root.querySelector<HTMLInputElement>('#gh-dispatch-inputs')?.addEventListener('input', (ev) => {
      state.dispatchInputsDraft = (ev.target as HTMLInputElement).value;
    });
    root.querySelector('#gh-dispatch-toggle')?.addEventListener('click', () => {
      state.showDispatchForm = !state.showDispatchForm;
      render();
      if (state.showDispatchForm && !state.workflowsLoaded) {
        void loadWorkflows();
      }
    });
    root.querySelector('#gh-dispatch-submit')?.addEventListener('click', async () => {
      if (!state.repo) return;
      const rGen = repoLoadGen;
      const wfId = Number(root.querySelector<HTMLSelectElement>('#gh-dispatch-wf')?.value || 0);
      const ref = root.querySelector<HTMLSelectElement>('#gh-dispatch-ref')?.value || state.repo.default_branch;
      const rawInputs = (root.querySelector<HTMLInputElement>('#gh-dispatch-inputs')?.value || '').trim();
      state.dispatchInputsDraft = rawInputs;
      let inputs: Record<string, string> | undefined;
      if (rawInputs) {
        try {
          const parsedInputs = JSON.parse(rawInputs);
          if (!parsedInputs || typeof parsedInputs !== 'object' || Array.isArray(parsedInputs)) {
            await taro.ui.toast('Workflow inputs must be a JSON object (e.g. {"env":"staging"}).', 'error');
            return;
          }
          inputs = parsedInputs as Record<string, string>;
        } catch {
          await taro.ui.toast('Workflow inputs must be valid JSON (e.g. {"env":"staging"}).', 'error');
          return;
        }
      }
      if (!wfId) return;
      state.dispatchingWorkflow = true;
      render();
      try {
        await gh.dispatchWorkflow(state.repo.owner.login, state.repo.name, wfId, ref, inputs);
        if (unmounted || rGen !== repoLoadGen) return;
        state.showDispatchForm = false;
        state.dispatchInputsDraft = '';
        await taro.ui.toast(`Dispatched workflow on ${ref}.`, 'success');
        if (dispatchRefreshTimer) clearTimeout(dispatchRefreshTimer);
        dispatchRefreshTimer = setTimeout(() => {
          dispatchRefreshTimer = null;
          if (unmounted || rGen !== repoLoadGen) return;
          gh.clearCache();
          void loadRuns();
        }, 1500);
      } catch (err) {
        if (rGen === repoLoadGen) {
          await taro.ui.toast(err instanceof Error ? err.message : 'Could not dispatch workflow (check it supports workflow_dispatch).', 'error');
        }
      } finally {
        if (rGen === repoLoadGen) {
          state.dispatchingWorkflow = false;
          render();
        }
      }
    });
    root.querySelectorAll<HTMLButtonElement>('[data-view-job-log]').forEach((btn) => {
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const jobId = Number(btn.dataset.viewJobLog);
        if (jobId) void loadJobLogs(jobId);
      });
    });
    root.querySelectorAll<HTMLButtonElement>('[data-log-jump-err]').forEach((btn) => {
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const line = btn.dataset.errLine;
        const jobId = btn.dataset.logJumpErr;
        const box = root.querySelector<HTMLElement>(`[data-log-job="${jobId}"]`);
        const target = box?.querySelector<HTMLElement>(`[data-log-line="${line}"]`);
        target?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      });
    });
    root.querySelectorAll<HTMLButtonElement>('[data-log-copy]').forEach((btn) => {
      btn.addEventListener('click', async (ev) => {
        ev.stopPropagation();
        const jobId = Number(btn.dataset.logCopy);
        const text = state.jobLogs[jobId];
        if (!text) return;
        const copied = await copyTextViaHost(taro.ui, text);
        if (copied) {
          await taro.ui.toast('Copied job log.', 'success');
        } else {
          await taro.ui.toast('Clipboard unavailable.', 'info');
        }
      });
    });
    root.querySelectorAll<HTMLButtonElement>('[data-log-close]').forEach((btn) => {
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        state.openLogJobId = null;
        render();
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

  // Live collaborator updates to repo pointer / embed lens / embed branch
  const unsubItemData = taro.item.onDataChange((next) => {
    if (unmounted) return;
    const incoming = (next || {}) as Partial<RepoItemConfig>;
    const repoChanged = incoming.owner !== state.config.owner || incoming.repo !== state.config.repo;
    const lensChanged = Boolean(incoming.embedLens && incoming.embedLens !== state.embedLens);
    const branchChanged = (incoming.embedBranch || '') !== state.embedBranch;
    state.config = incoming;
    if (incoming.embedLens) state.embedLens = incoming.embedLens;
    if (branchChanged) state.embedBranch = incoming.embedBranch || '';
    if (repoChanged) {
      resetRepoTransientState();
      void loadRepoCore(false);
    } else if (branchChanged && isEmbedded) {
      void loadRepoCore(false);
    } else if (lensChanged) {
      render();
      if (isEmbedded) void ensureEmbedLensLoaded(state.embedLens);
    }
  });

  const isUserTypingOrInspectingPopover = (): boolean => {
    const activeEl = document.activeElement;
    if (activeEl && (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA' || activeEl.tagName === 'SELECT')) {
      return true;
    }
    if (root.querySelector('.gh-rl-pop[open], .gh-rl-side[open]')) return true;
    return false;
  };

  const buildSilentSnapshotKey = (): string => {
    const r = state.repo;
    const latestRun = state.runs[0];
    const latestCommit = state.graphCommits[0];
    const latestIssue = state.issues[0];
    const latestPr = state.prs[0];
    return JSON.stringify([
      r?.pushed_at,
      r?.stargazers_count,
      r?.forks_count,
      r?.open_issues_count,
      r?.description,
      r?.default_branch,
      state.branches.length,
      state.branches[0]?.commit?.sha,
      state.runs.length,
      latestRun?.id,
      latestRun?.status,
      latestRun?.conclusion,
      state.graphCommits.length,
      latestCommit?.sha,
      state.issues.length,
      latestIssue?.number,
      latestIssue?.updated_at,
      state.prs.length,
      latestPr?.number,
      latestPr?.updated_at,
    ]);
  };

  const refreshRelativeTimestampsInPlace = () => {
    root.querySelectorAll<HTMLElement>('[data-rel-time]').forEach((el) => {
      const iso = el.dataset.relTime;
      if (iso) {
        const nextText = relativeTime(iso);
        if (el.textContent !== nextText) el.textContent = nextText;
      }
    });
  };

  const silentRefresh = async () => {
    if (unmounted || silentRefreshing || state.loadingRepo || state.configuring || state.noAccess || !state.repo) return;
    if (document.visibilityState !== 'visible') return;
    if (isUserTypingOrInspectingPopover()) return;
    silentRefreshing = true;
    const rGen = repoLoadGen;
    const owner = state.repo.owner.login;
    const repoName = state.repo.name;
    const beforeKey = buildSilentSnapshotKey();
    try {
      // Keep ETags intact while expiring TTL so unchanged endpoints return 304 (0 rate-limit cost).
      gh.expireTtl();
      const [repo, runs] = await Promise.all([
        gh.getRepo(owner, repoName),
        gh.listWorkflowRuns(owner, repoName, { branch: (isEmbedded ? state.embedBranch : state.runsBranch) || undefined, perPage: isEmbedded ? 6 : 25 }).catch(() => state.runs),
      ]);
      if (unmounted || rGen !== repoLoadGen) return;
      state.repo = repo;
      state.runs = runs;
      state.runsLoaded = true;

      if (!isEmbedded) {
        if (state.activeTab === 'overview') {
          const [branches, commits] = await Promise.all([
            gh.listBranches(owner, repoName, 40).catch(() => state.branches),
            gh.listCommits(owner, repoName, { sha: repo.default_branch, perPage: 35 }).catch(() => state.graphCommits),
          ]);
          if (unmounted || rGen !== repoLoadGen) return;
          state.branches = branches;
          state.graphCommits = commits;
        } else if (state.activeTab === 'graph' && !state.selectedCommitSha) {
          const branches = await gh.listBranches(owner, repoName, 40).catch(() => state.branches);
          if (unmounted || rGen !== repoLoadGen) return;
          state.branches = branches;
          if (state.graphMode === 'all') {
            const sorted = [
              ...branches.filter((b) => b.name === repo.default_branch),
              ...branches.filter((b) => b.name !== repo.default_branch),
            ].slice(0, 6);
            const lists = await Promise.all(
              sorted.map((b) => gh.listCommits(owner, repoName, { sha: b.name, perPage: sorted.length > 2 ? 25 : 40 }).catch(() => []))
            );
            if (unmounted || rGen !== repoLoadGen) return;
            state.graphCommits = mergeBranchCommits(lists, 90);
          } else {
            const commits = await gh.listCommits(owner, repoName, { sha: state.graphMode, perPage: 45 }).catch(() => state.graphCommits);
            if (unmounted || rGen !== repoLoadGen) return;
            state.graphCommits = commits;
          }
        } else if (state.activeTab === 'issues' && !state.showNewIssueForm) {
          const raw = await gh.listIssues(owner, repoName, { state: state.issueState, perPage: 60 }).catch(() => null);
          if (unmounted || rGen !== repoLoadGen) return;
          if (raw) state.issues = raw.filter((it) => !it.pull_request);
        } else if (state.activeTab === 'prs') {
          const prs = await gh.listPullRequests(owner, repoName, { state: state.prState, perPage: 40 }).catch(() => null);
          if (unmounted || rGen !== repoLoadGen) return;
          if (prs) state.prs = prs;
        }
      } else {
        if (state.embedLens === 'commits') {
          const commits = await gh.listCommits(owner, repoName, { sha: state.embedBranch || repo.default_branch, perPage: 10 }).catch(() => state.graphCommits);
          if (unmounted || rGen !== repoLoadGen) return;
          state.graphCommits = commits;
        } else if (state.embedLens === 'issues') {
          const raw = await gh.listIssues(owner, repoName, { state: 'open', perPage: 15 }).catch(() => null);
          if (unmounted || rGen !== repoLoadGen) return;
          if (raw) state.issues = raw.filter((it) => !it.pull_request);
        } else if (state.embedLens === 'prs') {
          const prs = await gh.listPullRequests(owner, repoName, { state: 'open', perPage: 15 }).catch(() => null);
          if (unmounted || rGen !== repoLoadGen) return;
          if (prs) state.prs = prs;
        }
      }

      if (unmounted || rGen !== repoLoadGen) return;
      lastRefreshMs = Date.now();
      const afterKey = buildSilentSnapshotKey();
      if (!unmounted && !isUserTypingOrInspectingPopover()) {
        if (afterKey !== beforeKey) {
          // Only re-render DOM when GitHub data actually changed (zero flicker on 304).
          render();
        } else {
          refreshRelativeTimestampsInPlace();
        }
      }
    } catch {
      // Silent refresh swallows transient network blips quietly.
    } finally {
      silentRefreshing = false;
    }
  };

  // Keyboard shortcuts: '/' search, 'Esc' close pane, 'j'/'k' list navigation, 'g'+key tab jumps
  const CHORD_TAB_MAP: Record<string, RepoTabId> = {
    o: 'overview',
    g: 'graph',
    b: 'branches',
    c: 'code',
    i: 'issues',
    p: 'prs',
    a: 'actions',
    s: 'search',
  };

  const onKeyDown = (ev: KeyboardEvent) => {
    if (unmounted || isEmbedded || state.configuring || !state.repo) return;
    if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
    const active = document.activeElement as HTMLElement | null;
    const isTyping = Boolean(active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA' || active.tagName === 'SELECT'));

    if ((ev.key === 'Enter' || ev.key === ' ') && active?.getAttribute('role') === 'button' && !isTyping) {
      ev.preventDefault();
      active.click();
      return;
    }

    if (ev.key === 'Escape') {
      if (isTyping) {
        active?.blur();
        return;
      }
      if (state.showShortcuts) {
        state.showShortcuts = false;
        render();
        return;
      }
      if (state.activeTab === 'prs') {
        if (state.draftLineComment) {
          state.draftLineComment = null;
          render();
        } else if (state.replyingThreadId) {
          state.replyingThreadId = null;
          render();
        } else if (state.selectedPrNum) {
          state.selectedPrNum = null;
          state.selectedPrDetail = null;
          render();
        }
      } else if (state.activeTab === 'code') {
        if (state.editingFile) {
          if (state.editorDraft !== (state.selectedFileContent || '')) {
            void taro.ui.confirm('Discard unsaved edits to this file?').then((ok) => {
              if (ok && !unmounted) {
                state.editingFile = false;
                render();
              }
            });
          } else {
            state.editingFile = false;
            render();
          }
        } else if (state.creatingNewFile) {
          state.creatingNewFile = false;
          render();
        }
      } else if (state.activeTab === 'branches') {
        if (state.showCreatePrForm) {
          state.showCreatePrForm = false;
          render();
        }
      } else if (state.activeTab === 'graph') {
        if (state.graphCompareSha) {
          state.graphCompareSha = null;
          state.graphCompareResult = null;
          render();
        } else if (state.selectedCommitSha) {
          state.selectedCommitSha = null;
          state.selectedCommitDetail = null;
          render();
        }
      } else if (state.activeTab === 'issues') {
        if (state.showNewIssueForm) {
          state.showNewIssueForm = false;
          render();
        } else if (state.editingIssue) {
          state.editingIssue = false;
          render();
        } else if (state.selectedIssueNum) {
          state.selectedIssueNum = null;
          state.selectedIssueDetail = null;
          render();
        }
      } else if (state.activeTab === 'actions') {
        if (state.showDispatchForm) {
          state.showDispatchForm = false;
          render();
        } else if (state.openLogJobId) {
          state.openLogJobId = null;
          render();
        }
      }
      return;
    }

    if (isTyping) return;

    if (ev.key === '?') {
      ev.preventDefault();
      state.showShortcuts = !state.showShortcuts;
      render();
      return;
    }

    if (ev.key === '/') {
      const input = root.querySelector<HTMLInputElement>('#gh-top-search-input, #gh-search-page-input');
      if (input) {
        ev.preventDefault();
        input.focus();
        input.select();
      }
      return;
    }

    const lower = ev.key.toLowerCase();
    if (pendingChordG) {
      pendingChordG = false;
      if (chordTimer) {
        clearTimeout(chordTimer);
        chordTimer = null;
      }
      const nextTab = CHORD_TAB_MAP[lower];
      if (nextTab) {
        ev.preventDefault();
        state.activeTab = nextTab;
        render();
        void ensureTabLoaded(nextTab);
        return;
      }
    }

    if (lower === 'g') {
      pendingChordG = true;
      if (chordTimer) clearTimeout(chordTimer);
      chordTimer = setTimeout(() => {
        pendingChordG = false;
      }, 800);
      return;
    }

    if (lower === 'j' || lower === 'k') {
      const dir = lower === 'j' ? 1 : -1;
      if (state.activeTab === 'graph' && state.graphCommits.length) {
        const q = state.graphSearch.trim().toLowerCase();
        const visible = q
          ? state.graphCommits.filter((c) =>
              c.sha.toLowerCase().includes(q) ||
              c.commit.message.toLowerCase().includes(q) ||
              (c.author?.login || c.commit.author.name || '').toLowerCase().includes(q)
            )
          : state.graphCommits;
        if (visible.length) {
          ev.preventDefault();
          const idx = visible.findIndex((c) => c.sha === state.selectedCommitSha);
          const nextIdx = idx < 0 ? 0 : Math.max(0, Math.min(visible.length - 1, idx + dir));
          if (nextIdx !== idx) void loadCommitDetail(visible[nextIdx].sha);
        }
      } else if (state.activeTab === 'issues' && state.issues.length) {
        const q = state.issueSearch.trim().toLowerCase();
        const visible = state.issues.filter((iss) => {
          if (state.issueLabelFilter && !iss.labels.some((l) => l.name === state.issueLabelFilter)) return false;
          if (q && !iss.title.toLowerCase().includes(q) && !String(iss.number).includes(q)) return false;
          return true;
        });
        if (visible.length) {
          ev.preventDefault();
          const idx = visible.findIndex((i) => i.number === state.selectedIssueNum);
          const nextIdx = idx < 0 ? 0 : Math.max(0, Math.min(visible.length - 1, idx + dir));
          if (nextIdx !== idx) void loadIssueDetail(visible[nextIdx].number);
        }
      } else if (state.activeTab === 'prs' && state.prs.length) {
        const q = state.prSearch.trim().toLowerCase();
        const visible = q
          ? state.prs.filter(
              (p) =>
                p.title.toLowerCase().includes(q) ||
                String(p.number).includes(q) ||
                p.head.ref.toLowerCase().includes(q)
            )
          : state.prs;
        if (visible.length) {
          ev.preventDefault();
          const idx = visible.findIndex((p) => p.number === state.selectedPrNum);
          const nextIdx = idx < 0 ? 0 : Math.max(0, Math.min(visible.length - 1, idx + dir));
          if (nextIdx !== idx) void loadPrDetail(visible[nextIdx].number);
        }
      }
    }
  };
  document.addEventListener('keydown', onKeyDown);

  const restartAutoRefreshTimer = () => {
    if (autoRefreshTimer) {
      clearInterval(autoRefreshTimer);
      autoRefreshTimer = null;
    }
    if (!unmounted && autoRefreshSec >= 15) {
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

  const onVisibilityChange = () => {
    if (!unmounted && document.visibilityState === 'visible' && autoRefreshSec > 0 && Date.now() - lastRefreshMs > Math.max(25_000, autoRefreshSec * 500)) {
      void silentRefresh();
    }
  };
  document.addEventListener('visibilitychange', onVisibilityChange);

  // Live re-fetch when user signs in/out or updates auto-refresh preference in Settings
  const unsubConfig = taro.config.onChange(async ({ scope }) => {
    if (unmounted) return;
    if (scope === 'user') {
      await loadUserAutoRefreshSetting();
      const nextSignedIn = await gh.hasToken();
      if (nextSignedIn !== state.signedIn) {
        state.signedIn = nextSignedIn;
        state.viewer = null;
        gh.clearCache();
        repoImgCache.clear();
        if (state.configuring) {
          if (state.signedIn) await loadPickerRepos();
          else render();
        } else {
          await loadRepoCore(true);
        }
      }
    }
  });

  rootAny[CLEANUP_KEY] = () => {
    unmounted = true;
    cleanupAuth?.();
    cleanupAuth = null;
    if (autoRefreshTimer) {
      clearInterval(autoRefreshTimer);
      autoRefreshTimer = null;
    }
    if (statsRetryTimer) {
      clearTimeout(statsRetryTimer);
      statsRetryTimer = null;
    }
    if (dispatchRefreshTimer) {
      clearTimeout(dispatchRefreshTimer);
      dispatchRefreshTimer = null;
    }
    if (chordTimer) {
      clearTimeout(chordTimer);
      chordTimer = null;
    }
    document.removeEventListener('keydown', onKeyDown);
    document.removeEventListener('visibilitychange', onVisibilityChange);
    unsubItemData();
    unsubConfig();
  };

  await loadUserAutoRefreshSetting();

  if (state.configuring) {
    render();
    if (state.signedIn) void loadPickerRepos();
  } else {
    void loadRepoCore(false);
  }
}
