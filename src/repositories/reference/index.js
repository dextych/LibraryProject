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

    findByGuid(type, guid, options = {}) {
        return getDefinition(type).model.findByPk(guid, options);
    },

    create(type, values, options = {}) {
        return getDefinition(type).model.create(values, options);
    }
};

export const referenceDefinitions = definitions;
