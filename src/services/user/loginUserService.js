import { createHash, randomUUID } from 'crypto';
import {
    createRefreshSession,
    findByEmail,
    findRefreshSession,
    findByGuid,
    updateRefreshSession
} from '../../repositories/user/index.js';
import { withTransaction } from '../../repositories/index.js';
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

    await createRefreshSession({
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

        return withTransaction(transaction => issueSession(user, transaction));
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

        return withTransaction(async transaction => {
            const session = await findRefreshSession(
                { guid: payload.sessionId, userGuid: payload.userId, revokedAt: null },
                {
                    transaction,
                    lock: transaction.LOCK.UPDATE
                }
            );

            const user = await findByGuid(payload.userId, { transaction });
            if (!session || !user || !user.isActive || session.expiresAt <= new Date() || session.tokenHash !== hashToken(refreshToken)) {
                throw new AppError('Сессия отозвана или истекла, войдите снова', 'UNAUTHORIZED', 401);
            }

            await updateRefreshSession(session, { revokedAt: new Date() }, { transaction });
            return issueSession(user, transaction);
        });
    },

    async logout(refreshToken) {
        if (!refreshToken) return;
        try {
            const payload = verifyRefreshToken(refreshToken);
            const session = await findRefreshSession({ guid: payload.sessionId, userGuid: payload.userId });
            if (session && !session.revokedAt && session.tokenHash === hashToken(refreshToken)) {
                await updateRefreshSession(session, { revokedAt: new Date() });
            }
        } catch {
            // Logout remains successful even if the cookie is already invalid.
        }
    }
};
