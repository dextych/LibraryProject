import http from 'http';
import express from 'express';
import { config, validateConfig } from './config/config.js';
import db from './src/models/index.js';
import routes from './src/routes/index.js';
import { runMigrations } from './src/infrastructure/migrations.js';
import { ensureInitialAdmin } from './src/services/user/bootstrapAdminService.js';
import { errorHandler } from './src/infrastructure/errors/errorHandler.js';
import { corsMiddleware, requestContext } from './src/infrastructure/middleware/requestContext.js';

const app = express();
app.disable('x-powered-by');
app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
});
app.use(requestContext);
app.use(corsMiddleware(config));
app.use(express.json({ limit: config.bodyLimit }));

app.get('/', (req, res) => {
    res.json({ success: true, data: { name: 'LogiCore API', status: 'ok' }, requestId: req.id });
});

app.get('/api/health', (req, res) => {
    res.json({ success: true, data: { status: 'ok' }, requestId: req.id });
});

app.use('/api', routes);
app.use((req, res) => {
    res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Маршрут не найден', requestId: req.id }
    });
});
app.use(errorHandler);

validateConfig();
await db.sequelize.authenticate();
console.info(JSON.stringify({ level: 'info', event: 'database_connected' }));
await runMigrations();
await ensureInitialAdmin();

const server = http.createServer(app);
server.listen(config.port, () => {
    console.info(JSON.stringify({ level: 'info', event: 'server_listening', port: config.port }));
});

const shutdown = async (signal) => {
    console.info(JSON.stringify({ level: 'info', event: 'server_shutdown', signal }));
    server.close(async () => {
        await db.sequelize.close();
        process.exit(0);
    });
};

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
