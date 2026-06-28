import { build, context } from 'esbuild';

const watch = process.argv.includes('--watch');

const clientOptions = {
  bundle: true,
  platform: 'node',
  target: 'node24',
  sourcemap: true,
  minify: !watch,
  logLevel: 'info',
  entryPoints: ['./client/src/extension.ts'],
  outfile: './client/out/extension.js',
  format: 'cjs',
  external: ['vscode'],
};

const serverOptions = {
  bundle: true,
  platform: 'node',
  target: 'node24',
  sourcemap: true,
  minify: !watch,
  logLevel: 'info',
  entryPoints: ['./server/src/server.ts'],
  outfile: './server/out/server.js',
  format: 'cjs',
  external: [
    'gplint',
    '@cucumber/gherkin',
    '@cucumber/gherkin-streams',
    '@cucumber/messages',
  ],
};

if (watch) {
  const [clientCtx, serverCtx] = await Promise.all([
    context(clientOptions),
    context(serverOptions),
  ]);

  await Promise.all([clientCtx.watch(), serverCtx.watch()]);
  // eslint-disable-next-line no-console
  console.log('Watching for changes...');
} else {
  await Promise.all([build(clientOptions), build(serverOptions)]);
}
