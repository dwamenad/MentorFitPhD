import { runPrecomputeIndex } from './services/precompute';

async function main() {
  console.log('====================================================');
  console.log('       MENTORFIT PRECOMPUTED INDEX WARMER           ');
  console.log('====================================================');

  try {
    const results = await runPrecomputeIndex((msg) => {
      console.log(`[Indexer] ${msg}`);
    });

    console.log('----------------------------------------------------');
    console.log('Precomputation Summary:');
    console.table(
      results.map((r) => ({
        Field: r.field,
        Status: r.success ? '✅ SUCCESS' : '❌ FAILED',
        'Professors Cached': r.professorCount,
        Details: r.error || 'N/A',
      }))
    );
    console.log('====================================================');
    console.log('✅ Warming complete!');
    process.exit(0);
  } catch (error) {
    console.error('Fatal: Precompute warmer failed:', error);
    process.exit(1);
  }
}

main();
