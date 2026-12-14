import { config, validateConfig } from '../../config/config.js';
import db from '../models/index.js';
import { runMigrations } from './migrations.js';
import { hashPassword } from '../services/user/passwordHelper.js';

const demoAccounts = [
    { email: 'logist.demo@logicore.test', name: 'Демо Логист', role: 'logist' },
    { email: 'driver.one@logicore.test', name: 'Илья Демонстрационный', role: 'driver' },
    { email: 'driver.two@logicore.test', name: 'Мария Демонстрационная', role: 'driver' }
];

const demoVehicles = [
    { plateNumber: 'ДЕМО001', make: 'КамАЗ', model: '5490', vehicleType: 'Тягач', capacityKg: 20000, volumeM3: 82, lengthM: 16.5, widthM: 2.5, heightM: 4, status: 'available' },
    { plateNumber: 'ДЕМО002', make: 'Volvo', model: 'FH', vehicleType: 'Тягач', capacityKg: 22000, volumeM3: 86, lengthM: 16.5, widthM: 2.5, heightM: 4, status: 'on_trip' },
    { plateNumber: 'ДЕМО003', make: 'ГАЗ', model: 'Валдай', vehicleType: 'Фургон', capacityKg: 5000, volumeM3: 35, lengthM: 7.5, widthM: 2.4, heightM: 3.2, status: 'available' }
];

const demoCargo = [
    { name: 'DEMO — Паллетированный груз', cargoType: 'Промышленное оборудование', weightKg: 5200, volumeM3: 24, declaredValue: 850000 },
    { name: 'DEMO — Упакованные продукты', cargoType: 'Продукты питания', weightKg: 2800, volumeM3: 18, declaredValue: 420000 }
];

const demoCounterparties = [
    { kind: 'company', name: 'DEMO — СеверТорг', contactName: 'Алексей Смирнов', phone: '+79990000001', email: 'north@example.test', address: 'Москва' },
    { kind: 'company', name: 'DEMO — ВолгаСнаб', contactName: 'Елена Иванова', phone: '+79990000002', email: 'volga@example.test', address: 'Казань' }
];

const ensureDemoUser = async (account, passwordHash, transaction) => {
    const [user, created] = await db.User.findOrCreate({
        where: { email: account.email },
        defaults: { ...account, passwordHash, isActive: true },
        transaction
    });
    if (user.role !== account.role) throw new Error(`Demo email ${account.email} is already used by a different role.`);
    if (!created) await user.update({ name: account.name, passwordHash, isActive: true }, { transaction });
    return user;
};

const ensureRecord = async (model, where, defaults, transaction) => {
    const [record] = await model.findOrCreate({ where, defaults, transaction });
    return record;
};

const geoFeature = coordinates => ({
    type: 'Feature',
    properties: { source: 'synthetic-demo' },
    geometry: { type: 'LineString', coordinates }
});

