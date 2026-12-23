import fs from 'node:fs';
import path from 'node:path';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { env } from '../config/env.js';
import { buildSeedData } from './seed.js';
import { initStore } from './store.js';

async function main() {
  const connected = await connectDatabase();
  if (!connected) {
    const dbPath = path.join(env.dataDir, 'db.json');
    const seed = await buildSeedData();
    fs.mkdirSync(env.dataDir, { recursive: true });
    fs.writeFileSync(dbPath, JSON.stringify(seed, null, 2), 'utf8');
    console.log(`[Seed] Wrote fresh seed data to ${dbPath}`);
  } else {
    await initStore();
    await disconnectDatabase();
  }
  process.exit(0);
}

main();
