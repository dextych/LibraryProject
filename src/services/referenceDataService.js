import db from '#db';
import { Op } from 'sequelize';
import { referenceRepository, referenceDefinitions } from '../repositories/reference/index.js';
import { AppError } from '../infrastructure/errors/appError.js';

const fields = {
    vehicles: {
        allowed: ['plateNumber', 'make', 'model', 'vehicleType', 'capacityKg', 'volumeM3', 'lengthM', 'widthM', 'heightM', 'status', 'notes'],
        required: ['plateNumber', 'capacityKg', 'volumeM3'],
        numbers: ['capacityKg', 'volumeM3', 'lengthM', 'widthM', 'heightM'],
        statuses: ['available', 'repair']
    },
    drivers: {
        allowed: ['userGuid', 'fullName', 'licenseNumber', 'licenseCategories', 'experienceYears', 'phone', 'status', 'notes'],
        required: ['fullName'],
        numbers: ['experienceYears'],
        statuses: ['available', 'vacation', 'sick']
    },
    cargo: {
        allowed: ['counterpartyGuid', 'name', 'cargoType', 'weightKg', 'volumeM3', 'declaredValue', 'specialRequirements'],
        required: ['counterpartyGuid', 'name', 'weightKg', 'volumeM3'],
        numbers: ['weightKg', 'volumeM3', 'declaredValue']
    },
    counterparties: {
        allowed: ['kind', 'name', 'taxId', 'contactName', 'phone', 'email', 'address', 'notes'],
        required: ['name'],
        kinds: ['company', 'person']
    }
};

const validateGuid = guid => {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(guid || '')) {
        throw new AppError('Некорректный идентификатор записи', 'VALID_ERR', 400);
    }
};

const validateAndNormalize = async (type, input, { creating = false, current = null } = {}) => {
    const definition = fields[type];
    if (!definition || !input || typeof input !== 'object' || Array.isArray(input)) {
        throw new AppError('Переданы некорректные данные', 'VALID_ERR', 400);
    }

    const unknown = Object.keys(input).filter(key => !definition.allowed.includes(key));
    if (unknown.length) throw new AppError('Переданы неизвестные поля', 'VALID_ERR', 400, { fields: unknown });

    const values = {};
    for (const [key, rawValue] of Object.entries(input)) {
        if (rawValue === undefined) continue;
        if (definition.numbers?.includes(key)) {
            if (rawValue === null && !definition.required.includes(key)) {
                values[key] = null;
                continue;
            }
            if (!['string', 'number'].includes(typeof rawValue) || rawValue === '') {
                throw new AppError(`Поле ${key} должно быть неотрицательным числом`, 'VALID_ERR', 400, { field: key });
            }
            const value = Number(rawValue);
            if (!Number.isFinite(value) || value < 0 || (key === 'experienceYears' && !Number.isInteger(value))) {
                throw new AppError(`Поле ${key} должно быть неотрицательным числом`, 'VALID_ERR', 400, { field: key });
            }
            values[key] = value;
            continue;
        }
        if (key === 'status') {
            if (!definition.statuses?.includes(rawValue)) {
                throw new AppError('Такой статус нельзя установить вручную', 'VALID_ERR', 400, { field: key });
            }
            values[key] = rawValue;
            continue;
        }
        if (key === 'kind') {
            if (!definition.kinds.includes(rawValue)) throw new AppError('Указан неизвестный тип контрагента', 'VALID_ERR', 400);
            values[key] = rawValue;
            continue;
        }
        if (key === 'licenseCategories') {
            if (!Array.isArray(rawValue) || rawValue.some(value => typeof value !== 'string' || value.length > 10)) {
                throw new AppError('Категории водительского удостоверения должны быть списком строк', 'VALID_ERR', 400);
            }
            values[key] = [...new Set(rawValue.map(value => value.trim().toUpperCase()).filter(Boolean))];
            continue;
        }
        if (key === 'userGuid' && rawValue === null) {
            values.userGuid = null;
            continue;
        }
        if (key === 'userGuid' && rawValue !== null) {
            validateGuid(rawValue);
            const linkedUser = await db.User.findByPk(rawValue);
            if (!linkedUser || linkedUser.role !== 'driver' || !linkedUser.isActive) {
                throw new AppError('Можно связать только активную учетную запись с ролью «Водитель»', 'VALID_ERR', 400);
            }
            const duplicate = await db.Driver.findOne({ where: { userGuid: rawValue } });
            if (duplicate && duplicate.guid !== current?.guid) throw new AppError('Учетная запись уже связана с карточкой водителя', 'CONFLICT', 409);
            values[key] = rawValue;
            continue;
        }
        if (key === 'counterpartyGuid' && rawValue !== null) {
            validateGuid(rawValue);
            const counterparty = await db.Counterparty.findByPk(rawValue);
            if (!counterparty || counterparty.isArchived) throw new AppError('Контрагент не найден или находится в архиве', 'VALID_ERR', 400);
            values[key] = rawValue;
            continue;
        }
        if (rawValue === null && !definition.required.includes(key)) {
            values[key] = null;
            continue;
        }
        if (typeof rawValue !== 'string') throw new AppError(`Поле ${key} должно быть строкой`, 'VALID_ERR', 400, { field: key });
        const value = rawValue.trim();
        if (definition.required.includes(key) && !value) throw new AppError(`Поле ${key} обязательно`, 'VALID_ERR', 400, { field: key });
        if (value.length > 1000) throw new AppError(`Поле ${key} слишком длинное`, 'VALID_ERR', 400, { field: key });
        values[key] = key === 'plateNumber' ? value.replace(/\s+/g, '').toUpperCase() : value || null;
        if (key === 'email' && value && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
            throw new AppError('Укажите корректный email контрагента', 'VALID_ERR', 400, { field: key });
        }
    }

    if (creating) {
        for (const key of definition.required) {
            if (values[key] === undefined || values[key] === null || values[key] === '') {
                throw new AppError(`Поле ${key} обязательно`, 'VALID_ERR', 400, { field: key });
            }
        }
    }
    if (type === 'counterparties' && values.kind === undefined && creating) values.kind = 'company';
    if (type === 'drivers' && values.licenseCategories === undefined && creating) values.licenseCategories = [];
    return values;
};

