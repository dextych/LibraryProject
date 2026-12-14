export class AppError extends Error {
    constructor(message, code = 'INTERNAL_ERR', statusCode = 500, details = undefined) {
        super(message);
        this.code = code;
        this.statusCode = statusCode;
        this.details = details;
        this.isOperational = true;
        Error.captureStackTrace(this, this.constructor);
    }
}
