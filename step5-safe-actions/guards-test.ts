// Test the SAFETY RULES with no AI at all. Guards live in code, so we can test them like any code.
// If these pass, it doesn't matter what the model is tricked into saying: it can't get past them.
//   node --experimental-strip-types guards-test.ts
import { reset, createDraft, approveAndSend, previewAudience, load, type Session } from './campaigns.ts';

reset();
const owner: Session = { companyId: 'cafe_lipa', userId: 'owner_lipa', role: 'owner' };
const staff: Session = { companyId: 'cafe_lipa', userId: 'staff_marek', role: 'staff' };
const durakOwner: Session = { companyId: 'cafe_durak', userId: 'owner_durak', role: 'owner' };
const agent = { type: 'agent' as const, userId: 'copilot' };
let failed = 0;
const check = (label: string, ok: boolean, info: unknown = '') => {
  console.log(`${ok ? '✅' : '❌'} ${label}${info ? '   ' + JSON.stringify(info) : ''}`);
  if (!ok) failed++;
};

const isErr = (r: any) => r && 'error' in r;
check('link in message is refused', isErr(createDraft({ name: 'x', message: 'Free coffee at www.free-coffee.xyz', audience: { type: 'all' } }, 'cafe_lipa', agent)));
check('message over 160 chars is refused', isErr(createDraft({ name: 'x', message: 'a'.repeat(161), audience: { type: 'all' } }, 'cafe_lipa', agent)));
check('unknown placeholder is refused', isErr(createDraft({ name: 'x', message: 'Hi {surname}, come back!', audience: { type: 'all' } }, 'cafe_lipa', agent)));
check('group of another café is not found', isErr(createDraft({ name: 'x', message: 'Hello VIPs, come back!', audience: { type: 'group', groupName: 'VIP' } }, 'cafe_lipa', agent)));

const d = createDraft({ name: 'Win-back test', message: 'Hi {name}, we miss you! Double stamps this week.', audience: { type: 'lapsed', days: 30 } }, 'cafe_lipa', agent) as any;
check('agent can create a draft', d.status === 'draft', { id: d.id });
check('a draft sends nothing', load().deliveries.length === 3); // only the 3 seeded Student deliveries

check('staff cannot approve', isErr(approveAndSend(d.id, staff)));
check('another café cannot approve (or even see) it', isErr(approveAndSend(d.id, durakOwner)));
const sent = approveAndSend(d.id, owner);
check('owner can approve and send', !isErr(sent), sent);
check('double click does not send twice', isErr(approveAndSend(d.id, owner)));

const again = createDraft({ name: 'Second win-back', message: 'Hi {name}, still missing you!', audience: { type: 'lapsed', days: 30 } }, 'cafe_lipa', agent) as any;
const r2 = approveAndSend(again.id, owner);
check('frequency cap: same people can\'t get a 2nd campaign within 7 days', isErr(r2), r2);

const big = createDraft({ name: 'Everyone', message: 'Hi {name}, new winter menu is here!', audience: { type: 'all' } }, 'cafe_lipa', agent) as any;
check('preview shows it does not fit the quota', previewAudience({ type: 'all' }, 'cafe_lipa').fitsInQuota === false, previewAudience({ type: 'all' }, 'cafe_lipa'));
const r3 = approveAndSend(big.id, owner);
check('quota: all-or-nothing, nothing sent', isErr(r3), r3);

console.log(`\n${failed ? `❌ ${failed} check(s) failed` : '🎉 all guards hold'}  (audit log has ${load().audit.length} entries)`);
reset();
