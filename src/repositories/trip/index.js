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