export const referenceDataService = {
    async list(type, query = {}) {
        if (!referenceDefinitions[type]) throw new AppError('Справочник не найден', 'NOT_FOUND', 404);
        const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
        const limit = Math.min(100, Math.max(1, Number.parseInt(query.limit, 10) || 25));
        const search = typeof query.search === 'string' ? query.search.trim().slice(0, 100) : '';
        const definition = referenceDefinitions[type];
        const sortBy = definition.sortFields.includes(query.sortBy) ? query.sortBy : 'createdAt';
        const sortOrder = String(query.sortOrder).toUpperCase() === 'ASC' ? 'ASC' : 'DESC';
        const filters = {};
        if (type === 'cargo') {
            if (query.counterpartyGuid) {
                validateGuid(query.counterpartyGuid);
                filters.counterpartyGuid = query.counterpartyGuid;
            }
            if (query.availableForTrip === 'true') {
                const activeWhere = { status: { [Op.in]: ['planned', 'in_progress'] } };
                if (query.excludeTripGuid) {
                    validateGuid(query.excludeTripGuid);
                    activeWhere.guid = { [Op.ne]: query.excludeTripGuid };
                }
                const assigned = await db.Trip.findAll({ where: activeWhere, attributes: ['cargoGuid'], raw: true });
                const busyCargo = [...new Set(assigned.map(trip => trip.cargoGuid))];
                if (busyCargo.length) filters.guid = { [Op.notIn]: busyCargo };
            }
        }
        return referenceRepository.list(type, {
            page,
            limit,
            search,
            status: typeof query.status === 'string' ? query.status : undefined,
            sortBy,
            sortOrder,
            includeArchived: query.includeArchived === 'true',
            filters,
            include: type === 'cargo' ? [{ model: db.Counterparty, as: 'counterparty', attributes: ['guid', 'name'] }] : []
        });
    },

    async get(type, guid) {
        validateGuid(guid);
        const record = await referenceRepository.findByGuid(type, guid);
        if (!record || record.isArchived) throw new AppError('Запись не найдена', 'NOT_FOUND', 404);
        return record;
    },

    async create(type, input) {
        if (!referenceDefinitions[type]) throw new AppError('Справочник не найден', 'NOT_FOUND', 404);
        return referenceRepository.create(type, await validateAndNormalize(type, input, { creating: true }));
    },

    async update(type, guid, input) {
        validateGuid(guid);
        const record = await referenceRepository.findByGuid(type, guid);
        if (!record || record.isArchived) throw new AppError('Запись не найдена', 'NOT_FOUND', 404);
        const values = await validateAndNormalize(type, input, { current: record });
        if (type === 'cargo' && values.counterpartyGuid && values.counterpartyGuid !== record.counterpartyGuid) {
            const linkedTrip = await db.Trip.findOne({ where: { cargoGuid: guid }, attributes: ['tripNumber'] });
            if (linkedTrip) throw new AppError('Нельзя менять контрагента груза, который уже использовался в рейсах', 'CONFLICT', 409);
        }
        if (record.status === 'on_trip' && values.status !== undefined && values.status !== 'on_trip') {
            throw new AppError('Статус ресурса нельзя менять, пока он занят активным рейсом', 'CONFLICT', 409);
        }
        await record.update(values);
        return record;
    },

    async archive(type, guid) {
        validateGuid(guid);
        const record = await referenceRepository.findByGuid(type, guid);
        if (!record || record.isArchived) throw new AppError('Запись не найдена', 'NOT_FOUND', 404);
        const tripField = {
            vehicles: 'vehicleGuid',
            drivers: 'driverGuid',
            cargo: 'cargoGuid',
            counterparties: 'counterpartyGuid'
        }[type];
        if (tripField) {
            const activeTrip = await db.Trip.findOne({
                where: { [tripField]: guid, status: { [Op.in]: ['planned', 'in_progress'] } },
                attributes: ['guid', 'tripNumber']
            });
            if (activeTrip) throw new AppError(`Нельзя архивировать запись: она используется в рейсе ${activeTrip.tripNumber}`, 'CONFLICT', 409);
        }
        await record.update({ isArchived: true });
        return record;
    }
};
