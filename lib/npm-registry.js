const NPM_REGISTRY = 'https://registry.npmjs.org';
const NPM_DOWNLOADS_API = 'https://api.npmjs.org/downloads/point/last-month';

/**
 * Full registry metadata for a package, including per-version manifests
 * (so we can inspect install scripts) and first-publish time.
 * Returns null if the package doesn't exist on the registry.
 */
export async function fetchPackageMetadata(name) {
  const response = await fetch(`${NPM_REGISTRY}/${encodeURIComponent(name)}`, {
    headers: { 'User-Agent': 'interview-guard-cli' },
  });

  if (response.status === 404) return null;
  if (!response.ok) {
    throw new Error(`npm registry error for ${name}: ${response.status} ${response.statusText}`);
  }
  return response.json();
}

/**
 * Returns null (rather than throwing) if download stats aren't available,
 * which happens for brand-new or scoped-but-unlisted packages.
 */
export async function fetchMonthlyDownloads(name) {
  const response = await fetch(`${NPM_DOWNLOADS_API}/${name}`, {
    headers: { 'User-Agent': 'interview-guard-cli' },
  });

  if (!response.ok) return null;
  const data = await response.json();
  return data.downloads ?? null;
}

/**
 * We don't run `npm install`, so there's no lockfile to read a resolved
 * version from. dist-tags.latest is the closest proxy for "what a fresh
 * install would actually pull down" for a typical caret/tilde range.
 */
export function resolveLikelyVersion(metadata) {
  return metadata?.['dist-tags']?.latest ?? null;
}
