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
        const token = authHeader.startsWith('Bearer ') 
            ? authHeader.slice(7) 
            : authHeader;
        
        // Проверяем токен
        const decoded = verifyToken(token);
        
        if (!decoded) {
            throw new AppError('Недействительный токен', 'ERR_UNAUTHORIZED', 401);
        }
        
        // Находим пользователя в БД
        const user = await findByGuid(decoded.userId);
        
        if (!user) {
            throw new AppError('Пользователь не найден', 'ERR_NOT_FOUND', 404);
        }
        
        // Добавляем пользователя в запрос
        req.user = user;
        req.userId = decoded.userId;
        
        next();
    } catch (error) {
        next(error);
    }
};