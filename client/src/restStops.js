const radians = value => value * Math.PI / 180;

const distanceMeters = (left, right) => {
    const latitudeDelta = radians(right[1] - left[1]);
    const longitudeDelta = radians(right[0] - left[0]);
    const value = Math.sin(latitudeDelta / 2) ** 2
        + Math.cos(radians(left[1])) * Math.cos(radians(right[1])) * Math.sin(longitudeDelta / 2) ** 2;
    return 6371000 * 2 * Math.atan2(Math.sqrt(value), Math.sqrt(1 - value));
};

export function getRestStopCandidates(trip) {
    const durationMinutes = Number(trip?.plannedDurationMinutes);
    const coordinates = trip?.routeGeometry?.coordinates || trip?.routeGeometry?.geometry?.coordinates || [];
    if (durationMinutes <= 24 * 60 || coordinates.length < 2) return [];

    let routeLengthMeters = 0;
    for (let index = 1; index < coordinates.length; index += 1) {
        routeLengthMeters += distanceMeters(coordinates[index - 1], coordinates[index]);
    }
    if (!routeLengthMeters) return [];

    const candidates = [];
    const breakIntervalMinutes = 4 * 60;
    const finalBufferMinutes = 2 * 60;
    for (let elapsedMinutes = breakIntervalMinutes; elapsedMinutes < durationMinutes - finalBufferMinutes; elapsedMinutes += breakIntervalMinutes) {
        const progress = elapsedMinutes / durationMinutes;
        candidates.push({
            id: `rest-${elapsedMinutes}`,
            progress,
            elapsedHours: elapsedMinutes / 60,
            routeKm: Math.round(routeLengthMeters * progress / 1000)
        });
    }
    return candidates;
}
