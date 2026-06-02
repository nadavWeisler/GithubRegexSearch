import {
  searchCode,
  getFileContent,
  listAllFiles,
  getCommits
} from './github.js';

const TEXT_FILE_RE = /\.(js|ts|jsx|tsx|py|rb|go|java|c|cpp|h|cs|php|html|css|md|txt|json|yaml|yml|sh|env|toml|xml|rs|swift|kt)$/i;

function extractKeyword(regexStr) {
  const literal = regexStr.replace(/[.*+?^${}()|[\]\\]/g, ' ').trim();
  const words = literal.split(/\s+/).filter((w) => w.length > 2);
  return words[0] || regexStr.slice(0, 10);
}

function buildRegex(regexStr, flags = 'gm') {
  return new RegExp(regexStr, flags);
}

function findMatches(content, regexStr, flags = 'gm') {
  try {
    const regex = buildRegex(regexStr, flags);
    const lines = content.split('\n');
    const results = [];

    lines.forEach((line, idx) => {
      if (regex.test(line)) {
        results.push({
          lineNumber: idx + 1,
          line: line.trim(),
          context: lines.slice(Math.max(0, idx - 2), idx + 3).join('\n')
        });
      }
      regex.lastIndex = 0;
    });

    return results;
  } catch {
    return [];
  }
}

function createHistoryKey(item, commit) {
  return `${item.repo}:${item.path}:${commit.sha}`;
}

export async function searchPublicRepos(
  { regex, flags, maxResults = 30, historyDepth = 0 },
  onResult,
  onProgress,
  shouldStop = () => false
) {
  const keyword = extractKeyword(regex);
  onProgress({ message: `Searching public repos for keyword: "${keyword}"...` });

  let items = [];
  try {
    items = await searchCode(keyword, 1, Math.min(maxResults, 100));
  } catch (e) {
    onProgress({ message: `GitHub search error: ${e.message}`, error: true, done: true });
    return;
  }

  onProgress({ message: `Found ${items.length} file(s) in public repos. Scanning...`, current: 0, total: items.length });

  const seenHistory = new Set();
  let done = 0;
  for (const item of items) {
    if (shouldStop()) {
      onProgress({ message: 'Search cancelled', current: done, total: items.length, done: true });
      return;
    }

    const [owner, repo] = item.repo.split('/');
    onProgress({ message: `Scanning ${item.repo}/${item.path}...`, current: done, total: items.length });

    const content = await getFileContent(owner, repo, item.path);
    if (content) {
      const matches = findMatches(content, regex, flags);
      if (matches.length > 0) {
        onResult({
          repo: item.repo,
          path: item.path,
          url: item.url,
          commit: null,
          commitMessage: null,
          commitDate: null,
          commitAuthor: null,
          isHistory: false,
          matches
        });
      }

      if (historyDepth > 0) {
        const commits = await getCommits(owner, repo, item.path, historyDepth);
        for (const commit of commits) {
          if (shouldStop()) {
            onProgress({ message: 'Search cancelled', current: done, total: items.length, done: true });
            return;
          }

          const historyKey = createHistoryKey(item, commit);
          if (seenHistory.has(historyKey)) continue;
          seenHistory.add(historyKey);

          const historicContent = await getFileContent(owner, repo, item.path, commit.sha);
          if (!historicContent) continue;

          const histMatches = findMatches(historicContent, regex, flags);
          if (histMatches.length > 0) {
            onResult({
              repo: item.repo,
              path: item.path,
              url: `https://github.com/${item.repo}/blob/${commit.sha}/${item.path}`,
              commit: commit.sha.slice(0, 7),
              commitMessage: commit.message.split('\n')[0],
              commitDate: commit.date,
              commitAuthor: commit.author,
              isHistory: true,
              matches: histMatches
            });
          }
        }
      }
    }

    done += 1;
    onProgress({ message: `Scanned ${done}/${items.length} public matches`, current: done, total: items.length });
  }

  onProgress({ message: 'Search complete', current: done, total: items.length, done: true });
}

export async function searchSpecificRepos(
  { repos, regex, flags, historyDepth = 10 },
  onResult,
  onProgress,
  shouldStop = () => false
) {
  const seenHistory = new Set();

  for (const fullName of repos) {
    if (shouldStop()) {
      onProgress({ message: 'Search cancelled', done: true });
      return;
    }

    const [owner, repo] = fullName.trim().split('/');
    if (!owner || !repo) continue;

    onProgress({ message: `Listing files in ${fullName}...` });
    const files = await listAllFiles(owner, repo);
    onProgress({ message: `Found ${files.length} files in ${fullName}. Scanning...`, current: 0, total: files.length });

    let done = 0;
    for (const filePath of files) {
      if (shouldStop()) {
        onProgress({ message: 'Search cancelled', current: done, total: files.length, done: true });
        return;
      }

      if (!TEXT_FILE_RE.test(filePath)) {
        done += 1;
        continue;
      }

      const content = await getFileContent(owner, repo, filePath);
      if (content) {
        const matches = findMatches(content, regex, flags);
        if (matches.length > 0) {
          onResult({
            repo: fullName,
            path: filePath,
            url: `https://github.com/${fullName}/blob/HEAD/${filePath}`,
            commit: null,
            commitMessage: null,
            commitDate: null,
            commitAuthor: null,
            isHistory: false,
            matches
          });
        }

        if (historyDepth > 0) {
          const commits = await getCommits(owner, repo, filePath, historyDepth);
          for (const commit of commits) {
            if (shouldStop()) {
              onProgress({ message: 'Search cancelled', current: done, total: files.length, done: true });
              return;
            }

            const historyKey = `${fullName}:${filePath}:${commit.sha}`;
            if (seenHistory.has(historyKey)) continue;
            seenHistory.add(historyKey);

            const historicContent = await getFileContent(owner, repo, filePath, commit.sha);
            if (!historicContent) continue;

            const histMatches = findMatches(historicContent, regex, flags);
            if (histMatches.length > 0) {
              onResult({
                repo: fullName,
                path: filePath,
                url: `https://github.com/${fullName}/blob/${commit.sha}/${filePath}`,
                commit: commit.sha.slice(0, 7),
                commitMessage: commit.message.split('\n')[0],
                commitDate: commit.date,
                commitAuthor: commit.author,
                isHistory: true,
                matches: histMatches
              });
            }
          }
        }
      }

      done += 1;
      if (done % 10 === 0 || done === files.length) {
        onProgress({ message: `Scanned ${done}/${files.length} files in ${fullName}`, current: done, total: files.length });
      }
    }
  }

  onProgress({ message: 'Search complete', done: true });
}
