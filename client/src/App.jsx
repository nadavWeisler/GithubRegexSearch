import { useEffect, useRef, useState } from 'react';
import './App.css';
import SearchForm from './components/SearchForm';
import ResultsList from './components/ResultsList';
import TokenConfig from './components/TokenConfig';
import ProgressBar from './components/ProgressBar';

export default function App() {
  const [results, setResults] = useState([]);
  const [isSearching, setIsSearching] = useState(false);
  const [progress, setProgress] = useState(null);
  const [hasToken, setHasToken] = useState(() => localStorage.getItem('githubToken') === 'configured');
  const wsRef = useRef(null);

  useEffect(() => {
    fetch('/api/config')
      .then((response) => response.json())
      .then((data) => {
        setHasToken(data.hasToken);
        if (data.hasToken) {
          localStorage.setItem('githubToken', 'configured');
        }
      })
      .catch(() => {
        setHasToken(localStorage.getItem('githubToken') === 'configured');
      });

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

  return (
    <div className="app">
      <header>
        <span style={{ fontSize: '1.8rem' }}>🔍</span>
        <div>
          <h1>GitHub Regex Search</h1>
          <p className="subtitle">Search regex patterns across public repositories + commit history</p>
        </div>
        <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: '8px' }}>
          {hasToken
            ? <span style={{ color: 'var(--success)', fontSize: '0.82rem' }}>✓ Token configured</span>
            : <span style={{ color: 'var(--error)', fontSize: '0.82rem' }}>⚠ No token</span>}
        </div>
      </header>

      {!hasToken && <TokenConfig onSaved={() => setHasToken(true)} />}

      <div className="card">
        <SearchForm onSearch={handleSearch} isSearching={isSearching} onStop={handleStop} />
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
