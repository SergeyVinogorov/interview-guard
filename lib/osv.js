const OSV_API = 'https://api.osv.dev/v1/query';

/**
 * Query the OSV database for known advisories affecting a package.
 * If `version` is omitted, OSV returns advisories for the package as a
 * whole (broader, may include already-fixed versions).
 */
export async function queryOsv(name, version, ecosystem = 'npm') {
  const body = version
    ? { version, package: { name, ecosystem } }
    : { package: { name, ecosystem } };

  const response = await fetch(OSV_API, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    throw new Error(`OSV API error for ${name}: ${response.status} ${response.statusText}`);
  }

  const data = await response.json();
  return data.vulns ?? [];
}
