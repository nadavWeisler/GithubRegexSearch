export default function ProgressBar({ current, total, message, isError }) {
  const hasKnownProgress = typeof total === 'number' && total > 0;
  const percent = hasKnownProgress
    ? Math.max(0, Math.min(100, Math.round(((current || 0) / total) * 100)))
    : 0;

  return (
    <>
      <div className="progress-bar-wrap">
        {hasKnownProgress
          ? <div className="progress-bar-fill" style={{ width: `${percent}%` }} />
          : <div className="progress-bar-fill indeterminate" />}
      </div>
      <p className={`progress-msg${isError ? ' error' : ''}`}>{message}</p>
    </>
  );
}
