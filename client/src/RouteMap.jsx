import { useEffect, useMemo } from 'react';
import { CircleMarker, GeoJSON, MapContainer, Marker, Popup, TileLayer, useMap } from 'react-leaflet';
import L from 'leaflet';

const defaultCenter = [55.751244, 37.618423];

function FitBounds({ positions }) {
    const map = useMap();
    const bounds = useMemo(() => positions.length ? L.latLngBounds(positions) : null, [positions]);
    useEffect(() => {
        if (bounds?.isValid()) map.fitBounds(bounds, { padding: [24, 24], maxZoom: 12 });
    }, [bounds, map]);
    return null;
}

function MapClickPicker({ enabled, onPick }) {
    const map = useMap();
    useEffect(() => {
        if (!enabled) return undefined;
        const handleClick = event => onPick?.({ latitude: event.latlng.lat, longitude: event.latlng.lng });
        map.getContainer().style.cursor = 'crosshair';
        map.on('click', handleClick);
        return () => {
            map.off('click', handleClick);
            map.getContainer().style.cursor = '';
        };
    }, [enabled, map, onPick]);
    return null;
}

function mapDistance(left, right) {
    const radians = value => value * Math.PI / 180;
    const latitudeDelta = radians(right[1] - left[1]);
    const longitudeDelta = radians(right[0] - left[0]);
    const value = Math.sin(latitudeDelta / 2) ** 2 + Math.cos(radians(left[1])) * Math.cos(radians(right[1])) * Math.sin(longitudeDelta / 2) ** 2;
    return 6371000 * 2 * Math.atan2(Math.sqrt(value), Math.sqrt(1 - value));
}

function coordinateAtProgress(coordinates, progress) {
    const segments = [];
    let totalDistance = 0;
    for (let index = 1; index < coordinates.length; index += 1) {
        const start = coordinates[index - 1];
        const end = coordinates[index];
        const distance = mapDistance(start, end);
        segments.push({ start, end, distance });
        totalDistance += distance;
    }
    let remaining = totalDistance * progress;
    for (const segment of segments) {
        if (remaining <= segment.distance) {
            const ratio = segment.distance ? remaining / segment.distance : 0;
            return [segment.start[0] + (segment.end[0] - segment.start[0]) * ratio, segment.start[1] + (segment.end[1] - segment.start[1]) * ratio];
        }
        remaining -= segment.distance;
    }
    return coordinates.at(-1);
}

export default function RouteMap({ trip, suggestions = [], restStopCandidates = [], selectedRestStopPoint, onSelectRestStopPoint, mapPickEnabled = false, draftMapPoint, onMapPick }) {
    const stops = trip.stops || [];
    const geometry = trip.routeGeometry;
    const routeFeature = geometry?.type === 'Feature' ? geometry : geometry ? { type: 'Feature', properties: {}, geometry } : null;
    const routeCoordinates = routeFeature?.geometry?.coordinates || [];
    const candidatePositions = restStopCandidates.map(point => {
        const [longitude, latitude] = coordinateAtProgress(routeCoordinates, point.progress);
        return [Number(latitude), Number(longitude)];
    });
    const positions = [
        ...routeCoordinates.filter(point => Array.isArray(point) && point.length >= 2).map(([longitude, latitude]) => [Number(latitude), Number(longitude)]),
        ...stops.filter(stop => stop.latitude !== null && stop.longitude !== null).map(stop => [Number(stop.latitude), Number(stop.longitude)]),
        ...suggestions.map(stop => [Number(stop.latitude), Number(stop.longitude)]),
        ...candidatePositions,
        ...(draftMapPoint ? [[Number(draftMapPoint.latitude), Number(draftMapPoint.longitude)]] : [])
    ].filter(position => position.every(Number.isFinite));

    const canShowMap = Boolean(routeFeature || positions.length || mapPickEnabled);
    return <div className={`route-map-wrap${mapPickEnabled ? ' map-pick-active' : ''}`}>
        {canShowMap ? <MapContainer className="route-map" center={positions[0] || defaultCenter} zoom={6} scrollWheelZoom attributionControl={false}>
            <TileLayer
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>'
                url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
                maxZoom={19}
            />
            <FitBounds positions={positions} />
            <MapClickPicker enabled={mapPickEnabled} onPick={onMapPick} />
            {routeFeature && <GeoJSON data={routeFeature} style={{ color: '#635bda', weight: 5, opacity: 0.85 }} />}
            {stops.filter(stop => stop.latitude !== null && stop.longitude !== null).map(stop => <CircleMarker
                key={stop.guid}
                center={[Number(stop.latitude), Number(stop.longitude)]}
                radius={stop.stopType === 'origin' || stop.stopType === 'destination' ? 8 : 6}
                pathOptions={{ color: stop.stopType === 'destination' ? '#635bda' : stop.stopType === 'rest' ? (stop.isSuggested ? '#198d70' : '#3875b8') : '#f08c46', fillOpacity: 0.95 }}
            ><Popup><strong>{stop.name || (stop.stopType === 'origin' ? 'Погрузка' : stop.stopType === 'destination' ? 'Разгрузка' : 'Остановка')}</strong><br />{stop.address}{stop.comment && <><br /><small>{stop.comment}</small></>}</Popup></CircleMarker>)}
            {suggestions.map(stop => <CircleMarker
                key={stop.providerPlaceId}
                center={[Number(stop.latitude), Number(stop.longitude)]}
                radius={7}
                pathOptions={{ color: '#198d70', fillOpacity: 0.9 }}
            ><Popup><strong>{stop.name}</strong><br />{stop.address || 'Адрес не указан в POI'}<br /><small>Место размещения OpenStreetMap</small></Popup></CircleMarker>)}
            {draftMapPoint && <CircleMarker center={[draftMapPoint.latitude, draftMapPoint.longitude]} radius={10} pathOptions={{ color: '#274c77', fillColor: '#4d8ac9', fillOpacity: 0.95 }}><Popup>Выбранная пользовательская точка</Popup></CircleMarker>}
            {restStopCandidates.map((point, index) => {
                const active = selectedRestStopPoint?.id === point.id;
                const icon = L.divIcon({ className: `rest-point-marker${active ? ' active' : ''}`, html: String(index + 1), iconSize: [28, 28], iconAnchor: [14, 14] });
                return <Marker
                    key={point.id}
                    position={candidatePositions[index]}
                    icon={icon}
                    eventHandlers={{ click: () => onSelectRestStopPoint?.(point) }}
                ><Popup><strong>Точка отдыха после ~{point.elapsedHours} ч</strong><br />Примерно {point.routeKm} км от начала<br /><small>Нажмите, чтобы найти гостиницы в радиусе 2 км</small></Popup></Marker>;
            })}
        </MapContainer> : <div className="route-map-empty">Сначала постройте маршрут — здесь появится карта с его линией и остановками.</div>}
        <div className="map-legend"><span><i className="legend-route" />Маршрут</span><span><i className="legend-stop" />Остановки</span>{restStopCandidates.length > 0 && <span><i className="legend-rest-point" />Точки отдыха (нажмите)</span>}{suggestions.length > 0 && <span><i className="legend-suggestion" />Гостиницы в радиусе</span>}<a className="map-attribution" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap contributors</a></div>
    </div>;
}
