import { z } from 'zod';
import { LANGUAGES } from '../domain/types.js';

/** Reusable request schemas. Bounds are India-wide so obviously wrong coordinates are refused. */
export const geoPointSchema = z.object({
  lat: z.number().min(6).max(38),
  lng: z.number().min(68).max(98),
});

export const uuidParam = (name: string) => z.object({ [name]: z.uuid() });
export const idParams = z.object({ id: z.uuid() });
export const languageSchema = z.enum(LANGUAGES);
export const paiseSchema = z.number().int().positive().max(10_000_000);

export const problemSchema = z.object({
  type: z.string(),
  title: z.string(),
  status: z.number(),
  code: z.string(),
  detail: z.string(),
  details: z.unknown().optional(),
  requestId: z.string(),
});

/** A location from the device, with GPS accuracy and Android's mock-location flag. */
export const deviceLocationSchema = geoPointSchema.extend({
  accuracyM: z.number().min(0).max(10_000).nullable().optional(),
  mocked: z.boolean().optional(),
});
