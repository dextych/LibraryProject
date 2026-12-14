import { verifyToken } from '../../services/jwtService.js';
import { findByGuid } from '../../repositories/user/index.js';
import { AppError } from '../errors/appError.js';

export const authMiddleware = async (req, res, next) => {
    try {
        // Получаем токен из заголовка
        const authHeader = req.headers.authorization;
        
        if (!authHeader) {
            throw new AppError('Не предоставлен токен', 'ERR_UNAUTHORIZED', 401);
        }
        
        // Убираем 'Bearer ' если есть
        if (!authHeader.startsWith('Bearer ')) {
            throw new AppError('Передайте токен в формате Bearer', 'UNAUTHORIZED', 401);
        }
        const token = authHeader.slice(7).trim();
        if (!token) throw new AppError('Недействительный токен', 'UNAUTHORIZED', 401);

        const decoded = verifyToken(token);
        if (decoded.type !== 'access' || !decoded.userId) {
            throw new AppError('Недействительный токен', 'UNAUTHORIZED', 401);
        }

        const user = await findByGuid(decoded.userId);
        if (!user || !user.isActive) throw new AppError('Учетная запись не найдена или заблокирована', 'UNAUTHORIZED', 401);

        req.user = {
            guid: user.guid,
            name: user.name,
            email: user.email,
            role: user.role
        };
        req.userId = user.guid;
        next();
    } catch (error) {
        if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') {
            return next(new AppError('Токен недействителен или истек', 'UNAUTHORIZED', 401));
        }
        next(error);
    }
};

export const requireRoles = (...roles) => (req, res, next) => {
    if (!req.user) return next(new AppError('Требуется авторизация', 'UNAUTHORIZED', 401));
    if (!roles.includes(req.user.role)) return next(new AppError('Недостаточно прав для выполнения операции', 'FORBIDDEN', 403));
    next();
};
