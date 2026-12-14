import { validateConfig } from '../../config/config.js';
import db from '../models/index.js';
import { runMigrations } from './migrations.js';

try {
    validateConfig();
    await db.sequelize.authenticate();
    await runMigrations();
    console.info('Миграции выполнены');
} catch (error) {
    console.error(error.message);
    process.exitCode = 1;
} finally {
    await db.sequelize.close();
}
