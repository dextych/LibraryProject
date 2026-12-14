import { randomUUID } from 'crypto';

export const requestContext = (req, res, next) => {
    const suppliedId = req.get('x-request-id');
    req.id = suppliedId && /^[a-zA-Z0-9._:-]{1,100}$/.test(suppliedId) ? suppliedId : randomUUID();
    res.setHeader('X-Request-Id', req.id);
    next();
};

export const corsMiddleware = (config) => (req, res, next) => {
    const origin = req.get('origin');

    if (origin && !config.corsOrigins.includes(origin)) {
        return res.status(403).json({
            success: false,
            error: { code: 'CORS_ORIGIN_DENIED', message: 'Источник запроса не разрешен', requestId: req.id }
        });
    }

    if (origin) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Vary', 'Origin');
        res.setHeader('Access-Control-Allow-Credentials', 'true');
        res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,DELETE,OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization,X-Request-Id');
    }

    if (req.method === 'OPTIONS') return res.status(204).end();
    next();
};
