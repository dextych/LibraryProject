import { reportHandlers } from '../controllers/reports/handlers.js';

const managers = ['admin', 'logist'];
export default [
    { path: '/reports/dashboard', verb: 'get', handler: reportHandlers.dashboard, authedOnly: true, roles: managers },
    { path: '/reports/trips', verb: 'get', handler: reportHandlers.trips, authedOnly: true, roles: managers },
    { path: '/reports/trips.xlsx', verb: 'get', handler: reportHandlers.xlsx, authedOnly: true, roles: managers },
    { path: '/reports/trips.pdf', verb: 'get', handler: reportHandlers.pdf, authedOnly: true, roles: managers }
];
