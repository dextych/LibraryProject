import test from 'node:test';
import assert from 'node:assert/strict';
import db from '../src/models/index.js';
import { AppError } from '../src/infrastructure/errors/appError.js';
import { tripRepository } from '../src/repositories/trip/index.js';
import { assertCargoAssignmentAllowed, ensureAccess, normalizeTripInput, tripService } from '../src/services/tripService.js';

const ids = {
    counterpartyGuid: '11111111-1111-4111-8111-111111111111',
    cargoGuid: '22222222-2222-4222-8222-222222222222',
    vehicleGuid: '33333333-3333-4333-8333-333333333333',
    driverGuid: '44444444-4444-4444-8444-444444444444'
};

const validTrip = overrides => ({
    ...ids,
    plannedStartAt: '2026-12-15T08:00:00.000Z',
    plannedEndAt: '2026-12-15T18:00:00.000Z',
    origin: { address: 'Москва', latitude: 55.75, longitude: 37.61 },
    destination: { address: 'Тверь', latitude: 56.86, longitude: 35.92 },
    ...overrides
});

const expectValidationError = (callback, expectedCode = 'VALID_ERR') => {
    assert.throws(callback, error => error instanceof AppError && error.code === expectedCode);
};

test('normalizes a valid trip, coordinates, decimal values, notes and stops', () => {
    const result = normalizeTripInput(validTrip({
        revenue: '12500.50', plannedFuelLiters: 42,
        notes: '  Срочная доставка  ',
        stops: [{ address: 'Клин', latitude: '56.33', longitude: '36.73', comment: '  отдых  ', stopType: 'rest' }]
    }));

    assert.ok(result.plannedStartAt instanceof Date);
    assert.equal(result.revenue, 12500.5);
    assert.equal(result.plannedFuelLiters, 42);
    assert.equal(result.notes, 'Срочная доставка');
    assert.deepEqual(result.stops[0], {
        address: 'Клин', latitude: 56.33, longitude: 36.73,
        name: null, comment: 'отдых', stopType: 'rest', isSuggested: false, providerPlaceId: null
    });
});

test('allows optional fields to be omitted and normalizes stops to an empty list', () => {
    const result = normalizeTripInput(validTrip({}));
    assert.deepEqual(result.stops, []);
    assert.equal(result.revenue, null);
    assert.equal(result.plannedFuelLiters, null);
});

test('rejects a non-object request and unknown fields', () => {
    expectValidationError(() => normalizeTripInput(null));
    expectValidationError(() => normalizeTripInput(validTrip({ unexpected: true })));
});

test('requires valid UUIDs for the counterparty, cargo, vehicle and driver', () => {
    for (const field of Object.keys(ids)) {
        expectValidationError(() => normalizeTripInput(validTrip({ [field]: 'bad-id' })));
        expectValidationError(() => normalizeTripInput(validTrip({ [field]: undefined })));
    }
});

test('rejects invalid dates and an end time that is not after the start', () => {
    expectValidationError(() => normalizeTripInput(validTrip({ plannedStartAt: 'invalid' })));
    expectValidationError(() => normalizeTripInput(validTrip({ plannedEndAt: 'invalid' })));
    expectValidationError(() => normalizeTripInput(validTrip({ plannedEndAt: '2026-12-15T08:00:00.000Z' })));
});

test('rejects missing addresses and addresses longer than the supported limit', () => {
    expectValidationError(() => normalizeTripInput(validTrip({ origin: { address: ' ' } })));
    expectValidationError(() => normalizeTripInput(validTrip({ destination: { address: 'x'.repeat(301) } })));
});

test('rejects out-of-range, non-numeric and incomplete coordinates', () => {
    expectValidationError(() => normalizeTripInput(validTrip({ origin: { address: 'A', latitude: 91, longitude: 1 } })));
    expectValidationError(() => normalizeTripInput(validTrip({ destination: { address: 'B', latitude: 1, longitude: -181 } })));
    expectValidationError(() => normalizeTripInput(validTrip({ origin: { address: 'A', latitude: 'north', longitude: 1 } })));
    expectValidationError(() => normalizeTripInput(validTrip({ origin: { address: 'A', latitude: 55 } })));
});

test('rejects invalid stop lists, stop types, comments and more than 30 stops', () => {
    expectValidationError(() => normalizeTripInput(validTrip({ stops: 'Клин' })));
    expectValidationError(() => normalizeTripInput(validTrip({ stops: Array.from({ length: 31 }, () => ({ address: 'Клин' })) })));
    expectValidationError(() => normalizeTripInput(validTrip({ stops: [{ address: 'Клин', stopType: 'depot' }] })));
    expectValidationError(() => normalizeTripInput(validTrip({ stops: [{ address: 'Клин', comment: {} }] })));
});

test('rejects negative or non-numeric financial and fuel values', () => {
    expectValidationError(() => normalizeTripInput(validTrip({ revenue: -1 })));
    expectValidationError(() => normalizeTripInput(validTrip({ plannedFuelLiters: 'many' })));
});

