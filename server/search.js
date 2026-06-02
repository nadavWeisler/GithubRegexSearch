import {
  searchCode as ghSearchCode,
  getFileContent as ghGetFileContent,
  listAllFiles as ghListAllFiles,
  getCommits as ghGetCommits
} from './providers/github.js';

import {
  searchGitLabCode,
  getProject as getGLProject,
  getProjectByPath as getGLProjectByPath,
  getGitLabFileContent,
  listGitLabFiles,
  getGitLabCommits
} from './providers/gitlab.js';

import {
  searchBitbucketRepos,
  getBitbucketFileContent,
  listBitbucketFiles,
  getBitbucketCommits
} from './providers/bitbucket.js';

import { searchAIConversations } from './providers/ai-conversations.js';

const TEXT_FILE_RE = /\.(js|ts|jsx|tsx|py|rb|go|java|c|cpp|h|cs|php|html|css|md|txt|json|yaml|yml|sh|env|toml|xml|rs|swift|kt|vue|svelte|sql|graphql|tf)$/i;

function extractKeyword(regexStr) {
  const literal = regexStr.replace(/[.*+?^${}()|[\]\\]/g, ' ').trim();
  const words = literal.split(/\s+/).filter((word) => word.length > 2);
  return words[0] || regexStr.slice(0, 10);
}

export function findMatches(content, regexStr, flags = 'gm') {
  try {
    const lines = content.split('\n');
    const results = [];
    for (let idx = 0; idx < lines.length; idx += 1) {
      const line = lines[idx];
      let re;
      try {
        re = new RegExp(regexStr, flags.replace(/g/g, ''));
      } catch {
        return [];
      }
      if (re.test(line)) {
        results.push({
          lineNumber: idx + 1,
          line: line.trim(),
          context: lines.slice(Math.max(0, idx - 2), idx + 3).join('\n')
        });
      }
    }
    return results;
  } catch {
    return [];
  }
}

function bitbucketFileUrl(repo, ref, filePath) {
  return `https://bitbucket.org/${repo}/src/${ref}/${filePath}`;
}

async function runGitHubPublicSearch({ regex, flags, maxResults, historyDepth }, onResult, onProgress, isCancelled) {
  const keyword = extractKeyword(regex);
  onProgress({ message: `[GitHub] Searching for "${keyword}"...` });
  let items = [];
  try {
    items = await ghSearchCode(keyword, 1, Math.min(maxResults, 100));
  } catch (error) {
    onProgress({ message: `[GitHub] Search error: ${error.message}`, error: true });
    return;
  }
  onProgress({ message: `[GitHub] Found ${items.length} file(s). Scanning...`, total: items.length });

  let done = 0;
  for (const item of items) {
    if (isCancelled()) return;
    const [owner, repo] = item.repo.split('/');
    const content = await ghGetFileContent(owner, repo, item.path);
    if (content) {
      const matches = findMatches(content, regex, flags);
      if (matches.length) {
        onResult({ provider: 'github', repo: item.repo, path: item.path, url: item.url, commit: null, commitMessage: null, commitDate: null, commitAuthor: null, isHistory: false, matches });
      }
      if (historyDepth > 0) {
        const commits = await ghGetCommits(owner, repo, item.path, historyDepth);
        for (const commit of commits) {
          if (isCancelled()) return;
          const historicContent = await ghGetFileContent(owner, repo, item.path, commit.sha);
          if (historicContent) {
            const historicMatches = findMatches(historicContent, regex, flags);
            if (historicMatches.length) {
              onResult({
                provider: 'github',
                repo: item.repo,
                path: item.path,
                url: `https://github.com/${item.repo}/blob/${commit.sha}/${item.path}`,
                commit: commit.sha.slice(0, 7),
                commitMessage: commit.message.split('\n')[0],
                commitDate: commit.date,
                commitAuthor: commit.author,
                isHistory: true,
                matches: historicMatches
              });
            }
          }
        }
      }
    }
    done += 1;
    onProgress({ message: `[GitHub] Scanned ${done}/${items.length}`, current: done, total: items.length });
  }
}

