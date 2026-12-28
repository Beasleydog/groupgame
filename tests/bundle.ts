import { build } from 'esbuild';

/**
 * Whole levels are the slow part of the tests, and code the test runner has been through is half as fast. So they are played
 * by a bundle of the same code, made afresh before every run.
 */
export default async () => { await build({
  stdin: { contents: "export { LEVELS } from './src/game/levels/index.ts'; export { play } from './src/game/bots/play.ts';", resolveDir: process.cwd() },
  bundle: true, platform: 'node', format: 'esm', target: 'node22', outfile: 'node_modules/.cache/groupgame/play.mjs', logLevel: 'error',
}); };
