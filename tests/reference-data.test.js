import test from 'node:test';
import assert from 'node:assert/strict';
import db from '../src/models/index.js';
import { AppError } from '../src/infrastructure/errors/appError.js';
import { referenceDataService } from '../src/services/referenceDataService.js';
import { referenceRepository } from '../src/repositories/reference/index.js';

const counterpartyGuid = '11111111-1111-4111-8111-111111111111';
const cargoInput = {
    counterpartyGuid,
    name: 'Паллетированный груз',
    cargoType: 'Оборудование',
    weightKg: '1200.5',
    volumeM3: 8
};

test('creates cargo only after validating an active counterparty and normalizes its measures', async t => {
    t.mock.method(db.Counterparty, 'findByPk', async () => ({ guid: counterpartyGuid, isArchived: false }));
    let captured;
    t.mock.method(referenceRepository, 'create', async (type, values) => {
        captured = { type, values };
        return values;
    });

    await referenceDataService.create('cargo', cargoInput);
    assert.equal(captured.type, 'cargo');
    assert.equal(captured.values.counterpartyGuid, counterpartyGuid);
    assert.equal(captured.values.weightKg, 1200.5);
    assert.equal(captured.values.volumeM3, 8);
});

test('rejects new cargo without a counterparty', async () => {
    await assert.rejects(() => referenceDataService.create('cargo', {
        name: 'Без контрагента', weightKg: 1, volumeM3: 1
    }), error => error instanceof AppError && error.code === 'VALID_ERR');
});

test('rejects invalid, nonexistent or archived counterparties when creating cargo', async t => {
    t.mock.method(db.Counterparty, 'findByPk', async guid => guid === counterpartyGuid
        ? { guid, isArchived: true }
        : null);

    await assert.rejects(() => referenceDataService.create('cargo', { ...cargoInput, counterpartyGuid: 'bad-id' }), error => error.code === 'VALID_ERR');
    await assert.rejects(() => referenceDataService.create('cargo', { ...cargoInput, counterpartyGuid: '99999999-9999-4999-8999-999999999999' }), error => error.code === 'VALID_ERR');
    await assert.rejects(() => referenceDataService.create('cargo', cargoInput), error => error.code === 'VALID_ERR');
});

test('rejects invalid cargo measurements and unknown reference fields', async t => {
    t.mock.method(db.Counterparty, 'findByPk', async () => ({ guid: counterpartyGuid, isArchived: false }));
    t.mock.method(referenceRepository, 'create', async () => { throw new Error('repository should not run'); });

    await assert.rejects(() => referenceDataService.create('cargo', { ...cargoInput, weightKg: -1 }), error => error.code === 'VALID_ERR');
    await assert.rejects(() => referenceDataService.create('cargo', { ...cargoInput, unexpected: true }), error => error.code === 'VALID_ERR');
});

test('available cargo query filters by counterparty and excludes all active-trip assignments', async t => {
    const activeCargoGuid = '22222222-2222-4222-8222-222222222222';
    let tripQuery;
    let referenceQuery;
    t.mock.method(db.Trip, 'findAll', async options => {
        tripQuery = options;
        return [{ cargoGuid: activeCargoGuid }, { cargoGuid: activeCargoGuid }];
    });
    t.mock.method(referenceRepository, 'list', async (type, options) => {
        referenceQuery = { type, options };
        return { items: [], total: 0 };
    });

    await referenceDataService.list('cargo', {
        limit: '100', counterpartyGuid, availableForTrip: 'true',
        excludeTripGuid: '33333333-3333-4333-8333-333333333333'
    });

    assert.equal(referenceQuery.type, 'cargo');
    assert.equal(referenceQuery.options.filters.counterpartyGuid, counterpartyGuid);
    assert.deepEqual(referenceQuery.options.filters.guid[Object.getOwnPropertySymbols(referenceQuery.options.filters.guid)[0]], [activeCargoGuid]);
    assert.equal(tripQuery.where.guid[Object.getOwnPropertySymbols(tripQuery.where.guid)[0]], '33333333-3333-4333-8333-333333333333');
    assert.equal(referenceQuery.options.include[0].as, 'counterparty');
});

test('rejects malformed counterparty and excluded-trip identifiers in cargo searches', async () => {
    await assert.rejects(() => referenceDataService.list('cargo', { counterpartyGuid: 'invalid' }), error => error.code === 'VALID_ERR');
    await assert.rejects(() => referenceDataService.list('cargo', { availableForTrip: 'true', excludeTripGuid: 'invalid' }), error => error.code === 'VALID_ERR');
});
