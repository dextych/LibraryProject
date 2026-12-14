import { randomUUID } from 'crypto';
import { Op } from 'sequelize';
import db from '#db';
import { tripRepository } from '../repositories/trip/index.js';
import { AppError } from '../infrastructure/errors/appError.js';
import { heiGitMapsService } from './integrations/heiGitMapsService.js';

const managers = new Set(['admin', 'logist']);
const statuses = new Set(['planned', 'in_progress', 'completed', 'cancelled']);
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const ensureGuid = value => {
    if (!uuidPattern.test(value || '')) throw new AppError('Некорректный идентификатор', 'VALID_ERR', 400);
};

const parseDate = (value, field) => {
    const date = new Date(value);
    if (!value || Number.isNaN(date.getTime())) throw new AppError(`Укажите корректную дату ${field}`, 'VALID_ERR', 400, { field });
    return date;
};

const decimal = (value, field, { nullable = true } = {}) => {
    if ((value === null || value === undefined || value === '') && nullable) return null;
    if (value === null || value === undefined || value === '') throw new AppError(`Поле ${field} обязательно`, 'VALID_ERR', 400, { field });
    if (!['string', 'number'].includes(typeof value)) throw new AppError(`Поле ${field} должно быть неотрицательным числом`, 'VALID_ERR', 400, { field });
    const parsed = Number(value);
    if (!Number.isFinite(parsed) || parsed < 0) throw new AppError(`Поле ${field} должно быть неотрицательным числом`, 'VALID_ERR', 400, { field });
    return parsed;
};

const point = (value, field) => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new AppError(`Укажите точку ${field}`, 'VALID_ERR', 400, { field });
    const address = typeof value.address === 'string' ? value.address.trim() : '';
    if (!address || address.length > 300) throw new AppError(`Укажите адрес точки ${field}`, 'VALID_ERR', 400, { field });
    for (const key of ['latitude', 'longitude']) {
        const coordinate = value[key];
        if (coordinate !== undefined && coordinate !== null && coordinate !== '' && !['string', 'number'].includes(typeof coordinate)) {
            throw new AppError(`Некорректные координаты точки ${field}`, 'VALID_ERR', 400, { field });
        }
    }
    const latitude = value.latitude === undefined || value.latitude === null || value.latitude === '' ? null : Number(value.latitude);
    const longitude = value.longitude === undefined || value.longitude === null || value.longitude === '' ? null : Number(value.longitude);
    if (latitude !== null && (!Number.isFinite(latitude) || latitude < -90 || latitude > 90)) throw new AppError(`Некорректная широта: ${field}`, 'VALID_ERR', 400, { field });
    if (longitude !== null && (!Number.isFinite(longitude) || longitude < -180 || longitude > 180)) throw new AppError(`Некорректная долгота: ${field}`, 'VALID_ERR', 400, { field });
    if ((latitude === null) !== (longitude === null)) throw new AppError(`Укажите обе координаты для точки ${field}`, 'VALID_ERR', 400, { field });
    return { address, latitude, longitude };
};

const normalizeStops = stops => {
    if (stops === undefined) return undefined;
    if (!Array.isArray(stops) || stops.length > 30) throw new AppError('Список промежуточных точек некорректен', 'VALID_ERR', 400, { field: 'stops' });
    return stops.map((stop, index) => {
        const normalized = point(stop, `stops[${index}]`);
        if (stop.comment !== undefined && stop.comment !== null && typeof stop.comment !== 'string') {
            throw new AppError(`Комментарий точки stops[${index}] должен быть строкой`, 'VALID_ERR', 400, { field: `stops[${index}].comment` });
        }
        const comment = stop.comment === undefined || stop.comment === null ? null : String(stop.comment).trim().slice(0, 500);
        const stopType = stop.stopType === 'rest' ? 'rest' : 'waypoint';
        if (stop.stopType !== undefined && !['rest', 'waypoint'].includes(stop.stopType)) throw new AppError(`Некорректный тип точки stops[${index}]`, 'VALID_ERR', 400);
        return {
            ...normalized,
            name: typeof stop.name === 'string' ? stop.name.trim().slice(0, 180) : null,
            comment,
            stopType,
            isSuggested: Boolean(stop.isSuggested),
            providerPlaceId: typeof stop.providerPlaceId === 'string' ? stop.providerPlaceId.slice(0, 180) : null
        };
    });
};

