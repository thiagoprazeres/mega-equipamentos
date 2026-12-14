import { execFileSync, spawn } from 'node:child_process';
import { copyFileSync, cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const app = fileURLToPath(new URL('../', import.meta.url));
process.chdir(app);
const work = 'tmp/preview';
const db = work + '/supabase';
const network = 'mega-gestor-preview-loopback';
const run = (cmd, args, options = {}) => {
  try {
    return execFileSync(cmd, args, { stdio: 'inherit', ...options });
  } catch (error) {
    const output = error.stdout?.toString();
    const message = cmd === 'supabase' && args[0] === 'start' && output
      ? output.trim().split('\n').flatMap((line) => {
        try { return [JSON.parse(line).error?.message].filter(Boolean); } catch { return []; }
      }).join('\n')
      : '';
    console.error(message || `Falha ao executar ${cmd} ${args[0]}.`);
    process.exit(error.status || 1);
  }
};
const local = (args, options) => run('supabase', [...args, '--workdir', work], options);

mkdirSync(db + '/.temp', { recursive: true });
rmSync(db + '/config.toml', { force: true });
copyFileSync('local/config.jsonc', db + '/config.jsonc');
copyFileSync('local/seed.sql', db + '/seed.sql');
rmSync(db + '/migrations', { force: true, recursive: true });
cpSync('../../supabase/migrations', db + '/migrations', { recursive: true });
writeFileSync(db + '/.temp/postgres-version', '17.12.0.002');

if (process.argv.includes('--stop')) {
  local(['stop']);
  process.exit(0);
}

if (process.argv.includes('--reset')) {
  local(['db', 'reset']);
  process.exit(0);
}

const networks = run('docker', ['network', 'ls', '--format', '{{.Name}}'], { encoding: 'utf8', stdio: 'pipe' });
if (!networks.split('\n').includes(network)) {
  run('docker', ['network', 'create', '--opt', 'com.docker.network.bridge.host_binding_ipv4=127.0.0.1', network]);
}
local(['start', '--network-id', network, '-x', 'realtime,studio,postgres-meta,edge-runtime,logflare,vector,imgproxy,supavisor'], { stdio: ['ignore', 'pipe', 'inherit'] });
const status = JSON.parse(local(['status', '-o', 'json'], { stdio: ['ignore', 'pipe', 'inherit'], encoding: 'utf8' }));
const pg = new URL(status.DB_URL);
if (status.API_URL !== 'http://127.0.0.1:55421' || pg.protocol !== 'postgresql:' ||
    pg.hostname !== '127.0.0.1' || pg.port !== '55422' || !status.ANON_KEY) {
  throw new Error('Configuração inesperada. A prévia exige o Supabase local.');
}
local(['migration', 'up']);
run(process.execPath, ['--env-file-if-exists=.env.local', 'scripts/build.mjs',
  '--output-path', work + '/dist', '--local-preview']);
console.log('Gestor: http://127.0.0.1:8788/leads | Caixa de teste: http://127.0.0.1:55424');
const server = spawn(process.execPath, ['node_modules/wrangler/bin/wrangler.js', 'pages', 'dev', work + '/dist/browser',
  '--ip', '127.0.0.1', '--port', '8788', '--binding', 'SUPABASE_URL=' + status.API_URL,
  '--binding', 'SUPABASE_ANON_KEY=' + status.ANON_KEY], {
  env: {
    ...process.env,
    CLOUDFLARE_LOAD_DEV_VARS_FROM_DOT_ENV: 'false',
    CLOUDFLARE_INCLUDE_PROCESS_ENV: 'false',
    CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE: pg.href,
  },
  stdio: 'inherit',
});
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => server.kill(signal));
}
server.on('exit', (code) => { process.exitCode = code ?? 0; });
server.on('error', (error) => {
  console.error(error.message);
  process.exitCode = 1;
});
