import { useEffect, useRef, useState } from 'react';
import './App.css';
import SearchForm from './components/SearchForm';
import ResultsList from './components/ResultsList';
import TokenConfig from './components/TokenConfig';
import ProgressBar from './components/ProgressBar';

const DEFAULT_PROVIDERS = {
  github: { hasToken: false },
  gitlab: { hasToken: false },
  bitbucket: { hasToken: false }
};

export default function App() {
  const [results, setResults] = useState([]);
  const [isSearching, setIsSearching] = useState(false);
  const [progress, setProgress] = useState(null);
  const [providers, setProviders] = useState(DEFAULT_PROVIDERS);
  const wsRef = useRef(null);

  const loadProviders = () => {
    fetch('/api/providers')
      .then((response) => response.json())
      .then((data) => {
        setProviders({
          github: data.github || DEFAULT_PROVIDERS.github,
          gitlab: data.gitlab || DEFAULT_PROVIDERS.gitlab,
          bitbucket: data.bitbucket || DEFAULT_PROVIDERS.bitbucket
        });
      })
      .catch(() => {
        setProviders(DEFAULT_PROVIDERS);
      });
  };

  useEffect(() => {
    loadProviders();
    return () => {
      if (wsRef.current) {
        wsRef.current.close();
      }
    };
  }, []);

  const connectWS = () => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.close();
    }
    const protocol = window.location.protocol === 'https:' ? 'wss' : 'ws';
    const ws = new WebSocket(`${protocol}://localhost:3334`);
    wsRef.current = ws;
    return ws;
  };

  const handleSearch = (params) => {
    setResults([]);
    setIsSearching(true);
    setProgress({ message: 'Connecting...', current: 0, total: 0, error: false });

    const ws = connectWS();

    ws.onopen = () => {
      ws.send(JSON.stringify({ type: 'search', ...params }));
    };

    ws.onmessage = (event) => {
      const msg = JSON.parse(event.data);
      if (msg.type === 'result') {
        setResults((prev) => [...prev, msg.result]);
      }
      if (msg.type === 'progress') {
        setProgress(msg);
      }
      if (msg.type === 'done') {
        setIsSearching(false);
        ws.close();
      }
    };

    ws.onerror = () => {
      setProgress({ message: 'WebSocket connection error', error: true, done: true });
      setIsSearching(false);
    };

    ws.onclose = () => {
      if (wsRef.current === ws) {
        wsRef.current = null;
      }
    };
  };

  const handleStop = () => {
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
    setIsSearching(false);
    setProgress((prev) => (prev
      ? { ...prev, message: 'Search stopped by user', done: true }
      : { message: 'Search stopped by user', done: true }));
  };

  const configuredProviders = Object.entries(providers)
    .filter(([, value]) => value?.hasToken)
    .map(([name]) => name);

  return (
    <div className="app">
      <header>
        <span style={{ fontSize: '1.8rem' }}>🔍</span>
        <div>
          <h1>GithubRegexSearch</h1>
          <p className="subtitle">Search GitHub, GitLab, Bitbucket, and public AI conversations with regex + history</p>
        </div>
        <div className="provider-status-summary">
          {configuredProviders.length > 0
            ? <span style={{ color: 'var(--success)', fontSize: '0.82rem' }}>✓ Tokens: {configuredProviders.join(', ')}</span>
            : <span style={{ color: 'var(--warning)', fontSize: '0.82rem' }}>⚠ Using public rate limits</span>}
        </div>
      </header>

      <div className="card">
        <TokenConfig providers={providers} onSaved={loadProviders} />
      </div>

      <div className="card">
        <SearchForm providers={providers} onSearch={handleSearch} isSearching={isSearching} onStop={handleStop} />
      </div>

      {progress ? (
        <div className="card">
          <ProgressBar
            current={progress.current}
            total={progress.total}
            message={progress.message}
            isError={progress.error}
          />
        </div>
      ) : null}

      <ResultsList results={results} progress={progress} isSearching={isSearching} />
    </div>
  );
}
