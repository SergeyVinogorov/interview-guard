export const SEVERITY = {
  INFO: 'INFO',
  YELLOW: 'YELLOW',
  RED: 'RED',
};

const RANK = { [SEVERITY.INFO]: 0, [SEVERITY.YELLOW]: 1, [SEVERITY.RED]: 2 };

export function worstSeverity(findings) {
  return findings.reduce(
    (worst, f) => (RANK[f.severity] > RANK[worst] ? f.severity : worst),
    SEVERITY.INFO,
  );
}
