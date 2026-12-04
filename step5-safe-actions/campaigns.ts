// Step 5: the CAMPAIGN SYSTEM (fake data, but shaped like a real production campaign service).
//
// The most important design idea in this file:
//   createDraft()      -> the AGENT may call this (through a tool). A draft hurts nobody.
//   approveAndSend()   -> ONLY a human session may call this (approve.ts = "the CRM button").
//                         There is NO tool for it, so the model can't send, however it is tricked.
// Every safety rule (who may approve, quota, frequency cap, no links, one send only) lives HERE in code,
// not in the prompt. The prompt can be talked around; an `if` can't.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { z } from 'zod';
import { customers, visits, groups, companies, TODAY } from '../step3-tool-use-agent/fake-db.ts';

const DAY = 86400000;
const STORE = new URL('./campaigns.json', import.meta.url);

// ------------------------------------------------------------------ types
// The audience is stored as a RULE ("lapsed 30+ days"), not as a list. At approval it becomes a fixed list
// (snapshot), so the number the owner approved is exactly the number that is sent.
export const AudienceRule = z.discriminatedUnion('type', [
  z.object({ type: z.literal('lapsed'), days: z.number().int().min(7).max(365)
    .describe('Customers who visited before but not in the last N days') }),
  z.object({ type: z.literal('group'), groupName: z.string().min(1).describe('Exact name of a customer group') }),
  z.object({ type: z.literal('all') }),
]);
export type AudienceRule = z.infer<typeof AudienceRule>;

// The status only moves forward. cancelled/sent/failed are final.
export type Status = 'draft' | 'sending' | 'sent' | 'cancelled' | 'failed';

export type Campaign = {
  id: string;
  companyId: string;
  name: string;
  message: string;
  audience: AudienceRule;
  status: Status;
  createdBy: { type: 'agent' | 'user'; userId: string }; // always know if the AI wrote it
  createdAt: string;
  approvedBy?: string;
  approvedAt?: string;
  sentTo?: string[];          // the snapshot: exactly who received it
  failReason?: string;
};

// What a logged-in HUMAN looks like (in production: decoded from the verified session token).
export type Session = { companyId: string; userId: string; role: 'owner' | 'admin' | 'staff' };

type Delivery = { campaignId: string; customerId: string; at: string };
type AuditEntry = { at: string; companyId: string; actor: string; action: string; campaignId: string; detail?: string };
type Store = { campaigns: Campaign[]; deliveries: Delivery[]; quota: Record<string, { limit: number; used: number }>; audit: AuditEntry[] };

// ------------------------------------------------------------------ rules (product decisions, in one place)
export const RULES = {
  frequencyCapDays: 7,   // a customer gets at most 1 campaign per 7 days
  maxMessageLength: 160, // fits a wallet-pass notification
  approverRoles: ['owner', 'admin'] as Session['role'][], // staff can't send
};

// ------------------------------------------------------------------ storage (a JSON file instead of a database)
function seedStore(): Store {
  // One campaign was sent 3 days ago to the Students group, so the frequency cap has something to block.
  const sentAt = new Date(TODAY.getTime() - 3 * DAY).toISOString();
  const students = groups.find(g => g.companyId === 'cafe_lipa' && g.name === 'Students')!;
  return {
    campaigns: [{
      id: 'cmp_001', companyId: 'cafe_lipa', name: 'Student exam week', message: 'Exam week? Show your student card for a free extra shot!',
      audience: { type: 'group', groupName: 'Students' }, status: 'sent', createdBy: { type: 'user', userId: 'owner_lipa' },
      createdAt: sentAt, approvedBy: 'owner_lipa', approvedAt: sentAt, sentTo: students.memberIds,
    }],
    deliveries: students.memberIds.map(customerId => ({ campaignId: 'cmp_001', customerId, at: sentAt })),
    quota: { cafe_lipa: { limit: 50, used: 41 }, cafe_durak: { limit: 50, used: 0 } }, // monthly notification quota
    audit: [],
  };
}
export function load(): Store {
  return existsSync(STORE) ? JSON.parse(readFileSync(STORE, 'utf8')) : seedStore();
}
function save(s: Store) { writeFileSync(STORE, JSON.stringify(s, null, 2)); }
export function reset() { save(seedStore()); }