export const normalizeTripInput = (input, current = null) => {
    if (!input || typeof input !== 'object' || Array.isArray(input)) throw new AppError('Переданы некорректные данные рейса', 'VALID_ERR', 400);
    const allowed = new Set([
        'counterpartyGuid', 'cargoGuid', 'vehicleGuid', 'driverGuid',
        'plannedStartAt', 'plannedEndAt', 'origin', 'destination', 'stops',
        'revenue', 'plannedFuelLiters', 'notes'
    ]);
    const unknown = Object.keys(input).filter(key => !allowed.has(key));
    if (unknown.length) throw new AppError('Переданы неизвестные поля рейса', 'VALID_ERR', 400, { fields: unknown });

    const ids = {};
    for (const key of ['counterpartyGuid', 'cargoGuid', 'vehicleGuid', 'driverGuid']) {
        const value = input[key] ?? current?.[key];
        ensureGuid(value);
        ids[key] = value;
    }

    const origin = input.origin === undefined && current
        ? { address: current.originAddress, latitude: current.originLatitude, longitude: current.originLongitude }
        : point(input.origin, 'origin');
    const destination = input.destination === undefined && current
        ? { address: current.destinationAddress, latitude: current.destinationLatitude, longitude: current.destinationLongitude }
        : point(input.destination, 'destination');
    const plannedStartAt = input.plannedStartAt === undefined && current ? current.plannedStartAt : parseDate(input.plannedStartAt, 'начала');
    const plannedEndAt = input.plannedEndAt === undefined && current ? current.plannedEndAt : parseDate(input.plannedEndAt, 'окончания');
    if (plannedEndAt <= plannedStartAt) throw new AppError('Время окончания рейса должно быть позже времени начала', 'VALID_ERR', 400);

    const stops = input.stops === undefined && current ? undefined : normalizeStops(input.stops ?? []);
    const revenue = input.revenue === undefined && current ? current.revenue : decimal(input.revenue, 'revenue');
    const plannedFuelLiters = input.plannedFuelLiters === undefined && current
        ? current.plannedFuelLiters
        : decimal(input.plannedFuelLiters, 'plannedFuelLiters');
    const notes = input.notes === undefined && current ? current.notes : input.notes;
    if (notes !== null && notes !== undefined && typeof notes !== 'string') throw new AppError('Примечание должно быть строкой', 'VALID_ERR', 400);

    return {
        ...ids,
        origin,
        destination,
        plannedStartAt,
        plannedEndAt,
        stops,
        revenue,
        plannedFuelLiters,
        notes: notes?.trim().slice(0, 4000) || null
    };
};

const findDriverProfile = userGuid => db.Driver.findOne({ where: { userGuid, isArchived: false } });

export const ensureAccess = async (trip, user) => {
    if (managers.has(user.role)) return;
    const profile = await findDriverProfile(user.guid);
    if (!profile || trip.driverGuid !== profile.guid) throw new AppError('Рейс не найден', 'NOT_FOUND', 404);
};

export const assertCargoAssignmentAllowed = (cargo, counterpartyGuid, activeTrip = null) => {
    if (cargo.counterpartyGuid !== counterpartyGuid) throw new AppError('Этот груз закреплён за другим контрагентом', 'CONFLICT', 409);
    if (activeTrip) throw new AppError(`Этот груз уже назначен на активный рейс ${activeTrip.tripNumber}`, 'CONFLICT', 409);
};

const validateAndLockResources = async (values, transaction, excludeTripGuid = null) => {
    const vehicle = await db.Vehicle.findByPk(values.vehicleGuid, { transaction, lock: transaction.LOCK.UPDATE });
    const driver = await db.Driver.findByPk(values.driverGuid, { transaction, lock: transaction.LOCK.UPDATE });
    const cargo = await db.Cargo.findByPk(values.cargoGuid, { transaction, lock: transaction.LOCK.UPDATE });
    const counterparty = await db.Counterparty.findByPk(values.counterpartyGuid, { transaction });
    if (!vehicle || vehicle.isArchived) throw new AppError('Транспортное средство не найдено', 'NOT_FOUND', 404);
    if (!driver || driver.isArchived) throw new AppError('Водитель не найден', 'NOT_FOUND', 404);
    if (!cargo || cargo.isArchived) throw new AppError('Груз не найден', 'NOT_FOUND', 404);
    if (!counterparty || counterparty.isArchived) throw new AppError('Контрагент не найден', 'NOT_FOUND', 404);
    const cargoAssignmentWhere = { cargoGuid: values.cargoGuid, status: { [Op.in]: ['planned', 'in_progress'] } };
    if (excludeTripGuid) cargoAssignmentWhere.guid = { [Op.ne]: excludeTripGuid };
    const cargoAssignment = await db.Trip.findOne({ where: cargoAssignmentWhere, attributes: ['tripNumber'], transaction });
    assertCargoAssignmentAllowed(cargo, values.counterpartyGuid, cargoAssignment);
    if (vehicle.status === 'repair') throw new AppError('Нельзя назначить транспортное средство в ремонте', 'CONFLICT', 409);
    if (driver.status === 'vacation' || driver.status === 'sick') throw new AppError('Нельзя назначить водителя в отпуске или на больничном', 'CONFLICT', 409);
    if (Number(cargo.weightKg) > Number(vehicle.capacityKg)) throw new AppError('Вес груза превышает грузоподъемность транспортного средства', 'CONFLICT', 409);
    if (Number(cargo.volumeM3) > Number(vehicle.volumeM3)) throw new AppError('Объем груза превышает объем транспортного средства', 'CONFLICT', 409);

    const overlapWhere = {
        status: { [Op.in]: ['planned', 'in_progress'] },
        plannedStartAt: { [Op.lt]: values.plannedEndAt },
        plannedEndAt: { [Op.gt]: values.plannedStartAt },
        [Op.or]: [
            { vehicleGuid: values.vehicleGuid },
            { driverGuid: values.driverGuid }
        ]
    };
    if (excludeTripGuid) overlapWhere.guid = { [Op.ne]: excludeTripGuid };
    const conflictingTrip = await db.Trip.findOne({ where: overlapWhere, attributes: ['guid', 'tripNumber'], transaction });
    if (conflictingTrip) throw new AppError(`Ресурс уже назначен на рейс ${conflictingTrip.tripNumber} в это время`, 'CONFLICT', 409);
    return { vehicle, driver };
};

