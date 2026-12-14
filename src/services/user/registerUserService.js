import db from '#db';
import { Op } from 'sequelize';
import { findByEmail } from '../../repositories/user/index.js';
import { hashPassword } from './passwordHelper.js';
import { AppError } from '../../infrastructure/errors/appError.js';

const roles = new Set(['admin', 'logist', 'driver']);
const guidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const safeUser = user => ({
    guid: user.guid,
    name: user.name,
    email: user.email,
    role: user.role,
    isActive: user.isActive,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt
});

const validateNewUser = ({ name, email, password, role }) => {
    if (typeof name !== 'string' || name.trim().length < 2 || name.trim().length > 120) {
        throw new AppError('Имя должно содержать от 2 до 120 символов', 'VALID_ERR', 400);
    }
    if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
        throw new AppError('Укажите корректный email', 'VALID_ERR', 400);
    }
    if (typeof password !== 'string' || password.length < 8 || Buffer.byteLength(password, 'utf8') > 72) {
        throw new AppError('Пароль должен содержать не менее 8 символов и не более 72 байт', 'VALID_ERR', 400);
    }
    if (!roles.has(role)) throw new AppError('Указана неизвестная роль', 'VALID_ERR', 400);
};

export const userService = {
    async createByAdmin(input) {
        if (!input || typeof input !== 'object' || Array.isArray(input)) throw new AppError('Переданы некорректные данные', 'VALID_ERR', 400);
        const unknown = Object.keys(input).filter(key => !['name', 'email', 'password', 'role'].includes(key));
        if (unknown.length) throw new AppError('Переданы неизвестные поля пользователя', 'VALID_ERR', 400, { fields: unknown });
        validateNewUser(input || {});
        const email = input.email.trim().toLowerCase();
        if (await findByEmail(email)) throw new AppError('Пользователь с таким email уже существует', 'CONFLICT', 409);

        const user = await db.User.create({
            name: input.name.trim(),
            email,
            role: input.role,
            passwordHash: await hashPassword(input.password),
            isActive: true
        });
        return safeUser(user);
    },

    async list({ page = 1, limit = 25, search = '' } = {}) {
        const parsedPage = Math.max(1, Number.parseInt(page, 10) || 1);
        const parsedLimit = Math.min(100, Math.max(1, Number.parseInt(limit, 10) || 25));
        const where = search ? {
            [Op.or]: [
                { name: { [Op.iLike]: `%${search}%` } },
                { email: { [Op.iLike]: `%${search}%` } }
            ]
        } : {};
        const result = await db.User.findAndCountAll({
            where,
            attributes: { exclude: ['passwordHash'] },
            order: [['createdAt', 'DESC']],
            limit: parsedLimit,
            offset: (parsedPage - 1) * parsedLimit
        });
        return { items: result.rows.map(safeUser), total: result.count, page: parsedPage, limit: parsedLimit };
    },

    async updateByAdmin(guid, input, actorGuid) {
        if (!guidPattern.test(guid || '')) throw new AppError('Некорректный идентификатор пользователя', 'VALID_ERR', 400);
        if (!input || typeof input !== 'object' || Array.isArray(input)) throw new AppError('Переданы некорректные данные', 'VALID_ERR', 400);
        const unknown = Object.keys(input).filter(key => !['name', 'email', 'role', 'isActive', 'password'].includes(key));
        if (unknown.length) throw new AppError('Переданы неизвестные поля пользователя', 'VALID_ERR', 400, { fields: unknown });

        return db.sequelize.transaction(async transaction => {
            await db.sequelize.query('SELECT pg_advisory_xact_lock(187011220, 1)', { transaction });
            const user = await db.User.findByPk(guid, { transaction, lock: transaction.LOCK.UPDATE });
            if (!user) throw new AppError('Пользователь не найден', 'NOT_FOUND', 404);

            const nextRole = input.role ?? user.role;
            const nextActive = input.isActive ?? user.isActive;
            if (!roles.has(nextRole)) throw new AppError('Указана неизвестная роль', 'VALID_ERR', 400);
            if (input.isActive !== undefined && typeof input.isActive !== 'boolean') {
                throw new AppError('Поле активности должно быть логическим значением', 'VALID_ERR', 400);
            }
            if (user.guid === actorGuid && (!nextActive || nextRole !== 'admin')) {
                throw new AppError('Нельзя отключить или понизить собственную учетную запись администратора', 'CONFLICT', 409);
            }
            if (!user.isActive && nextActive && /^legacy\+.+@invalid\.local$/.test(user.email) && input.email === undefined) {
                throw new AppError('Укажите уникальный рабочий email перед активацией восстановленной учетной записи', 'VALID_ERR', 400, { field: 'email' });
            }

            if (user.role === 'admin' && user.isActive && (nextRole !== 'admin' || !nextActive)) {
                const activeAdmins = await db.User.count({ where: { role: 'admin', isActive: true }, transaction });
                if (activeAdmins <= 1) throw new AppError('В системе должен оставаться хотя бы один активный администратор', 'CONFLICT', 409);
            }

            const updates = {};
            if (input.name !== undefined) {
                if (typeof input.name !== 'string' || input.name.trim().length < 2 || input.name.trim().length > 120) {
                    throw new AppError('Имя должно содержать от 2 до 120 символов', 'VALID_ERR', 400);
                }
                updates.name = input.name.trim();
            }
            if (input.email !== undefined) {
                if (typeof input.email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email.trim())) {
                    throw new AppError('Укажите корректный email', 'VALID_ERR', 400);
                }
                const email = input.email.trim().toLowerCase();
                const duplicate = await findByEmail(email, { transaction });
                if (duplicate && duplicate.guid !== user.guid) throw new AppError('Пользователь с таким email уже существует', 'CONFLICT', 409);
                updates.email = email;
            }
            if (input.role !== undefined) updates.role = nextRole;
            if (input.isActive !== undefined) updates.isActive = nextActive;
            if (input.password !== undefined) {
                if (typeof input.password !== 'string' || input.password.length < 8 || Buffer.byteLength(input.password, 'utf8') > 72) {
                    throw new AppError('Пароль должен содержать не менее 8 символов и не более 72 байт', 'VALID_ERR', 400);
                }
                updates.passwordHash = await hashPassword(input.password);
            }

            await user.update(updates, { transaction });
            if (input.password !== undefined || input.role !== undefined || input.isActive !== undefined) {
                await db.RefreshSession.update({ revokedAt: new Date() }, { where: { userGuid: user.guid, revokedAt: null }, transaction });
            }
            return safeUser(user);
        });
    }
};
