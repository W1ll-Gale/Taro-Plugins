import type { TaroPluginSdk } from '../../../sdk/index';
import {
  DEFAULT_GITHUB_OAUTH_CLIENT_ID,
  GITHUB_DEVICE_CODE_URL,
  GITHUB_SECRET_KEY,
  GITHUB_TOKEN_URL,
  GitHubClient,
} from './githubApi';
import { copyTextViaHost, escapeHtml, renderGitHubMarkSvg } from './utils';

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
  lastPollAt: number;
  scopeLabel: string;
  timer: ReturnType<typeof setTimeout> | null;
  polling: boolean;
  cancelled: boolean;
}

function isGitHubVerificationUri(raw?: string | null): boolean {
  if (!raw) return false;
  try {
    const u = new URL(raw);
    return u.protocol === 'https:' && (u.hostname === 'github.com' || u.hostname.endsWith('.github.com'));
  } catch {
    return false;
  }
}

export function mountGitHubAuthPanel(opts: AuthPanelOptions): () => void {
  const { taro, gh, container } = opts;
  let active: ActiveDeviceFlow | null = null;
  let statusError: string | null = null;
  let busy = false;
  let includePrivate = true;
  let clientId = DEFAULT_GITHUB_OAUTH_CLIENT_ID;
  let copiedBanner = false;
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

  const pollOnce = async (flow: ActiveDeviceFlow, manual = false) => {
    if (flow.cancelled || unmounted || flow.polling) return;
    const minWaitMs = manual ? 3000 : flow.intervalSec * 1000;
    const elapsed = Date.now() - flow.lastPollAt;
    if (flow.lastPollAt > 0 && elapsed + 150 < minWaitMs) {
      schedulePoll(flow, Math.max(1000, minWaitMs - elapsed));
      return;
    }
    if (flow.timer) {
      clearTimeout(flow.timer);
      flow.timer = null;
    }
    if (Date.now() >= flow.expiresAt) {
      active = null;
      statusError = 'The GitHub sign-in code expired. Try again.';
      render();
      return;
    }
    flow.polling = true;
    flow.lastPollAt = Date.now();
    try {
      // Explicitly use 'relay' so the browser never sends a CORS-blocked direct
      // POST to github.com/login/oauth/access_token that would consume the code.
      const res = await taro.auth.pollDeviceFlow({
        flowId: flow.flowId,
        tokenUrl: GITHUB_TOKEN_URL,
        secretKey: GITHUB_SECRET_KEY,
        mode: 'relay',
      });
      if (flow.cancelled || unmounted) return;
      if (res.status === 'authorized') {
        active = null;
        gh.clearCache();
        await taro.ui.toast('Signed in to GitHub.', 'success');
        try {
          await opts.onAuthorized();
        } catch (cbErr) {
          if (!unmounted) {
            statusError = cbErr instanceof Error ? cbErr.message : 'Signed in, but refreshing GitHub data failed.';
            render();
          }
        }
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
    } finally {
      flow.polling = false;
    }
  };

  const schedulePoll = (flow: ActiveDeviceFlow, delayMs?: number) => {
    if (flow.cancelled || unmounted) return;
    if (flow.timer) clearTimeout(flow.timer);
    flow.timer = setTimeout(() => {
      void pollOnce(flow);
    }, delayMs ?? flow.intervalSec * 1000);
  };

  // Check authorisation when the user returns from github.com (respecting interval cooldown).
  const onReturnToTab = () => {
    if (document.visibilityState === 'visible' && active && !active.cancelled) {
      void pollOnce(active, false);
    }
  };
  document.addEventListener('visibilitychange', onReturnToTab);
  window.addEventListener('focus', onReturnToTab);

  const startFlow = async () => {
    stopFlow();
    statusError = null;
    copiedBanner = false;
    busy = true;
    render();
    try {
      const resolvedCid = (await gh.getOAuthClientId()).trim();
      if (unmounted) return;
      clientId = resolvedCid;
      if (!resolvedCid) {
        busy = false;
        statusError = 'No GitHub OAuth Client ID is configured. Set one under Advanced options or paste a Personal Access Token.';
        render();
        return;
      }
      const scope = includePrivate ? 'repo read:user' : 'public_repo read:user';
      const scopeLabel = includePrivate ? 'private & public repos' : 'public repos only';
      const started = await taro.auth.startDeviceFlow({
        deviceCodeUrl: GITHUB_DEVICE_CODE_URL,
        clientId: resolvedCid,
        scope,
        mode: 'relay',
      });
      if (unmounted) return;
      const safeUri = isGitHubVerificationUri(started.verificationUri)
        ? started.verificationUri
        : 'https://github.com/login/device';
      const safeCompleteUri = isGitHubVerificationUri(started.verificationUriComplete)
        ? started.verificationUriComplete
        : undefined;
      const flow: ActiveDeviceFlow = {
        flowId: started.flowId,
        userCode: started.userCode,
        verificationUri: safeUri,
        verificationUriComplete: safeCompleteUri,
        intervalSec: Math.max(5, started.interval || 5),
        expiresAt: Date.now() + (started.expiresIn || 900) * 1000,
        lastPollAt: Date.now(),
        scopeLabel,
        timer: null,
        polling: false,
        cancelled: false,
      };
      active = flow;
      busy = false;
      copiedBanner = await copyTextViaHost(taro.ui, started.userCode);
      if (unmounted || flow.cancelled || active !== flow) return;
      render();
      schedulePoll(flow);
    } catch (err) {
      if (unmounted) return;
      busy = false;
      statusError = err instanceof Error ? err.message : 'Could not start GitHub sign-in.';
      render();
    }
  };

  const render = () => {
    if (unmounted) return;
    const heading = opts.heading || 'Connect GitHub';
    const subtitle =
      opts.subtitle ||
      'Stored encrypted in your personal workspace only. Never shared with other workspace members.';
    const usingCustomCid = Boolean(clientId && clientId !== DEFAULT_GITHUB_OAUTH_CLIENT_ID);

    if (active) {
      const flow = active;
      container.innerHTML = `
        <div class="taro-card gh-auth-card">
          <div class="gh-auth-title gh-row-inline">${renderGitHubMarkSvg(16)}<span>Enter this code on GitHub</span></div>
          <div class="gh-device-code-row">
            <code class="gh-device-code">${escapeHtml(flow.userCode)}</code>
            <button type="button" class="taro-btn taro-btn-primary" id="gh-copy-open">
              ${copiedBanner ? 'Open GitHub (code copied)' : 'Copy code & open GitHub'}
            </button>
          </div>
          <div class="gh-auth-waiting">
            <span class="gh-spinner" aria-hidden="true"></span>
            <span class="taro-muted gh-small">Waiting for authorisation (${escapeHtml(flow.scopeLabel)})...</span>
            <button type="button" class="taro-btn gh-btn-xs" id="gh-check-now">Check now</button>
            <button type="button" class="taro-btn gh-btn-xs" id="gh-cancel-flow">Cancel</button>
          </div>
        </div>
      `;
      container.querySelector('#gh-copy-open')?.addEventListener('click', async () => {
        const ok = await copyTextViaHost(taro.ui, flow.userCode);
        if (ok) {
          copiedBanner = true;
          await taro.ui.toast(`Copied ${flow.userCode}`, 'info');
        }
        await taro.ui.openExternal(flow.verificationUriComplete || flow.verificationUri);
      });
      container.querySelector('#gh-check-now')?.addEventListener('click', () => {
        if (active) void pollOnce(active, true);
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
        <div class="gh-auth-top">
          <div>
            <div class="gh-auth-title gh-row-inline">${renderGitHubMarkSvg(17)}<span>${escapeHtml(heading)}</span></div>
            <p class="taro-muted gh-small gh-m0">${escapeHtml(subtitle)}</p>
          </div>
          <button type="button" class="taro-btn taro-btn-primary" id="gh-signin-btn" ${busy ? 'disabled' : ''}>
            ${renderGitHubMarkSvg(15)}<span>${busy ? 'Starting...' : 'Sign in with GitHub'}</span>
          </button>
        </div>
        ${usingCustomCid ? `<div class="taro-muted gh-small">Using personal custom OAuth Client ID: <code>${escapeHtml(clientId)}</code></div>` : ''}
        ${statusError ? `<div class="gh-alert gh-alert-danger">${escapeHtml(statusError)}</div>` : ''}
        <label class="gh-privacy-toggle">
          <input type="checkbox" id="gh-scope-private" ${includePrivate ? 'checked' : ''} />
          <span>Include private repositories</span>
        </label>
      </div>
    `;

    container.querySelector('#gh-signin-btn')?.addEventListener('click', () => {
      void startFlow();
    });
    container.querySelector<HTMLInputElement>('#gh-scope-private')?.addEventListener('change', (ev) => {
      includePrivate = (ev.target as HTMLInputElement).checked;
    });
    notifyHeight();
  };

  void gh.getOAuthClientId().then((cid) => {
    if (unmounted) return;
    clientId = cid;
    render();
  });

  render();

  return () => {
    unmounted = true;
    document.removeEventListener('visibilitychange', onReturnToTab);
    window.removeEventListener('focus', onReturnToTab);
    stopFlow();
  };
}