const persistStops = async (trip, values, transaction) => {
    if (values.stops === undefined) {
        const existing = await db.TripStop.findAll({ where: { tripGuid: trip.guid }, transaction });
        for (const stop of existing) {
            if (stop.stopType === 'origin') await stop.update({ address: values.origin.address, latitude: values.origin.latitude, longitude: values.origin.longitude }, { transaction });
            if (stop.stopType === 'destination') await stop.update({ address: values.destination.address, latitude: values.destination.latitude, longitude: values.destination.longitude }, { transaction });
        }
        return;
    }
    await db.TripStop.destroy({ where: { tripGuid: trip.guid }, transaction });
    const rows = [
        { stopType: 'origin', address: values.origin.address, latitude: values.origin.latitude, longitude: values.origin.longitude },
        ...values.stops.map(stop => ({ ...stop })),
        { stopType: 'destination', address: values.destination.address, latitude: values.destination.latitude, longitude: values.destination.longitude }
    ];
    await db.TripStop.bulkCreate(rows.map((stop, orderIndex) => ({
        tripGuid: trip.guid,
        orderIndex,
        stopType: stop.stopType,
        address: stop.address,
        latitude: stop.latitude,
        longitude: stop.longitude,
        name: stop.name || null,
        comment: stop.comment || null,
        providerPlaceId: stop.providerPlaceId || null,
        isSuggested: Boolean(stop.isSuggested),
        isConfirmed: true
    })), { transaction });
};

const addEvent = (trip, actorGuid, eventType, oldStatus, newStatus, metadata = {}, transaction) => db.TripEvent.create({
    tripGuid: trip.guid,
    actorGuid,
    eventType,
    oldStatus,
    newStatus,
    metadata
}, { transaction });

const assertStatus = status => {
    if (!statuses.has(status)) throw new AppError('Указан неизвестный статус рейса', 'VALID_ERR', 400);
};

const haversineMeters = (left, right) => {
    const radians = value => value * Math.PI / 180;
    const latitudeDelta = radians(right[1] - left[1]);
    const longitudeDelta = radians(right[0] - left[0]);
    const value = Math.sin(latitudeDelta / 2) ** 2
        + Math.cos(radians(left[1])) * Math.cos(radians(right[1])) * Math.sin(longitudeDelta / 2) ** 2;
    return 6371000 * 2 * Math.atan2(Math.sqrt(value), Math.sqrt(1 - value));
};

const coordinateAtFraction = (coordinates, fraction) => {
    const segments = [];
    let total = 0;
    for (let index = 1; index < coordinates.length; index += 1) {
        const distance = haversineMeters(coordinates[index - 1], coordinates[index]);
        segments.push({ start: coordinates[index - 1], end: coordinates[index], distance });
        total += distance;
    }
    if (!total) return coordinates[0];
    let remaining = total * fraction;
    for (const segment of segments) {
        if (remaining <= segment.distance) {
            const ratio = segment.distance ? remaining / segment.distance : 0;
            return [
                segment.start[0] + (segment.end[0] - segment.start[0]) * ratio,
                segment.start[1] + (segment.end[1] - segment.start[1]) * ratio
            ];
        }
        remaining -= segment.distance;
    }
    return coordinates.at(-1);
};

const routeProgressForPoint = (coordinates, longitude, latitude) => {
    let totalDistance = 0;
    const cumulative = [0];
    for (let index = 1; index < coordinates.length; index += 1) {
        totalDistance += haversineMeters(coordinates[index - 1], coordinates[index]);
        cumulative.push(totalDistance);
    }
    if (!totalDistance) return 0;
    let nearestIndex = 0;
    let nearestDistance = Infinity;
    for (let index = 0; index < coordinates.length; index += 1) {
        const distance = haversineMeters(coordinates[index], [longitude, latitude]);
        if (distance < nearestDistance) {
            nearestDistance = distance;
            nearestIndex = index;
        }
    }
    return cumulative[nearestIndex] / totalDistance;
};

const accommodationPlaces = async (longitude, latitude) => {
    const features = await heiGitMapsService.accommodationAt(longitude, latitude);
    const suggestions = [];
    const seen = new Set();
    for (const feature of features) {
        const pointCoordinates = feature.geometry?.coordinates;
        if (feature.geometry?.type !== 'Point' || !Array.isArray(pointCoordinates) || pointCoordinates.length < 2) continue;
        const properties = feature.properties || {};
        const externalId = properties.osm_id || properties.id || pointCoordinates.join(',');
        const providerPlaceId = `${properties.osm_type || 'osm'}:${externalId}`.slice(0, 180);
        if (seen.has(providerPlaceId)) continue;
        seen.add(providerPlaceId);
        const tags = properties.osm_tags || {};
        const rawAddress = properties.address || tags.address || tags['addr:full'];
        const taggedAddress = [tags['addr:street'] || tags.street, tags['addr:housenumber'] || tags.housenumber, tags['addr:city'] || tags.city].filter(Boolean).join(', ');
        const addressText = typeof rawAddress === 'string'
            ? rawAddress
            : rawAddress?.label || [rawAddress?.street, rawAddress?.housenumber, rawAddress?.city].filter(Boolean).join(', ') || properties.label || taggedAddress || null;
        const categoryName = properties.category_name || properties.category || 'Гостиница';
        suggestions.push({
            providerPlaceId,
            name: properties.name || tags.name || categoryName,
            address: addressText?.slice(0, 300) || null,
            latitude: Number(pointCoordinates[1]),
            longitude: Number(pointCoordinates[0]),
            category: categoryName,
            distanceMeters: Number.isFinite(Number(properties.distance)) ? Number(properties.distance) : null
        });
    }
    return suggestions.slice(0, 30);
};

