import { AppError } from './appError.js';

export const errorHandler = (err, req, res, next) => {
    if (res.headersSent) return next(err);

    console.error(JSON.stringify({
        level: 'error',
        requestId: req.id,
        message: 'request_failed',
        code: err.code || err.name,
        path: req.path,
        method: req.method,
        ...(process.env.NODE_ENV !== 'production' ? { errorType: err.name } : {})
    }));

    if (err instanceof AppError) {
        return res.status(err.statusCode).json({
            success: false,
            error: {
                message: err.message,
                code: err.code,
                ...(err.details ? { details: err.details } : {}),
                requestId: req.id
            }
        });
    }

    if (err.name === 'SequelizeValidationError') {
        return res.status(400).json({
            success: false,
            error: {
                message: 'Проверьте переданные данные',
                code: 'VALID_ERR',
                details: err.errors.map(error => ({ field: error.path, message: error.message })),
                requestId: req.id
            }
        });
    }

    if (err.name === 'SequelizeUniqueConstraintError' || err.name === 'SequelizeForeignKeyConstraintError') {
        return res.status(409).json({
            success: false,
            error: {
                message: err.name === 'SequelizeUniqueConstraintError'
                    ? 'Запись с такими данными уже существует'
                    : 'Нельзя изменить или удалить связанную запись',
                code: 'CONFLICT',
                requestId: req.id
            }
        });
    }

    if (err.type === 'entity.too.large') {
        return res.status(413).json({
            success: false,
            error: { message: 'Размер запроса превышает допустимый', code: 'PAYLOAD_TOO_LARGE', requestId: req.id }
        });
    }

    if (err.name === 'MulterError') {
        const tooLarge = err.code === 'LIMIT_FILE_SIZE';
        return res.status(tooLarge ? 413 : 400).json({
            success: false,
            error: { message: tooLarge ? 'Файл превышает лимит 5 МБ' : 'Не удалось принять файл', code: tooLarge ? 'PAYLOAD_TOO_LARGE' : 'UPLOAD_ERR', requestId: req.id }
        });
    }

    const statusCode = Number.isInteger(err.status) && err.status >= 400 && err.status < 500 ? err.status : 500;
    return res.status(statusCode).json({
        success: false,
        error: {
            message: statusCode === 500 ? 'Внутренняя ошибка сервера' : err.message,
            code: statusCode === 500 ? 'INTERNAL_ERR' : 'REQUEST_ERR',
            requestId: req.id
        }
    });
};
