/**
 * Creates the first admin portal owner. This is the ONLY way an account can exist without an
 * invite from an existing owner, and it needs direct access to the production database and
 * secrets, so it cannot be reached from the internet.
 *
 *   pnpm --filter @kredit/api admin:invite-owner you@example.com
 *
 * Prints a one-time link (valid 24 hours). Open it, scan the QR with an authenticator app,
 * choose a password, and you are in. Refuses to run when an active owner already exists,
 * unless --force is passed (for example to recover after every owner lost their phone).
 */
import { loadConfig } from '../../../config/env.js';
import { createContext } from '../../../container.js';
import { createPostgresDatabase } from '../../../infrastructure/database/client.js';
import { createInvite } from '../application/staff-auth.js';

async function main() {
  const args = process.argv.slice(2);
  const email = args.find((a) => !a.startsWith('--'));
  const force = args.includes('--force');
  if (!email) {
    console.error('Usage: admin:invite-owner <email> [--force]');
    process.exit(2);
  }
  const config = loadConfig();
  const database = createPostgresDatabase({
    url: config.DATABASE_URL,
    ssl: config.DATABASE_SSL,
    poolMax: 1,
  });
  try {
    const ctx = createContext(config, database.db);
    const owners = await ctx.repos.staff.countActiveOwners();
    if (owners > 0 && !force) {
      console.error(
        `There ${owners === 1 ? 'is already 1 owner' : `are already ${owners} owners`}. Invite people from the admin portal instead, or pass --force.`,
      );
      process.exit(1);
    }
    const invite = await createInvite(ctx, null, { email, role: 'owner' });
    console.log(
      `\nOwner invite for ${invite.email} (valid until ${invite.expiresAt.toISOString()}):\n\n  ${invite.url}\n\nOpen it on a computer and keep it private. It works once.\n`,
    );
  } finally {
    await database.close();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
