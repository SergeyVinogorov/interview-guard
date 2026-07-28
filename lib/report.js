import { SEVERITY } from './severity.js';
import { red, yellow, green, bold } from './colors.js';

const MAX_SUMMARY_REASONS = 5;

const VERDICT_COLOR = { RED: red, YELLOW: yellow, GREEN: green };

function reasonsFor(findings, severity) {
  return findings.filter((f) => f.severity === severity).map((f) => f.message);
}

function pluralIntro(count, noun) {
  return `${count} ${noun}${count === 1 ? '' : 's'} found:`;
}

function formatReasons(reasons) {
  const shown = reasons.slice(0, MAX_SUMMARY_REASONS);
  const lines = shown.map((r) => `  - ${r}`);
  const remaining = reasons.length - shown.length;
  if (remaining > 0) lines.push(`  ... and ${remaining} more (see details below).`);
  return lines;
}

/**
 * A plain-language summary meant to stand on its own for someone deciding
 * fast - leads with the verdict and the specific reasons behind it, not
 * just a bare GREEN/YELLOW/RED label.
 */
export function buildSummary({ targetUrl, verdict, findings }) {
  const redReasons = reasonsFor(findings, SEVERITY.RED);
  const yellowReasons = reasonsFor(findings, SEVERITY.YELLOW);
  const colorVerdict = VERDICT_COLOR[verdict] ?? ((text) => text);
  const lines = [];

  if (verdict === 'RED') {
    lines.push(colorVerdict(bold('VERDICT: RED - do not clone, install, or run this locally.')));
    lines.push(pluralIntro(redReasons.length, 'serious problem'));
    lines.push(...formatReasons(redReasons));
    if (yellowReasons.length > 0) {
      lines.push('');
      lines.push(pluralIntro(yellowReasons.length, 'other suspicious signal'));
      lines.push(...formatReasons(yellowReasons));
    }
    lines.push('');
    lines.push('If you need to inspect this repo, use an isolated sandbox instead of running it directly:');
    lines.push(`  interview-guard sandbox ${targetUrl}`);
  } else if (verdict === 'YELLOW') {
    lines.push(colorVerdict(bold('VERDICT: YELLOW - some suspicious signals, review before proceeding.')));
    lines.push(pluralIntro(yellowReasons.length, 'signal'));
    lines.push(...formatReasons(yellowReasons));
    lines.push('');
    lines.push('Consider using an isolated sandbox rather than running this directly:');
    lines.push(`  interview-guard sandbox ${targetUrl}`);
  } else {
    lines.push(colorVerdict(bold('VERDICT: GREEN - no major red flags found.')));
    lines.push(
      'Still use your own judgment: verify the recruiter/company through a separate channel before proceeding.',
    );
  }

  return lines.join('\n');
}
