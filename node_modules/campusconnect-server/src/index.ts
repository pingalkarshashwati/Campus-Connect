import { config } from './config.js';
import { initDatabase, closeDatabase, getActiveDriver } from './db/index.js';
import { runMigrations } from './db/migrate.js';
import { seedDatabase } from './db/seed.js';
import { createApp } from './app.js';

async function bootstrap() {
  try {
    await initDatabase();
    console.log(`[db] Connected using driver="${getActiveDriver()}"`);

    if (config.autoMigrate || getActiveDriver() === 'pglite') {
      const applied = await runMigrations();
      if (applied.length > 0) {
        console.log(`[db] Applied migrations: ${applied.join(', ')}`);
      }
      if (!config.isProd && getActiveDriver() === 'pglite') {
        const seedRes = await seedDatabase();
        if (!seedRes.skipped) {
          console.log('[db] Seeded initial demo records for CampusConnect.');
        }
      }
    }

    const app = createApp();
    const server = app.listen(config.port, () => {
      console.log(`[api] CampusConnect server listening on http://localhost:${config.port}`);
      if (config.jwtSecret.includes('dev-secret')) {
        console.warn('[security] Using default dev JWT_SECRET. Set JWT_SECRET in .env for production.');
      }
    });

    const shutdown = async () => {
      console.log('\n[api] Shutting down gracefully...');
      server.close(async () => {
        await closeDatabase();
        process.exit(0);
      });
    };

    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
  } catch (err) {
    console.error('[api] Failed to start server:', err);
    console.error(
      '[hint] Start PostgreSQL (e.g. `docker compose up -d`) and verify DATABASE_URL in .env, or set DB_DRIVER=pglite for local embedded PostgreSQL.'
    );
    process.exit(1);
  }
}

bootstrap();
