import dotenv from 'dotenv';

dotenv.config();

const readNumber = (value, fallback) => {
    const parsed = Number(value);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};

const corsOrigins = (process.env.CORS_ORIGINS || 'http://localhost:5173,http://127.0.0.1:5173')
    .split(',')
    .map(origin => origin.trim())
    .filter(Boolean);

export const config = {
    env: process.env.NODE_ENV || 'development',
    port: readNumber(process.env.PORT, 3000),
    frontendUrl: process.env.FRONTEND_URL || 'http://localhost:5173',
    corsOrigins,
    bodyLimit: process.env.BODY_LIMIT || '1mb',
    db: {
        url: process.env.DATABASE_URL,
        host: process.env.DB_HOST || '127.0.0.1',
        port: readNumber(process.env.DB_PORT, 5432),
        name: process.env.DB_NAME,
        user: process.env.DB_USER,
        password: process.env.DB_PASSWORD,
        ssl: process.env.DB_SSL === 'true'
    },
    jwt: {
        secret: process.env.JWT_SECRET,
        refreshSecret: process.env.JWT_REFRESH_SECRET,
        accessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN || process.env.JWT_EXPIRES_IN || '15m',
        refreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '7d'
    },
    maps: {
        apiKey: process.env.ORS_API_KEY,
        apiBaseUrl: process.env.ORS_API_BASE_URL || 'https://api.heigit.org',
        geocodeCountry: process.env.ORS_GEOCODE_COUNTRY || 'RU',
        timeoutMs: readNumber(process.env.MAPS_API_TIMEOUT_MS, 12000)
    },
    bootstrapAdmin: {
        name: process.env.BOOTSTRAP_ADMIN_NAME,
        email: process.env.BOOTSTRAP_ADMIN_EMAIL,
        password: process.env.BOOTSTRAP_ADMIN_PASSWORD
    }
};

export function validateConfig() {
    const missing = [];
    const invalid = [];
    if (!config.db.url && (!config.db.name || !config.db.user || !config.db.password)) {
        missing.push('DATABASE_URL or DB_NAME, DB_USER and DB_PASSWORD');
    }
    if (!config.jwt.secret) missing.push('JWT_SECRET');
    if (!config.jwt.refreshSecret) missing.push('JWT_REFRESH_SECRET');
    if (config.jwt.secret && config.jwt.secret.length < 32) invalid.push('JWT_SECRET must be at least 32 characters');
    if (config.jwt.refreshSecret && config.jwt.refreshSecret.length < 32) invalid.push('JWT_REFRESH_SECRET must be at least 32 characters');
    if (missing.length || invalid.length) {
        throw new Error([missing.length ? `Missing required environment settings: ${missing.join(', ')}` : null, ...invalid].filter(Boolean).join('; '));
    }
}
