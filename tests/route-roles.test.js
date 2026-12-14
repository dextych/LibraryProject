import test from 'node:test';
import assert from 'node:assert/strict';
import authRoutes from '../src/routes/auth.js';
import userRoutes from '../src/routes/users.js';
import referenceRoutes from '../src/routes/references.js';
import tripRoutes from '../src/routes/trips.js';
import reportRoutes from '../src/routes/reports.js';

const roles = ['admin', 'logist', 'driver'];
const allRoutes = [...authRoutes, ...userRoutes, ...referenceRoutes, ...tripRoutes, ...reportRoutes];
const routeLabel = route => `${route.verb.toUpperCase()} ${route.path}`;

test('all route definitions have a handler and valid role configuration', () => {
    for (const route of allRoutes) {
        assert.equal(typeof route.handler, 'function', `${routeLabel(route)} handler`);
        assert.equal(typeof route.authedOnly, 'boolean', `${routeLabel(route)} authentication setting`);
        if (route.roles) {
            assert.ok(route.authedOnly, `${routeLabel(route)} must require authentication`);
            assert.ok(route.roles.length > 0, `${routeLabel(route)} must have at least one allowed role`);
            assert.ok(route.roles.every(role => roles.includes(role)), `${routeLabel(route)} has an unknown role`);
        }
    }
});

test('user administration is restricted to administrators', () => {
    for (const route of userRoutes) assert.deepEqual(route.roles, ['admin'], routeLabel(route));
});

test('reference and report management is available to administrators and logisticians only', () => {
    for (const route of [...referenceRoutes, ...reportRoutes]) {
        assert.deepEqual(route.roles, ['admin', 'logist'], routeLabel(route));
    }
});

test('drivers may read and execute assigned-trip workflows but cannot create or manage trips', () => {
    const driverActions = new Set([
        'GET /trips', 'GET /trips/:guid', 'POST /trips/:guid/start',
        'PATCH /trips/:guid/actuals', 'POST /trips/:guid/checkpoints',
        'POST /trips/:guid/expenses', 'POST /trips/:guid/complete',
        'POST /trips/:guid/attachments', 'GET /trips/:guid/attachments/:attachmentGuid'
    ]);
    for (const route of tripRoutes) {
        const label = routeLabel(route);
        const driverCanReachRoute = route.authedOnly && (!route.roles || route.roles.includes('driver'));
        assert.equal(driverCanReachRoute, driverActions.has(label), label);
    }
});

test('every API route enforces the expected role set for each of the three roles', () => {
    for (const route of allRoutes) {
        const label = routeLabel(route);
        let expected;
        if (userRoutes.includes(route)) expected = ['admin'];
        else if (referenceRoutes.includes(route) || reportRoutes.includes(route)) expected = ['admin', 'logist'];
        else if (tripRoutes.includes(route) && route.roles) expected = ['admin', 'logist'];
        else expected = undefined;

        assert.deepEqual(route.roles, expected, label);
        const actualAllowed = roles.filter(role => !route.roles || route.roles.includes(role));
        assert.deepEqual(actualAllowed, expected || roles, label);
    }
});

test('login, refresh and logout are public while the current-user endpoint is authenticated', () => {
    for (const route of authRoutes) {
        assert.equal(route.authedOnly, route.path === '/auth/me', routeLabel(route));
    }
});
