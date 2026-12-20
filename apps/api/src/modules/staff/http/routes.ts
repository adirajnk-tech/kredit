import type { FastifyPluginAsyncZod, ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import type { AppContext } from '../../../application/context.js';
import { UnauthenticatedError } from '../../../shared/domain/errors.js';
import { presentMe } from '../../../shared/http/presenters.js';
import { idParams } from '../../../shared/http/schemas.js';
import { cancelEvent } from '../../events/application/events.js';
import { hidePlace } from '../../places/application/places.js';
import {
  communityOverview,
  listReportQueue,
  resolveReports,
} from '../../reports/application/reports.js';
import { REPORT_ACTIONS, REPORT_TARGETS } from '../../reports/domain/report.js';
import { hideListing } from '../../skills/application/skills.js';
import { TICKET_CHANNELS, TICKET_KINDS, TICKET_STATUSES } from '../../support/application/ports.js';
import {
  getTicket,
  listTickets,
  logTicket,
  replyToTicket,
} from '../../support/application/support.js';
import {
  adjustKarma,
  getUserRisk,
  listDisputes,
  listFlags,
  reviewFlag,
  setKarmaFrozen,
  setLeaderRole,
  setUserStatus,
} from '../../trust-safety/application/admin.js';
import { resolveDispute } from '../../trust-safety/application/disputes.js';
import {
  badgesForUser,
  listVerificationQueue,
  recordInPersonCheck,
  reviewVerification,
} from '../../verification/application/verification.js';
import {
  getAuditLog,
  getDashboard,
  getUserDetail,
  searchUsers,
  unmaskUserField,
} from '../application/ops.js';
import type { StaffActor } from '../application/ports.js';
import {
  acceptInvite,
  authenticateStaff,
  createInvite,
  getInvite,
  getStaffMe,
  requirePermission,
  staffAudit,
  staffLogin,
  staffLogout,
} from '../application/staff-auth.js';
import { changeStaffRole, listTeam, revokeInvite, setStaffStatus } from '../application/team.js';
import { STAFF_ROLES } from '../domain/permissions.js';

declare module 'fastify' {
  interface FastifyRequest {
    staff: StaffActor | null;
  }
}

const staffOf = (request: { staff: StaffActor | null }): StaffActor => {
  if (!request.staff) throw new UnauthenticatedError();
  return request.staff;
};

const security = [{ staffAuth: [] }];
const reason = z.string().trim().min(3).max(500);
const client = (request: { headers: Record<string, unknown>; ip: string }) => ({
  userAgent:
    typeof request.headers['user-agent'] === 'string' ? request.headers['user-agent'] : null,
  ip: request.ip,
});

/**
 * Admin portal API, mounted at /admin/v1. Separate from the app API: its own accounts, its own
 * token type, no sign-up. The only public routes are sign-in and accepting an invite link.
 */
export const staffRoutes =
  (ctx: AppContext, authRateLimitPerMinute: number): FastifyPluginAsyncZod =>
  async (app) => {
    app.decorateRequest('staff', null);
    const strict = { rateLimit: { max: authRateLimitPerMinute, timeWindow: '1 minute' } };

    // ---- Public: sign-in and invites (rate limited per IP) ----
    app.post(
      '/auth/login',
      {
        config: strict,
        schema: {
          tags: ['admin-auth'],
          summary: 'Sign in with email, password and authenticator code',
          body: z.object({
            email: z.string().trim().max(200),
            password: z.string().min(1).max(200),
            totpCode: z.string().trim().max(10),
          }),
        },
      },
      async (request) => staffLogin(ctx, request.body, client(request)),
    );
    app.get(
      '/invites/:token',
      {
        config: strict,
        schema: {
          tags: ['admin-auth'],
          summary: 'Open an invite link',
          params: z.object({ token: z.string().min(20).max(100) }),
        },
      },
      async (request) => getInvite(ctx, request.params.token),
    );
    app.post(
      '/invites/:token/accept',
      {
        config: strict,
        schema: {
          tags: ['admin-auth'],
          summary: 'Accept an invite: set a password and confirm the authenticator',
          params: z.object({ token: z.string().min(20).max(100) }),
          body: z.object({
            name: z.string().trim().min(2).max(80),
            password: z.string().min(1).max(200),
            totpCode: z.string().trim().max(10),
          }),
        },
      },
      async (request) =>
        acceptInvite(ctx, { token: request.params.token, ...request.body }, client(request)),
    );

    // ---- Everything below needs a staff session ----
    await app.register(async (scope) => {
      const secure = scope.withTypeProvider<ZodTypeProvider>();
      secure.addHook('onRequest', async (request) => {
        const header = request.headers.authorization;
        if (!header?.startsWith('Bearer ')) throw new UnauthenticatedError();
        request.staff = await authenticateStaff(ctx, header.slice(7).trim());
      });

      secure.get(
        '/me',
        { schema: { tags: ['admin-auth'], summary: 'Who am I', security } },
        async (request) => getStaffMe(ctx, staffOf(request)),
      );
      secure.post(
        '/auth/logout',
        { schema: { tags: ['admin-auth'], summary: 'Sign out this session', security } },
        async (request, reply) => {
          await staffLogout(ctx, staffOf(request));
          return reply.status(204).send();
        },
      );

      // Dashboard and users
      secure.get(
        '/dashboard',
        { schema: { tags: ['admin'], summary: 'Pilot numbers', security } },
        async (request) => getDashboard(ctx, staffOf(request)),
      );
      secure.get(
        '/users',
        {
          schema: {
            tags: ['admin'],
            summary: 'Search people by name, phone, email or id (masked)',
            security,
            querystring: z.object({
              q: z.string().max(100).default(''),
              limit: z.coerce.number().int().min(1).max(100).default(25),
            }),
          },
        },
        async (request) => ({
          items: await searchUsers(ctx, staffOf(request), request.query.q, request.query.limit),
        }),
      );
      secure.get(
        '/users/:id',
        {
          schema: { tags: ['admin'], summary: 'Full profile (masked)', security, params: idParams },
        },
        async (request) => getUserDetail(ctx, staffOf(request), request.params.id),
      );
      secure.post(
        '/users/:id/unmask',
        {
          schema: {
            tags: ['admin'],
            summary: 'Show one personal field in full (logged with reason)',
            security,
            params: idParams,
            body: z.object({ field: z.enum(['phone', 'email', 'upi']), reason }),
          },
        },
        async (request) => unmaskUserField(ctx, staffOf(request), request.params.id, request.body),
      );
      secure.post(
        '/places/:id/hide',
        {
          schema: {
            tags: ['admin'],
            summary: 'Hide a fake or abusive place listing',
            security,
            params: idParams,
            body: z.object({ reason }),
          },
        },
        async (request) => hidePlace(ctx, staffOf(request), request.params.id, request.body.reason),
      );
      secure.post(
        '/skills/:id/hide',
        {
          schema: {
            tags: ['admin'],
            summary: 'Hide a skill listing that breaks the rules',
            security,
            params: idParams,
            body: z.object({ reason }),
          },
        },
        async (request) => {
          const staff = staffOf(request);
          requirePermission(staff, 'users.moderate');
          const hidden = await hideListing(ctx, request.params.id);
          await staffAudit(ctx, staff.staffId, 'skill.hide', 'skill_listing', request.params.id, {
            reason: request.body.reason,
          });
          return hidden;
        },
      );

      // Community moderation: reports from people, plus numbers and newest posts
      secure.get(
        '/community',
        {
          schema: {
            tags: ['admin'],
            summary: 'Rides, skills and places this week, open reports and the newest posts',
            security,
          },
        },
        async (request) => communityOverview(ctx, staffOf(request)),
      );
      secure.get(
        '/reports',
        {
          schema: {
            tags: ['admin'],
            summary: 'Open reports grouped by what was reported, most reported first',
            security,
          },
        },
        async (request) => ({ items: await listReportQueue(ctx, staffOf(request)) }),
      );
      secure.post(
        '/reports/resolve',
        {
          schema: {
            tags: ['admin'],
            summary: 'Remove the reported thing, dismiss the reports, or mark them actioned',
            security,
            body: z.object({
              targetType: z.enum(REPORT_TARGETS),
              targetId: z.uuid(),
              action: z.enum(REPORT_ACTIONS),
              note: reason,
            }),
          },
        },
        async (request) => resolveReports(ctx, staffOf(request), request.body),
      );
      secure.get(
        '/verifications',
        { schema: { tags: ['admin'], summary: 'Checks waiting for review', security } },
        async (request) => ({ items: await listVerificationQueue(ctx, staffOf(request)) }),
      );
      secure.post(
        '/verifications/:id/review',
        {
          schema: {
            tags: ['admin'],
            summary: 'Approve or reject a selfie or police check',
            security,
            params: idParams,
            body: z.object({ approve: z.boolean(), note: z.string().trim().max(500).optional() }),
          },
        },
        async (request) =>
          reviewVerification(ctx, staffOf(request), request.params.id, request.body),
      );
      secure.get(
        '/users/:id/verifications',
        {
          schema: {
            tags: ['admin'],
            summary: 'Verification level and checks',
            security,
            params: idParams,
          },
        },
        async (request) => {
          requirePermission(staffOf(request), 'users.read');
          const now = ctx.clock.now();
          const [summary, checks] = await Promise.all([
            badgesForUser(ctx.repos, request.params.id, now),
            ctx.repos.verifications.listForUser(request.params.id),
          ]);
          return { ...summary, checks };
        },
      );
      secure.post(
        '/users/:id/verifications',
        {
          schema: {
            tags: ['admin'],
            summary: 'Record an ID or property seen in person (no ID numbers stored)',
            security,
            params: idParams,
            body: z.object({
              kind: z.enum(['id_seen', 'host_property']),
              note: z.string().trim().min(5).max(300),
            }),
          },
        },
        async (request, reply) =>
          reply
            .status(201)
            .send(
              await recordInPersonCheck(ctx, staffOf(request), request.params.id, request.body),
            ),
      );
      secure.get(
        '/users/:id/risk',
        {
          schema: {
            tags: ['admin'],
            summary: 'Risk score and flag history',
            security,
            params: idParams,
          },
        },
        async (request) => {
          requirePermission(staffOf(request), 'users.read');
          return getUserRisk(ctx, request.params.id);
        },
      );
      secure.post(
        '/users/:id/karma-freeze',
        {
          schema: {
            tags: ['admin'],
            summary: 'Freeze or unfreeze Karma',
            security,
            params: idParams,
            body: z.object({ frozen: z.boolean(), reason }),
          },
        },
        async (request) =>
          presentMe(await setKarmaFrozen(ctx, staffOf(request), request.params.id, request.body)),
      );
      secure.post(
        '/users/:id/status',
        {
          schema: {
            tags: ['admin'],
            summary: 'Suspend or reactivate',
            security,
            params: idParams,
            body: z.object({ status: z.enum(['active', 'suspended']), reason }),
          },
        },
        async (request) =>
          presentMe(await setUserStatus(ctx, staffOf(request), request.params.id, request.body)),
      );
      secure.post(
        '/users/:id/leader',
        {
          schema: {
            tags: ['admin'],
            summary: 'Make someone a community leader, or remove it',
            security,
            params: idParams,
            body: z.object({ leader: z.boolean() }),
          },
        },
        async (request) =>
          presentMe(
            await setLeaderRole(ctx, staffOf(request), request.params.id, request.body.leader),
          ),
      );
      secure.post(
        '/users/:id/karma-adjustments',
        {
          schema: {
            tags: ['admin'],
            summary: 'Manual Karma correction (owners)',
            security,
            params: idParams,
            body: z.object({ points: z.number().min(-200).max(200), reason }),
          },
        },
        async (request, reply) => {
          await adjustKarma(ctx, staffOf(request), request.params.id, request.body);
          return reply.status(204).send();
        },
      );

      // Trust and safety
      secure.get(
        '/flags',
        {
          schema: {
            tags: ['admin'],
            summary: 'Anti-gaming flags',
            security,
            querystring: z.object({
              status: z.enum(['open', 'dismissed', 'actioned']).default('open'),
              limit: z.coerce.number().int().min(1).max(200).default(50),
            }),
          },
        },
        async (request) => {
          requirePermission(staffOf(request), 'users.read');
          return { items: await listFlags(ctx, request.query.status, request.query.limit) };
        },
      );
      secure.post(
        '/flags/:id/review',
        {
          schema: {
            tags: ['admin'],
            summary: 'Dismiss or action a flag',
            security,
            params: idParams,
            body: z.object({ status: z.enum(['dismissed', 'actioned']) }),
          },
        },
        async (request) =>
          reviewFlag(ctx, staffOf(request), request.params.id, request.body.status),
      );
      secure.get(
        '/disputes',
        {
          schema: {
            tags: ['admin'],
            summary: 'Disputes queue',
            security,
            querystring: z.object({
              status: z.enum(['open', 'resolved']).default('open'),
              limit: z.coerce.number().int().min(1).max(200).default(50),
            }),
          },
        },
        async (request) => {
          requirePermission(staffOf(request), 'disputes.read');
          return { items: await listDisputes(ctx, request.query.status, request.query.limit) };
        },
      );
      secure.post(
        '/disputes/:id/resolve',
        {
          schema: {
            tags: ['admin'],
            summary: 'Resolve a dispute',
            security,
            params: idParams,
            body: z.object({
              outcome: z.enum(['worker_at_fault', 'customer_at_fault', 'no_fault']),
              note: reason,
              taskStatus: z.enum(['paid', 'closed', 'cancelled']),
            }),
          },
        },
        async (request) => resolveDispute(ctx, staffOf(request), request.params.id, request.body),
      );
      secure.post(
        '/events/:id/cancel',
        {
          schema: {
            tags: ['admin'],
            summary: 'Cancel a community event',
            security,
            params: idParams,
            body: z.object({ reason }),
          },
        },
        async (request) => {
          const staff = staffOf(request);
          requirePermission(staff, 'users.moderate');
          const event = await cancelEvent(ctx, null, request.params.id);
          await staffAudit(ctx, staff.staffId, 'event.cancel', 'event', request.params.id, {
            reason: request.body.reason,
          });
          return event;
        },
      );

      // Support, grievances, DPDP requests
      secure.get(
        '/tickets',
        {
          schema: {
            tags: ['admin'],
            summary: 'Support and data-request queue, soonest due first',
            security,
            querystring: z.object({
              status: z.enum(TICKET_STATUSES).optional(),
              kind: z.enum(TICKET_KINDS).optional(),
              limit: z.coerce.number().int().min(1).max(200).default(100),
            }),
          },
        },
        async (request) => ({ items: await listTickets(ctx, staffOf(request), request.query) }),
      );
      secure.post(
        '/tickets',
        {
          schema: {
            tags: ['admin'],
            summary: 'Log a request that came by WhatsApp, email or phone',
            security,
            body: z.object({
              channel: z.enum(TICKET_CHANNELS).exclude(['app']),
              kind: z.enum(TICKET_KINDS),
              subject: z.string().trim().min(3).max(120),
              body: z.string().trim().min(3).max(4000),
              contact: z.string().trim().max(120).optional(),
              userId: z.uuid().optional(),
            }),
          },
        },
        async (request, reply) =>
          reply.status(201).send(await logTicket(ctx, staffOf(request), request.body)),
      );
      secure.get(
        '/tickets/:id',
        {
          schema: {
            tags: ['admin'],
            summary: 'A ticket with its messages',
            security,
            params: idParams,
          },
        },
        async (request) => getTicket(ctx, staffOf(request), request.params.id),
      );
      secure.post(
        '/tickets/:id/messages',
        {
          schema: {
            tags: ['admin'],
            summary: 'Reply to the person, or add an internal note',
            security,
            params: idParams,
            body: z.object({
              body: z.string().trim().min(1).max(4000),
              internal: z.boolean().default(false),
              status: z.enum(TICKET_STATUSES).optional(),
            }),
          },
        },
        async (request) => replyToTicket(ctx, staffOf(request), request.params.id, request.body),
      );

      // Team (owners)
      secure.get(
        '/team',
        { schema: { tags: ['admin-team'], summary: 'Members and open invites', security } },
        async (request) => listTeam(ctx, staffOf(request)),
      );
      secure.post(
        '/team/invites',
        {
          schema: {
            tags: ['admin-team'],
            summary: 'Invite someone (link valid for 24 hours, shown once)',
            security,
            body: z.object({ email: z.string().trim().max(200), role: z.enum(STAFF_ROLES) }),
          },
        },
        async (request, reply) => {
          const { token: _token, ...invite } = await createInvite(
            ctx,
            staffOf(request),
            request.body,
          );
          return reply.status(201).send(invite);
        },
      );
      secure.delete(
        '/team/invites/:id',
        {
          schema: { tags: ['admin-team'], summary: 'Cancel an invite', security, params: idParams },
        },
        async (request, reply) => {
          await revokeInvite(ctx, staffOf(request), request.params.id);
          return reply.status(204).send();
        },
      );
      secure.post(
        '/team/:id/role',
        {
          schema: {
            tags: ['admin-team'],
            summary: 'Change a member’s role',
            security,
            params: idParams,
            body: z.object({ role: z.enum(STAFF_ROLES) }),
          },
        },
        async (request) =>
          changeStaffRole(ctx, staffOf(request), request.params.id, request.body.role),
      );
      secure.post(
        '/team/:id/status',
        {
          schema: {
            tags: ['admin-team'],
            summary: 'Disable or re-enable a member',
            security,
            params: idParams,
            body: z.object({ status: z.enum(['active', 'disabled']), reason }),
          },
        },
        async (request) => setStaffStatus(ctx, staffOf(request), request.params.id, request.body),
      );

      // Audit log (owners)
      secure.get(
        '/audit',
        {
          schema: {
            tags: ['admin-team'],
            summary: 'Every admin action, newest first',
            security,
            querystring: z.object({
              targetId: z.string().max(100).optional(),
              before: z.iso.datetime().optional(),
              limit: z.coerce.number().int().min(1).max(200).default(100),
            }),
          },
        },
        async (request) => ({
          items: await getAuditLog(ctx, staffOf(request), {
            targetId: request.query.targetId,
            limit: request.query.limit,
            before: request.query.before ? new Date(request.query.before) : undefined,
          }),
        }),
      );
    });
  };