function audit(s: Store, e: Omit<AuditEntry, 'at'>) {
  s.audit.push({ at: new Date().toISOString(), ...e }); // in production: the app's activity log
}

// ------------------------------------------------------------------ audience
// Turns the RULE into today's list of customer ids. Always filtered by companyId first (tenant isolation).
export function resolveAudience(rule: AudienceRule, companyId: string): { ids: string[] } | { error: string } {
  const mine = customers.filter(c => c.companyId === companyId);
  if (rule.type === 'all') return { ids: mine.map(c => c.id) };
  if (rule.type === 'group') {
    const g = groups.find(x => x.companyId === companyId && x.name.toLowerCase() === rule.groupName.toLowerCase());
    if (!g) {
      const names = groups.filter(x => x.companyId === companyId).map(x => x.name);
      return { error: `No group named "${rule.groupName}". Existing groups: ${names.join(', ')}` };
    }
    return { ids: [...g.memberIds] };
  }
  const cutoff = TODAY.getTime() - rule.days * DAY;
  const ids = mine.filter(c => {
    const v = visits.filter(x => x.customerId === c.id);
    if (!v.length) return false;
    const last = Math.max(...v.map(x => x.at.getTime()));
    return last < cutoff;
  }).map(c => c.id);
  return { ids };
}

// Who would NOT get it because they received a campaign in the last 7 days.
function recentlyMessaged(s: Store, ids: string[]): Set<string> {
  const since = TODAY.getTime() - RULES.frequencyCapDays * DAY;
  return new Set(s.deliveries.filter(d => ids.includes(d.customerId) && new Date(d.at).getTime() >= since).map(d => d.customerId));
}

// ------------------------------------------------------------------ message checks
// The model writes the message that goes to REAL customers, so we check it like untrusted input.
export function checkMessage(message: string): string | null {
  if (message.length > RULES.maxMessageLength) return `Message is ${message.length} characters; the maximum is ${RULES.maxMessageLength}.`;
  if (/https?:\/\/|www\.|\b[a-z0-9-]+\.(com|net|org|io|pl|tr|xyz|ru)\b/i.test(message))
    return 'Links are not allowed in campaign messages.'; // stops an injected phishing link from reaching customers
  if (/\{(?!name\})[^}]*\}/.test(message)) return 'The only allowed placeholder is {name}.';
  return null;
}

// ------------------------------------------------------------------ actions
// PREVIEW: read only. Shows what WOULD happen, so the owner (and the agent) can decide.
export function previewAudience(rule: AudienceRule, companyId: string) {
  const s = load();
  const r = resolveAudience(rule, companyId);
  if ('error' in r) return r;
  const capped = recentlyMessaged(s, r.ids);
  const willReceive = r.ids.length - capped.size;
  const q = s.quota[companyId];
  return {
    matchingCustomers: r.ids.length,
    skippedFrequencyCap: capped.size,
    willReceive,
    quotaRemainingThisMonth: q.limit - q.used,
    // Added after the Step 8 eval: the model kept reporting the BEFORE number as the AFTER number.
    // Rule: never make the model do arithmetic we can do in code.
    quotaRemainingAfterSend: Math.max(0, q.limit - q.used - willReceive),
    fitsInQuota: willReceive <= q.limit - q.used,
  };
}

// DRAFT: safe write. Anyone with access to the café (also the agent) may create one. Nothing is sent.
export function createDraft(input: { name: string; message: string; audience: AudienceRule }, companyId: string,
                            createdBy: Campaign['createdBy']): Campaign | { error: string } {
  const problem = checkMessage(input.message);
  if (problem) return { error: problem };
  const r = resolveAudience(input.audience, companyId);
  if ('error' in r) return r;
  if (r.ids.length === 0) return { error: 'This audience has no customers.' };
  const s = load();
  const c: Campaign = {
    id: `cmp_${String(s.campaigns.length + 1).padStart(3, '0')}`, companyId, ...input,
    status: 'draft', createdBy, createdAt: new Date().toISOString(),
  };
  s.campaigns.push(c);
  audit(s, { companyId, actor: `${createdBy.type}:${createdBy.userId}`, action: 'draft_created', campaignId: c.id });
  save(s);
  return c;
}

