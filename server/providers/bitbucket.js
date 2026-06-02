const BASE = 'https://api.bitbucket.org/2.0';

function headers() {
  const nextHeaders = { 'Content-Type': 'application/json' };
  const user = process.env.BITBUCKET_USERNAME;
  const pass = process.env.BITBUCKET_APP_PASSWORD;
  if (user && pass) {
    nextHeaders.Authorization = `Basic ${Buffer.from(`${user}:${pass}`).toString('base64')}`;
  }
  return nextHeaders;
}

export async function searchBitbucketRepos(keyword, maxResults = 20) {
  const query = `name~\"${keyword.replace(/"/g, '\\"')}\"`;
  const url = `${BASE}/repositories?q=${encodeURIComponent(query)}&pagelen=${Math.min(maxResults, 50)}`;
  const res = await fetch(url, { headers: headers() });
  if (!res.ok) {
    throw new Error(`Bitbucket repo search failed: ${res.status} ${await res.text()}`);
  }
  const data = await res.json();
  return (data.values || []).map((repo) => ({
    repo: repo.full_name,
    workspace: repo.full_name.split('/')[0],
    slug: repo.full_name.split('/')[1],
    url: repo.links?.html?.href || `https://bitbucket.org/${repo.full_name}`
  }));
}

export async function getBitbucketFileContent(workspace, repo, filePath, ref = 'HEAD') {
  const safePath = filePath.split('/').map(encodeURIComponent).join('/');
  const url = `${BASE}/repositories/${workspace}/${repo}/src/${encodeURIComponent(ref)}/${safePath}`;
  const res = await fetch(url, { headers: headers() });
  if (!res.ok) return null;
  const text = await res.text();
  if (text.startsWith('{') && text.includes('"pagelen"')) return null;
  return text;
}

export async function listBitbucketFiles(workspace, repo, ref = 'HEAD') {
  const files = [];
  const queue = [`${BASE}/repositories/${workspace}/${repo}/src/${encodeURIComponent(ref)}/?pagelen=100`];
  let visited = 0;

  while (queue.length && visited < 20) {
    const current = queue.shift();
    visited += 1;
    const res = await fetch(current, { headers: headers() });
    if (!res.ok) continue;
    const data = await res.json();
    for (const item of data.values || []) {
      if (item.type === 'commit_file') {
        files.push(item.path);
      } else if (item.type === 'commit_directory') {
        queue.push(`${BASE}/repositories/${workspace}/${repo}/src/${encodeURIComponent(ref)}/${item.path}/?pagelen=100`);
      }
    }
  }

  return files;
}

export async function getBitbucketCommits(workspace, repo, filePath = null, perPage = 50) {
  let url = `${BASE}/repositories/${workspace}/${repo}/commits?pagelen=${perPage}`;
  if (filePath) {
    url += `&path=${encodeURIComponent(filePath)}`;
  }
  const res = await fetch(url, { headers: headers() });
  if (!res.ok) return [];
  const data = await res.json();
  return (data.values || []).map((commit) => ({
    sha: commit.hash,
    message: commit.message,
    date: commit.date,
    author: commit.author?.raw || 'Unknown'
  }));
}
