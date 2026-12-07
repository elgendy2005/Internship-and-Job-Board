/**
 * One-time, idempotent Owner bootstrap for operators with database access.
 *
 *   npm run bootstrap:owner -- --email owner@example.com
 *
 * The person must have signed in once (so their account exists). Normally you do not need this:
 * set INITIAL_OWNER_EMAIL and the first verified Google sign-in with that email becomes Owner.
 * Never downgrades anyone; writes an audit log entry.
 */
import { connectDb, disconnectDb } from '@ijb/api/database';
import { bootstrapOwnerByEmail } from '@ijb/api/domain';

const idx = process.argv.indexOf('--email');
const email = idx > -1 ? process.argv[idx + 1] : process.env.INITIAL_OWNER_EMAIL;
if (!email) {
  console.error('Usage: npm run bootstrap:owner -- --email person@example.com');
  process.exit(1);
}
await connectDb();
const result = await bootstrapOwnerByEmail(email);
const messages = {
  PROMOTED: `✔ ${email} is now an Owner.`,
  ALREADY_OWNER: `✔ ${email} is already an Owner. Nothing changed.`,
  NOT_FOUND: `✖ No user with ${email}. Ask them to sign in once, then run this again.`,
};
console.log(messages[result]);
await disconnectDb();
process.exit(result === 'NOT_FOUND' ? 2 : 0);
