import EmbeddedPostgres from 'embedded-postgres';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.resolve(__dirname, '../../.pgdata');
const port = Number(process.env.PG_PORT || 5432);

if (process.platform === 'win32') {
  const candidates = [
    path.join(process.env.LOCALAPPDATA || '', 'Programs', 'Python', 'Python311'),
    path.join(process.env.LOCALAPPDATA || '', 'Programs', 'Python', 'Python311', 'Lib', 'site-packages', 'sklearn', '.libs'),
    path.join(process.env.LOCALAPPDATA || '', 'Programs', 'Python', 'Python312'),
    path.join(process.env.LOCALAPPDATA || '', 'Programs', 'Loom', 'resources', 'binaries'),
  ].filter((dir) => dir && fs.existsSync(dir));

  if (candidates.length > 0) {
    process.env.PATH = `${candidates.join(';')};${process.env.PATH || ''}`;
  }
}

const pg = new EmbeddedPostgres({
  databaseDir: dataDir,
  user: 'postgres',
  password: 'postgres',
  port,
  persistent: true,
});

async function main() {
  const pgVersionFile = path.join(dataDir, 'PG_VERSION');
  if (!fs.existsSync(pgVersionFile)) {
    if (fs.existsSync(dataDir)) {
      fs.rmSync(dataDir, { recursive: true, force: true });
    }
    await pg.initialise();
    console.log('[local-pg] Initialized fresh PostgreSQL cluster at:', dataDir);
  } else {
    console.log('[local-pg] Using existing PostgreSQL cluster at:', dataDir);
  }

  await pg.start();
  console.log(`[local-pg] PostgreSQL running on localhost:${port}`);

  try {
    await pg.createDatabase('campusconnect');
    console.log('[local-pg] Created database "campusconnect"');
  } catch {
    // Database already exists
  }

  const shutdown = async () => {
    console.log('\n[local-pg] Shutting down PostgreSQL...');
    try {
      await pg.stop();
    } catch {
      // ignore
    }
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error('[local-pg] Fatal error:', err);
  process.exit(1);
});
