import { spawnSync } from 'node:child_process';
import pkg from '../package.json' with {type:'json'};
import { fileURLToPath } from 'node:url';

const license = process.env.PRIMEUI_LICENSE?.trim();
const args = process.argv.slice(2);
const requireLicense = args.includes('--require-primeui-license');
const localPreview = args.includes('--local-preview');

if (requireLicense && localPreview) {
  console.error('O build de publicação não pode usar o login da prévia local.');
  process.exit(1);
}

if (requireLicense && !license) {
  console.error('Configure PRIMEUI_LICENSE em apps/gestor/.env.local antes de publicar.');
  process.exit(1);
}

const cli = fileURLToPath(new URL('../node_modules/@angular/cli/bin/ng.js', import.meta.url));
const result = spawnSync(process.execPath, [
  cli,
  'build',
  ...args.filter((arg) => arg !== '--require-primeui-license' && arg !== '--local-preview'),
  '--define', `MEGA_LOCAL_PREVIEW=${localPreview}`,
  '--define', `MEGA_VERSION=${JSON.stringify(pkg.version)}`,
  ...(license ? ['--define', `PRIMEUI_LICENSE=${JSON.stringify(license)}`] : []),
], { stdio: 'inherit' });

if (result.error) console.error(result.error.message);
process.exitCode = result.status ?? 1;
