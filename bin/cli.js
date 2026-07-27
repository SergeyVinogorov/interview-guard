#!/usr/bin/env node

// interview-guard: pre-flight safety check for take-home assessment repos.
// Phase 1: repo legitimacy signals via the public GitHub REST API.

const GITHUB_API = 'https://api.github.com';
const MS_PER_DAY = 24 * 60 * 60 * 1000;

const SEVERITY = {
  INFO: 'INFO',
  YELLOW: 'YELLOW',
  RED: 'RED',
};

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
    throw new Error(`GitHub returned 404 for ${path} (repo, branch, or user not found).`);
  }

  if (response.status === 403 && response.headers.get('x-ratelimit-remaining') === '0') {
    const resetHeader = response.headers.get('x-ratelimit-reset');
    const resetAt = resetHeader ? new Date(Number(resetHeader) * 1000).toLocaleTimeString() : 'unknown';
    throw new Error(`GitHub API rate limit exceeded. Try again after ${resetAt}, or set a GITHUB_TOKEN.`);
  }

  if (!response.ok) {
    throw new Error(`GitHub API error for ${path}: ${response.status} ${response.statusText}`);
  }

  return response.json();
}

async function fetchRepoData(owner, repo) {
  return githubGet(`/repos/${owner}/${repo}`);
}

async function fetchRecentCommits(owner, repo, defaultBranch) {
  // We only need to distinguish "few commits" from "plenty" - 100 is an
  // ample sample and avoids paginating for an exact total.
  const branchQuery = defaultBranch ? `&sha=${encodeURIComponent(defaultBranch)}` : '';
  return githubGet(`/repos/${owner}/${repo}/commits?per_page=100${branchQuery}`);
}

async function fetchOwnerData(owner) {
  return githubGet(`/users/${owner}`);
}

// --- Individual, named checks -----------------------------------------

function checkRepoAge(repoData) {
  const createdAt = new Date(repoData.created_at);
  const ageDays = Math.floor((Date.now() - createdAt.getTime()) / MS_PER_DAY);

  if (ageDays < 7) {
    return {
      id: 'repo-age',
      severity: SEVERITY.RED,
      message: `Repo is only ${ageDays} day(s) old (created ${createdAt.toDateString()}).`,
    };
  }
  if (ageDays < 30) {
    return {
      id: 'repo-age',
      severity: SEVERITY.YELLOW,
      message: `Repo is ${ageDays} days old (created ${createdAt.toDateString()}) - less than a month.`,
    };
  }
  return {
    id: 'repo-age',
    severity: SEVERITY.INFO,
    message: `Repo is ${ageDays} days old (created ${createdAt.toDateString()}).`,
  };
}

function checkPopularity(repoData) {
  const stars = repoData.stargazers_count;
  const forks = repoData.forks_count;

  if (stars === 0 && forks === 0) {
    return {
      id: 'popularity',
      severity: SEVERITY.YELLOW,
      message: `Repo has 0 stars and 0 forks.`,
    };
  }
  return {
    id: 'popularity',
    severity: SEVERITY.INFO,
    message: `Repo has ${stars} star(s) and ${forks} fork(s).`,
  };
}

function checkCommitActivity(commits) {
  const count = commits.length;
  const label = count >= 100 ? '100+' : String(count);

  if (count < 2) {
    return {
      id: 'commit-activity',
      severity: SEVERITY.RED,
      message: `Only ${count} commit(s) on the default branch.`,
    };
  }
  if (count < 5) {
    return {
      id: 'commit-activity',
      severity: SEVERITY.YELLOW,
      message: `Only ${count} commits on the default branch.`,
    };
  }
  return {
    id: 'commit-activity',
    severity: SEVERITY.INFO,
    message: `${label} commits found on the default branch.`,
  };
}

function checkOwnerType(ownerData) {
  const isOrg = ownerData.type === 'Organization';
  return {
    id: 'owner-type',
    severity: SEVERITY.INFO,
    message: `Owner "${ownerData.login}" is ${isOrg ? 'an Organization' : 'an individual User account'}.`,
  };
}

function checkOwnerAccountAge(ownerData) {
  const createdAt = new Date(ownerData.created_at);
  const ageDays = Math.floor((Date.now() - createdAt.getTime()) / MS_PER_DAY);

  if (ageDays < 30) {
    return {
      id: 'owner-account-age',
      severity: SEVERITY.YELLOW,
      message: `Owner account "${ownerData.login}" is only ${ageDays} day(s) old (created ${createdAt.toDateString()}).`,
    };
  }
  return {
    id: 'owner-account-age',
    severity: SEVERITY.INFO,
    message: `Owner account "${ownerData.login}" was created ${createdAt.toDateString()} (${ageDays} days ago).`,
  };
}

// --- Orchestration -------------------------------------------------------

function overallVerdict(findings) {
  if (findings.some((f) => f.severity === SEVERITY.RED)) return 'RED';
  if (findings.some((f) => f.severity === SEVERITY.YELLOW)) return 'YELLOW';
  return 'GREEN';
}

const VERDICT_SUMMARY = {
  GREEN: 'No major red flags found. Still use your own judgment before running any code.',
  YELLOW: 'Some suspicious signals found. Review the flags below before proceeding.',
  RED: 'Strong red flags found. Treat this repo as untrusted - do not clone/install/run without isolation.',
};

async function run(targetUrl) {
  const { owner, repo } = parseGithubUrl(targetUrl);

  console.log(`Checking repository: ${owner}/${repo}\n`);

  const repoData = await fetchRepoData(owner, repo);
  const [commits, ownerData] = await Promise.all([
    fetchRecentCommits(owner, repo, repoData.default_branch),
    fetchOwnerData(owner),
  ]);

  const findings = [
    checkRepoAge(repoData),
    checkPopularity(repoData),
    checkCommitActivity(commits),
    checkOwnerType(ownerData),
    checkOwnerAccountAge(ownerData),
  ];

  for (const f of findings) {
    console.log(`[${f.severity}] ${f.message}`);
  }

  const verdict = overallVerdict(findings);
  console.log(`\nVerdict: ${verdict} - ${VERDICT_SUMMARY[verdict]}`);
}

// Only auto-run when executed directly (not when imported for tests).
if (import.meta.url === `file://${process.argv[1]}`) {
  const targetUrl = process.argv[2];

  if (!targetUrl) {
    console.error('Usage: interview-guard <github-repo-url>');
    process.exit(1);
  }

  run(targetUrl).catch((err) => {
    console.error(`Error: ${err.message}`);
    process.exit(1);
  });
}
