import { readdir } from 'fs/promises';
import { fileURLToPath } from 'url';
import path from 'path';
import db from '../models/index.js';

const migrationsDirectory = fileURLToPath(new URL('../migrations/', import.meta.url));

export async function runMigrations() {
    await db.sequelize.query(`
        CREATE TABLE IF NOT EXISTS schema_migrations (
            name VARCHAR(255) PRIMARY KEY,
            applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
    `);

    const [appliedRows] = await db.sequelize.query('SELECT name FROM schema_migrations');
    const applied = new Set(appliedRows.map(row => row.name));
    const files = (await readdir(migrationsDirectory))
        .filter(file => /^\d+_.+\.js$/.test(file))
        .sort();

    for (const file of files) {
        if (applied.has(file)) continue;

        const migrationUrl = new URL(path.posix.join('../migrations/', file), import.meta.url);
        const migration = await import(migrationUrl.href);
        if (typeof migration.up !== 'function') {
            throw new Error(`Migration ${file} does not export an up function`);
        }

        await db.sequelize.transaction(async transaction => {
            await migration.up({ sequelize: db.sequelize, transaction });
            await db.sequelize.query('INSERT INTO schema_migrations (name) VALUES (:name)', {
                replacements: { name: file },
                transaction
            });
        });
        console.info(JSON.stringify({ level: 'info', event: 'migration_applied', migration: file }));
    }
}