async function runGitLabPublicSearch({ regex, flags, maxResults, historyDepth }, onResult, onProgress, isCancelled) {
  const keyword = extractKeyword(regex);
  onProgress({ message: `[GitLab] Searching for "${keyword}"...` });
  let items = [];
  try {
    items = await searchGitLabCode(keyword, Math.min(maxResults, 100));
  } catch (error) {
    onProgress({ message: `[GitLab] Search error: ${error.message}`, error: true });
    return;
  }
  onProgress({ message: `[GitLab] Found ${items.length} file(s). Scanning...`, total: items.length });

  let done = 0;
  for (const item of items) {
    if (isCancelled()) return;
    const project = await getGLProject(item.projectId);
    const repoName = project ? project.path_with_namespace : String(item.projectId);
    const fileUrl = project ? `${project.web_url}/-/blob/${item.ref || 'HEAD'}/${item.path}` : '#';
    const content = await getGitLabFileContent(item.projectId, item.path, item.ref || 'HEAD');
    if (content) {
      const matches = findMatches(content, regex, flags);
      if (matches.length) {
        onResult({ provider: 'gitlab', repo: repoName, path: item.path, url: fileUrl, commit: null, commitMessage: null, commitDate: null, commitAuthor: null, isHistory: false, matches });
      }
      if (historyDepth > 0) {
        const commits = await getGitLabCommits(item.projectId, item.path, historyDepth);
        for (const commit of commits) {
          if (isCancelled()) return;
          const historicContent = await getGitLabFileContent(item.projectId, item.path, commit.sha);
          if (historicContent) {
            const historicMatches = findMatches(historicContent, regex, flags);
            if (historicMatches.length) {
              onResult({
                provider: 'gitlab',
                repo: repoName,
                path: item.path,
                url: project ? `${project.web_url}/-/blob/${commit.sha}/${item.path}` : '#',
                commit: commit.sha.slice(0, 7),
                commitMessage: commit.message.split('\n')[0],
                commitDate: commit.date,
                commitAuthor: commit.author,
                isHistory: true,
                matches: historicMatches
              });
            }
          }
        }
      }
    }
    done += 1;
    onProgress({ message: `[GitLab] Scanned ${done}/${items.length}`, current: done, total: items.length });
  }
}

async function runBitbucketPublicSearch({ regex, flags, maxResults, historyDepth }, onResult, onProgress, isCancelled) {
  const keyword = extractKeyword(regex);
  onProgress({ message: `[Bitbucket] Searching repos for "${keyword}"...` });
  let repos = [];
  try {
    repos = await searchBitbucketRepos(keyword, Math.min(maxResults, 50));
  } catch (error) {
    onProgress({ message: `[Bitbucket] Search error: ${error.message}`, error: true });
    return;
  }
  onProgress({ message: `[Bitbucket] Found ${repos.length} repo(s). Scanning...`, total: repos.length });

  let done = 0;
  for (const repoInfo of repos) {
    if (isCancelled()) return;
    const files = await listBitbucketFiles(repoInfo.workspace, repoInfo.slug);
    const textFiles = files.filter((file) => TEXT_FILE_RE.test(file));
    for (const filePath of textFiles) {
      if (isCancelled()) return;
      const content = await getBitbucketFileContent(repoInfo.workspace, repoInfo.slug, filePath);
      if (content) {
        const matches = findMatches(content, regex, flags);
        if (matches.length) {
          onResult({ provider: 'bitbucket', repo: repoInfo.repo, path: filePath, url: bitbucketFileUrl(repoInfo.repo, 'HEAD', filePath), commit: null, commitMessage: null, commitDate: null, commitAuthor: null, isHistory: false, matches });
        }
        if (historyDepth > 0) {
          const commits = await getBitbucketCommits(repoInfo.workspace, repoInfo.slug, filePath, historyDepth);
          for (const commit of commits) {
            if (isCancelled()) return;
            const historicContent = await getBitbucketFileContent(repoInfo.workspace, repoInfo.slug, filePath, commit.sha);
            if (historicContent) {
              const historicMatches = findMatches(historicContent, regex, flags);
              if (historicMatches.length) {
                onResult({
                  provider: 'bitbucket',
                  repo: repoInfo.repo,
                  path: filePath,
                  url: bitbucketFileUrl(repoInfo.repo, commit.sha, filePath),
                  commit: commit.sha.slice(0, 7),
                  commitMessage: commit.message.split('\n')[0],
                  commitDate: commit.date,
                  commitAuthor: commit.author,
                  isHistory: true,
                  matches: historicMatches
                });
              }
            }
          }
        }
      }
    }
    done += 1;
    onProgress({ message: `[Bitbucket] Scanned ${done}/${repos.length} repos`, current: done, total: repos.length });
  }
}

