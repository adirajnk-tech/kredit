import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import type { AppContext } from '../../../application/context.js';
import { actorOf } from '../../../shared/http/auth.js';
import { presentMe, presentWorkerProfile } from '../../../shared/http/presenters.js';
import {
  deviceLocationSchema,
  geoPointSchema,
  languageSchema,
} from '../../../shared/http/schemas.js';
import { triggerSos } from '../../trust-safety/application/safety.js';
import { exportMyData, setEmergencyContact } from '../application/privacy.js';
import {
  deleteAccount,
  getMe,
  MAX_CONTACTS_PER_SYNC,
  recordConsent,
  setAvailability,
  syncContacts,
  updateProfile,
  updateWorkerLocation,
  upsertWorkerProfile,
} from '../application/profile.js';
import { CONSENT_PURPOSES } from '../domain/user.js';

export const userRoutes =
  (ctx: AppContext): FastifyPluginAsyncZod =>
  async (app) => {
    app.addHook('onRequest', app.authenticate);
    const security = [{ bearerAuth: [] }];

    app.get(
      '/me',
      { schema: { tags: ['me'], summary: 'My account', security } },
      async (request) => {
        const { user, worker, consents } = await getMe(ctx, actorOf(request));
        return {
          user: presentMe(user),
          worker: worker ? presentWorkerProfile(worker) : null,
          consents,
        };
      },
    );

    app.patch(
      '/me',
      {
        schema: {
          tags: ['me'],
          summary: 'Update my profile',
          security,
          body: z.object({
            displayName: z.string().trim().min(2).max(80).optional(),
            photoUrl: z.url().max(1024).nullable().optional(),
            language: languageSchema.optional(),
            area: z.string().trim().max(120).nullable().optional(),
            home: geoPointSchema.nullable().optional(),
            birthYear: z.number().int().min(1900).max(2100).optional(),
            confirmAdult: z.literal(true).optional(),
          }),
        },
      },
      async (request) => presentMe(await updateProfile(ctx, actorOf(request), request.body)),
    );

    app.get(
      '/me/export',
      {
        schema: {
          tags: ['me'],
          summary: 'Download a copy of all my data (right to access)',
          security,
        },
      },
      async (request, reply) => {
        reply.header('content-disposition', 'attachment; filename="kredit-my-data.json"');
        return exportMyData(ctx, actorOf(request));
      },
    );

    app.put(
      '/me/emergency-contact',
      {
        schema: {
          tags: ['me'],
          summary: 'Set or clear my emergency contact (stored encrypted)',
          security,
          body: z.object({
            contact: z
              .object({
                name: z.string().trim().min(2).max(60),
                phone: z.string().trim().min(10).max(16),
              })
              .nullable(),
          }),
        },
      },
      async (request) => setEmergencyContact(ctx, actorOf(request), request.body.contact),
    );

    app.post(
      '/me/sos',
      {
        config: { rateLimit: { max: 10, timeWindow: '1 minute' } },
        schema: {
          tags: ['me'],
          summary: 'SOS: alert the KREDIT safety team and get emergency numbers',
          security,
          body: z.object({
            lat: z.number().min(-90).max(90),
            lng: z.number().min(-180).max(180),
            accuracyM: z.number().min(0).max(100000).nullable().optional(),
            taskId: z.uuid().nullable().optional(),
          }),
        },
      },
      async (request, reply) =>
        reply.status(201).send(await triggerSos(ctx, actorOf(request), request.body)),
    );

    app.delete(
      '/me',
      { schema: { tags: ['me'], summary: 'Delete my account and personal data', security } },
      async (request, reply) => {
        await deleteAccount(ctx, actorOf(request));
        return reply.status(204).send();
      },
    );

    app.put(
      '/me/worker-profile',
      {
        schema: {
          tags: ['me'],
          summary: 'Create or update my worker profile (adds the worker role)',
          security,
          body: z.object({
            headline: z.string().trim().max(120).nullable().optional(),
            bio: z.string().trim().max(1000).nullable().optional(),
            skills: z.array(z.string().min(2).max(40)).max(10).optional(),
            radiusKm: z.number().int().min(1).max(50).optional(),
            location: geoPointSchema.optional(),
            upiVpa: z.string().max(256).nullable().optional(),
            yearsExperience: z.number().int().min(0).max(60).nullable().optional(),
          }),
        },
      },
      async (request) =>
        presentWorkerProfile(await upsertWorkerProfile(ctx, actorOf(request), request.body)),
    );

    app.put(
      '/me/availability',
      {
        schema: {
          tags: ['me'],
          summary: 'Go available or unavailable for work',
          security,
          body: z.object({ isAvailable: z.boolean(), location: deviceLocationSchema.optional() }),
        },
      },
      async (request) =>
        presentWorkerProfile(await setAvailability(ctx, actorOf(request), request.body)),
    );

    app.post(
      '/me/location',
      {
        config: { rateLimit: { max: 30, timeWindow: '1 minute' } },
        schema: {
          tags: ['me'],
          summary: 'Report my current location while available (worker)',
          security,
          body: deviceLocationSchema,
        },
      },
      async (request) => updateWorkerLocation(ctx, actorOf(request), request.body),
    );

    app.post(
      '/me/consents',
      {
        schema: {
          tags: ['me'],
          summary: 'Grant or withdraw consent (DPDP)',
          security,
          body: z.object({
            purpose: z.enum(CONSENT_PURPOSES),
            version: z.string().min(1).max(20),
            granted: z.boolean(),
          }),
        },
      },
      async (request) => recordConsent(ctx, actorOf(request), request.body),
    );

    app.put(
      '/me/contacts',
      {
        bodyLimit: 1024 * 1024,
        schema: {
          tags: ['me'],
          summary: 'Replace my contact list for trust links (numbers are hashed, never stored)',
          security,
          body: z.object({ phones: z.array(z.string().max(32)).max(MAX_CONTACTS_PER_SYNC) }),
        },
      },
      async (request) => syncContacts(ctx, actorOf(request), request.body),
    );
  };