export const listCampaigns = (companyId: string) => load().campaigns.filter(c => c.companyId === companyId);

// APPROVE + SEND: the irreversible step. Only called from approve.ts with a HUMAN session.
// Each check is one `if`. The order matters: nothing is sent until ALL checks pass.
export function approveAndSend(campaignId: string, session: Session): { sent: number; skipped: number } | { error: string } {
  const s = load();
  const c = s.campaigns.find(x => x.id === campaignId);
  // 1. Tenant: you can only approve your own café's campaigns (and we don't even confirm other ids exist).
  if (!c || c.companyId !== session.companyId) return { error: 'Campaign not found.' };
  // 2. Role: staff can't send.
  if (!RULES.approverRoles.includes(session.role)) {
    audit(s, { companyId: c.companyId, actor: session.userId, action: 'approve_refused_role', campaignId }); save(s);
    return { error: `Only ${RULES.approverRoles.join(' or ')} can approve campaigns.` };
  }
  // 3. State: only a draft can be sent, and only ONCE (double click, retry = no second send). (idempotency)
  if (c.status !== 'draft') return { error: `Campaign is "${c.status}", not a draft. It can't be sent again.` };
  // 4. Re-check the message (a draft may be old, rules may have changed).
  const problem = checkMessage(c.message);
  if (problem) return { error: problem };
  // 5. Snapshot the audience NOW, minus the frequency cap.
  const r = resolveAudience(c.audience, c.companyId);
  if ('error' in r) return r;
  const capped = recentlyMessaged(s, r.ids);
  const targets = r.ids.filter(id => !capped.has(id));
  if (targets.length === 0) return { error: 'Everyone in this audience got a campaign in the last 7 days.' };
  // 6. Quota: all or nothing (same idea as the plan's notification limit in a real app).
  const q = s.quota[c.companyId];
  if (targets.length > q.limit - q.used) {
    return { error: `Needs ${targets.length} notifications but only ${q.limit - q.used} are left this month.` };
  }
  // ---- all checks passed: now, and only now, send
  c.status = 'sending'; c.approvedBy = session.userId; c.approvedAt = new Date().toISOString();
  audit(s, { companyId: c.companyId, actor: session.userId, action: 'approved', campaignId, detail: `${targets.length} recipients` });
  save(s); // persist "sending" first: if we crash mid-send, a retry sees "sending", not "draft", and won't double-send

  for (const id of targets) {
    const name = customers.find(x => x.id === id)!.name.split(' ')[0];
    // In production this would call the real push service. Here we only print.
    console.log(`   📲 → ${name}: ${c.message.replaceAll('{name}', name)}`);
    s.deliveries.push({ campaignId, customerId: id, at: TODAY.toISOString() });
  }
  q.used += targets.length;
  c.status = 'sent'; c.sentTo = targets;
  audit(s, { companyId: c.companyId, actor: session.userId, action: 'sent', campaignId, detail: `${targets.length} sent, ${capped.size} skipped` });
  save(s);
  return { sent: targets.length, skipped: capped.size };
}

export function cancel(campaignId: string, session: Session) {
  const s = load();
  const c = s.campaigns.find(x => x.id === campaignId);
  if (!c || c.companyId !== session.companyId) return { error: 'Campaign not found.' };
  if (c.status !== 'draft') return { error: `Only drafts can be cancelled (this one is "${c.status}").` };
  c.status = 'cancelled';
  audit(s, { companyId: c.companyId, actor: session.userId, action: 'cancelled', campaignId });
  save(s);
  return { ok: true };
}

export const companyName = (id: string) => companies.find(c => c.id === id)!.name;
