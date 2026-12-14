import { createHash, randomUUID } from 'crypto';
import db from '#db';
import { findByEmail } from '../../repositories/user/index.js';
import { comparePassword } from './passwordHelper.js';
import { generateToken, generateRefreshToken, verifyRefreshToken } from '../jwtService.js';
import { AppError } from '../../infrastructure/errors/appError.js';

const hashToken = (token) => createHash('sha256').update(token).digest('hex');

const getSafeUser = (user) => ({
    guid: user.guid,
    name: user.name,
    email: user.email,
    role: user.role
});

const issueSession = async (user, transaction) => {
    const sessionGuid = randomUUID();
    const refreshToken = generateRefreshToken({ userId: user.guid, sessionId: sessionGuid, type: 'refresh' });
    const decoded = verifyRefreshToken(refreshToken);

    await db.RefreshSession.create({
        guid: sessionGuid,
        userGuid: user.guid,
        tokenHash: hashToken(refreshToken),
        expiresAt: new Date(decoded.exp * 1000)
    }, { transaction });

    return {
        accessToken: generateToken({ userId: user.guid, role: user.role, type: 'access' }),
        refreshToken,
        user: getSafeUser(user)
    };
};

export const authService = {
    async login(credentials) {
        const email = credentials?.email?.trim().toLowerCase();
        const password = credentials?.password;
        if (!email || typeof password !== 'string' || !password || Buffer.byteLength(password, 'utf8') > 72) {
            throw new AppError('Укажите email и пароль', 'VALID_ERR', 400);
        }

        const user = await findByEmail(email);
        if (!user || !user.isActive || !(await comparePassword(password, user.passwordHash))) {
            throw new AppError('Неверный email или пароль', 'INVALID_CREDENTIALS', 401);
        }

        return db.sequelize.transaction(transaction => issueSession(user, transaction));
    },

    async refresh(refreshToken) {
        if (!refreshToken) throw new AppError('Сессия истекла, войдите снова', 'UNAUTHORIZED', 401);

        let payload;
        try {
            payload = verifyRefreshToken(refreshToken);
        } catch {
            throw new AppError('Сессия истекла, войдите снова', 'UNAUTHORIZED', 401);
        }

        if (payload.type !== 'refresh' || !payload.sessionId || !payload.userId) {
            throw new AppError('Недействительная сессия', 'UNAUTHORIZED', 401);
        }

        return db.sequelize.transaction(async transaction => {
            const session = await db.RefreshSession.findOne({
                where: { guid: payload.sessionId, userGuid: payload.userId, revokedAt: null },
                transaction,
                lock: transaction.LOCK.UPDATE
            });

            const user = await db.User.findByPk(payload.userId, { transaction });
            if (!session || !user || !user.isActive || session.expiresAt <= new Date() || session.tokenHash !== hashToken(refreshToken)) {
                throw new AppError('Сессия отозвана или истекла, войдите снова', 'UNAUTHORIZED', 401);
            }

            session.revokedAt = new Date();
            await session.save({ transaction });
            return issueSession(user, transaction);
        });
    },

    async logout(refreshToken) {
        if (!refreshToken) return;
        try {
            const payload = verifyRefreshToken(refreshToken);
            const session = await db.RefreshSession.findOne({ where: { guid: payload.sessionId, userGuid: payload.userId } });
            if (session && !session.revokedAt && session.tokenHash === hashToken(refreshToken)) {
                session.revokedAt = new Date();
                await session.save();
            }
        } catch {
            // Logout remains successful even if the cookie is already invalid.
        }
    }
};
