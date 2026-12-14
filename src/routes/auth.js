import { login } from '../controllers/auth/login.js';
import { refresh } from '../controllers/auth/refresh.js';
import { logout } from '../controllers/auth/logout.js';
import { me } from '../controllers/auth/me.js';
import { loginRateLimit } from '../infrastructure/middleware/loginRateLimit.js';

export default [
    { path: '/auth/login', verb: 'post', handler: login, authedOnly: false, middleware: [loginRateLimit] },
    { path: '/auth/refresh', verb: 'post', handler: refresh, authedOnly: false },
    { path: '/auth/logout', verb: 'post', handler: logout, authedOnly: false },
    { path: '/auth/me', verb: 'get', handler: me, authedOnly: true }
];
