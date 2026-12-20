import type { GeoPoint } from '@/api/types';
import { haversineKm } from '@/domain/geo';

/** Common pickup and drop points across Goa, so people can pick a route without typing. */
export const GOA_SPOTS: (GeoPoint & { label: string; region: 'North' | 'South' | 'Central' })[] = [
  { label: 'Panaji (Kadamba bus stand)', lat: 15.4989, lng: 73.8278, region: 'Central' },
  { label: 'Porvorim', lat: 15.5363, lng: 73.8256, region: 'North' },
  { label: 'Mapusa', lat: 15.5937, lng: 73.8142, region: 'North' },
  { label: 'Calangute', lat: 15.5439, lng: 73.7553, region: 'North' },
  { label: 'Candolim', lat: 15.5186, lng: 73.7624, region: 'North' },
  { label: 'Baga', lat: 15.5553, lng: 73.7517, region: 'North' },
  { label: 'Anjuna', lat: 15.5733, lng: 73.7407, region: 'North' },
  { label: 'Siolim', lat: 15.6197, lng: 73.7612, region: 'North' },
  { label: 'Arambol', lat: 15.6869, lng: 73.7044, region: 'North' },
  { label: 'Pernem', lat: 15.7202, lng: 73.7967, region: 'North' },
  { label: 'Mopa airport', lat: 15.7313, lng: 73.8637, region: 'North' },
  { label: 'Thivim station', lat: 15.6153, lng: 73.8743, region: 'North' },
  { label: 'Bicholim', lat: 15.5889, lng: 73.9494, region: 'North' },
  { label: 'Old Goa', lat: 15.5009, lng: 73.9116, region: 'Central' },
  { label: 'Goa University, Taleigao', lat: 15.4589, lng: 73.8343, region: 'Central' },
  { label: 'Goa Medical College, Bambolim', lat: 15.4627, lng: 73.8538, region: 'Central' },
  { label: 'Karmali station', lat: 15.4925, lng: 73.9118, region: 'Central' },
  { label: 'Ponda', lat: 15.4034, lng: 74.0152, region: 'Central' },
  { label: 'Vasco da Gama', lat: 15.3982, lng: 73.8113, region: 'South' },
  { label: 'Dabolim airport', lat: 15.3808, lng: 73.8314, region: 'South' },
  { label: 'Verna', lat: 15.3549, lng: 73.9312, region: 'South' },
  { label: 'Margao (Madgaon)', lat: 15.2832, lng: 73.9862, region: 'South' },
  { label: 'Madgaon station', lat: 15.2669, lng: 73.9709, region: 'South' },
  { label: 'Colva', lat: 15.2793, lng: 73.9223, region: 'South' },
  { label: 'Benaulim', lat: 15.2565, lng: 73.9285, region: 'South' },
  { label: 'Quepem', lat: 15.2125, lng: 74.0772, region: 'South' },
  { label: 'Canacona (Chaudi)', lat: 15.0094, lng: 74.0473, region: 'South' },
  { label: 'Palolem', lat: 15.01, lng: 74.0232, region: 'South' },
];

/** The named spot closest to a point, for labelling "my location". */
export function nearestSpot(p: GeoPoint) {
  return GOA_SPOTS.reduce((best, s) => (haversineKm(p, s) < haversineKm(p, best) ? s : best));
}
