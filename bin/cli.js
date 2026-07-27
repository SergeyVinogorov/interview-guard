#!/usr/bin/env node

// interview-guard: pre-flight safety check for take-home assessment repos.
//
// Phase 1: repo legitimacy signals via the public GitHub REST API.
// Phase 2: npm dependency safety scan (publish age, downloads, install
//          scripts, known OSV advisories) via package.json - no cloning,
//          no `npm install`.

import { parseGithubUrl, fetchRepoData, fetchRecentCommits, fetchOwnerData, fetchRepoFile } from '../lib/github.js';
import { fetchPackageMetadata, fetchMonthlyDownloads, resolveLikelyVersion } from '../lib/npm-registry.js';
import { queryOsv } from '../lib/osv.js';
import { SEVERITY, worstSeverity } from '../lib/severity.js';
import {
  checkRepoAge,
  checkPopularity,
  checkCommitActivity,
  checkOwnerType,
  checkOwnerAccountAge,
} from '../lib/checks/repo-checks.js';
import {
  checkOwnInstallScripts,
  checkDependencyExists,
  checkDependencyPublishAge,
  checkDependencyDownloads,
  checkDependencyInstallScript,
  checkDependencyOsv,
} from '../lib/checks/dependency-checks.js';

const VERDICT_SUMMARY = {
  GREEN: 'No major red flags found. Still use your own judgment before running any code.',
  YELLOW: 'Some suspicious signals found. Review the flags below before proceeding.',
  RED: 'Strong red flags found. Treat this repo as untrusted - do not clone/install/run without isolation.',
};

// Findings use INFO/YELLOW/RED; the overall verdict uses GREEN/YELLOW/RED.
// A cleanest-finding of INFO (or no findings at all) means an overall
// verdict of GREEN.
function toVerdict(worst) {
  return worst === SEVERITY.INFO ? 'GREEN' : worst;
}

function printFindings(findings) {
  for (const f of findings) {
    console.log(`[${f.severity}] ${f.message}`);
  }
}

async function runRepoChecks(owner, repo) {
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

  return { repoData, findings };
}

async function scanDependency(name) {
  const metadata = await fetchPackageMetadata(name);

  const existsFinding = checkDependencyExists(name, metadata);
  if (existsFinding) return [existsFinding];

  const version = resolveLikelyVersion(metadata);
  const versionMeta = version ? metadata.versions?.[version] : null;

  const [downloads, vulns] = await Promise.all([
    fetchMonthlyDownloads(name),
    // A single OSV outage shouldn't take down the whole scan.
    queryOsv(name, version).catch(() => []),
  ]);

  return [
    checkDependencyPublishAge(name, metadata),
    checkDependencyDownloads(name, downloads),
    checkDependencyInstallScript(name, versionMeta),
    checkDependencyOsv(name, version, vulns),
  ].filter(Boolean);
}

async function runDependencyScan(owner, repo, defaultBranch) {
  const raw = await fetchRepoFile(owner, repo, 'package.json', defaultBranch);
  if (raw === null) {
    return [
      {
        id: 'package-json-missing',
        severity: SEVERITY.INFO,
        message: 'No package.json found at repo root - skipping npm dependency scan.',
      },
    ];
  }

  let packageJson;
  try {
    packageJson = JSON.parse(raw);
  } catch {
    return [
      {
        id: 'package-json-parse',
        severity: SEVERITY.YELLOW,
        message: 'package.json exists but could not be parsed as JSON.',
      },
    ];
  }

  const findings = [checkOwnInstallScripts(packageJson)];

  const depNames = Object.keys({ ...packageJson.dependencies, ...packageJson.devDependencies });
  if (depNames.length === 0) {
    findings.push({ id: 'no-dependencies', severity: SEVERITY.INFO, message: 'No dependencies declared.' });
    return findings;
  }

  const results = await Promise.all(
    depNames.map((name) =>
      scanDependency(name).catch((err) => [
        {
          id: 'dependency-scan-error',
          severity: SEVERITY.YELLOW,
          message: `${name}: could not be scanned (${err.message}).`,
        },
      ]),
    ),
  );

  findings.push(...results.flat());
  return findings;
}

async function run(targetUrl) {
  const { owner, repo } = parseGithubUrl(targetUrl);

  console.log(`Checking repository: ${owner}/${repo}\n`);
  console.log('--- Repo legitimacy ---\n');

  const { repoData, findings: repoFindings } = await runRepoChecks(owner, repo);
  printFindings(repoFindings);

  console.log('\n--- Dependency scan (npm) ---\n');
  const dependencyFindings = await runDependencyScan(owner, repo, repoData.default_branch);
  printFindings(dependencyFindings);

  const verdict = toVerdict(worstSeverity([...repoFindings, ...dependencyFindings]));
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
