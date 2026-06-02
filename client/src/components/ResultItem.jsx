import { useMemo, useState } from 'react';

const PROVIDER_META = {
  github: { label: '🐙 GitHub', className: 'badge-github' },
  gitlab: { label: '🦊 GitLab', className: 'badge-gitlab' },
  bitbucket: { label: '🪣 Bitbucket', className: 'badge-bitbucket' },
  ai: { label: '🤖 AI Conversation', className: 'badge-ai' }
};

export default function ResultItem({ result }) {
  const [openIndexes, setOpenIndexes] = useState({});
  const providerMeta = useMemo(() => PROVIDER_META[result.provider] || PROVIDER_META.github, [result.provider]);

  const toggleContext = (index) => {
    setOpenIndexes((prev) => ({ ...prev, [index]: !prev[index] }));
  };

  return (
    <div className="result-item">
      <div className="result-header">
        <span className={`provider-badge ${providerMeta.className}`}>{providerMeta.label}</span>
        <a className="result-repo" href={result.url || '#'} target="_blank" rel="noreferrer">
          {result.repo}
        </a>
        <span className="result-path">{result.path}</span>
        {result.aiSource ? <span className="provider-badge badge-ai">{result.aiSource}</span> : null}
        {result.isHistory ? <span className="badge history">history</span> : <span className="badge">current</span>}
        {result.commit ? <span className="result-commit">{result.commit}</span> : null}
        {result.commitDate ? <span className="result-commit-msg">{new Date(result.commitDate).toLocaleString()}</span> : null}
        {result.commitMessage ? <span className="result-commit-msg">{result.commitMessage}</span> : null}
        <a className="result-link" href={result.url} target="_blank" rel="noreferrer">Open ↗</a>
      </div>

      {result.matches.map((match, index) => (
        <div className="match-block" key={`${result.provider}-${result.repo}-${result.path}-${match.lineNumber}-${index}`}>
          <div>
            {match.lineNumber ? <span className="match-line-num">L{match.lineNumber}</span> : <span className="match-line-num">Match</span>}
            <span className="match-line">{match.line || '(blank line matched)'}</span>
          </div>
          <div className="match-actions">
            <span className="helper-text">{result.matches.length > 1 ? `Match ${index + 1} of ${result.matches.length}` : 'Match'}</span>
            <button type="button" className="secondary small" onClick={() => toggleContext(index)}>
              {openIndexes[index] ? 'Hide context' : 'Show context'}
            </button>
          </div>
          {openIndexes[index] ? <pre className="match-context">{match.context || 'No extra context available.'}</pre> : null}
        </div>
      ))}
    </div>
  );
}