const tripFixtures = (now, refs) => [
    {
        tripNumber: 'DEMO-TRIP-001',
        status: 'completed',
        counterpartyGuid: refs.counterparties[0].guid, cargoGuid: refs.cargo[0].guid,
        vehicleGuid: refs.vehicles[0].guid, driverGuid: refs.drivers[0].guid,
        plannedStartAt: new Date(now - 5 * 86400000), plannedEndAt: new Date(now - 4 * 86400000),
        actualStartAt: new Date(now - 5 * 86400000 + 1800000), actualEndAt: new Date(now - 4 * 86400000),
        origin: { address: 'Москва, Красная площадь', latitude: 55.7539, longitude: 37.6208 },
        waypoint: { address: 'Тверь, центр города', latitude: 56.8587, longitude: 35.9176 },
        destination: { address: 'Тверь, промышленная зона', latitude: 56.8406, longitude: 35.9004 },
        routeCoordinates: [[37.6208, 55.7539], [37.2, 55.95], [36.5, 56.2], [35.9176, 56.8587], [35.9004, 56.8406]],
        plannedDistanceKm: 185, plannedDurationMinutes: 190, revenue: 76500, plannedFuelLiters: 58,
        actualDistanceKm: 193.4, actualFuelLiters: 62.7, notes: 'Синтетический завершённый рейс для демонстрации истории и отчётов.',
        expenses: [{ category: 'fuel', amount: 9200, comment: 'DEMO-TRIP-001: топливо' }, { category: 'toll', amount: 640, comment: 'DEMO-TRIP-001: платная дорога' }],
        arrivals: [new Date(now - 4 * 86400000 - 3600000), new Date(now - 4 * 86400000 - 1800000), new Date(now - 4 * 86400000)],
        events: ['started', 'actuals_updated', 'expense_added', 'stop_arrived', 'completed']
    },
    {
        tripNumber: 'DEMO-TRIP-002',
        status: 'in_progress',
        counterpartyGuid: refs.counterparties[1].guid, cargoGuid: refs.cargo[1].guid,
        vehicleGuid: refs.vehicles[1].guid, driverGuid: refs.drivers[1].guid,
        plannedStartAt: new Date(now - 2 * 3600000), plannedEndAt: new Date(now + 7 * 3600000),
        actualStartAt: new Date(now - 90 * 60000), actualEndAt: null,
        origin: { address: 'Казань, центр города', latitude: 55.7961, longitude: 49.1064 },
        waypoint: { address: 'Чебоксары, центр города', latitude: 56.1439, longitude: 47.2489 },
        destination: { address: 'Чебоксары, складская зона', latitude: 56.1322, longitude: 47.2519 },
        routeCoordinates: [[49.1064, 55.7961], [48.5, 55.9], [47.8, 56.05], [47.2489, 56.1439], [47.2519, 56.1322]],
        plannedDistanceKm: 155, plannedDurationMinutes: 150, revenue: 48200, plannedFuelLiters: 42,
        actualDistanceKm: 78.5, actualFuelLiters: null, notes: 'Синтетический активный рейс: внесите фактическое топливо и завершите его.',
        expenses: [{ category: 'fuel', amount: 4100, comment: 'DEMO-TRIP-002: первая заправка' }],
        arrivals: [new Date(now - 80 * 60000), null, null],
        events: ['started', 'actuals_updated', 'expense_added', 'stop_arrived']
    },
    {
        tripNumber: 'DEMO-TRIP-003',
        status: 'planned',
        counterpartyGuid: refs.counterparties[0].guid, cargoGuid: refs.cargo[2].guid,
        vehicleGuid: refs.vehicles[2].guid, driverGuid: refs.drivers[0].guid,
        plannedStartAt: new Date(now + 2 * 86400000), plannedEndAt: new Date(now + 2 * 86400000 + 3 * 3600000),
        actualStartAt: null, actualEndAt: null,
        origin: { address: 'Москва, Красная площадь', latitude: 55.7539, longitude: 37.6208 },
        waypoint: { address: 'Балашиха, центр города', latitude: 55.8094, longitude: 37.9581 },
        destination: { address: 'Владимир, центр города', latitude: 56.129, longitude: 40.4066 },
        routeCoordinates: [[37.6208, 55.7539], [37.9581, 55.8094], [38.7, 55.95], [39.5, 56.05], [40.4066, 56.129]],
        plannedDistanceKm: 190, plannedDurationMinutes: 180, revenue: 55800, plannedFuelLiters: 52,
        actualDistanceKm: null, actualFuelLiters: null, notes: 'Синтетический запланированный рейс с маршрутом на карте.',
        expenses: [], arrivals: [null, null, null], events: []
    },
    {
        tripNumber: 'DEMO-TRIP-004',
        status: 'cancelled',
        counterpartyGuid: refs.counterparties[1].guid, cargoGuid: refs.cargo[1].guid,
        vehicleGuid: refs.vehicles[2].guid, driverGuid: refs.drivers[1].guid,
        plannedStartAt: new Date(now - 10 * 86400000), plannedEndAt: new Date(now - 10 * 86400000 + 4 * 3600000),
        actualStartAt: null, actualEndAt: null,
        origin: { address: 'Казань, центр города', latitude: 55.7961, longitude: 49.1064 },
        waypoint: null,
        destination: { address: 'Самара, центр города', latitude: 53.1959, longitude: 50.1002 },
        routeCoordinates: null, plannedDistanceKm: null, plannedDurationMinutes: null,
        revenue: 38000, plannedFuelLiters: 34, actualDistanceKm: null, actualFuelLiters: null,
        notes: 'Синтетический отменённый рейс для проверки фильтра статусов.',
        expenses: [], arrivals: [null, null], events: ['cancelled']
    }
];

