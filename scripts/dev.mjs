import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const isWin = process.platform === 'win32';
const npmCmd = isWin ? 'npm.cmd' : 'npm';

const dbPath = path.join(rootDir, 'data', 'shop.db');
const apiPort = process.env.API_PORT || '4000';
const webPort = process.env.WEB_PORT || '3001';

const children = [];

function runSyncOrWait(cmd, args, label) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, {
      cwd: rootDir,
      stdio: 'inherit',
      shell: isWin,
    });
    child.on('exit', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`${label} failed with exit code ${code}`));
    });
  });
}

function startService(label, cmd, args, envExtra = {}) {
  const child = spawn(cmd, args, {
    cwd: rootDir,
    stdio: 'inherit',
    shell: isWin,
    env: { ...process.env, ...envExtra },
  });
  child.on('exit', (code) => {
    if (code && code !== 0) {
      console.error(`[dev] ${label} exited with code ${code}`);
    }
  });
  children.push(child);
  return child;
}

function shutdown() {
  for (const child of children) {
    try {
      child.kill();
    } catch {
      // ignore
    }
  }
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

async function main() {
  const apiDist = path.join(rootDir, 'apps', 'api', 'dist', 'server.js');
  if (!fs.existsSync(apiDist)) {
    console.log('[dev] Building backend workspaces first...');
    await runSyncOrWait(npmCmd, ['run', 'build:backend'], 'build:backend');
  }

  console.log('\n==============================================================');
  console.log(' Torus Dev Stack (3 Decoupled MCP Servers + API + Next.js UI)');
  console.log(`  UI:            http://localhost:${webPort}`);
  console.log(`  API Gateway:   http://localhost:${apiPort}`);
  console.log('  MCP Inventory: http://localhost:4001/mcp/inventory');
  console.log('  MCP Billing:   http://localhost:4002/mcp/billing');
  console.log('  MCP Restock:   http://localhost:4003/mcp/restock');
  console.log(`  SQLite WAL DB: ${dbPath}`);
  console.log('==============================================================\n');

  startService('mcp-inventory', process.execPath, ['apps/api/dist/mcp-standalone.js'], {
    MCP_SERVICE: 'inventory',
    MCP_PORT: '4001',
    SQLITE_DB_PATH: dbPath,
  });

  startService('mcp-billing', process.execPath, ['apps/api/dist/mcp-standalone.js'], {
    MCP_SERVICE: 'billing',
    MCP_PORT: '4002',
    SQLITE_DB_PATH: dbPath,
  });

  startService('mcp-restock', process.execPath, ['apps/api/dist/mcp-standalone.js'], {
    MCP_SERVICE: 'restock',
    MCP_PORT: '4003',
    SQLITE_DB_PATH: dbPath,
  });

  // Give MCP servers 800ms to bind before starting gateway & web
  await new Promise((r) => setTimeout(r, 800));

  startService('api', process.execPath, ['apps/api/dist/server.js'], {
    PORT: apiPort,
    SQLITE_DB_PATH: dbPath,
    INVENTORY_MCP_URL: 'http://127.0.0.1:4001/mcp/inventory',
    BILLING_MCP_URL: 'http://127.0.0.1:4002/mcp/billing',
    RESTOCK_MCP_URL: 'http://127.0.0.1:4003/mcp/restock',
  });

  startService('web', npmCmd, ['--workspace=@torus/web', 'run', 'dev'], {
    PORT: webPort,
    API_PROXY_TARGET: `http://127.0.0.1:${apiPort}`,
  });
}

main().catch((err) => {
  console.error('[dev] Fatal error:', err);
  shutdown();
});