async function scanGitLabProject(project, { regex, flags, historyDepth }, onResult, onProgress, isCancelled) {
  const files = await listGitLabFiles(project.id);
  const textFiles = files.filter((file) => TEXT_FILE_RE.test(file));
  for (const filePath of textFiles) {
    if (isCancelled()) return;
    const content = await getGitLabFileContent(project.id, filePath);
    if (content) {
      const matches = findMatches(content, regex, flags);
      if (matches.length) {
        onResult({ provider: 'gitlab', repo: project.path_with_namespace, path: filePath, url: `${project.web_url}/-/blob/HEAD/${filePath}`, commit: null, commitMessage: null, commitDate: null, commitAuthor: null, isHistory: false, matches });
      }
      if (historyDepth > 0) {
        const commits = await getGitLabCommits(project.id, filePath, historyDepth);
        for (const commit of commits) {
          if (isCancelled()) return;
          const historicContent = await getGitLabFileContent(project.id, filePath, commit.sha);
          if (historicContent) {
            const historicMatches = findMatches(historicContent, regex, flags);
            if (historicMatches.length) {
              onResult({
                provider: 'gitlab',
                repo: project.path_with_namespace,
                path: filePath,
                url: `${project.web_url}/-/blob/${commit.sha}/${filePath}`,
                commit: commit.sha.slice(0, 7),
                commitMessage: commit.message.split('\n')[0],
                commitDate: commit.date,
                commitAuthor: commit.author,
                isHistory: true,
                matches: historicMatches
              });
            }
          }
        }
      }
    }
  }
}

async function scanBitbucketRepo(repoName, workspace, slug, { regex, flags, historyDepth }, onResult, onProgress, isCancelled) {
  const files = await listBitbucketFiles(workspace, slug);
  const textFiles = files.filter((file) => TEXT_FILE_RE.test(file));
  for (const filePath of textFiles) {
    if (isCancelled()) return;
    const content = await getBitbucketFileContent(workspace, slug, filePath);
    if (content) {
      const matches = findMatches(content, regex, flags);
      if (matches.length) {
        onResult({ provider: 'bitbucket', repo: repoName, path: filePath, url: bitbucketFileUrl(repoName, 'HEAD', filePath), commit: null, commitMessage: null, commitDate: null, commitAuthor: null, isHistory: false, matches });
      }
      if (historyDepth > 0) {
        const commits = await getBitbucketCommits(workspace, slug, filePath, historyDepth);
        for (const commit of commits) {
          if (isCancelled()) return;
          const historicContent = await getBitbucketFileContent(workspace, slug, filePath, commit.sha);
          if (historicContent) {
            const historicMatches = findMatches(historicContent, regex, flags);
            if (historicMatches.length) {
              onResult({
                provider: 'bitbucket',
                repo: repoName,
                path: filePath,
                url: bitbucketFileUrl(repoName, commit.sha, filePath),
                commit: commit.sha.slice(0, 7),
                commitMessage: commit.message.split('\n')[0],
                commitDate: commit.date,
                commitAuthor: commit.author,
                isHistory: true,
                matches: historicMatches
              });
            }
          }
        }
      }
    }
  }
}

