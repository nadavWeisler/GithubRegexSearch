const AI_SOURCES = [
  { name: 'ChatGPT', siteDomain: 'chatgpt.com/share' },
  { name: 'Claude', siteDomain: 'claude.ai/share' },
  { name: 'Perplexity', siteDomain: 'perplexity.ai' },
  { name: 'Phind', siteDomain: 'phind.com' }
];

async function searchDDG(query, maxResults = 10) {
  const ddgUrl = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`;
  const res = await fetch(ddgUrl, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (compatible; GithubRegexSearch/1.0)',
      Accept: 'text/html'
    }
  });
  if (!res.ok) return [];
  const html = await res.text();
  const results = [];
  const linkRegex = /class="result__a"[^>]+href="([^"]+)"[^>]*>(.*?)<\/a>/g;
  const snippetRegex = /class="result__snippet"[^>]*>(.*?)<\/a>?<\/div>|class="result__snippet"[^>]*>(.*?)<\/div>/g;
  let linkMatch;
  let snippetMatch;
  const snippets = [];

  while ((snippetMatch = snippetRegex.exec(html))) {
    snippets.push((snippetMatch[1] || snippetMatch[2] || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());
  }

  let count = 0;
  while ((linkMatch = linkRegex.exec(html)) && count < maxResults) {
    let url = linkMatch[1];
    const title = linkMatch[2].replace(/<[^>]+>/g, ' ').trim();
    try {
      url = new URL(url).searchParams.get('uddg') || url;
    } catch {
      // Ignore parse failures.
    }
    try {
      url = decodeURIComponent(url);
    } catch {
      // Ignore decode failures.
    }
    if (url.startsWith('http')) {
      results.push({ url, title, snippet: snippets[count] || '' });
      count += 1;
    }
  }

  return results;
}

async function fetchPageText(url) {
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; GithubRegexSearch/1.0)' },
      signal: AbortSignal.timeout(10000)
    });
    if (!res.ok) return null;
    const html = await res.text();
    return html
      .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/\s+/g, ' ')
      .trim();
  } catch {
    return null;
  }
}

function extractKeyword(regex) {
  const keyword = regex
    .replace(/[.*+?^${}()|[\]\\]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter((word) => word.length > 2)[0];
  return keyword || regex.slice(0, 20);
}

export async function searchAIConversations({ regex, flags = 'gi', maxResults = 20 }, onResult, onProgress) {
  const keyword = extractKeyword(regex);
  const regexFlags = flags.includes('g') ? flags : `${flags}g`;

  for (const source of AI_SOURCES) {
    onProgress({ message: `[AI] Searching ${source.name} for "${keyword}"...` });
    let links = [];
    try {
      links = await searchDDG(`site:${source.siteDomain} ${keyword}`, Math.max(1, Math.ceil(maxResults / AI_SOURCES.length)));
    } catch (error) {
      onProgress({ message: `[AI] ${source.name} search failed: ${error.message}`, error: true });
      continue;
    }

    for (const link of links) {
      onProgress({ message: `[AI] Fetching ${source.name}: ${link.url}` });
      const text = await fetchPageText(link.url);
      if (!text) continue;

      try {
        const re = new RegExp(regex, regexFlags);
        const segments = text.split(/[.\n!?]+/);
        const matchingLines = [];
        for (const segment of segments) {
          re.lastIndex = 0;
          if (re.test(segment)) {
            matchingLines.push({
              lineNumber: null,
              line: segment.trim().slice(0, 300),
              context: link.snippet || ''
            });
          }
          re.lastIndex = 0;
          if (matchingLines.length >= 10) break;
        }

        if (matchingLines.length > 0) {
          onResult({
            repo: source.name,
            path: link.title || link.url,
            url: link.url,
            provider: 'ai',
            aiSource: source.name,
            commit: null,
            commitMessage: null,
            commitDate: null,
            commitAuthor: null,
            isHistory: false,
            matches: matchingLines
          });
        }
      } catch {
        return;
      }
    }
  }
}
