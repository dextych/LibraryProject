import { AppError } from './appError.js';
import { HttpStatus } from './errorTypes.js';

/**
 * Middleware для обработки ошибок.
 * Перехватывает ВСЕ ошибки и возвращает JSON.
 * Сервер НЕ падает!
 */
export const errorHandler = (err, req, res, next) => {
    // 1. Логируем ошибку для разработчика
    console.error('Error:', {
        message: err.message,
        code: err.code,
        stack: err.stack,
        path: req.path,
        method: req.method
    });

    // 2. Если это наша ошибка — берём её данные
    if (err instanceof AppError) {
        return res.status(err.statusCode).json({
            success: false,
            error: {
                message: err.message,
                code: err.code
            }
        });
    }

    // 3. Ошибки Sequelize
    if (err.name === 'SequelizeValidationError') {
        return res.status(400).json({
            success: false,
            error: {
                message: err.errors.map(e => e.message).join(', '),
                code: 'VALID_ERR'
            }
        });
    }

    if (err.name === 'SequelizeUniqueConstraintError') {
        return res.status(409).json({
            success: false,
            error: {
                message: 'Запись уже существует',
                code: 'CONFLICT'
            }
        });
    }

    // 4. Неизвестные ошибки (чтобы сервер не падал)
    return res.status(500).json({
        success: false,
        error: {
            message: 'Внутренняя ошибка сервера',
            code: 'INTERNAL_ERR'
        }
    });
};