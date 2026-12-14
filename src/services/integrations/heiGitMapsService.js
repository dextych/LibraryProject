import { config } from '../../../config/config.js';
import { AppError } from '../../infrastructure/errors/appError.js';

const providerError = (response) => {
    if (response.status === 401 || response.status === 403) {
        return new AppError('HeiGIT отклонил запрос. Проверьте ключ и квоту API в кабинете.', 'MAPS_ACCESS_DENIED', 502);
    }
    if (response.status === 429) {
        return new AppError('Превышен лимит запросов HeiGIT. Повторите позже.', 'MAPS_RATE_LIMIT', 503);
    }
    if (response.status >= 500) {
        return new AppError('Сервис карт временно недоступен.', 'MAPS_PROVIDER_UNAVAILABLE', 503);
    }
    return new AppError('Сервис карт отклонил запрос. Проверьте адреса и параметры маршрута.', 'MAPS_PROVIDER_REQUEST_FAILED', 502);
};

const requestJson = async (path, { method = 'GET', body } = {}) => {
    if (!config.maps.apiKey) throw new AppError('Не настроен ключ ORS_API_KEY для картографических функций.', 'MAPS_NOT_CONFIGURED', 503);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), config.maps.timeoutMs);
    try {
        const response = await fetch(`${config.maps.apiBaseUrl}${path}`, {
            method,
            headers: {
                Authorization: config.maps.apiKey,
                ...(body ? { 'Content-Type': 'application/json' } : {})
            },
            ...(body ? { body: JSON.stringify(body) } : {}),
            signal: controller.signal
        });
        const payload = await response.json().catch(() => null);
        if (!response.ok) {
            console.error(JSON.stringify({
                level: 'error',
                event: 'maps_provider_error',
                path,
                providerStatus: response.status,
                providerCode: payload?.error?.code ?? payload?.code ?? null,
                providerMessage: (payload?.error?.message ?? payload?.message ?? '').toString().slice(0, 240)
            }));
            throw providerError(response);
        }
        if (!payload || typeof payload !== 'object') throw new AppError('Сервис карт вернул некорректный ответ.', 'MAPS_INVALID_RESPONSE', 502);
        return payload;
    } catch (error) {
        if (error instanceof AppError) throw error;
        if (error.name === 'AbortError') throw new AppError('Сервис карт не ответил вовремя. Повторите запрос.', 'MAPS_TIMEOUT', 504);
        throw new AppError('Не удалось связаться с сервисом карт.', 'MAPS_NETWORK_ERROR', 503);
    } finally {
        clearTimeout(timeout);
    }
};

const finiteCoordinate = value => Number.isFinite(Number(value));

export const heiGitMapsService = {
    async geocode(address) {
        const query = new URLSearchParams({
            text: address,
            size: '1',
            'boundary.country': config.maps.geocodeCountry
        });
        const result = await requestJson(`/pelias/v1/search?${query}`);
        const feature = result.features?.[0];
        const coordinates = feature?.geometry?.coordinates;
        if (!Array.isArray(coordinates) || !finiteCoordinate(coordinates[0]) || !finiteCoordinate(coordinates[1])) {
            throw new AppError(`Не удалось определить координаты адреса «${address}». Уточните адрес или выберите точку на карте.`, 'ADDRESS_NOT_FOUND', 422);
        }
        return {
            longitude: Number(coordinates[0]),
            latitude: Number(coordinates[1]),
            label: feature.properties?.label || feature.properties?.name || address
        };
    },

    async reverseGeocode(longitude, latitude) {
        const query = new URLSearchParams({
            'point.lat': String(latitude),
            'point.lon': String(longitude),
            size: '1',
            'boundary.country': config.maps.geocodeCountry
        });
        const result = await requestJson(`/pelias/v1/reverse?${query}`);
        const feature = result.features?.[0];
        const properties = feature?.properties || {};
        return properties.label || [properties.name, properties.street, properties.housenumber, properties.locality, properties.region].filter(Boolean).join(', ') || null;
    },

    async directions(points, vehicle) {
        const restrictions = {};
        for (const [source, target] of [['lengthM', 'length'], ['widthM', 'width'], ['heightM', 'height']]) {
            const value = Number(vehicle[source]);
            if (Number.isFinite(value) && value > 0) restrictions[target] = value;
        }
        const options = { vehicle_type: 'hgv' };
        if (Object.keys(restrictions).length) options.profile_params = { restrictions };

        const result = await requestJson('/openrouteservice/v2/directions/driving-hgv/geojson', {
            method: 'POST',
            body: {
                coordinates: points.map(point => [Number(point.longitude), Number(point.latitude)]),
                instructions: false,
                options
            }
        });
        const feature = result.features?.[0];
        const summary = feature?.properties?.summary;
        if (feature?.geometry?.type !== 'LineString' || !Array.isArray(feature.geometry.coordinates) || !summary) {
            throw new AppError('Не удалось построить маршрут по указанным точкам.', 'ROUTE_NOT_FOUND', 422);
        }
        return {
            geometry: feature.geometry,
            distanceKm: Number(summary.distance) / 1000,
            durationMinutes: Math.round(Number(summary.duration) / 60)
        };
    },

    async accommodationAt(longitude, latitude) {
        const result = await requestJson('/openpoiservice/v0/pois', {
            method: 'POST',
            body: {
                request: 'pois',
                geometry: {
                    geojson: { type: 'Point', coordinates: [longitude, latitude] },
                    buffer: 2000
                },
                filters: { category_ids: [106, 107, 108, 109] },
                limit: 30,
                sortby: 'distance'
            }
        });
        return Array.isArray(result.features) ? result.features : [];
    }
};
