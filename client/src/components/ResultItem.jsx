import { useState } from 'react';

export default function ResultItem({ result }) {
  const [openIndexes, setOpenIndexes] = useState({});

  const toggleContext = (index) => {
    setOpenIndexes((prev) => ({ ...prev, [index]: !prev[index] }));
  };

  return (
    <div className="result-item">
      <div className="result-header">
        <a
          className="result-repo"
          href={`https://github.com/${result.repo}`}
          target="_blank"
          rel="noreferrer"
        >
          {result.repo}
        </a>
        <span className="result-path">{result.path}</span>
        {result.isHistory ? <span className="badge history">history</span> : <span className="badge">current</span>}
        {result.commit ? <span className="result-commit">{result.commit}</span> : null}
        {result.commitDate ? <span className="result-commit-msg">{new Date(result.commitDate).toLocaleString()}</span> : null}
        {result.commitMessage ? <span className="result-commit-msg">{result.commitMessage}</span> : null}
        <a className="result-link" href={result.url} target="_blank" rel="noreferrer">Open ↗</a>
      </div>

      {result.matches.map((match, index) => (
        <div className="match-block" key={`${result.repo}-${result.path}-${match.lineNumber}-${index}`}>
          <div>
            <span className="match-line-num">L{match.lineNumber}</span>
            <span className="match-line">{match.line || '(blank line matched)'}</span>
          </div>
          <div className="match-actions">
            <span className="helper-text">{result.matches.length > 1 ? `Match ${index + 1} of ${result.matches.length}` : 'Match'}</span>
            <button type="button" className="secondary small" onClick={() => toggleContext(index)}>
              {openIndexes[index] ? 'Hide context' : 'Show context'}
            </button>
          </div>
          {openIndexes[index] ? <pre className="match-context">{match.context}</pre> : null}
        </div>
      ))}
    </div>
  );
}