const seedDemoData = async () => {
    if (config.env !== 'development' || process.env.DEMO_SEED !== 'true') {
        throw new Error('Demo seed is disabled. Set NODE_ENV=development and DEMO_SEED=true to run it.');
    }
    if (config.db.name && /prod(uction)?/i.test(config.db.name)) throw new Error('Refusing to seed a database whose name contains "prod".');

    const demoPassword = process.env.DEMO_PASSWORD;
    if (demoPassword && (demoPassword.length < 12 || Buffer.byteLength(demoPassword, 'utf8') > 72)) {
        throw new Error('DEMO_PASSWORD must contain at least 12 characters and no more than 72 bytes.');
    }
    const passwordHash = demoPassword ? await hashPassword(demoPassword) : null;
    const now = Date.now();

    await db.sequelize.transaction(async transaction => {
        const admin = await db.User.findOne({ where: { role: 'admin', isActive: true }, transaction });
        if (!admin) throw new Error('Create an active administrator before seeding synthetic data.');

        let demoUsers = [];
        if (passwordHash) {
            for (const account of demoAccounts) demoUsers.push(await ensureDemoUser(account, passwordHash, transaction));
        }

        const vehicles = [];
        for (const item of demoVehicles) vehicles.push(await ensureRecord(db.Vehicle, { plateNumber: item.plateNumber }, item, transaction));

        const counterparties = [];
        for (const item of demoCounterparties) counterparties.push(await ensureRecord(db.Counterparty, { name: item.name }, item, transaction));

        const cargo = [];
        cargo.push(await ensureRecord(db.Cargo, { name: demoCargo[0].name, counterpartyGuid: counterparties[0].guid }, { ...demoCargo[0], counterpartyGuid: counterparties[0].guid }, transaction));
        cargo.push(await ensureRecord(db.Cargo, { name: demoCargo[1].name, counterpartyGuid: counterparties[1].guid }, { ...demoCargo[1], counterpartyGuid: counterparties[1].guid }, transaction));
        cargo.push(await ensureRecord(db.Cargo, { name: demoCargo[1].name, counterpartyGuid: counterparties[0].guid }, { ...demoCargo[1], counterpartyGuid: counterparties[0].guid }, transaction));

        const driverUsers = passwordHash ? [demoUsers[1], demoUsers[2]] : [null, null];
        const driverDefaults = [
            { fullName: 'Илья Демонстрационный', licenseNumber: 'DEMO-DRV-001', licenseCategories: ['C', 'E'], experienceYears: 8, phone: '+79990000011', status: 'available', userGuid: driverUsers[0]?.guid || null },
            { fullName: 'Мария Демонстрационная', licenseNumber: 'DEMO-DRV-002', licenseCategories: ['C', 'E'], experienceYears: 6, phone: '+79990000012', status: 'on_trip', userGuid: driverUsers[1]?.guid || null }
        ];
        const drivers = [];
        for (const item of driverDefaults) {
            const [driver, created] = await db.Driver.findOrCreate({ where: { licenseNumber: item.licenseNumber }, defaults: item, transaction });
            if (!created) {
                const updates = {
                    fullName: item.fullName,
                    licenseCategories: item.licenseCategories,
                    experienceYears: item.experienceYears,
                    phone: item.phone
                };
                if (item.userGuid && !driver.userGuid) updates.userGuid = item.userGuid;
                await driver.update(updates, { transaction });
            }
            if (item.userGuid && driver.userGuid !== item.userGuid) throw new Error(`Demo driver ${item.licenseNumber} is linked to another account.`);
            drivers.push(driver);
        }

        const refs = { vehicles, cargo, counterparties, drivers };
        for (const fixture of tripFixtures(now, refs)) {
            const origin = fixture.origin;
            const destination = fixture.destination;
            const stops = [origin, ...(fixture.waypoint ? [fixture.waypoint] : []), destination];
            const routeGeometry = fixture.routeCoordinates ? geoFeature(fixture.routeCoordinates) : null;
            const [trip, tripCreated] = await db.Trip.findOrCreate({
                where: { tripNumber: fixture.tripNumber },
                defaults: {
                    tripNumber: fixture.tripNumber,
                    counterpartyGuid: fixture.counterpartyGuid,
                    cargoGuid: fixture.cargoGuid,
                    vehicleGuid: fixture.vehicleGuid,
                    driverGuid: fixture.driverGuid,
                    createdByGuid: admin.guid,
                    status: fixture.status,
                    plannedStartAt: fixture.plannedStartAt,
                    plannedEndAt: fixture.plannedEndAt,
                    actualStartAt: fixture.actualStartAt,
                    actualEndAt: fixture.actualEndAt,
                    originAddress: origin.address,
                    originLatitude: origin.latitude,
                    originLongitude: origin.longitude,
                    destinationAddress: destination.address,
                    destinationLatitude: destination.latitude,
                    destinationLongitude: destination.longitude,
                    plannedDistanceKm: fixture.plannedDistanceKm,
                    plannedDurationMinutes: fixture.plannedDurationMinutes,
                    routeGeometry,
                    routeProvider: routeGeometry ? 'synthetic-demo' : null,
                    routeCalculatedAt: routeGeometry ? fixture.plannedStartAt : null,
                    revenue: fixture.revenue,
                    plannedFuelLiters: fixture.plannedFuelLiters,
                    actualDistanceKm: fixture.actualDistanceKm,
                    actualFuelLiters: fixture.actualFuelLiters,
                    notes: fixture.notes
                },
                transaction
            });
            if (!tripCreated && fixture.tripNumber === 'DEMO-TRIP-003' && trip.cargoGuid === refs.cargo[0].guid) {
                await trip.update({ cargoGuid: fixture.cargoGuid }, { transaction });
            }

            for (let index = 0; index < stops.length; index += 1) {
                const stop = stops[index];
                const stopType = index === 0 ? 'origin' : index === stops.length - 1 ? 'destination' : 'waypoint';
                await ensureRecord(db.TripStop, { tripGuid: trip.guid, orderIndex: index }, {
                    tripGuid: trip.guid,
                    orderIndex: index,
                    stopType,
                    name: stopType === 'waypoint' ? stop.address.split(',')[0] : null,
                    address: stop.address,
                    latitude: stop.latitude,
                    longitude: stop.longitude,
                    isConfirmed: true,
                    plannedArrivalAt: new Date(fixture.plannedStartAt.getTime() + index * 45 * 60000),
                    actualArrivalAt: fixture.arrivals[index] || null
                }, transaction);
            }

            for (const expense of fixture.expenses) {
                await ensureRecord(db.TripExpense, { tripGuid: trip.guid, comment: expense.comment }, {
                    tripGuid: trip.guid,
                    createdByGuid: (fixture.driverGuid === refs.drivers[0].guid ? driverUsers[0] : driverUsers[1])?.guid || admin.guid,
                    category: expense.category,
                    amount: expense.amount,
                    spentAt: fixture.actualStartAt || fixture.plannedStartAt,
                    comment: expense.comment
                }, transaction);
            }

            const eventDefinitions = {
                started: { oldStatus: 'planned', newStatus: 'in_progress', comment: `${fixture.tripNumber}: старт` },
                actuals_updated: { oldStatus: 'in_progress', newStatus: 'in_progress', comment: `${fixture.tripNumber}: фактические показатели` },
                expense_added: { oldStatus: fixture.status, newStatus: fixture.status, comment: `${fixture.tripNumber}: расход внесён` },
                stop_arrived: { oldStatus: fixture.status, newStatus: fixture.status, comment: `${fixture.tripNumber}: прибытие в точку` },
                completed: { oldStatus: 'in_progress', newStatus: 'completed', comment: `${fixture.tripNumber}: рейс завершён` },
                cancelled: { oldStatus: 'planned', newStatus: 'cancelled', comment: `${fixture.tripNumber}: рейс отменён` }
            };
            const eventTypes = ['created', ...fixture.events];
            for (const eventType of eventTypes) {
                const event = eventDefinitions[eventType] || { oldStatus: null, newStatus: 'planned', comment: `${fixture.tripNumber}: создан синтетический рейс` };
                const assignedDriverUser = fixture.driverGuid === refs.drivers[0].guid ? driverUsers[0] : driverUsers[1];
                await ensureRecord(db.TripEvent, { tripGuid: trip.guid, eventType, comment: event.comment }, {
                    tripGuid: trip.guid,
                    actorGuid: eventType === 'started' || eventType === 'actuals_updated' || eventType === 'stop_arrived'
                        ? (assignedDriverUser?.guid || admin.guid)
                        : (demoUsers.find(user => user.role === 'logist')?.guid || admin.guid),
                    eventType,
                    oldStatus: event.oldStatus,
                    newStatus: event.newStatus,
                    comment: event.comment,
                    metadata: { synthetic: true, source: 'DEMO_SEED' }
                }, transaction);
            }
        }

        console.info(JSON.stringify({
            level: 'info', event: 'synthetic_demo_data_seeded',
            accountsCreatedOrRefreshed: passwordHash ? demoAccounts.map(({ email, role }) => ({ email, role })) : [],
            accountsSkipped: !passwordHash,
            vehicles: demoVehicles.length, drivers: driverDefaults.length, cargo: demoCargo.length,
            counterparties: demoCounterparties.length, trips: 4
        }));
    });
};

try {
    validateConfig();
    await db.sequelize.authenticate();
    await runMigrations();
    await seedDemoData();
} catch (error) {
    console.error(error.message);
    process.exitCode = 1;
} finally {
    await db.sequelize.close();
}
