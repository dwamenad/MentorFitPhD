import { runEvaluationSuite } from './services/evaluation';

console.log('====================================================');
console.log('   MENTORFIT RANKING QUALITY EVALUATION SUITE       ');
console.log('====================================================');

try {
  const report = runEvaluationSuite();
  console.log(`Generated At: ${report.generatedAt}`);
  console.log(`Success Rate: ${report.successRate.toFixed(1)}%`);
  console.log(`Average MRR : ${report.averageMrr.toFixed(3)}`);
  console.log(`All Tests Passed: ${report.allPassed ? '✅ YES' : '❌ NO'}\n`);

  for (const result of report.results) {
    console.log(`----------------------------------------------------`);
    console.log(`Student Target: ${result.studentName} (${result.studentId})`);
    console.log(`Expected Strong Match: ${result.expectedStrongMatchId}`);
    console.log(`Rank check passed? ${result.passedRankCheck ? '✅ YES' : '❌ NO'}`);
    console.log(`Separation check passed? ${result.passedSeparationCheck ? '✅ YES' : '❌ NO'}`);
    console.log(`\nCandidate Rankings:`);

    console.table(
      result.rankings.map((r) => ({
        Rank: r.rank,
        'Professor ID': r.professorId,
        Name: r.professorName,
        'Overall Score': r.overallScore,
        Expected: r.expectedStrength,
      }))
    );
  }

  console.log('====================================================');
  if (report.allPassed) {
    console.log('✅ Success: All ranking separation checks passed!');
    process.exit(0);
  } else {
    console.error('❌ Failure: Some ranking quality checks did not meet criteria.');
    process.exit(1);
  }
} catch (error) {
  console.error('❌ Unexpected error running evaluation suite:', error);
  process.exit(1);
}
