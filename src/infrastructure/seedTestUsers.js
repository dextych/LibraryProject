import { randomBytes } from 'crypto';
import { config, validateConfig } from '../../config/config.js';
import db from '../models/index.js';
import { runMigrations } from './migrations.js';
import { hashPassword } from '../services/user/passwordHelper.js';

const accounts = [
    { email: 'admin.demo@logicore.test', name: 'Demo Administrator', role: 'admin' },
    { email: 'logist.demo@logicore.test', name: 'Demo Logist', role: 'logist' },
    { email: 'driver.demo@logicore.test', name: 'Demo Driver', role: 'driver' }
];

const ensureAccount = async (account, password, transaction) => {
    const [user, created] = await db.User.findOrCreate({
        where: { email: account.email },
        defaults: {
            ...account,
            passwordHash: await hashPassword(password),
            isActive: true
        },
        transaction
    });

    if (user.role !== account.role) {
        throw new Error(`The test email ${account.email} is already assigned to another role.`);
    }

    if (!created) {
        await user.update({
            name: account.name,
            passwordHash: await hashPassword(password),
            isActive: true
        }, { transaction });
    }

    return user;
};

try {
    if (config.env !== 'development' || /prod(uction)?/i.test(config.db.name || '')) {
        throw new Error('Test users can only be created in a development database.');
    }

    validateConfig();
    await db.sequelize.authenticate();
    await runMigrations();

    const passwords = Object.fromEntries(accounts.map(account => [
        account.email,
        randomBytes(18).toString('base64url')
    ]));

    await db.sequelize.transaction(async transaction => {
        const users = [];
        for (const account of accounts) {
            users.push(await ensureAccount(account, passwords[account.email], transaction));
        }

        const driver = users.find(user => user.role === 'driver');
        const profile = await db.Driver.findOne({ where: { userGuid: driver.guid }, transaction });
        if (!profile) {
            await db.Driver.create({
                userGuid: driver.guid,
                fullName: driver.name,
                licenseNumber: `TEST-${randomBytes(6).toString('hex').toUpperCase()}`,
                licenseCategories: ['C', 'E'],
                experienceYears: 5,
                status: 'available'
            }, { transaction });
        }
    });

    console.info('Development test accounts are ready:');
    for (const account of accounts) {
        console.info(`${account.role}\t${account.email}\t${passwords[account.email]}`);
    }
} catch (error) {
    console.error(error.message);
    process.exitCode = 1;
} finally {
    await db.sequelize.close();
}
