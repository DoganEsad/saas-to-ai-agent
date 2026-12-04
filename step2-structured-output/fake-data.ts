// FAKE café data, shaped like what SadaKart's Transaction/Customer collections could give us.
// Rule from Step 1: no real customer data on a free tier.
// Important design rule: CODE does the math, the MODEL only writes words about the results.

export type WeekStats = {
  cafeName: string;
  visitsThisWeek: number;
  visitsLastWeek: number;
  visitsChangePercent: number | null; // null = no previous week to compare with
  newCustomers: number;
  rewardsRedeemed: number;
  busiestDay: string | null;          // null = no visits, or several days tied
  regularsNotSeenFor21Days: number;
  activeCardholders: number;
};

export function computeStats(cafeName: string, thisWeek: number[], lastWeek: number[], extra: {
  newCustomers: number; rewardsRedeemed: number; regularsNotSeenFor21Days: number; activeCardholders: number;
}): WeekStats {
  const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
  const visitsThisWeek = sum(thisWeek);
  const visitsLastWeek = sum(lastWeek);
  // No baseline -> a % change is meaningless. null says "unknown" honestly; 0 would lie ("no change").
  const visitsChangePercent = visitsLastWeek === 0
    ? null
    : Math.round(((visitsThisWeek - visitsLastWeek) / visitsLastWeek) * 100);
  // Only name a busiest day if exactly one day has the maximum.
  const max = Math.max(...thisWeek);
  const daysWithMax = thisWeek.filter(v => v === max).length;
  const busiestDay = visitsThisWeek === 0 || daysWithMax > 1 ? null : days[thisWeek.indexOf(max)];
  return { cafeName, visitsThisWeek, visitsLastWeek, visitsChangePercent, busiestDay, ...extra };
}

export const normalCafe = computeStats('Kawiarnia Pod Lipą',
  [42, 38, 45, 40, 61, 88, 70], [50, 44, 47, 52, 66, 95, 81],
  { newCustomers: 9, rewardsRedeemed: 14, regularsNotSeenFor21Days: 17, activeCardholders: 312 });
