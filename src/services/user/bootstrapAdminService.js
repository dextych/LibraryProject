import { config } from '../../../config/config.js';
import db from '#db';
import { hashPassword } from './passwordHelper.js';

export async function ensureInitialAdmin({ required = false } = {}) {
    const adminCount = await db.User.count({ where: { role: 'admin', isActive: true } });
    if (adminCount > 0) return null;

    const { name, email, password } = config.bootstrapAdmin;
    if (!name || !email || !password) {
        if (required) throw new Error('Set BOOTSTRAP_ADMIN_NAME, BOOTSTRAP_ADMIN_EMAIL and BOOTSTRAP_ADMIN_PASSWORD in .env');
        console.warn(JSON.stringify({ level: 'warn', event: 'no_active_admin', message: 'Configure bootstrap admin credentials or run npm run admin:create' }));
        return null;
    }
    if (password.length < 8 || Buffer.byteLength(password, 'utf8') > 72) throw new Error('BOOTSTRAP_ADMIN_PASSWORD must contain at least 8 characters and no more than 72 bytes');

    const user = await db.User.create({
        name: name.trim(),
        email: email.trim().toLowerCase(),
        role: 'admin',
        passwordHash: await hashPassword(password),
        isActive: true
    });
    console.info(JSON.stringify({ level: 'info', event: 'initial_admin_created', email: user.email }));
    return user;
}
