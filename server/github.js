import { Octokit } from '@octokit/rest';
import dotenv from 'dotenv';

dotenv.config();

let octokit = null;
let cachedDefaultBranches = new Map();

function createOctokit(token = process.env.GITHUB_TOKEN) {
  return new Octokit(token ? { auth: token } : {});
}

export function getOctokit() {
  if (!octokit) {
    octokit = createOctokit();
  }
  return octokit;
}

export function resetOctokit(token) {
  octokit = createOctokit(token);
  cachedDefaultBranches = new Map();
}

async function getDefaultBranch(owner, repo) {
  const cacheKey = `${owner}/${repo}`;
  if (cachedDefaultBranches.has(cacheKey)) {
    return cachedDefaultBranches.get(cacheKey);
  }
  const gh = getOctokit();
  const res = await gh.rest.repos.get({ owner, repo });
  const branch = res.data.default_branch;
  cachedDefaultBranches.set(cacheKey, branch);
  return branch;
}

async function normalizeRef(owner, repo, ref) {
  if (!ref || ref === 'HEAD') {
    return getDefaultBranch(owner, repo);
  }
  return ref;
}

export async function searchCode(keyword, page = 1, perPage = 30) {
  const gh = getOctokit();
  const res = await gh.rest.search.code({
    q: `${keyword} in:file`,
    per_page: perPage,
    page
  });

  return res.data.items.map((item) => ({
    repo: item.repository.full_name,
    path: item.path,
    url: item.html_url,
    sha: item.sha
  }));
}

export async function getFileContent(owner, repo, path, ref = 'HEAD') {
  const gh = getOctokit();
  try {
    const resolvedRef = await normalizeRef(owner, repo, ref);
    const params = { owner, repo, path };
    if (resolvedRef) params.ref = resolvedRef;
    const res = await gh.rest.repos.getContent(params);
    if (Array.isArray(res.data)) return null;
    if (res.data.encoding === 'base64') {
      return Buffer.from(res.data.content, 'base64').toString('utf-8');
    }
    return res.data.content || null;
  } catch {
    return null;
  }
}

export async function listAllFiles(owner, repo, ref = 'HEAD') {
  const gh = getOctokit();
  try {
    const resolvedRef = await normalizeRef(owner, repo, ref);
    const branchRes = await gh.rest.repos.getBranch({ owner, repo, branch: resolvedRef });
    const treeSha = branchRes.data.commit.commit.tree.sha;
    const treeRes = await gh.rest.git.getTree({ owner, repo, tree_sha: treeSha, recursive: '1' });
    return treeRes.data.tree
      .filter((item) => item.type === 'blob')
      .map((item) => item.path);
  } catch {
    return [];
  }
}

export async function getCommits(owner, repo, path = null, perPage = 50) {
  const gh = getOctokit();
  try {
    const params = { owner, repo, per_page: perPage };
    if (path) params.path = path;
    const res = await gh.rest.repos.listCommits(params);
    return res.data.map((c) => ({
      sha: c.sha,
      message: c.commit.message,
      date: c.commit.author?.date || c.commit.committer?.date || null,
      author: c.commit.author?.name || c.commit.committer?.name || 'Unknown'
    }));
  } catch {
    return [];
  }
}

export async function getCommitFiles(owner, repo, sha) {
  const gh = getOctokit();
  try {
    const res = await gh.rest.repos.getCommit({ owner, repo, ref: sha });
    return (res.data.files || []).map((f) => f.filename);
  } catch {
    return [];
  }
}
