import db from '#db';
import { Op } from 'sequelize';

const tripIncludes = [
    { model: db.Counterparty, as: 'counterparty' },
    { model: db.Cargo, as: 'cargo' },
    { model: db.Vehicle, as: 'vehicle' },
    { model: db.Driver, as: 'driver' },
    { model: db.TripStop, as: 'stops', separate: true, order: [['orderIndex', 'ASC']] },
    { model: db.TripEvent, as: 'events', separate: true, order: [['createdAt', 'ASC']], include: [{ model: db.User, as: 'actor', attributes: ['guid', 'name'] }] },
    { model: db.TripExpense, as: 'expenses', separate: true, order: [['spentAt', 'ASC']] },
    { model: db.TripAttachment, as: 'attachments', separate: true, order: [['createdAt', 'DESC']], attributes: ['guid', 'fileName', 'mimeType', 'fileSize', 'createdAt', 'uploadedByGuid'] }
];

export const tripRepository = {
    withTransaction(callback) {
        return db.sequelize.transaction(callback);
    },

    findDriverProfile(userGuid) {
        return db.Driver.findOne({ where: { userGuid, isArchived: false } });
    },

    findResource(modelName, guid, options = {}) {
        return db[modelName].findByPk(guid, options);
    },

    findTripRecord(guid, options = {}) {
        return db.Trip.findByPk(guid, options);
    },

    findCargoAssignment(cargoGuid, excludeTripGuid, transaction) {
        const where = { cargoGuid, status: { [Op.in]: ['planned', 'in_progress'] } };
        if (excludeTripGuid) where.guid = { [Op.ne]: excludeTripGuid };
        return db.Trip.findOne({ where, attributes: ['tripNumber'], transaction });
    },

    findResourceScheduleConflict(values, excludeTripGuid, transaction) {
        const where = {
            status: { [Op.in]: ['planned', 'in_progress'] },
            plannedStartAt: { [Op.lt]: values.plannedEndAt },
            plannedEndAt: { [Op.gt]: values.plannedStartAt },
            [Op.or]: [
                { vehicleGuid: values.vehicleGuid },
                { driverGuid: values.driverGuid }
            ]
        };
        if (excludeTripGuid) where.guid = { [Op.ne]: excludeTripGuid };
        return db.Trip.findOne({ where, attributes: ['guid', 'tripNumber'], transaction });
    },

    findStops(where, options = {}) {
        return db.TripStop.findAll({ where, ...options });
    },

    findOrderedStops(tripGuid, transaction) {
        return db.TripStop.findAll({ where: { tripGuid }, order: [['orderIndex', 'ASC']], transaction, lock: transaction.LOCK.UPDATE });
    },

    findStopsAfterOrder(tripGuid, orderIndex, transaction) {
        return db.TripStop.findAll({ where: { tripGuid, orderIndex: { [Op.gt]: orderIndex } }, order: [['orderIndex', 'ASC']], transaction, lock: transaction.LOCK.UPDATE });
    },

    findStopForTrip(stopGuid, tripGuid, transaction) {
        return db.TripStop.findOne({ where: { guid: stopGuid, tripGuid }, transaction, lock: transaction.LOCK.UPDATE });
    },

    createTrip(values, options = {}) {
        return db.Trip.create(values, options);
    },

    createStop(values, options = {}) {
        return db.TripStop.create(values, options);
    },

    createEvent(values, options = {}) {
        return db.TripEvent.create(values, options);
    },

    createExpense(values, options = {}) {
        return db.TripExpense.create(values, options);
    },

    replaceStops(tripGuid, rows, transaction) {
        return db.TripStop.destroy({ where: { tripGuid }, transaction })
            .then(() => db.TripStop.bulkCreate(rows, { transaction }));
    },

    updateRecord(record, values, options = {}) {
        return record.update(values, options);
    },

    destroyRecord(record, options = {}) {
        return record.destroy(options);
    },

    updateResourceStatus(modelName, guid, status, transaction) {
        return db[modelName].update({ status }, { where: { guid }, transaction });
    },

    findActiveResourceTrip(modelName, guid, excludeTripGuid, transaction) {
        const where = { [modelName === 'Vehicle' ? 'vehicleGuid' : 'driverGuid']: guid, status: 'in_progress' };
        if (excludeTripGuid) where.guid = { [Op.ne]: excludeTripGuid };
        return db.Trip.findOne({ where, transaction });
    },

    findActiveResourceConflict(trip, transaction) {
        return db.Trip.findOne({
            where: {
                guid: { [Op.ne]: trip.guid },
                status: 'in_progress',
                [Op.or]: [{ vehicleGuid: trip.vehicleGuid }, { driverGuid: trip.driverGuid }]
            },
            attributes: ['guid', 'tripNumber'],
            transaction
        });
    },

    findByGuid(guid, options = {}) {
        return db.Trip.findByPk(guid, { include: tripIncludes, ...options });
    },

    async list({ page, limit, status, from, to, search, driverGuid }) {
        const where = {};
        if (status) where.status = status;
        if (from || to) {
            where.plannedStartAt = {};
            if (from) where.plannedStartAt[Op.gte] = from;
            if (to) where.plannedStartAt[Op.lte] = to;
        }
        if (driverGuid) where.driverGuid = driverGuid;
        if (search) where[Op.or] = [
            { tripNumber: { [Op.iLike]: `%${search}%` } },
            { originAddress: { [Op.iLike]: `%${search}%` } },
            { destinationAddress: { [Op.iLike]: `%${search}%` } }
        ];

        const result = await db.Trip.findAndCountAll({
            where,
            include: tripIncludes.slice(0, 5),
            distinct: true,
            order: [['plannedStartAt', 'DESC']],
            limit,
            offset: (page - 1) * limit
        });
        return { items: result.rows, total: result.count, page, limit };
    }
};
