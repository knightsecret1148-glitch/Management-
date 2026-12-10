import { AttendanceRecord, CampusLocation } from '../types/hr';

export function haversineDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

export interface GeoFenceEvaluation {
  nearestCampus: CampusLocation | null;
  distanceMeters: number;
  withinFence: boolean;
  allowOutsideRequest: boolean;
}

export function evaluateGeoFence(
  lat: number,
  lng: number,
  campuses: CampusLocation[]
): GeoFenceEvaluation {
  const activeCampuses = campuses.filter((c) => c.isActive);
  let nearestCampus: CampusLocation | null = null;
  let minDistance = Infinity;

  for (const campus of activeCampuses) {
    const dist = haversineDistanceMeters(lat, lng, campus.latitude, campus.longitude);
    if (dist < minDistance) {
      minDistance = dist;
      nearestCampus = campus;
    }
  }

  if (!nearestCampus) {
    return { nearestCampus: null, distanceMeters: 0, withinFence: false, allowOutsideRequest: false };
  }

  return {
    nearestCampus,
    distanceMeters: Math.round(minDistance),
    withinFence: minDistance <= nearestCampus.radiusMeters,
    allowOutsideRequest: nearestCampus.allowOutsideRequest,
  };
}

export function runAntiSpoofChecks(params: {
  lat: number;
  lng: number;
  accuracy: number;
  maxAccuracyAllowed: number;
  recentEmployeeAttendance: AttendanceRecord[];
  faceMatchScore?: number;
}): { rejectedReason?: string; flags: string[] } {
  const flags: string[] = [];

  if (params.accuracy > params.maxAccuracyAllowed) {
    flags.push('LOW_GPS_ACCURACY');
  }

  // Flag suspiciously exact zero-jitter or mock-location characteristics
  if (params.accuracy <= 1.2) {
    flags.push('MOCK_PRECISION_SUSPECT');
  }

  const repeatedExact = params.recentEmployeeAttendance.some(
    (rec) =>
      rec.checkInLat !== undefined &&
      rec.checkInLng !== undefined &&
      Math.abs(rec.checkInLat - params.lat) < 0.000001 &&
      Math.abs(rec.checkInLng - params.lng) < 0.000001
  );
  if (repeatedExact) {
    flags.push('REPEATED_IDENTICAL_COORDS');
  }

  if (typeof params.faceMatchScore === 'number' && params.faceMatchScore < 72) {
    flags.push('LOW_FACE_MATCH');
  }

  return { flags };
}

export function getDeviceMetadata() {
  return {
    userAgent: typeof navigator !== 'undefined' ? navigator.userAgent.slice(0, 120) : 'Unknown',
    platform: typeof navigator !== 'undefined' ? navigator.platform : 'Web',
    screen: typeof window !== 'undefined' ? `${window.screen.width}x${window.screen.height}` : 'Unknown',
  };
}
