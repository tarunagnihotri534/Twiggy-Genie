/**
 * Calculate great-circle distance in kilometers using the Haversine formula.
 */
export function haversineKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

/**
 * Travel time in minutes assuming ~24 km/h urban delivery speed (min 5 min).
 */
export function calculateTravelMinutes(
  userLat: number | null | undefined,
  userLng: number | null | undefined,
  restLat: number,
  restLng: number,
): number {
  if (typeof userLat !== 'number' || typeof userLng !== 'number') {
    return 12; // sensible default if user has no coordinates
  }
  const km = haversineKm(userLat, userLng, restLat, restLng);
  return Math.max(5, Math.round((km / 24) * 60));
}

/**
 * Total Delivery ETA = prep_minutes + distance-based travel time.
 */
export function calculateDeliveryEta(
  prepMinutes: number,
  userLat: number | null | undefined,
  userLng: number | null | undefined,
  restLat: number,
  restLng: number,
): number {
  return prepMinutes + calculateTravelMinutes(userLat, userLng, restLat, restLng);
}
