import * as Location from 'expo-location';
import type { DeviceLocation, GeoPoint } from '@/api';

export const PANAJI: GeoPoint = { lat: 15.4909, lng: 73.8278 };

/**
 * Current position with accuracy and the OS "mocked" flag (fake-GPS apps), which the server's
 * fraud rules use. Returns null if the person declines; callers fall back gracefully.
 */
export async function currentLocation(): Promise<DeviceLocation | null> {
  try {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') return null;
    const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
    return {
      lat: pos.coords.latitude,
      lng: pos.coords.longitude,
      accuracyM: pos.coords.accuracy ?? undefined,
      mocked: (pos as { mocked?: boolean }).mocked ?? undefined,
    };
  } catch {
    return null;
  }
}

/** The pilot is India-only; the API rejects points outside India's bounding box. */
export const inIndia = (p: GeoPoint) => p.lat >= 6 && p.lat <= 38 && p.lng >= 68 && p.lng <= 98;
