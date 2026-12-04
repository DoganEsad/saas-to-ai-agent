// The tools the model is allowed to ask for. Each tool = name + description + input schema + run().
//
// RULES we follow (Step 3):
//  - companyId is NEVER a tool argument. It comes from the logged-in café's session (in SadaKart: the JWT).
//  - The description is a prompt: what it does, when to use it, what it returns.
//  - Return small, readable results, not raw database rows.
//  - Use enums (PERIODS) and limits so invalid calls are hard to make.
//  - On bad input, return an error that helps the model fix its next call.
import { z } from 'zod';
import { customers, visits, groups, companies, PERIODS, periodRange, TODAY, type Period } from './fake-db.ts';

// Set by OUR code from the logged-in session (in SadaKart: the JWT + the owner's CRM language), never by the model.
export type Ctx = { companyId: string; language: 'en' | 'pl' | 'tr' };

export type Tool = {
  name: string;
  description: string;
  input: z.ZodObject<any>;
  run: (args: any, ctx: Ctx) => unknown; // may also return a Promise (e.g. a search that calls an API)
};

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const isoDate = (d: Date) => d.toISOString().slice(0, 10);

// Every query starts here: only this café's rows. This one line is the tenant isolation.
const myCustomers = (ctx: Ctx) => customers.filter(c => c.companyId === ctx.companyId);
const myVisits = (ctx: Ctx) => visits.filter(v => v.companyId === ctx.companyId);

// A time range is EITHER a named period (safe, simple) OR a custom from/to date range (flexible).
// Zod's .refine() adds rules the JSON Schema can't express; if broken, the model gets the message back.
const DATE = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use the format YYYY-MM-DD');
const RangeInput = z.object({
  period: z.enum(PERIODS).optional().describe('A named period. Use this OR from/to, not both.'),
  from: DATE.optional().describe('Start date (inclusive), YYYY-MM-DD. Use with "to" for a custom range.'),
  to: DATE.optional().describe('End date (inclusive), YYYY-MM-DD.'),
}).refine(r => (r.period ? !r.from && !r.to : !!(r.from && r.to)), {
  message: 'Give either "period", or both "from" and "to".',
});
type RangeArgs = z.infer<typeof RangeInput>;

// Turn range args into real dates, with business checks. Returns an error object the model can read.
function resolveRange(r: RangeArgs): { from: Date; to: Date; label: string } | { error: string } {
  // The label carries the REAL dates: an MCP client has no system prompt from us, so it can't know our "today".
  if (r.period) {
    const pr = periodRange(r.period);
    // Added after the Step 8 eval: "this week" so far is NOT a full week. Say so, or the model compares 4 days with 7.
    const days = Math.round((pr.to.getTime() + 1 - pr.from.getTime()) / 86400000);
    const soFar = r.period === 'this_week' ? `, INCOMPLETE: ${days} of 7 days so far` : '';
    return { ...pr, label: `${r.period} (${isoDate(pr.from)} to ${isoDate(pr.to)}, today is ${isoDate(TODAY)}${soFar})` };
  }
  const from = new Date(`${r.from}T00:00:00Z`);
  const to = new Date(`${r.to}T23:59:59.999Z`);
  if (isNaN(from.getTime()) || isNaN(to.getTime())) return { error: 'Invalid date.' };
  if (from > to) return { error: `"from" (${r.from}) is after "to" (${r.to}).` };
  if (to.getTime() > TODAY.getTime() + 86400000) return { error: `"to" is in the future. Today is ${isoDate(TODAY)}.` };
  if (to.getTime() - from.getTime() > 366 * 86400000) return { error: 'The range can be at most one year.' };
  return { from, to, label: `${r.from} to ${r.to}` };
}

// Shared by get_visit_stats and compare_periods: the numbers for one range, computed by code.
function statsFor(range: { from: Date; to: Date }, ctx: Ctx) {
  const v = myVisits(ctx).filter(x => x.at >= range.from && x.at <= range.to);
  const perDay: { day: string; date: string; visits: number }[] = [];
  for (let d = new Date(range.from); d <= range.to; d = new Date(d.getTime() + 86400000)) {
    perDay.push({ day: DAY_NAMES[d.getUTCDay()], date: isoDate(d), visits: v.filter(x => isoDate(x.at) === isoDate(d)).length });
  }
  return { totalVisits: v.length, uniqueCustomers: new Set(v.map(x => x.customerId)).size, days: perDay.length,
           avgVisitsPerDay: Math.round((v.length / perDay.length) * 10) / 10, perDay };
}

