import type { TaroPluginSdk } from '../../../sdk/index';
import {
  GITHUB_DEVICE_CODE_URL,
  GITHUB_SECRET_KEY,
  GITHUB_TOKEN_URL,
  GitHubClient,
} from './githubApi';
import { escapeHtml, renderGitHubMarkSvg } from './utils';

export interface AuthPanelOptions {
  taro: TaroPluginSdk;
  gh: GitHubClient;
  container: HTMLElement;
  compact?: boolean;
  heading?: string;
  subtitle?: string;
  onAuthorized: () => void | Promise<void>;
  onHeightChange?: () => void;
}

interface ActiveDeviceFlow {
  flowId: string;
  userCode: string;
  verificationUri: string;
  verificationUriComplete?: string;
  intervalSec: number;
  expiresAt: number;
  scopeLabel: string;
  timer: ReturnType<typeof setTimeout> | null;
  cancelled: boolean;
}

export function mountGitHubAuthPanel(opts: AuthPanelOptions): () => void {
  const { taro, gh, container } = opts;
  let active: ActiveDeviceFlow | null = null;
  let statusError: string | null = null;
  let busy = false;
  let clientId = '';
  let showClientIdEditor = false;
  let unmounted = false;

  const stopFlow = () => {
    if (active) {
      active.cancelled = true;
      if (active.timer) clearTimeout(active.timer);
      active = null;
    }
  };

  const notifyHeight = () => {
    opts.onHeightChange?.();
  };

  const startFlow = async (scope: string, scopeLabel: string) => {
    const cid = clientId.trim();
    if (!cid) {
      showClientIdEditor = true;
      statusError = 'Enter a GitHub OAuth App Client ID first (free to create with Device Flow enabled), or paste a Personal Access Token in Taro plugin settings.';
      render();
      return;
    }
    stopFlow();
    statusError = null;
    busy = true;
    render();
    try {
      const started = await taro.auth.startDeviceFlow({
        deviceCodeUrl: GITHUB_DEVICE_CODE_URL,
        clientId: cid,
        scope,
        mode: 'auto',
      });
      if (unmounted) return;
      active = {
        flowId: started.flowId,
        userCode: started.userCode,
        verificationUri: started.verificationUri,
        verificationUriComplete: started.verificationUriComplete,
        intervalSec: Math.max(2, started.interval || 5),
        expiresAt: Date.now() + (started.expiresIn || 900) * 1000,
        scopeLabel,
        timer: null,
        cancelled: false,
      };
      busy = false;
      render();
      schedulePoll(active);
    } catch (err) {
      busy = false;
      statusError = err instanceof Error ? err.message : 'Could not start GitHub sign-in.';
      render();
    }
  };

  const schedulePoll = (flow: ActiveDeviceFlow) => {
    if (flow.cancelled || unmounted) return;
    flow.timer = setTimeout(async () => {
      if (flow.cancelled || unmounted) return;
      if (Date.now() >= flow.expiresAt) {
        active = null;
        statusError = 'The GitHub sign-in code expired. Try again.';
        render();
        return;
      }
      try {
        const res = await taro.auth.pollDeviceFlow({
          flowId: flow.flowId,
          tokenUrl: GITHUB_TOKEN_URL,
          secretKey: GITHUB_SECRET_KEY,
          mode: 'auto',
        });
        if (flow.cancelled || unmounted) return;
        if (res.status === 'authorized') {
          active = null;
          gh.clearCache();
          await taro.ui.toast('Signed in to GitHub.', 'success');
          await opts.onAuthorized();
          return;
        }
        if (res.status === 'pending') {
          schedulePoll(flow);
          return;
        }
        if (res.status === 'slow_down') {
          flow.intervalSec = Math.max(flow.intervalSec + 5, res.interval || flow.intervalSec + 5);
          schedulePoll(flow);
          return;
        }
        active = null;
        if (res.status === 'denied') statusError = 'GitHub sign-in was cancelled.';
        else if (res.status === 'expired') statusError = 'The GitHub sign-in code expired. Try again.';
        else statusError = res.error || 'GitHub sign-in failed.';
        render();
      } catch (err) {
        if (flow.cancelled || unmounted) return;
        active = null;
        statusError = err instanceof Error ? err.message : 'GitHub sign-in polling failed.';
        render();
      }
    }, flow.intervalSec * 1000);
  };

  const render = () => {
    if (unmounted) return;
    const heading = opts.heading || 'Connect your GitHub account';
    const subtitle =
      opts.subtitle ||
      'Sign in with GitHub on your own account. Your token is stored encrypted in your personal workspace and is never shared with other workspace members.';

    if (active) {
      const flow = active;
      container.innerHTML = `
        <div class="taro-card gh-auth-card">
          <div class="gh-auth-title">Finish signing in on GitHub</div>
          <p class="taro-muted gh-small">Enter this code at GitHub to authorise <strong>${escapeHtml(flow.scopeLabel)}</strong>:</p>
          <div class="gh-device-code-row">
            <code class="gh-device-code">${escapeHtml(flow.userCode)}</code>
            <button type="button" class="taro-btn taro-btn-primary" id="gh-copy-open">Copy code &amp; open GitHub</button>
          </div>
          <div class="gh-auth-waiting">
            <span class="gh-spinner" aria-hidden="true"></span>
            <span class="taro-muted gh-small">Waiting for authorisation on github.com...</span>
            <button type="button" class="taro-btn gh-btn-sm" id="gh-cancel-flow">Cancel</button>
          </div>
        </div>
      `;
      container.querySelector('#gh-copy-open')?.addEventListener('click', async () => {
        try {
          if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(flow.userCode);
          await taro.ui.toast(`Copied code ${flow.userCode}`, 'info');
        } catch {
          // Ignore clipboard restrictions inside sandboxed frames.
        }
        await taro.ui.openExternal(flow.verificationUriComplete || flow.verificationUri);
      });
      container.querySelector('#gh-cancel-flow')?.addEventListener('click', () => {
        stopFlow();
        render();
      });
      notifyHeight();
      return;
    }

    container.innerHTML = `
      <div class="taro-card gh-auth-card ${opts.compact ? 'is-compact' : ''}">
        <div class="gh-auth-title gh-row-inline">${renderGitHubMarkSvg(18)}<span>${escapeHtml(heading)}</span></div>
        <p class="taro-muted gh-small">${escapeHtml(subtitle)}</p>
        ${statusError ? `<div class="gh-alert gh-alert-danger">${escapeHtml(statusError)}</div>` : ''}
        <div class="gh-auth-actions">
          <button type="button" class="taro-btn taro-btn-primary" id="gh-signin-full" ${busy ? 'disabled' : ''}>
            ${renderGitHubMarkSvg(15)}<span>${busy ? 'Starting...' : 'Sign in with GitHub (private & public repos)'}</span>
          </button>
          <button type="button" class="taro-btn" id="gh-signin-public" ${busy ? 'disabled' : ''}>
            Public repos only
          </button>
        </div>
        <div class="gh-auth-foot">
          <button type="button" class="gh-link-btn" id="gh-toggle-cid">
            ${clientId ? 'OAuth Client ID configured' : 'Configure free GitHub OAuth Client ID'}
          </button>
          <span class="taro-muted gh-small">or set a Personal Access Token in Taro's Plugin Settings above.</span>
        </div>
        ${showClientIdEditor ? `
          <div class="gh-cid-box">
            <label class="gh-small taro-muted" for="gh-cid-input">
              GitHub OAuth App Client ID (free at GitHub Settings &gt; Developer settings &gt; OAuth Apps, tick "Enable Device Flow"):
            </label>
            <div class="gh-row-inline">
              <input id="gh-cid-input" class="taro-input" value="${escapeHtml(clientId)}" placeholder="Ov23li..." />
              <button type="button" class="taro-btn" id="gh-save-cid">Save</button>
            </div>
          </div>
        ` : ''}
      </div>
    `;

    container.querySelector('#gh-signin-full')?.addEventListener('click', () => {
      void startFlow('repo read:user', 'private & public repositories');
    });
    container.querySelector('#gh-signin-public')?.addEventListener('click', () => {
      void startFlow('public_repo read:user', 'public repositories only');
    });
    container.querySelector('#gh-toggle-cid')?.addEventListener('click', () => {
      showClientIdEditor = !showClientIdEditor;
      render();
    });
    container.querySelector('#gh-save-cid')?.addEventListener('click', async () => {
      const val = (container.querySelector<HTMLInputElement>('#gh-cid-input')?.value || '').trim();
      clientId = val;
      try {
        if (taro.context.canEdit) {
          await taro.config.setWorkspace({ oauth_client_id: val });
        } else {
          await taro.config.setUser({ oauth_client_id: val });
        }
        statusError = null;
        showClientIdEditor = false;
        await taro.ui.toast('Saved GitHub OAuth Client ID.', 'success');
      } catch (err) {
        statusError = err instanceof Error ? err.message : 'Could not save Client ID.';
      }
      render();
    });
    notifyHeight();
  };

  void gh.getOAuthClientId().then((cid) => {
    if (unmounted) return;
    clientId = cid;
    if (!cid) showClientIdEditor = false;
    render();
  });

  render();

  return () => {
    unmounted = true;
    stopFlow();
  };
}
