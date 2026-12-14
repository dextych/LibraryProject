import { validateConfig } from '../../config/config.js';
import db from '../models/index.js';
import { runMigrations } from './migrations.js';
import { ensureInitialAdmin } from '../services/user/bootstrapAdminService.js';

try {
    validateConfig();
    await db.sequelize.authenticate();
    await runMigrations();
    const user = await ensureInitialAdmin({ required: true });
    console.info(user ? `Администратор ${user.email} создан` : 'Активный администратор уже существует');
} catch (error) {
    console.error(error.message);
    process.exitCode = 1;
} finally {
    await db.sequelize.close();
}
