import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SEVERITY, worstSeverity } from '../lib/severity.js';

test('worstSeverity: INFO for an empty finding list', () => {
  assert.equal(worstSeverity([]), SEVERITY.INFO);
});

test('worstSeverity: INFO when every finding is INFO', () => {
  assert.equal(worstSeverity([{ severity: SEVERITY.INFO }, { severity: SEVERITY.INFO }]), SEVERITY.INFO);
});

test('worstSeverity: RED wins over YELLOW and INFO regardless of order', () => {
  assert.equal(
    worstSeverity([{ severity: SEVERITY.INFO }, { severity: SEVERITY.RED }, { severity: SEVERITY.YELLOW }]),
    SEVERITY.RED,
  );
});

test('worstSeverity: YELLOW wins over INFO when there is no RED', () => {
  assert.equal(worstSeverity([{ severity: SEVERITY.INFO }, { severity: SEVERITY.YELLOW }]), SEVERITY.YELLOW);
});
