const GITHUB_API = 'https://api.github.com';

export class GithubApiError extends Error {
  constructor(message, status) {
    super(message);
    this.name = 'GithubApiError';
    this.status = status;
  }
}

/**
 * Extract { owner, repo } from a GitHub URL, tolerating trailing slashes,
 * a `.git` suffix, and extra path segments like /tree/<branch>.
 */
export function parseGithubUrl(input) {
  let url;
  try {
    url = new URL(input);
  } catch {
    throw new Error(`"${input}" is not a valid URL.`);
  }

  if (!/(^|\.)github\.com$/.test(url.hostname)) {
    throw new Error(`"${input}" is not a github.com URL.`);
  }

  const segments = url.pathname.split('/').filter(Boolean);
  if (segments.length < 2) {
    throw new Error(`Could not find an owner/repo in "${input}".`);
  }

  const [owner, rawRepo] = segments;
  const repo = rawRepo.replace(/\.git$/, '');
  return { owner, repo };
}

async function githubGet(path) {
  const response = await fetch(`${GITHUB_API}${path}`, {
    headers: {
      Accept: 'application/vnd.github+json',
      'User-Agent': 'interview-guard-cli',
    },
  });

  if (response.status === 404) {
    throw new GithubApiError(`GitHub returned 404 for ${path} (repo, branch, or user not found).`, 404);
  }

  if (response.status === 403 && response.headers.get('x-ratelimit-remaining') === '0') {
    const resetHeader = response.headers.get('x-ratelimit-reset');
    const resetAt = resetHeader ? new Date(Number(resetHeader) * 1000).toLocaleTimeString() : 'unknown';
    throw new GithubApiError(
      `GitHub API rate limit exceeded. Try again after ${resetAt}, or set a GITHUB_TOKEN.`,
      403,
    );
  }

  if (!response.ok) {
    throw new GithubApiError(
      `GitHub API error for ${path}: ${response.status} ${response.statusText}`,
      response.status,
    );
  }

  return response.json();
}

export async function fetchRepoData(owner, repo) {
  return githubGet(`/repos/${owner}/${repo}`);
}

export async function fetchRecentCommits(owner, repo, defaultBranch) {
  // We only need to distinguish "few commits" from "plenty" - 100 is an
  // ample sample and avoids paginating for an exact total.
  const branchQuery = defaultBranch ? `&sha=${encodeURIComponent(defaultBranch)}` : '';
  return githubGet(`/repos/${owner}/${repo}/commits?per_page=100${branchQuery}`);
}

export async function fetchOwnerData(owner) {
  return githubGet(`/users/${owner}`);
}

/**
 * Fetch a single file's text content from a repo without cloning it.
 * Returns null if the file doesn't exist (not an error - most repos won't
 * have every ecosystem's manifest).
 */
export async function fetchRepoFile(owner, repo, path, ref) {
  const refQuery = ref ? `?ref=${encodeURIComponent(ref)}` : '';
  try {
    const data = await githubGet(`/repos/${owner}/${repo}/contents/${path}${refQuery}`);
    if (Array.isArray(data) || !data.content) return null; // path is a directory, or empty
    return Buffer.from(data.content, 'base64').toString('utf8');
  } catch (err) {
    if (err instanceof GithubApiError && err.status === 404) return null;
    throw err;
  }
}
