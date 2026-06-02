import { useState } from 'react';

export default function TokenConfig({ onSaved }) {
  const [token, setToken] = useState('');
  const [status, setStatus] = useState({ type: '', message: '' });
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!token.trim()) {
      setStatus({ type: 'error', message: 'Please enter a GitHub token.' });
      return;
    }

    setSaving(true);
    setStatus({ type: '', message: '' });

    try {
      const res = await fetch('/api/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: token.trim() })
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to save token');
      }
      localStorage.setItem('githubToken', 'configured');
      setToken('');
      setStatus({ type: 'success', message: 'GitHub token saved successfully.' });
      onSaved?.();
    } catch (error) {
      setStatus({ type: 'error', message: error.message || 'Could not save token.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="token-banner">
      <p>A GitHub personal access token is required to use the GitHub Search API reliably.</p>
      <form onSubmit={handleSubmit} style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', flex: 1 }}>
        <input
          type="password"
          value={token}
          placeholder="ghp_..."
          onChange={(event) => setToken(event.target.value)}
          style={{ flex: 1, minWidth: '260px' }}
        />
        <button type="submit" disabled={saving}>{saving ? 'Saving...' : 'Save token'}</button>
      </form>
      {status.message ? (
        <div className={status.type === 'error' ? 'error-text' : 'success-text'} style={{ width: '100%' }}>
          {status.message}
        </div>
      ) : null}
    </div>
  );
}
