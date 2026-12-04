// A tiny in-memory "database" shaped like a typical loyalty app (companies, customers, groups, visits).
// FAKE data only. Two cafés, so we can prove one café can never see the other's data.
// The data is generated from a fixed seed, so every run gives the same numbers.

export const TODAY = new Date('2026-11-26T12:00:00Z'); // Thursday. Fixed so results are reproducible.
const DAY = 24 * 60 * 60 * 1000;

export type Company = { id: string; name: string };
export type Customer = { id: string; companyId: string; name: string };
export type Group = { id: string; companyId: string; name: string; memberIds: string[] };
export type Visit = { customerId: string; companyId: string; at: Date };

// Small seeded random generator (mulberry32): same seed -> same "random" numbers every run.
function seeded(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = seeded(42);

export const companies: Company[] = [
  { id: 'cafe_lipa', name: 'Kawiarnia Pod Lipą' },
  { id: 'cafe_durak', name: 'Kahve Durağı' },
];

const NAMES: Record<string, string[]> = {
  cafe_lipa: ['Anna Kowalska', 'Anna Nowak', 'Piotr Wiśniewski', 'Katarzyna Wójcik', 'Tomasz Kamiński', 'Agnieszka Lewandowska',
    'Michał Zieliński', 'Ahmet Yılmaz', 'Marta Szymańska', 'Paweł Woźniak', 'Ewa Dąbrowska', 'Krzysztof Kozłowski',
    'Magdalena Jankowska', 'Jan Mazur', 'Zofia Kwiatkowska', 'Łukasz Krawczyk', 'Ola Piotrowska', 'Marek Grabowski',
    'Julia Pawłowska', 'Adam Michalski', 'Natalia Król', 'Kamil Wieczorek', 'Monika Jabłońska', 'Bartek Wróbel'],
  cafe_durak: ['Mehmet Demir', 'Ayşe Kaya', 'Zeynep Şahin', 'Emre Çelik', 'Elif Arslan', 'Can Doğan', 'Selin Aydın', 'Burak Öztürk'],
};

export const customers: Customer[] = [];
export const visits: Visit[] = [];

// Visit habits: regulars come often, some customers stopped coming ("lapsed").
for (const company of companies) {
  NAMES[company.id].forEach((name, i) => {
    const id = `${company.id}_cus_${String(i + 1).padStart(3, '0')}`;
    customers.push({ id, companyId: company.id, name });
    const r = rand();
    const dailyChance = r < 0.3 ? 0.45 : r < 0.75 ? 0.15 : 0.05;            // regular / normal / rare
    const stoppedDaysAgo = i % 6 === 2 ? 22 + Math.floor(rand() * 20) : 0;  // every 6th customer stopped 22-41 days ago
    for (let d = 60; d >= 0; d--) {
      if (stoppedDaysAgo && d < stoppedDaysAgo) continue;
      const at = new Date(TODAY.getTime() - d * DAY);
      const isoDay = at.toISOString().slice(0, 10);
      if (company.id === 'cafe_lipa' && isoDay === '2026-11-18') continue; // café was CLOSED last Wednesday
      const weekend = at.getUTCDay() === 0 || at.getUTCDay() === 6;
      if (rand() < dailyChance * (weekend ? 1.6 : 1)) {
        at.setUTCHours(7 + Math.floor(rand() * 11), Math.floor(rand() * 60));
        visits.push({ customerId: id, companyId: company.id, at });
      }
    }
  });
}

export const groups: Group[] = [
  { id: 'grp_1', companyId: 'cafe_lipa', name: 'Morning regulars',
    memberIds: ['cafe_lipa_cus_003', 'cafe_lipa_cus_005', 'cafe_lipa_cus_010', 'cafe_lipa_cus_014'] },
  { id: 'grp_2', companyId: 'cafe_lipa', name: 'Students', memberIds: ['cafe_lipa_cus_017', 'cafe_lipa_cus_019', 'cafe_lipa_cus_022'] },
  { id: 'grp_3', companyId: 'cafe_durak', name: 'VIP', memberIds: ['cafe_durak_cus_001', 'cafe_durak_cus_002'] },
];

// Named periods instead of free dates: fewer ways for the model to get it wrong (Step 3 tool-design rule).
export const PERIODS = ['this_week', 'last_week', 'week_before_last', 'last_30_days'] as const;
export type Period = (typeof PERIODS)[number];

export function periodRange(p: Period): { from: Date; to: Date } {
  const startOfToday = new Date(TODAY); startOfToday.setUTCHours(0, 0, 0, 0);
  const mondayThisWeek = new Date(startOfToday.getTime() - ((startOfToday.getUTCDay() + 6) % 7) * DAY);
  const endOfToday = new Date(startOfToday.getTime() + DAY - 1);
  switch (p) {
    case 'this_week': return { from: mondayThisWeek, to: endOfToday };
    case 'last_week': return { from: new Date(mondayThisWeek.getTime() - 7 * DAY), to: new Date(mondayThisWeek.getTime() - 1) };
    case 'week_before_last': return { from: new Date(mondayThisWeek.getTime() - 14 * DAY), to: new Date(mondayThisWeek.getTime() - 7 * DAY - 1) };
    case 'last_30_days': return { from: new Date(startOfToday.getTime() - 29 * DAY), to: endOfToday };
  }
}
