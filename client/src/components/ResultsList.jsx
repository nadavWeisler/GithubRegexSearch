import { useMemo, useState } from 'react';
import ResultItem from './ResultItem';

export default function ResultsList({ results, progress, isSearching }) {
  const [filter, setFilter] = useState('');

  const filteredResults = useMemo(() => {
    const query = filter.trim().toLowerCase();
    if (!query) return results;
    return results.filter((result) => {
      return `${result.repo} ${result.path}`.toLowerCase().includes(query);
    });
  }, [filter, results]);

  const repoCount = useMemo(() => new Set(results.map((result) => result.repo)).size, [results]);

  return (
    <div className="card">
      <div className="results-header">
        <div>
          <h2 style={{ fontSize: '1rem', marginBottom: '6px' }}>Results</h2>
          <div className="stats-bar">
            <div>{results.length} <span>results</span></div>
            <div>{repoCount} <span>repos</span></div>
            {progress?.message ? <div><span>{progress.message}</span></div> : null}
          </div>
        </div>
        <div style={{ minWidth: '260px', flex: '0 1 320px' }}>
          <label htmlFor="filter">Filter by repo or path</label>
          <input
            id="filter"
            type="text"
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
            placeholder="react src/components"
          />
        </div>
      </div>

      {filteredResults.length > 0 ? (
        filteredResults.map((result, index) => (
          <ResultItem key={`${result.repo}-${result.path}-${result.commit || 'current'}-${index}`} result={result} />
        ))
      ) : (
        <p className="empty-state">
          {isSearching ? 'Searching... results will stream here.' : 'No results yet. Start a search to see matches.'}
        </p>
      )}
    </div>
  );
}
