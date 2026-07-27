import { SEVERITY } from '../severity.js';

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const LOW_DOWNLOADS_THRESHOLD = 50;
const INSTALL_SCRIPT_KEYS = ['preinstall', 'install', 'postinstall'];

/**
 * The target repo's own install scripts are the single biggest red flag:
 * a candidate runs `npm install` before ever reading a line of the
 * challenge code, and this is the #1 mechanism the "Contagious Interview"
 * campaign uses to get code to execute.
 */
export function checkOwnInstallScripts(packageJson) {
  const scripts = packageJson.scripts ?? {};
  const found = INSTALL_SCRIPT_KEYS.filter((key) => scripts[key]);

  if (found.length > 0) {
    const detail = found.map((key) => `${key}: "${scripts[key]}"`).join(', ');
    return {
      id: 'own-install-scripts',
      severity: SEVERITY.RED,
      message: `The repo's own package.json runs a script on install (${detail}).`,
    };
  }
  return {
    id: 'own-install-scripts',
    severity: SEVERITY.INFO,
    message: `The repo's package.json does not run any script on install.`,
  };
}

export function checkDependencyExists(name, metadata) {
  if (metadata === null) {
    return {
      id: 'dependency-exists',
      severity: SEVERITY.RED,
      message: `${name}: not found on the npm registry (removed, private, or a dependency-confusion/typosquat target).`,
    };
  }
  return null;
}

export function checkDependencyPublishAge(name, metadata) {
  const createdAt = metadata.time?.created ? new Date(metadata.time.created) : null;
  if (!createdAt) {
    return {
      id: 'dependency-publish-age',
      severity: SEVERITY.INFO,
      message: `${name}: publish date unavailable.`,
    };
  }

  const ageDays = Math.floor((Date.now() - createdAt.getTime()) / MS_PER_DAY);

  if (ageDays < 7) {
    return {
      id: 'dependency-publish-age',
      severity: SEVERITY.RED,
      message: `${name}: first published only ${ageDays} day(s) ago (${createdAt.toDateString()}).`,
    };
  }
  if (ageDays < 30) {
    return {
      id: 'dependency-publish-age',
      severity: SEVERITY.YELLOW,
      message: `${name}: first published ${ageDays} days ago (${createdAt.toDateString()}) - less than a month.`,
    };
  }
  return {
    id: 'dependency-publish-age',
    severity: SEVERITY.INFO,
    message: `${name}: first published ${createdAt.toDateString()} (${ageDays} days ago).`,
  };
}

export function checkDependencyDownloads(name, downloads) {
  if (downloads === null) {
    return {
      id: 'dependency-downloads',
      severity: SEVERITY.INFO,
      message: `${name}: no download stats available.`,
    };
  }
  if (downloads < LOW_DOWNLOADS_THRESHOLD) {
    return {
      id: 'dependency-downloads',
      severity: SEVERITY.YELLOW,
      message: `${name}: only ${downloads} download(s) in the last month.`,
    };
  }
  return {
    id: 'dependency-downloads',
    severity: SEVERITY.INFO,
    message: `${name}: ${downloads} downloads in the last month.`,
  };
}

/**
 * Unlike the repo's own install scripts, a dependency having one isn't
 * necessarily malicious - lots of legitimate native modules (e.g. build
 * tools, browser drivers) need to run something on install. Worth a look,
 * not an automatic red flag.
 */
export function checkDependencyInstallScript(name, versionMeta) {
  const scripts = versionMeta?.scripts ?? {};
  const found = INSTALL_SCRIPT_KEYS.filter((key) => scripts[key]);

  if (found.length > 0) {
    return {
      id: 'dependency-install-script',
      severity: SEVERITY.YELLOW,
      message: `${name}: declares an install script (${found.join(', ')}) - common for native modules, but worth a manual look.`,
    };
  }
  return null;
}

export function checkDependencyOsv(name, version, vulns) {
  if (vulns.length > 0) {
    const ids = vulns.map((v) => v.id).join(', ');
    return {
      id: 'dependency-osv',
      severity: SEVERITY.RED,
      message: `${name}@${version ?? '?'}: known advisories on OSV: ${ids}.`,
    };
  }
  return null;
}