test('rejects invalid actual mileage and fuel payloads before database access', async () => {
    const guid = '77777777-7777-4777-8777-777777777777';
    for (const payload of [null, [], {}, { actualDistanceKm: -1 }, { actualFuelLiters: 'unknown' }, { unexpected: 1 }]) {
        await assert.rejects(() => tripService.updateActuals(guid, payload, { role: 'driver', guid: 'user-id' }), error => error.code === 'VALID_ERR');
    }
});

test('rejects invalid expense category, amount, date, comment and extra fields before database access', async () => {
    const guid = '77777777-7777-4777-8777-777777777777';
    const base = { category: 'fuel', amount: 10 };
    for (const payload of [
        null,
        { ...base, category: 'gift' },
        { ...base, amount: 0 },
        { ...base, amount: -1 },
        { ...base, spentAt: 'not-a-date' },
        { ...base, comment: 'x'.repeat(501) },
        { ...base, extra: true }
    ]) {
        await assert.rejects(() => tripService.addExpense(guid, payload, { role: 'driver', guid: 'user-id' }), error => error.code === 'VALID_ERR');
    }
});

test('driver can open only a trip assigned to the linked driver profile', async t => {
    const profileGuid = '55555555-5555-4555-8555-555555555555';
    t.mock.method(db.Driver, 'findOne', async () => ({ guid: profileGuid }));
    await assert.doesNotReject(() => ensureAccess({ driverGuid: profileGuid }, { role: 'driver', guid: 'user-id' }));
    await assert.rejects(() => ensureAccess({ driverGuid: '66666666-6666-4666-8666-666666666666' }, { role: 'driver', guid: 'user-id' }), error => error.code === 'NOT_FOUND');
});

test('driver without a linked profile cannot open a trip', async t => {
    t.mock.method(db.Driver, 'findOne', async () => null);
    await assert.rejects(() => ensureAccess({ driverGuid: ids.driverGuid }, { role: 'driver', guid: 'user-id' }), error => error.code === 'NOT_FOUND');
});

test('administrators and logisticians can access trips without a driver profile lookup', async t => {
    t.mock.method(db.Driver, 'findOne', async () => { throw new Error('driver lookup should not run'); });
    for (const role of ['admin', 'logist']) {
        await assert.doesNotReject(() => ensureAccess({ driverGuid: ids.driverGuid }, { role, guid: 'manager-id' }));
    }
});

test('driver trip list is scoped to the linked driver profile', async t => {
    const profileGuid = '55555555-5555-4555-8555-555555555555';
    let captured;
    t.mock.method(db.Driver, 'findOne', async () => ({ guid: profileGuid }));
    t.mock.method(tripRepository, 'list', async query => { captured = query; return { items: [], total: 0 }; });

    await tripService.list({ limit: '50', search: '  Москва  ' }, { role: 'driver', guid: 'user-id' });
    assert.equal(captured.driverGuid, profileGuid);
    assert.equal(captured.limit, 50);
    assert.equal(captured.search, 'Москва');
});

test('driver without a linked profile receives an empty trip list', async t => {
    let repositoryCalled = false;
    t.mock.method(db.Driver, 'findOne', async () => null);
    t.mock.method(tripRepository, 'list', async () => { repositoryCalled = true; return { items: [], total: 0 }; });

    const result = await tripService.list({}, { role: 'driver', guid: 'user-id' });
    assert.deepEqual(result, { items: [], total: 0, page: 1, limit: 25 });
    assert.equal(repositoryCalled, false);
});

test('administrators and logisticians receive an unscoped trip list', async t => {
    const queries = [];
    t.mock.method(tripRepository, 'list', async query => { queries.push(query); return { items: [], total: 0 }; });
    for (const role of ['admin', 'logist']) await tripService.list({}, { role, guid: 'manager-id' });
    assert.equal(queries.length, 2);
    assert.ok(queries.every(query => query.driverGuid === undefined));
});

test('trip list rejects unknown statuses and inverted date ranges', async () => {
    await assert.rejects(() => tripService.list({ status: 'unknown' }, { role: 'admin' }), error => error.code === 'VALID_ERR');
    await assert.rejects(() => tripService.list({ from: '2026-12-20', to: '2026-12-10' }, { role: 'logist' }), error => error.code === 'VALID_ERR');
});

test('accepts a free cargo assigned to the selected counterparty', () => {
    assert.doesNotThrow(() => assertCargoAssignmentAllowed({ counterpartyGuid: ids.counterpartyGuid }, ids.counterpartyGuid));
});

test('rejects cargo assigned to another counterparty', () => {
    expectValidationError(() => assertCargoAssignmentAllowed({ counterpartyGuid: ids.counterpartyGuid }, ids.driverGuid), 'CONFLICT');
});

test('rejects cargo already reserved by a planned or in-progress trip', () => {
    for (const status of ['planned', 'in_progress']) {
        expectValidationError(() => assertCargoAssignmentAllowed(
            { counterpartyGuid: ids.counterpartyGuid }, ids.counterpartyGuid,
            { tripNumber: `TEST-${status}`, status }
        ), 'CONFLICT');
    }
});
