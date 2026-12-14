import express from 'express';
import authRoutes from './auth.js';
import userRoutes from './users.js';
import referenceRoutes from './references.js';
import tripRoutes from './trips.js';
import reportRoutes from './reports.js';
import { authMiddleware, requireRoles } from '../infrastructure/middleware/auth.js';

const router = express.Router();

const registerRoutes = (routeGroups) => {
    routeGroups.flat().forEach(route => {
        const { path, verb, handler, authedOnly, roles } = route;
        const middleware = [];
        if (authedOnly) middleware.push(authMiddleware);
        if (roles?.length) middleware.push(requireRoles(...roles));
        middleware.push(...(route.middleware || []));
        router[verb](path, ...middleware, handler);
    });
};

registerRoutes([authRoutes, userRoutes, referenceRoutes, tripRoutes, reportRoutes]);

export default router;
