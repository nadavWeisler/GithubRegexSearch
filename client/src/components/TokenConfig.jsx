import { useMemo, useState } from 'react';

const TABS = ['github', 'gitlab', 'bitbucket'];

function badgeText(provider, providerState) {
  if (provider === 'bitbucket') {
    return providerState?.hasToken ? '✅ configured' : '⚠ not configured';
  }
  return providerState?.hasToken ? '✅ configured' : '⚠ not configured';
}

export default function TokenConfig({ providers, onSaved }) {
  const [activeTab, setActiveTab] = useState('github');
  const [githubToken, setGithubToken] = useState('');
  const [gitlabToken, setGitlabToken] = useState('');
  const [bitbucketUsername, setBitbucketUsername] = useState('');
  const [bitbucketPassword, setBitbucketPassword] = useState('');
  const [status, setStatus] = useState({ type: '', message: '' });
  const [saving, setSaving] = useState(false);

  const activeState = useMemo(() => providers?.[activeTab] || { hasToken: false }, [activeTab, providers]);

  const saveProvider = async (payload) => {
    setSaving(true);
    setStatus({ type: '', message: '' });

    try {
      const res = await fetch('/api/providers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to save provider credentials');
      }
      setStatus({ type: 'success', message: 'Credentials saved.' });
      setGithubToken('');
      setGitlabToken('');
      setBitbucketUsername('');
      setBitbucketPassword('');
      onSaved?.(data.providers);
    } catch (error) {
      setStatus({ type: 'error', message: error.message || 'Could not save provider credentials.' });
    } finally {
      setSaving(false);
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (activeTab === 'github') {
      if (!githubToken.trim()) {
        setStatus({ type: 'error', message: 'Please enter a GitHub token.' });
        return;
      }
      await saveProvider({ provider: 'github', token: githubToken.trim() });
      return;
    }

    if (activeTab === 'gitlab') {
      if (!gitlabToken.trim()) {
        setStatus({ type: 'error', message: 'Please enter a GitLab token.' });
        return;
      }
      await saveProvider({ provider: 'gitlab', token: gitlabToken.trim() });
      return;
    }

    if (!bitbucketUsername.trim() || !bitbucketPassword.trim()) {
      setStatus({ type: 'error', message: 'Enter both Bitbucket username and app password.' });
      return;
    }
    await saveProvider({
      provider: 'bitbucket',
      username: bitbucketUsername.trim(),
      password: bitbucketPassword.trim()
    });
  };

  return (
    <div>
      <div className="results-header" style={{ marginBottom: '12px' }}>
        <div>
          <h2 style={{ fontSize: '1rem', marginBottom: '6px' }}>Provider Credentials</h2>
          <p className="helper-text">All providers work without credentials, but tokens improve rate limits.</p>
        </div>
      </div>

      <div className="provider-tabs">
        {TABS.map((tab) => (
          <button
            key={tab}
            type="button"
            className={`provider-tab ${activeTab === tab ? 'active' : ''}`}
            onClick={() => {
              setActiveTab(tab);
              setStatus({ type: '', message: '' });
            }}
          >
            <span style={{ textTransform: 'capitalize' }}>{tab}</span>
            <span className={providers?.[tab]?.hasToken ? 'success-text inline-text' : 'helper-text inline-text'}>
              {badgeText(tab, providers?.[tab])}
            </span>
          </button>
        ))}
      </div>

      <form onSubmit={handleSubmit} className="provider-config-form">
        {activeTab === 'github' ? (
          <div className="form-row">
            <div className="field">
              <label htmlFor="githubToken">GitHub token</label>
              <input
                id="githubToken"
                type="password"
                value={githubToken}
                placeholder="ghp_..."
                onChange={(event) => setGithubToken(event.target.value)}
              />
            </div>
          </div>
        ) : null}

        {activeTab === 'gitlab' ? (
          <div className="form-row">
            <div className="field">
              <label htmlFor="gitlabToken">GitLab token</label>
              <input
                id="gitlabToken"
                type="password"
                value={gitlabToken}
                placeholder="glpat-..."
                onChange={(event) => setGitlabToken(event.target.value)}
              />
            </div>
          </div>
        ) : null}

        {activeTab === 'bitbucket' ? (
          <div className="form-row">
            <div className="field">
              <label htmlFor="bitbucketUsername">Bitbucket username</label>
              <input
                id="bitbucketUsername"
                type="text"
                value={bitbucketUsername}
                placeholder="workspace-user"
                onChange={(event) => setBitbucketUsername(event.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="bitbucketPassword">Bitbucket app password</label>
              <input
                id="bitbucketPassword"
                type="password"
                value={bitbucketPassword}
                placeholder="App password"
                onChange={(event) => setBitbucketPassword(event.target.value)}
              />
            </div>
          </div>
        ) : null}

        <div className="provider-config-actions">
          <span className={activeState.hasToken ? 'success-text' : 'helper-text'}>{badgeText(activeTab, activeState)}</span>
          <button type="submit" disabled={saving}>{saving ? 'Saving...' : 'Save credentials'}</button>
        </div>
      </form>

      {status.message ? (
        <div className={status.type === 'error' ? 'error-text' : 'success-text'}>
          {status.message}
        </div>
      ) : null}
    </div>
  );
}
