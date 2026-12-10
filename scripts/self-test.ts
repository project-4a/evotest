import { runEvoTestSelfTest } from '../src/server/selfTest.ts';

const report = runEvoTestSelfTest({ persistToHistory: false });

console.log(`\nEvoTest Self-Test (${report.ranAt})`);
console.log(
  `Scanned ${report.filesScanned} files (${report.totalLinesScanned} lines) in ${report.durationMs}ms`
);
console.log(
  `Checks: ${report.summary.passed} passed, ${report.summary.warnings} warnings, ${report.summary.failed} failed`
);
console.log(
  `Static candidates: ${report.summary.securityFindings} security, ${report.summary.performanceFindings} performance, ${report.summary.qaFindings} QA`
);
console.log(`Metrics: heap ${report.metrics.heapUsedMb} MB, largest file ${report.metrics.largestSourceFileKb} KB`);
console.log('');

for (const check of report.checks) {
  const badge = check.status === 'pass' ? '[PASS]' : check.status === 'warn' ? '[WARN]' : '[FAIL]';
  console.log(`${badge} (${check.module.toUpperCase()}) ${check.name}: ${check.detail}`);
}

console.log(`\nNote: ${report.disclaimer}\n`);

if (report.summary.failed > 0) {
  process.exit(1);
}
