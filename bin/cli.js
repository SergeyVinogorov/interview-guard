#!/usr/bin/env node

// interview-guard: pre-flight safety check for take-home assessment repos.
//
// Phase 1: repo legitimacy signals via the public GitHub REST API.
// Phase 2: npm dependency safety scan (publish age, downloads, install
//          scripts, known OSV advisories) via package.json - no cloning,
//          no `npm install`.
// Phase 3: generates an isolated Docker sandbox definition (`sandbox`
//          subcommand) - the repo is cloned INSIDE the container, so
//          host SSH keys/credentials/browser profiles are never exposed.
// Phase 4: a plain-language summary (verdict + top specific reasons) is
//          printed before the technical detail sections.

import { mkdirSync, writeFileSync, chmodSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseGithubUrl, fetchRepoData, fetchRecentCommits, fetchOwnerData, fetchRepoFile } from '../lib/github.js';
import { fetchPackageMetadata, fetchMonthlyDownloads, resolveLikelyVersion } from '../lib/npm-registry.js';
import { queryOsv } from '../lib/osv.js';
import { SEVERITY, worstSeverity } from '../lib/severity.js';
import { generateSandbox } from '../lib/sandbox.js';
import { buildSummary } from '../lib/report.js';
import { red, yellow, dim } from '../lib/colors.js';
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

// Findings use INFO/YELLOW/RED; the overall verdict uses GREEN/YELLOW/RED.
// A cleanest-finding of INFO (or no findings at all) means an overall
// verdict of GREEN.
function toVerdict(worst) {
  return worst === SEVERITY.INFO ? 'GREEN' : worst;
}

const SEVERITY_COLOR = { RED: red, YELLOW: yellow, INFO: dim };

function printFindings(findings) {
  for (const f of findings) {
    const colorTag = SEVERITY_COLOR[f.severity] ?? ((text) => text);
    console.log(`  ${colorTag(`[${f.severity}]`)} ${f.message}`);
  }
}

export async function runRepoChecks(owner, repo) {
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

export async function runDependencyScan(owner, repo, defaultBranch) {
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

export async function run(targetUrl) {
  const { owner, repo } = parseGithubUrl(targetUrl);

  const { repoData, findings: repoFindings } = await runRepoChecks(owner, repo);
  const dependencyFindings = await runDependencyScan(owner, repo, repoData.default_branch);
  const allFindings = [...repoFindings, ...dependencyFindings];
  const verdict = toVerdict(worstSeverity(allFindings));

  console.log(`interview-guard report: ${owner}/${repo}\n`);
  console.log(buildSummary({ targetUrl, verdict, findings: allFindings }));

  console.log(`\n${'-'.repeat(60)}\nDetails\n${'-'.repeat(60)}\n`);

  console.log('Repo legitimacy:');
  printFindings(repoFindings);

  console.log('\nDependency scan (npm):');
  printFindings(dependencyFindings);
}

export async function runSandbox(targetUrl) {
  const { owner, repo } = parseGithubUrl(targetUrl);

  console.log(`Generating an isolated sandbox for: ${owner}/${repo}\n`);

  const { dockerfile, runScript, scripts, hasPackageJson, packageManagerName, nodeMajor, devPort, imageName } =
    await generateSandbox({ owner, repo });

  const outDir = join(process.cwd(), `sandbox-${owner}-${repo}`.toLowerCase());
  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, 'Dockerfile'), dockerfile);
  writeFileSync(join(outDir, 'run.sh'), runScript);
  chmodSync(join(outDir, 'run.sh'), 0o755);

  if (hasPackageJson) {
    console.log(`Detected: Node ${nodeMajor}, package manager: ${packageManagerName}`);
    console.log(`npm scripts found in package.json: ${scripts.length > 0 ? scripts.join(', ') : 'none'}`);
    console.log(`Guessed dev server port: ${devPort} (confirm against the app's own startup output)\n`);
  } else {
    console.log('No package.json found at repo root - this may not be a Node.js project.');
    console.log("The sandbox will still clone the repo, but won't run an install step;");
    console.log("you'll need to set up the environment manually inside the container.\n");
  }
  console.log('Wrote:');
  console.log(`  ${join(outDir, 'Dockerfile')}`);
  console.log(`  ${join(outDir, 'run.sh')}\n`);
  console.log('The repo is cloned INSIDE the container at build time - no bind mounts,');
  console.log('so nothing on your host (SSH keys, credentials, browser profiles) is ever');
  console.log('reachable from it. Review the Dockerfile before running it.\n');
  console.log('To build and run:');
  console.log(`  ${outDir}/run.sh\n`);
  console.log('Or manually:');
  console.log(`  docker build -t ${imageName} ${outDir}`);
  console.log(
    `  docker run --rm -it --cap-drop=ALL --security-opt=no-new-privileges -p 127.0.0.1:${devPort}:${devPort} ${imageName}`,
  );
  console.log('\nIf it serves a web app, view it in a private/incognito browser window with');
  console.log('no extensions - the app runs in your real browser, not inside Docker.');
}

// Only auto-run when executed directly (not when imported for tests).
// Compares realpaths rather than raw strings because npm/npx always invoke
// this via a symlink (node_modules/.bin/interview-guard -> ../bin/cli.js),
// and import.meta.url resolves through symlinks while process.argv[1]
// doesn't - a naive string comparison silently never matches when the tool
// is actually installed, which is the primary way anyone runs it.
function isMainModule() {
  if (!process.argv[1]) return false;
  try {
    return realpathSync(process.argv[1]) === fileURLToPath(import.meta.url);
  } catch {
    return false;
  }
}

if (isMainModule()) {
  const [, , arg1, arg2] = process.argv;

  const usage = () => {
    console.error('Usage: interview-guard <github-repo-url>');
    console.error('       interview-guard sandbox <github-repo-url>');
    process.exit(1);
  };

  if (arg1 === 'sandbox') {
    if (!arg2) usage();
    runSandbox(arg2).catch((err) => {
      console.error(`Error: ${err.message}`);
      process.exit(1);
    });
  } else if (!arg1) {
    usage();
  } else {
    run(arg1).catch((err) => {
      console.error(`Error: ${err.message}`);
      process.exit(1);
    });
  }
}
