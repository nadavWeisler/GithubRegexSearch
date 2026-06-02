import { useEffect, useMemo, useState } from 'react';

function readStoredValue(key, fallback) {
  if (typeof window === 'undefined') return fallback;
  return localStorage.getItem(key) ?? fallback;
}

export default function SearchForm({ onSearch, isSearching, onStop }) {
  const [mode, setMode] = useState(() => readStoredValue('searchMode', 'public'));
  const [regex, setRegex] = useState(() => readStoredValue('lastRegex', ''));
  const [flags, setFlags] = useState(() => readStoredValue('lastFlags', 'gm'));
  const [repos, setRepos] = useState(() => readStoredValue('lastRepos', ''));
  const [historyDepth, setHistoryDepth] = useState(() => Number(readStoredValue('lastHistoryDepth', '0')));
  const [maxResults, setMaxResults] = useState(() => Number(readStoredValue('lastMaxResults', '30')));

  useEffect(() => localStorage.setItem('searchMode', mode), [mode]);
  useEffect(() => localStorage.setItem('lastRegex', regex), [regex]);
  useEffect(() => localStorage.setItem('lastFlags', flags), [flags]);
  useEffect(() => localStorage.setItem('lastRepos', repos), [repos]);
  useEffect(() => localStorage.setItem('lastHistoryDepth', String(historyDepth)), [historyDepth]);
  useEffect(() => localStorage.setItem('lastMaxResults', String(maxResults)), [maxResults]);

  const regexError = useMemo(() => {
    if (!regex.trim()) return '';
    try {
      new RegExp(regex, flags || undefined);
      return '';
    } catch (error) {
      return error.message;
    }
  }, [regex, flags]);

  const reposError = useMemo(() => {
    if (mode !== 'specific') return '';
    const entries = repos
      .split('\n')
      .map((entry) => entry.trim())
      .filter(Boolean);
    if (!entries.length) return 'Enter at least one repository in owner/repo format.';
    const invalid = entries.find((entry) => !/^[\w.-]+\/[\w.-]+$/.test(entry));
    return invalid ? `Invalid repo: ${invalid}` : '';
  }, [mode, repos]);

  const handleSubmit = (event) => {
    event.preventDefault();
    if (regexError || reposError || !regex.trim()) return;

    onSearch({
      mode,
      regex: regex.trim(),
      flags: flags.trim() || 'gm',
      repos: mode === 'specific'
        ? repos.split('\n').map((entry) => entry.trim()).filter(Boolean)
        : [],
      maxResults: Math.max(10, Math.min(100, Number(maxResults) || 30)),
      historyDepth: Number(historyDepth) || 0
    });
  };

  return (
    <form onSubmit={handleSubmit}>
      <div className="mode-toggle">
        <button type="button" className={mode === 'public' ? 'active' : ''} onClick={() => setMode('public')}>
          Public Repos
        </button>
        <button type="button" className={mode === 'specific' ? 'active' : ''} onClick={() => setMode('specific')}>
          Specific Repos
        </button>
      </div>

      <div className="form-row">
        <div className="field">
          <label htmlFor="regex">Regex Pattern</label>
          <input
            id="regex"
            type="text"
            value={regex}
            onChange={(event) => setRegex(event.target.value)}
            placeholder="e.g. API_KEY\\s*=\\s*[\"']"
          />
          {regexError ? <p className="error-text">{regexError}</p> : <p className="helper-text">The pattern is matched line by line.</p>}
        </div>

        <div className="field-sm">
          <label htmlFor="flags">Flags</label>
          <input
            id="flags"
            type="text"
            value={flags}
            onChange={(event) => setFlags(event.target.value)}
            placeholder="gm"
          />
        </div>

        {mode === 'public' ? (
          <div className="field-sm">
            <label htmlFor="maxResults">Max Results</label>
            <input
              id="maxResults"
              type="number"
              min="10"
              max="100"
              value={maxResults}
              onChange={(event) => setMaxResults(event.target.value)}
            />
          </div>
        ) : null}
      </div>

      {mode === 'specific' ? (
        <div className="form-row">
          <div className="field">
            <label htmlFor="repos">Repositories (one per line)</label>
            <textarea
              id="repos"
              value={repos}
              onChange={(event) => setRepos(event.target.value)}
              placeholder={'facebook/react\nnodejs/node'}
            />
            {reposError ? <p className="error-text">{reposError}</p> : <p className="helper-text">Use owner/repo format, one repo per line.</p>}
          </div>
        </div>
      ) : null}

      <div className="form-row">
        <div className="field">
          <label htmlFor="historyDepth">History Depth: {historyDepth} {Number(historyDepth) === 0 ? '= current only' : `= last ${historyDepth} commits`}</label>
          <input
            id="historyDepth"
            type="range"
            min="0"
            max="100"
            value={historyDepth}
            onChange={(event) => setHistoryDepth(Number(event.target.value))}
          />
          <p className="helper-text">0 = current only, 50 = last 50 commits</p>
        </div>
      </div>

      <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
        <button type="submit" disabled={isSearching || !regex.trim() || !!regexError || !!reposError}>
          {isSearching ? 'Searching...' : 'Start Search'}
        </button>
        {isSearching ? (
          <button type="button" className="danger" onClick={onStop}>Stop</button>
        ) : null}
      </div>
    </form>
  );
}