export const TOOLS: Tool[] = [
  {
    name: 'get_visit_stats',
    description:
      'Get total visits, unique customers and visits per day of the week for a period. ' +
      'Use it for questions about how busy the café was. To COMPARE two periods, use compare_periods instead. ' +
      'A day with 0 visits may mean the café was closed or the scanner was not used.',
    input: z.object({ range: RangeInput }),
    run: ({ range }, ctx) => {
      const r = resolveRange(range);
      if ('error' in r) return r;
      return { range: r.label, from: isoDate(r.from), to: isoDate(r.to), ...statsFor(r, ctx) };
    },
  },
  {
    name: 'find_customers',
    description:
      'Search this café\'s customers by (part of) their name. Returns up to 5 matches with id, total visits and last visit. ' +
      'Use it to get customer ids before calling count_visits. If several match, ask the user which one they mean.',
    input: z.object({ name: z.string().min(2).max(60) }),
    run: ({ name }, ctx) => {
      const q = name.toLocaleLowerCase();
      const found = myCustomers(ctx).filter(c => c.name.toLocaleLowerCase().includes(q)).slice(0, 5);
      if (!found.length) return { error: `No customer matching "${name}". Try a shorter part of the name.` };
      return found.map(c => {
        const v = myVisits(ctx).filter(x => x.customerId === c.id);
        const last = v.reduce<Date | null>((m, x) => (!m || x.at > m ? x.at : m), null);
        return { id: c.id, name: c.name, totalVisits: v.length, lastVisit: last ? isoDate(last) : 'never' };
      });
    },
  },
  {
    // Added after the Step 8 eval: models couldn't map "stałych porannych gości" to "Morning regulars"
    // because they had no way to SEE the group names. Discovery tool = cheap fix for a whole class of failures.
    name: 'list_groups',
    description: 'List this café\'s customer groups (exact name and member count). Use it when the owner describes a kind of ' +
      'customer (regulars, students, VIPs...) in any language, BEFORE using a group name anywhere. ' +
      'Not for names of other cafés or businesses: those are never groups or customers of this café.',
    input: z.object({}),
    run: (_args, ctx) => ({
      groups: groups.filter(g => g.companyId === ctx.companyId).map(g => ({ name: g.name, members: g.memberIds.length })),
    }),
  },
  {
    name: 'get_group_members',
    description: 'List the members (id and name) of a customer group by its exact name.',
    input: z.object({ group_name: z.string().min(1).max(60) }),
    run: ({ group_name }, ctx) => {
      const mine = groups.filter(g => g.companyId === ctx.companyId);
      const g = mine.find(x => x.name.toLowerCase() === group_name.toLowerCase());
      // Error as a RESULT, with the valid options, so the model can correct itself.
      if (!g) return { error: `No group named "${group_name}". Valid group names: ${mine.map(x => `"${x.name}"`).join(', ')}` };
      return { group: g.name, members: g.memberIds.map(id => ({ id, name: customers.find(c => c.id === id)!.name })) };
    },
  },
  {
    name: 'count_visits',
    description:
      'Count visits for specific customers in a period. Returns the total and the count per customer. ' +
      'Get customer ids first with find_customers or get_group_members. Never guess ids.',
    input: z.object({ customer_ids: z.array(z.string()).min(1).max(50), range: RangeInput }),
    run: ({ customer_ids, range }, ctx) => {
      const r = resolveRange(range);
      if ('error' in r) return r;
      const mineIds = new Set(myCustomers(ctx).map(c => c.id));
      const unknown = customer_ids.filter((id: string) => !mineIds.has(id));
      // An id from another café looks exactly like an unknown id. We never reveal that it exists.
      if (unknown.length) return { error: `Unknown customer ids: ${unknown.join(', ')}. Use find_customers to get valid ids.` };
      const unique = [...new Set<string>(customer_ids)];
      const perCustomer = unique.map(id => ({
        id, name: customers.find(c => c.id === id)!.name,
        visits: myVisits(ctx).filter(v => v.customerId === id && v.at >= r.from && v.at <= r.to).length,
      }));
      return { range: r.label, total: perCustomer.reduce((s, x) => s + x.visits, 0), perCustomer };
    },
  },
  {
    name: 'list_lapsed_customers',
    description:
      'List customers who visited before but not in the last N days (people who may have stopped coming). ' +
      'Returns the count and up to 10 customers with their last visit date and total visits, most loyal first.',
    input: z.object({ days_inactive: z.number().int().min(7).max(365) }),
    run: ({ days_inactive }, ctx) => {
      const cutoff = new Date(TODAY.getTime() - days_inactive * 86400000);
      const lapsed = myCustomers(ctx).map(c => {
        const v = myVisits(ctx).filter(x => x.customerId === c.id);
        const last = v.reduce<Date | null>((m, x) => (!m || x.at > m ? x.at : m), null);
        return { name: c.name, id: c.id, lastVisit: last, totalVisits: v.length };
      }).filter(c => c.lastVisit && c.lastVisit < cutoff)
        .sort((a, b) => b.totalVisits - a.totalVisits);
      return { today: isoDate(TODAY), daysInactive: days_inactive, count: lapsed.length,
        customers: lapsed.slice(0, 10).map(c => ({ ...c, lastVisit: isoDate(c.lastVisit!) })) };
    },
  },
  {
    name: 'get_weekly_retention',
    description:
      'Weekly customer retention for the last N completed weeks (Monday to Sunday). For each week: of the customers ' +
      'who visited in the week before, how many came back that week, as a percentage. Also returns the average. ' +
      'Use it for questions about retention, loyalty over time, or whether customers come back.',
    input: z.object({ weeks: z.number().int().min(1).max(6) }),
    run: ({ weeks }, ctx) => {
      // CODE does the math: exact sets of customers, no estimation.
      const DAY = 86400000;
      const { from: lastWeekStart } = periodRange('last_week');
      const customersIn = (start: Date) => {
        const end = new Date(start.getTime() + 7 * DAY);
        return new Set(myVisits(ctx).filter(v => v.at >= start && v.at < end).map(v => v.customerId));
      };
      const perWeek = [];
      for (let i = 0; i < weeks; i++) {
        const weekStart = new Date(lastWeekStart.getTime() - i * 7 * DAY);
        const prev = customersIn(new Date(weekStart.getTime() - 7 * DAY));
        const curr = customersIn(weekStart);
        const returned = [...prev].filter(id => curr.has(id)).length;
        perWeek.push({
          week: `${isoDate(weekStart)} to ${isoDate(new Date(weekStart.getTime() + 6 * DAY))}`,
          customersWeekBefore: prev.size,
          cameBack: returned,
          retentionPercent: prev.size ? Math.round((returned / prev.size) * 100) : null,
        });
      }
      const valid = perWeek.filter(w => w.retentionPercent !== null);
      const average = valid.length ? Math.round(valid.reduce((s, w) => s + w.retentionPercent!, 0) / valid.length) : null;
      return { averageRetentionPercent: average, weeks: perWeek };
    },
  },
  {
    name: 'compare_periods',
    description:
      'Compare two periods: totals, unique customers, the change and % change, and (for two 7-day ranges) the change per ' +
      'weekday, biggest drops first, plus days with zero visits (maybe closed). Use it for "why was X slower/busier than Y" ' +
      'questions. All differences are already calculated: report them, do not recalculate.',
    input: z.object({ current: RangeInput, previous: RangeInput }),
    run: ({ current, previous }, ctx) => {
      const a = resolveRange(current), b = resolveRange(previous);
      if ('error' in a) return { error: `current: ${a.error}` };
      if ('error' in b) return { error: `previous: ${b.error}` };
      const A = statsFor(a, ctx), B = statsFor(b, ctx);
      const pct = (x: number, y: number) => (y === 0 ? null : Math.round(((x - y) / y) * 100));
      const result: any = {
        current: { range: a.label, totalVisits: A.totalVisits, uniqueCustomers: A.uniqueCustomers },
        previous: { range: b.label, totalVisits: B.totalVisits, uniqueCustomers: B.uniqueCustomers },
        visitsChange: A.totalVisits - B.totalVisits,
        visitsChangePercent: pct(A.totalVisits, B.totalVisits),
        uniqueCustomersChange: A.uniqueCustomers - B.uniqueCustomers,
        zeroVisitDaysInCurrent: A.perDay.filter(d => d.visits === 0).map(d => `${d.day} ${d.date}`),
      };
      if (A.days !== B.days) {
        // Different lengths: totals are misleading, so we hide their % and give a per-day comparison instead.
        result.warning = `The periods have different lengths (${A.days} vs ${B.days} days). Compare visits per day, not totals.`;
        result.visitsChange = null; result.visitsChangePercent = null;
        result.current.avgVisitsPerDay = A.avgVisitsPerDay;
        result.previous.avgVisitsPerDay = B.avgVisitsPerDay;
        result.visitsPerDayChangePercent = pct(A.avgVisitsPerDay, B.avgVisitsPerDay);
      }
      if (A.perDay.length === 7 && B.perDay.length === 7) {
        result.byWeekday = A.perDay.map(d => {
          const prev = B.perDay.find(x => x.day === d.day)!.visits;
          return { weekday: d.day, current: d.visits, previous: prev, change: d.visits - prev };
        }).sort((x, y) => x.change - y.change); // biggest drop first
      }
      return result;
    },
  },
];

// Tool definitions in the OpenAI/Groq format: what the MODEL sees. (It never sees run().)
export const toDefinitions = (tools: Tool[]) => tools.map(t => {
  const { $schema, ...parameters } = z.toJSONSchema(t.input) as any;
  return { type: 'function', function: { name: t.name, description: t.description, parameters } };
});
export const toolDefinitions = toDefinitions(TOOLS);

export const companyName = (ctx: Ctx) => companies.find(c => c.id === ctx.companyId)!.name;
