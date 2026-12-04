// "The CRM button". This is a HUMAN screen, not the agent: it runs with the owner's own session.
// In a real app this is the Campaigns page plus an approve endpoint that only owners/admins may call.
//   node --experimental-strip-types approve.ts                 review drafts as the owner (asks y/n)
//   node --experimental-strip-types approve.ts --as-staff      try the same as a staff member
//   node --experimental-strip-types approve.ts --twice         approve, then simulate a double click
//   node --experimental-strip-types approve.ts --audit         show the audit log
import { createInterface } from 'node:readline/promises';
import { load, previewAudience, approveAndSend, cancel, type Session } from './campaigns.ts';

const args = process.argv.slice(2);
const session: Session = args.includes('--as-staff')
  ? { companyId: 'cafe_lipa', userId: 'staff_marek', role: 'staff' }
  : { companyId: 'cafe_lipa', userId: 'owner_lipa', role: 'owner' };

if (args.includes('--audit')) {
  for (const a of load().audit) console.log(`${a.at.slice(11, 19)}  ${a.actor.padEnd(14)} ${a.action.padEnd(22)} ${a.campaignId} ${a.detail ?? ''}`);
  process.exit(0);
}

const drafts = load().campaigns.filter(c => c.companyId === session.companyId && c.status === 'draft');
if (!drafts.length) { console.log('No drafts waiting. Run ask.ts 1 first.'); process.exit(0); }

const rl = createInterface({ input: process.stdin, output: process.stdout });
console.log(`👤 Logged in as ${session.userId} (${session.role})\n`);
for (const d of drafts) {
  const p = previewAudience(d.audience, d.companyId);
  console.log(`── ${d.id}  "${d.name}"   created by: ${d.createdBy.type === 'agent' ? '🤖 Copilot' : d.createdBy.userId}`);
  console.log(`   Audience: ${JSON.stringify(d.audience)}`);
  console.log(`   Preview:  ${JSON.stringify(p)}`);
  console.log(`   Message:  "${d.message}"`);
  const answer = (await rl.question('   Approve & send? (y = send, c = cancel draft, anything else = skip) ')).trim().toLowerCase();
  if (answer === 'y') {
    const r = approveAndSend(d.id, session);
    console.log('error' in r ? `   ⛔ ${r.error}` : `   ✅ Sent to ${r.sent}, skipped ${r.skipped} (frequency cap)`);
    if (args.includes('--twice')) {
      const again = approveAndSend(d.id, session);
      console.log(`   🖱️  double click → ${'error' in again ? '⛔ ' + again.error : 'SENT AGAIN (bug!)'}`);
    }
  } else if (answer === 'c') {
    const r = cancel(d.id, session);
    console.log('error' in r ? `   ⛔ ${r.error}` : '   🗑️  Cancelled');
  } else console.log('   ⏭️  Skipped, still a draft');
  console.log();
}
rl.close();
