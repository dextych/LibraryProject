import db from '#db';
import { Op } from 'sequelize';

const definitions = {
    vehicles: { model: 'Vehicle', searchFields: ['plateNumber', 'make', 'model'], sortFields: ['createdAt', 'plateNumber', 'vehicleType', 'capacityKg', 'status'] },
    drivers: { model: 'Driver', searchFields: ['fullName', 'licenseNumber', 'phone'], sortFields: ['createdAt', 'fullName', 'experienceYears', 'status'] },
    cargo: { model: 'Cargo', searchFields: ['name', 'cargoType'], sortFields: ['createdAt', 'name', 'weightKg', 'volumeM3'] },
    counterparties: { model: 'Counterparty', searchFields: ['name', 'taxId', 'contactName', 'email'], sortFields: ['createdAt', 'name', 'kind'] }
};

const getDefinition = type => {
    const definition = definitions[type];
    if (!definition) throw new Error(`Unknown reference resource: ${type}`);
    return { ...definition, model: db[definition.model] };
};

export const referenceRepository = {
    async list(type, { page, limit, search, status, includeArchived, sortBy, sortOrder, filters = {}, include = [] }) {
        const definition = getDefinition(type);
        const where = { ...(includeArchived ? {} : { isArchived: false }), ...filters };
        if (status) where.status = status;
        if (search) where[Op.or] = definition.searchFields.map(field => ({ [field]: { [Op.iLike]: `%${search}%` } }));
        const result = await definition.model.findAndCountAll({
            where,
            include,
            order: [[sortBy, sortOrder]],
            limit,
            offset: (page - 1) * limit
        });
        return { items: result.rows, total: result.count, page, limit };
    },

    async availableCargoFilter(excludeTripGuid) {
        const where = { status: { [Op.in]: ['planned', 'in_progress'] } };
        if (excludeTripGuid) where.guid = { [Op.ne]: excludeTripGuid };
        const assigned = await db.Trip.findAll({ where, attributes: ['cargoGuid'], raw: true });
        const busyCargo = [...new Set(assigned.map(trip => trip.cargoGuid))];
        return busyCargo.length ? { guid: { [Op.notIn]: busyCargo } } : {};
    },

    counterpartyInclude() {
        return [{ model: db.Counterparty, as: 'counterparty', attributes: ['guid', 'name'] }];
    },

    findByGuid(type, guid, options = {}) {
        return getDefinition(type).model.findByPk(guid, options);
    },

    create(type, values, options = {}) {
        return getDefinition(type).model.create(values, options);
    },

    update(record, values, options = {}) {
        return record.update(values, options);
    },

    findUser(guid, options = {}) {
        return db.User.findByPk(guid, options);
    },

    findDriverByUserGuid(userGuid, options = {}) {
        return db.Driver.findOne({ where: { userGuid }, ...options });
    },

    findCounterparty(guid, options = {}) {
        return db.Counterparty.findByPk(guid, options);
    },

    findTripUsingCargo(cargoGuid, options = {}) {
        return db.Trip.findOne({ where: { cargoGuid }, attributes: ['tripNumber'], ...options });
    },

    findActiveTrip(field, guid, options = {}) {
        return db.Trip.findOne({
            where: { [field]: guid, status: { [Op.in]: ['planned', 'in_progress'] } },
            attributes: ['guid', 'tripNumber'],
            ...options
        });
    }
};

export const referenceDefinitions = definitions;