export async function searchPublicRepos({ regex, flags, maxResults = 30, historyDepth = 0, providers = ['github'] }, onResult, onProgress, isCancelled = () => false) {
  const tasks = [];
  if (providers.includes('github')) tasks.push(runGitHubPublicSearch({ regex, flags, maxResults, historyDepth }, onResult, onProgress, isCancelled));
  if (providers.includes('gitlab')) tasks.push(runGitLabPublicSearch({ regex, flags, maxResults, historyDepth }, onResult, onProgress, isCancelled));
  if (providers.includes('bitbucket')) tasks.push(runBitbucketPublicSearch({ regex, flags, maxResults, historyDepth }, onResult, onProgress, isCancelled));
  if (providers.includes('ai')) tasks.push(searchAIConversations({ regex, flags: flags || 'gi', maxResults }, onResult, onProgress));
  await Promise.allSettled(tasks);
  onProgress({ message: 'Search complete across all providers', done: true });
}

export async function searchSpecificRepos({ repos, regex, flags, historyDepth = 0 }, onResult, onProgress, isCancelled = () => false) {
  for (const fullName of repos) {
    const name = fullName.trim();
    if (!name) continue;

    if (name.startsWith('gitlab:')) {
      const projectPath = name.replace('gitlab:', '');
      onProgress({ message: `[GitLab] Scanning ${projectPath}...` });
      try {
        const project = await getGLProjectByPath(projectPath);
        if (!project) {
          onProgress({ message: `[GitLab] Could not load ${projectPath}`, error: true });
          continue;
        }
        await scanGitLabProject(project, { regex, flags, historyDepth }, onResult, onProgress, isCancelled);
      } catch (error) {
        onProgress({ message: `[GitLab] Error on ${projectPath}: ${error.message}`, error: true });
      }
      continue;
    }

    if (name.startsWith('bitbucket:')) {
      const bbName = name.replace('bitbucket:', '');
      const [workspace, slug] = bbName.split('/');
      if (!workspace || !slug) {
        onProgress({ message: `[Bitbucket] Invalid repo format: ${name}`, error: true });
        continue;
      }
      onProgress({ message: `[Bitbucket] Scanning ${bbName}...` });
      await scanBitbucketRepo(bbName, workspace, slug, { regex, flags, historyDepth }, onResult, onProgress, isCancelled);
      continue;
    }

    const [owner, repo] = name.split('/');
    if (!owner || !repo) continue;
    onProgress({ message: `[GitHub] Listing files in ${name}...` });
    const files = await ghListAllFiles(owner, repo);
    const textFiles = files.filter((file) => TEXT_FILE_RE.test(file));
    onProgress({ message: `[GitHub] Scanning ${textFiles.length} text files in ${name}...`, total: textFiles.length });

    let done = 0;
    for (const filePath of textFiles) {
      if (isCancelled()) return;
      const content = await ghGetFileContent(owner, repo, filePath);
      if (content) {
        const matches = findMatches(content, regex, flags);
        if (matches.length) {
          onResult({ provider: 'github', repo: name, path: filePath, url: `https://github.com/${name}/blob/HEAD/${filePath}`, commit: null, commitMessage: null, commitDate: null, commitAuthor: null, isHistory: false, matches });
        }
        if (historyDepth > 0) {
          const commits = await ghGetCommits(owner, repo, filePath, historyDepth);
          for (const commit of commits) {
            if (isCancelled()) return;
            const historicContent = await ghGetFileContent(owner, repo, filePath, commit.sha);
            if (historicContent) {
              const historicMatches = findMatches(historicContent, regex, flags);
              if (historicMatches.length) {
                onResult({
                  provider: 'github',
                  repo: name,
                  path: filePath,
                  url: `https://github.com/${name}/blob/${commit.sha}/${filePath}`,
                  commit: commit.sha.slice(0, 7),
                  commitMessage: commit.message.split('\n')[0],
                  commitDate: commit.date,
                  commitAuthor: commit.author,
                  isHistory: true,
                  matches: historicMatches
                });
              }
            }
          }
        }
      }
      done += 1;
      if (done % 20 === 0) {
        onProgress({ message: `[GitHub] ${done}/${textFiles.length} files in ${name}`, current: done, total: textFiles.length });
      }
    }
  }
  onProgress({ message: 'Specific repo search complete', done: true });
}
