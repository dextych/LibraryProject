import test from 'node:test';
import assert from 'node:assert/strict';
import { authMiddleware, requireRoles } from '../src/infrastructure/middleware/auth.js';

const invoke = async (middleware, { headers = {}, user } = {}) => {
    let forwardedError;
    let continued = false;
    await middleware({ headers, user }, {}, error => {
        forwardedError = error;
        if (!error) continued = true;
    });
    return { error: forwardedError, continued };
};

test('auth middleware rejects requests without an Authorization header', async () => {
    const result = await invoke(authMiddleware);
    assert.equal(result.error.statusCode, 401);
});

test('auth middleware rejects a non-Bearer authorization scheme', async () => {
    const result = await invoke(authMiddleware, { headers: { authorization: 'Basic token' } });
    assert.equal(result.error.statusCode, 401);
});

test('auth middleware rejects an empty Bearer token', async () => {
    const result = await invoke(authMiddleware, { headers: { authorization: 'Bearer   ' } });
    assert.equal(result.error.statusCode, 401);
});

test('auth middleware rejects a malformed token before looking up a user', async () => {
    const result = await invoke(authMiddleware, { headers: { authorization: 'Bearer not-a-jwt' } });
    assert.equal(result.error.statusCode, 401);
});

test('role middleware rejects unauthenticated requests', async () => {
    const result = await invoke(requireRoles('admin'));
    assert.equal(result.error.statusCode, 401);
});

for (const role of ['admin', 'logist', 'driver']) {
    test(`role middleware accepts the explicitly allowed ${role} role`, async () => {
        const result = await invoke(requireRoles(role), { user: { role } });
        assert.equal(result.continued, true);
        assert.equal(result.error, undefined);
    });
}

test('role middleware rejects a role that is not in the allowlist', async () => {
    const result = await invoke(requireRoles('admin', 'logist'), { user: { role: 'driver' } });
    assert.equal(result.error.statusCode, 403);
});