export const tripService = {
    async list(query, user) {
        const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
        const limit = Math.min(100, Math.max(1, Number.parseInt(query.limit, 10) || 25));
        const status = query.status;
        if (status) assertStatus(status);
        let driverGuid;
        if (user.role === 'driver') {
            const profile = await findDriverProfile(user.guid);
            if (!profile) return { items: [], total: 0, page, limit };
            driverGuid = profile.guid;
        }
        const from = query.from ? parseDate(query.from, 'начала периода') : undefined;
        const to = query.to ? parseDate(query.to, 'окончания периода') : undefined;
        if (from && to && to < from) throw new AppError('Дата окончания периода раньше даты начала', 'VALID_ERR', 400);
        const search = typeof query.search === 'string' ? query.search.trim().slice(0, 100) : '';
        return tripRepository.list({ page, limit, status, from, to, search, driverGuid });
    },

    async get(guid, user) {
        ensureGuid(guid);
        const trip = await tripRepository.findByGuid(guid);
        if (!trip) throw new AppError('Рейс не найден', 'NOT_FOUND', 404);
        await ensureAccess(trip, user);
        return trip;
    },

    async calculateRoute(guid, user) {
        ensureGuid(guid);
        if (!managers.has(user.role)) throw new AppError('Рассчитывать маршрут может только логист или администратор', 'FORBIDDEN', 403);
        const trip = await tripRepository.findByGuid(guid);
        if (!trip) throw new AppError('Рейс не найден', 'NOT_FOUND', 404);
        if (trip.status !== 'planned') throw new AppError('Перестроить маршрут можно только у запланированного рейса', 'CONFLICT', 409);
        if (!trip.vehicle) throw new AppError('Для рейса не назначено транспортное средство', 'VALID_ERR', 400);

        const stops = [...(trip.stops || [])].sort((left, right) => left.orderIndex - right.orderIndex);
        const routePoints = [];
        for (const stop of stops) {
            let latitude = stop.latitude === null ? null : Number(stop.latitude);
            let longitude = stop.longitude === null ? null : Number(stop.longitude);
            if (latitude === null || longitude === null) {
                const geocoded = await heiGitMapsService.geocode(stop.address);
                latitude = geocoded.latitude;
                longitude = geocoded.longitude;
                await stop.update({ latitude, longitude });
            }
            routePoints.push({ latitude, longitude });
        }
        if (routePoints.length < 2) throw new AppError('У рейса должны быть точки погрузки и разгрузки', 'VALID_ERR', 400);

        const route = await heiGitMapsService.directions(routePoints, trip.vehicle);
        const durationMinutes = Math.round(route.durationMinutes);
        await db.sequelize.transaction(async transaction => {
            const current = await db.Trip.findByPk(guid, { transaction, lock: transaction.LOCK.UPDATE });
            if (!current || current.status !== 'planned') throw new AppError('Маршрут можно сохранить только для запланированного рейса', 'CONFLICT', 409);
            const origin = stops.find(stop => stop.stopType === 'origin');
            const destination = stops.find(stop => stop.stopType === 'destination');
            await current.update({
                originLatitude: origin?.latitude ?? routePoints[0].latitude,
                originLongitude: origin?.longitude ?? routePoints[0].longitude,
                destinationLatitude: destination?.latitude ?? routePoints.at(-1).latitude,
                destinationLongitude: destination?.longitude ?? routePoints.at(-1).longitude,
                plannedDistanceKm: route.distanceKm,
                plannedDurationMinutes: durationMinutes,
                routeGeometry: route.geometry,
                routeProvider: 'heigit-openrouteservice',
                routeCalculatedAt: new Date()
            }, { transaction });
            await addEvent(current, user.guid, 'route_calculated', current.status, current.status, {
                distanceKm: Number(route.distanceKm.toFixed(2)),
                durationMinutes
            }, transaction);
        });

        const warning = durationMinutes > 24 * 60
            ? 'Маршрут дольше 24 часов. Выберите точку отдыха на карте, чтобы найти гостиницы поблизости.'
            : null;
        return { item: await this.get(guid, user), warning };
    },

    async searchRestStopPlaces(guid, input, user) {
        ensureGuid(guid);
        if (!managers.has(user.role)) throw new AppError('Искать места отдыха может только логист или администратор', 'FORBIDDEN', 403);
        const progress = Number(input?.progress);
        if (!Number.isFinite(progress) || progress <= 0 || progress >= 1) throw new AppError('Укажите положение точки отдыха на маршруте', 'VALID_ERR', 400);
        const trip = await tripRepository.findByGuid(guid);
        if (!trip) throw new AppError('Рейс не найден', 'NOT_FOUND', 404);
        await ensureAccess(trip, user);
        const coordinates = trip.routeGeometry?.coordinates || [];
        if (trip.status !== 'planned' || Number(trip.plannedDurationMinutes) <= 24 * 60 || coordinates.length < 2) {
            throw new AppError('Поиск мест отдыха доступен для рассчитанного маршрута длительностью более 24 часов', 'CONFLICT', 409);
        }
        const [longitude, latitude] = coordinateAtFraction(coordinates, progress);
        return { progress, places: await accommodationPlaces(longitude, latitude) };
    },

    async lookupRestStopAddress(guid, input, user) {
        ensureGuid(guid);
        if (!managers.has(user.role)) throw new AppError('Уточнять адреса мест отдыха может только логист или администратор', 'FORBIDDEN', 403);
        const latitude = Number(input?.latitude);
        const longitude = Number(input?.longitude);
        if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 || !Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
            throw new AppError('Укажите координаты гостиницы', 'VALID_ERR', 400);
        }
        const trip = await tripRepository.findByGuid(guid);
        if (!trip) throw new AppError('Рейс не найден', 'NOT_FOUND', 404);
        await ensureAccess(trip, user);
        if (trip.status !== 'planned') throw new AppError('Уточнять адреса можно только для запланированного рейса', 'CONFLICT', 409);
        const address = await heiGitMapsService.reverseGeocode(longitude, latitude);
        return { address: address || null };
    },

    async addCustomRestStop(guid, input, user) {
        ensureGuid(guid);
        if (!managers.has(user.role)) throw new AppError('Добавлять точки отдыха может только логист или администратор', 'FORBIDDEN', 403);
        if (!input || typeof input !== 'object' || Array.isArray(input)) throw new AppError('Передайте данные точки отдыха', 'VALID_ERR', 400);
        const allowed = new Set(['address', 'latitude', 'longitude', 'comment']);
        if (Object.keys(input).some(key => !allowed.has(key))) throw new AppError('Переданы неизвестные поля точки', 'VALID_ERR', 400);
        const comment = typeof input.comment === 'string' ? input.comment.trim().slice(0, 500) : '';
        if (!comment) throw new AppError('Добавьте комментарий к точке отдыха', 'VALID_ERR', 400);

        const addressInput = typeof input.address === 'string' ? input.address.trim().slice(0, 300) : '';
        const hasCoordinates = input.latitude !== undefined && input.longitude !== undefined;
        if (Boolean(addressInput) === Boolean(hasCoordinates)) throw new AppError('Укажите адрес либо выберите точку на карте', 'VALID_ERR', 400);

        let address = addressInput;
        let latitude;
        let longitude;
        let name = 'Пользовательская точка';
        if (addressInput) {
            const geocoded = await heiGitMapsService.geocode(addressInput);
            latitude = geocoded.latitude;
            longitude = geocoded.longitude;
            name = geocoded.label || addressInput;
        } else {
            latitude = Number(input.latitude);
            longitude = Number(input.longitude);
            if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 || !Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
                throw new AppError('Укажите корректные координаты выбранной точки', 'VALID_ERR', 400);
            }
            address = `Точка на карте (${latitude.toFixed(5)}, ${longitude.toFixed(5)})`;
        }

        await db.sequelize.transaction(async transaction => {
            const trip = await db.Trip.findByPk(guid, { transaction, lock: transaction.LOCK.UPDATE });
            if (!trip) throw new AppError('Рейс не найден', 'NOT_FOUND', 404);
            if (trip.status !== 'planned') throw new AppError('Добавлять остановки можно только в запланированный рейс', 'CONFLICT', 409);
            const existingStops = await db.TripStop.findAll({ where: { tripGuid: guid }, order: [['orderIndex', 'ASC']], transaction, lock: transaction.LOCK.UPDATE });
            const routeCoordinates = trip.routeGeometry?.coordinates || [];
            const newProgress = routeCoordinates.length > 1 ? routeProgressForPoint(routeCoordinates, longitude, latitude) : null;
            const destinationIndex = existingStops.findIndex(stop => stop.stopType === 'destination');
            let insertIndex = destinationIndex >= 0 ? destinationIndex : existingStops.length;
            if (newProgress !== null) {
                const candidateIndex = existingStops.findIndex(stop => {
                    if (stop.stopType === 'destination') return true;
                    if (stop.stopType === 'origin' || stop.latitude === null || stop.longitude === null) return false;
                    return routeProgressForPoint(routeCoordinates, Number(stop.longitude), Number(stop.latitude)) > newProgress;
                });
                if (candidateIndex >= 0) insertIndex = Math.max(1, candidateIndex);
            }
            for (const stop of existingStops.filter(item => item.orderIndex >= insertIndex).sort((left, right) => right.orderIndex - left.orderIndex)) {
                await stop.update({ orderIndex: stop.orderIndex + 1 }, { transaction });
            }
            await db.TripStop.create({
                tripGuid: guid,
                orderIndex: insertIndex,
                stopType: 'rest',
                name,
                address,
                latitude,
                longitude,
                comment,
                isSuggested: false,
                isConfirmed: true
            }, { transaction });
            await trip.update({ routeCalculatedAt: null }, { transaction });
            await addEvent(trip, user.guid, 'custom_rest_stop_added', trip.status, trip.status, { address, name }, transaction);
        });
        return this.get(guid, user);
    },

    async removeRestStop(guid, stopGuid, user) {
        ensureGuid(guid);
        ensureGuid(stopGuid);
        if (!managers.has(user.role)) throw new AppError('Удалять остановки может только логист или администратор', 'FORBIDDEN', 403);
        await db.sequelize.transaction(async transaction => {
            const trip = await db.Trip.findByPk(guid, { transaction, lock: transaction.LOCK.UPDATE });
            if (!trip) throw new AppError('Рейс не найден', 'NOT_FOUND', 404);
            if (trip.status !== 'planned') throw new AppError('Удалять остановки можно только из запланированного рейса', 'CONFLICT', 409);
            const stop = await db.TripStop.findOne({ where: { guid: stopGuid, tripGuid: guid }, transaction, lock: transaction.LOCK.UPDATE });
            if (!stop || stop.stopType !== 'rest') throw new AppError('Точка отдыха не найдена', 'NOT_FOUND', 404);
            const removedOrderIndex = stop.orderIndex;
            await stop.destroy({ transaction });
            const laterStops = await db.TripStop.findAll({ where: { tripGuid: guid, orderIndex: { [Op.gt]: removedOrderIndex } }, order: [['orderIndex', 'ASC']], transaction, lock: transaction.LOCK.UPDATE });
            for (const item of laterStops) await item.update({ orderIndex: item.orderIndex - 1 }, { transaction });
            await trip.update({ routeCalculatedAt: null }, { transaction });
            await addEvent(trip, user.guid, 'rest_stop_removed', trip.status, trip.status, { stopGuid }, transaction);
        });
        return this.get(guid, user);
    },

    async confirmRestStop(guid, input, user) {
        ensureGuid(guid);
        if (!managers.has(user.role)) throw new AppError('Добавлять остановки может только логист или администратор', 'FORBIDDEN', 403);
        if (!input || typeof input !== 'object' || Array.isArray(input)) throw new AppError('Передайте данные остановки', 'VALID_ERR', 400);
        const allowed = new Set(['providerPlaceId', 'name', 'address', 'latitude', 'longitude', 'comment']);
        if (Object.keys(input).some(key => !allowed.has(key))) throw new AppError('Переданы неизвестные поля остановки', 'VALID_ERR', 400);
        let address = typeof input.address === 'string' ? input.address.trim().slice(0, 300) : '';
        const name = typeof input.name === 'string' ? input.name.trim().slice(0, 180) : '';
        const latitude = Number(input.latitude);
        const longitude = Number(input.longitude);
        if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 || !Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
            throw new AppError('Укажите название, адрес и корректные координаты остановки', 'VALID_ERR', 400);
        }
        if (!address) {
            try { address = await heiGitMapsService.reverseGeocode(longitude, latitude) || ''; }
            catch { address = ''; }
            if (!address) address = `Место на карте (${latitude.toFixed(5)}, ${longitude.toFixed(5)})`;
        }
        const providerPlaceId = typeof input.providerPlaceId === 'string' ? input.providerPlaceId.slice(0, 180) : null;
        const comment = typeof input.comment === 'string' ? input.comment.trim().slice(0, 500) || null : null;

        await db.sequelize.transaction(async transaction => {
            const trip = await db.Trip.findByPk(guid, { transaction, lock: transaction.LOCK.UPDATE });
            if (!trip) throw new AppError('Рейс не найден', 'NOT_FOUND', 404);
            if (trip.status !== 'planned') throw new AppError('Добавлять остановки можно только в запланированный рейс', 'CONFLICT', 409);
            const existingStops = await db.TripStop.findAll({ where: { tripGuid: guid }, order: [['orderIndex', 'ASC']], transaction, lock: transaction.LOCK.UPDATE });
            const routeCoordinates = trip.routeGeometry?.coordinates || [];
            const newProgress = routeCoordinates.length > 1 ? routeProgressForPoint(routeCoordinates, longitude, latitude) : null;
            let insertIndex = Math.max(1, existingStops.findIndex(stop => stop.stopType === 'destination'));
            if (newProgress !== null) {
                const candidateIndex = existingStops.findIndex(stop => {
                    if (stop.stopType === 'destination') return true;
                    if (stop.stopType === 'origin' || stop.latitude === null || stop.longitude === null) return false;
                    return routeProgressForPoint(routeCoordinates, Number(stop.longitude), Number(stop.latitude)) > newProgress;
                });
                if (candidateIndex >= 0) insertIndex = Math.max(1, candidateIndex);
            }
            for (const stop of existingStops.filter(item => item.orderIndex >= insertIndex).sort((left, right) => right.orderIndex - left.orderIndex)) {
                await stop.update({ orderIndex: stop.orderIndex + 1 }, { transaction });
            }
            await db.TripStop.create({
                tripGuid: guid,
                orderIndex: insertIndex,
                stopType: 'rest',
                name: name || address,
                address,
                latitude,
                longitude,
                comment,
                providerPlaceId,
                isSuggested: true,
                isConfirmed: true
            }, { transaction });
            await trip.update({ routeCalculatedAt: null }, { transaction });
            await addEvent(trip, user.guid, 'rest_stop_confirmed', trip.status, trip.status, { providerPlaceId, name: name || address }, transaction);
        });
        return this.get(guid, user);
    },

    async create(input, user) {
        if (!managers.has(user.role)) throw new AppError('Создавать рейсы может только логист или администратор', 'FORBIDDEN', 403);
        const values = normalizeTripInput(input);
        const trip = await db.sequelize.transaction(async transaction => {
            await validateAndLockResources(values, transaction);
            const year = values.plannedStartAt.getUTCFullYear();
            const created = await db.Trip.create({
                tripNumber: `LC-${year}-${randomUUID().slice(0, 8).toUpperCase()}`,
                counterpartyGuid: values.counterpartyGuid,
                cargoGuid: values.cargoGuid,
                vehicleGuid: values.vehicleGuid,
                driverGuid: values.driverGuid,
                createdByGuid: user.guid,
                status: 'planned',
                plannedStartAt: values.plannedStartAt,
                plannedEndAt: values.plannedEndAt,
                originAddress: values.origin.address,
                originLatitude: values.origin.latitude,
                originLongitude: values.origin.longitude,
                destinationAddress: values.destination.address,
                destinationLatitude: values.destination.latitude,
                destinationLongitude: values.destination.longitude,
                revenue: values.revenue,
                plannedFuelLiters: values.plannedFuelLiters,
                notes: values.notes
            }, { transaction });
            await persistStops(created, values, transaction);
            await addEvent(created, user.guid, 'created', null, 'planned', {}, transaction);
            return created;
        });
        return this.get(trip.guid, user);
    },

    async update(guid, input, user) {
        if (!managers.has(user.role)) throw new AppError('Изменять рейсы может только логист или администратор', 'FORBIDDEN', 403);
        ensureGuid(guid);
        await db.sequelize.transaction(async transaction => {
            const trip = await db.Trip.findByPk(guid, { transaction, lock: transaction.LOCK.UPDATE });
            if (!trip) throw new AppError('Рейс не найден', 'NOT_FOUND', 404);
            if (trip.status !== 'planned') throw new AppError('Изменять можно только запланированный рейс', 'CONFLICT', 409);
            const values = normalizeTripInput(input, trip);
            await validateAndLockResources(values, transaction, trip.guid);
            const previousStatus = trip.status;
            await trip.update({
                counterpartyGuid: values.counterpartyGuid,
                cargoGuid: values.cargoGuid,
                vehicleGuid: values.vehicleGuid,
                driverGuid: values.driverGuid,
                plannedStartAt: values.plannedStartAt,
                plannedEndAt: values.plannedEndAt,
                originAddress: values.origin.address,
                originLatitude: values.origin.latitude,
                originLongitude: values.origin.longitude,
                destinationAddress: values.destination.address,
                destinationLatitude: values.destination.latitude,
                destinationLongitude: values.destination.longitude,
                revenue: values.revenue,
                plannedFuelLiters: values.plannedFuelLiters,
                plannedDistanceKm: null,
                plannedDurationMinutes: null,
                routeGeometry: null,
                routeProvider: null,
                routeCalculatedAt: null,
                notes: values.notes
            }, { transaction });
            await persistStops(trip, values, transaction);
            await addEvent(trip, user.guid, 'updated', previousStatus, previousStatus, {}, transaction);
        });
        return this.get(guid, user);
    },

    async cancel(guid, user) {
        if (!managers.has(user.role)) throw new AppError('Отменять рейсы может только логист или администратор', 'FORBIDDEN', 403);
        ensureGuid(guid);
        await db.sequelize.transaction(async transaction => {
            const trip = await db.Trip.findByPk(guid, { transaction, lock: transaction.LOCK.UPDATE });
            if (!trip) throw new AppError('Рейс не найден', 'NOT_FOUND', 404);
            if (trip.status !== 'planned') throw new AppError('Отменить можно только запланированный рейс', 'CONFLICT', 409);
            await trip.update({ status: 'cancelled' }, { transaction });
            await addEvent(trip, user.guid, 'cancelled', 'planned', 'cancelled', {}, transaction);
        });
        return this.get(guid, user);
    },

    async start(guid, user) {
        ensureGuid(guid);
        const trip = await db.sequelize.transaction(async transaction => {
            const current = await db.Trip.findByPk(guid, { transaction, lock: transaction.LOCK.UPDATE });
            if (!current) throw new AppError('Рейс не найден', 'NOT_FOUND', 404);
            await ensureAccess(current, user);
            if (current.status !== 'planned') throw new AppError('Начать можно только запланированный рейс', 'CONFLICT', 409);
            const vehicle = await db.Vehicle.findByPk(current.vehicleGuid, { transaction, lock: transaction.LOCK.UPDATE });
            const driver = await db.Driver.findByPk(current.driverGuid, { transaction, lock: transaction.LOCK.UPDATE });
            if (!vehicle || vehicle.status === 'repair') throw new AppError('Транспортное средство недоступно', 'CONFLICT', 409);
            if (!driver || ['vacation', 'sick'].includes(driver.status)) throw new AppError('Водитель недоступен', 'CONFLICT', 409);
            const activeConflict = await db.Trip.findOne({
                where: {
                    guid: { [Op.ne]: current.guid },
                    status: 'in_progress',
                    [Op.or]: [{ vehicleGuid: current.vehicleGuid }, { driverGuid: current.driverGuid }]
                },
                attributes: ['guid', 'tripNumber'],
                transaction
            });
            if (activeConflict) throw new AppError(`Ресурс уже используется в рейсе ${activeConflict.tripNumber}`, 'CONFLICT', 409);
            await current.update({ status: 'in_progress', actualStartAt: new Date() }, { transaction });
            await vehicle.update({ status: 'on_trip' }, { transaction });
            await driver.update({ status: 'on_trip' }, { transaction });
            await addEvent(current, user.guid, 'started', 'planned', 'in_progress', {}, transaction);
            return current;
        });
        return this.get(trip.guid, user);
    },

    async updateActuals(guid, input, user) {
        ensureGuid(guid);
        if (!input || typeof input !== 'object' || Array.isArray(input)) throw new AppError('Передайте фактические данные в формате объекта', 'VALID_ERR', 400);
        const allowed = ['actualDistanceKm', 'actualFuelLiters'];
        const unknown = Object.keys(input || {}).filter(key => !allowed.includes(key));
        if (unknown.length) throw new AppError('Переданы неизвестные поля фактических данных', 'VALID_ERR', 400, { fields: unknown });
        const values = {};
        for (const key of allowed) if (input[key] !== undefined) values[key] = decimal(input[key], key, { nullable: false });
        if (!Object.keys(values).length) throw new AppError('Передайте фактический пробег и/или расход топлива', 'VALID_ERR', 400);

        await db.sequelize.transaction(async transaction => {
            const trip = await db.Trip.findByPk(guid, { transaction, lock: transaction.LOCK.UPDATE });
            if (!trip) throw new AppError('Рейс не найден', 'NOT_FOUND', 404);
            await ensureAccess(trip, user);
            if (trip.status !== 'in_progress') throw new AppError('Вносить фактические данные можно только по рейсу в пути', 'CONFLICT', 409);
            await trip.update(values, { transaction });
            await addEvent(trip, user.guid, 'actuals_updated', trip.status, trip.status, values, transaction);
        });
        return this.get(guid, user);
    },

    async addCheckpoint(guid, input, user) {
        ensureGuid(guid);
        if (input !== undefined && input !== null && (typeof input !== 'object' || Array.isArray(input))) throw new AppError('Передайте данные отметки в формате объекта', 'VALID_ERR', 400);
        const unknown = Object.keys(input || {}).filter(key => !['comment', 'stopGuid'].includes(key));
        if (unknown.length) throw new AppError('Переданы неизвестные поля отметки', 'VALID_ERR', 400, { fields: unknown });
        if (input?.comment !== undefined && (typeof input.comment !== 'string' || input.comment.length > 1000)) {
            throw new AppError('Комментарий должен быть не длиннее 1000 символов', 'VALID_ERR', 400);
        }
        await db.sequelize.transaction(async transaction => {
            const trip = await db.Trip.findByPk(guid, { transaction, lock: transaction.LOCK.UPDATE });
            if (!trip) throw new AppError('Рейс не найден', 'NOT_FOUND', 404);
            await ensureAccess(trip, user);
            if (trip.status !== 'in_progress') throw new AppError('Отмечать точки можно только в рейсе', 'CONFLICT', 409);
            if (input?.stopGuid) {
                ensureGuid(input.stopGuid);
                const stop = await db.TripStop.findOne({ where: { guid: input.stopGuid, tripGuid: trip.guid }, transaction, lock: transaction.LOCK.UPDATE });
                if (!stop) throw new AppError('Точка маршрута не найдена', 'NOT_FOUND', 404);
                if (stop.actualArrivalAt) throw new AppError('Прибытие в эту точку уже зафиксировано', 'CONFLICT', 409);
                await stop.update({ actualArrivalAt: new Date() }, { transaction });
                await addEvent(trip, user.guid, 'stop_arrived', trip.status, trip.status, { stopGuid: stop.guid, address: stop.address, comment: input?.comment?.trim() || null }, transaction);
            } else {
                await addEvent(trip, user.guid, 'checkpoint', trip.status, trip.status, { comment: input?.comment?.trim() || null }, transaction);
            }
        });
        return this.get(guid, user);
    },

    async addExpense(guid, input, user) {
        ensureGuid(guid);
        if (!input || typeof input !== 'object' || Array.isArray(input)) throw new AppError('Передайте данные расхода в формате объекта', 'VALID_ERR', 400);
        const unknown = Object.keys(input).filter(key => !['category', 'amount', 'spentAt', 'comment'].includes(key));
        if (unknown.length) throw new AppError('Переданы неизвестные поля расхода', 'VALID_ERR', 400, { fields: unknown });
        const categories = new Set(['fuel', 'repair', 'toll', 'other']);
        if (!categories.has(input?.category)) throw new AppError('Укажите категорию расхода', 'VALID_ERR', 400, { field: 'category' });
        const amount = decimal(input.amount, 'amount', { nullable: false });
        if (amount <= 0) throw new AppError('Сумма расхода должна быть больше нуля', 'VALID_ERR', 400, { field: 'amount' });
        const spentAt = input.spentAt ? parseDate(input.spentAt, 'расхода') : new Date();
        if (input.comment !== undefined && (typeof input.comment !== 'string' || input.comment.length > 500)) {
            throw new AppError('Комментарий должен быть не длиннее 500 символов', 'VALID_ERR', 400);
        }
        await db.sequelize.transaction(async transaction => {
            const trip = await db.Trip.findByPk(guid, { transaction, lock: transaction.LOCK.UPDATE });
            if (!trip) throw new AppError('Рейс не найден', 'NOT_FOUND', 404);
            await ensureAccess(trip, user);
            if (trip.status !== 'in_progress') throw new AppError('Добавлять расходы можно только по рейсу в пути', 'CONFLICT', 409);
            await db.TripExpense.create({
                tripGuid: trip.guid,
                createdByGuid: user.guid,
                category: input.category,
                amount,
                spentAt,
                comment: input.comment?.trim() || null
            }, { transaction });
            await addEvent(trip, user.guid, 'expense_added', trip.status, trip.status, { category: input.category, amount }, transaction);
        });
        return this.get(guid, user);
    },

    async complete(guid, user) {
        ensureGuid(guid);
        const completedTrip = await db.sequelize.transaction(async transaction => {
            const trip = await db.Trip.findByPk(guid, { transaction, lock: transaction.LOCK.UPDATE });
            if (!trip) throw new AppError('Рейс не найден', 'NOT_FOUND', 404);
            await ensureAccess(trip, user);
            if (trip.status !== 'in_progress') throw new AppError('Завершить можно только рейс в пути', 'CONFLICT', 409);
            if (trip.actualDistanceKm === null || trip.actualFuelLiters === null) {
                throw new AppError('Перед завершением укажите фактический пробег и расход топлива', 'VALID_ERR', 400);
            }
            await db.Vehicle.findByPk(trip.vehicleGuid, { transaction, lock: transaction.LOCK.UPDATE });
            await db.Driver.findByPk(trip.driverGuid, { transaction, lock: transaction.LOCK.UPDATE });
            await trip.update({ status: 'completed', actualEndAt: new Date() }, { transaction });
            await addEvent(trip, user.guid, 'completed', 'in_progress', 'completed', {}, transaction);

            const activeVehicleTrip = await db.Trip.findOne({ where: { guid: { [Op.ne]: trip.guid }, vehicleGuid: trip.vehicleGuid, status: 'in_progress' }, transaction });
            const activeDriverTrip = await db.Trip.findOne({ where: { guid: { [Op.ne]: trip.guid }, driverGuid: trip.driverGuid, status: 'in_progress' }, transaction });
            if (!activeVehicleTrip) await db.Vehicle.update({ status: 'available' }, { where: { guid: trip.vehicleGuid }, transaction });
            if (!activeDriverTrip) await db.Driver.update({ status: 'available' }, { where: { guid: trip.driverGuid }, transaction });
            return trip;
        });
        return this.get(completedTrip.guid, user);
    }
};
