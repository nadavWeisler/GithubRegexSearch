const BASE = 'https://gitlab.com/api/v4';
const projectCache = new Map();

function headers() {
  const nextHeaders = { 'Content-Type': 'application/json' };
  if (process.env.GITLAB_TOKEN) {
    nextHeaders['PRIVATE-TOKEN'] = process.env.GITLAB_TOKEN;
  }
  return nextHeaders;
}

export async function searchGitLabCode(keyword, maxResults = 30) {
  const url = `${BASE}/search?scope=blobs&search=${encodeURIComponent(keyword)}&per_page=${Math.min(maxResults, 100)}`;
  const res = await fetch(url, { headers: headers() });
  if (!res.ok) {
    throw new Error(`GitLab search failed: ${res.status} ${await res.text()}`);
  }
  const items = await res.json();
  return items.map((item) => ({
    repo: item.project_id,
    projectId: item.project_id,
    path: item.filename,
    ref: item.ref,
    url: null
  }));
}

export async function getProject(projectId) {
  if (projectCache.has(projectId)) {
    return projectCache.get(projectId);
  }
  const res = await fetch(`${BASE}/projects/${projectId}`, { headers: headers() });
  if (!res.ok) return null;
  const data = await res.json();
  projectCache.set(projectId, data);
  return data;
}

export async function getProjectByPath(projectPath) {
  const encodedPath = encodeURIComponent(projectPath);
  const res = await fetch(`${BASE}/projects/${encodedPath}`, { headers: headers() });
  if (!res.ok) return null;
  const data = await res.json();
  projectCache.set(data.id, data);
  return data;
}

export async function getGitLabFileContent(projectId, filePath, ref = 'HEAD') {
  const encodedPath = encodeURIComponent(filePath);
  const url = `${BASE}/projects/${projectId}/repository/files/${encodedPath}/raw?ref=${encodeURIComponent(ref)}`;
  const res = await fetch(url, { headers: headers() });
  if (!res.ok) return null;
  return res.text();
}

export async function listGitLabFiles(projectId, ref = 'HEAD') {
  let files = [];
  let page = 1;
  while (files.length < 500) {
    const url = `${BASE}/projects/${projectId}/repository/tree?recursive=true&ref=${encodeURIComponent(ref)}&per_page=100&page=${page}`;
    const res = await fetch(url, { headers: headers() });
    if (!res.ok) break;
    const items = await res.json();
    if (!items.length) break;
    files = files.concat(items.filter((item) => item.type === 'blob').map((item) => item.path));
    if (items.length < 100) break;
    page += 1;
  }
  return files;
}

export async function getGitLabCommits(projectId, filePath = null, perPage = 50) {
  let url = `${BASE}/projects/${projectId}/repository/commits?per_page=${perPage}`;
  if (filePath) {
    url += `&path=${encodeURIComponent(filePath)}`;
  }
  const res = await fetch(url, { headers: headers() });
  if (!res.ok) return [];
  const items = await res.json();
  return items.map((commit) => ({
    sha: commit.id,
    message: commit.message,
    date: commit.created_at,
    author: commit.author_name
  }));
}
