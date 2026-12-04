// Step 4: the KNOWLEDGE BASE = unstructured text, split into chunks.
//  1. Help-center articles (help-docs.ts), shared by all cafés (no customer data)
//  2. FAKE past campaign messages, each belonging to ONE café (companyId) -> tenant isolation matters
import { HELP_DOCS } from './help-docs.ts';

export type Chunk = {
  id: string;                 // stable id, e.g. "FAQ/faq3" or "campaign/lipa_04"
  source: 'help' | 'campaign';
  companyId: string | null;   // null = shared by everyone (help docs). Otherwise ONLY that café may see it.
  title: string;              // shown to the owner as the citation
  text: string;               // what gets embedded and searched
};

// ---------------------------------------------------------------- help docs
// Tip from building this: index the text users actually SEE in the app (in a real product, the translation
// files), not a copy of it somewhere else. Copies go stale, and then the assistant quotes outdated answers.
export function loadHelpChunks(): Chunk[] {
  return HELP_DOCS.map(d => ({
    id: d.id,
    source: 'help' as const,
    companyId: null,
    title: `Help › ${d.page} › ${d.heading}`,
    // The page name goes INTO the text, so a chunk still makes sense on its own ("context" for the embedding).
    text: `${d.page}. ${d.heading}. ${d.text}`,
  }));
}

// ---------------------------------------------------------------- past campaigns (FAKE)
// In a real app, this text would come from sent notifications. Results would really be numbers for a TOOL;
// we keep them in the text here to keep this step small.
const CAMPAIGNS: { id: string; companyId: string; title: string; text: string }[] = [
  { id: 'lipa_01', companyId: 'cafe_lipa', title: 'Win-back: double stamps (Oct)', text: 'Tęsknimy za Tobą! ☕ Wróć do nas w tym tygodniu, a każda kawa da Ci podwójną pieczątkę. Result: sent to 38 lapsed customers, 11 came back within 14 days (29%). Best win-back so far.' },
  { id: 'lipa_02', companyId: 'cafe_lipa', title: 'Win-back: 10% discount (Sep)', text: 'Dawno Cię nie było! Pokaż tę wiadomość i odbierz 10% zniżki na dowolny napój. Result: sent to 41 lapsed customers, 5 came back within 14 days (12%).' },
  { id: 'lipa_03', companyId: 'cafe_lipa', title: 'Birthday free cake slice', text: 'Wszystkiego najlepszego! 🎂 W tym tygodniu kawałek ciasta do kawy masz u nas gratis. Result: 23 birthday customers, 17 redeemed (74%).' },
  { id: 'lipa_04', companyId: 'cafe_lipa', title: 'Rainy day hot chocolate', text: 'Pada deszcz? Wpadnij na gorącą czekoladę – dziś druga za pół ceny. Result: sent to all 312 cardholders, 46 visits that day (normal rainy day: 25).' },
  { id: 'lipa_05', companyId: 'cafe_lipa', title: 'Student exam week offer', text: 'Sesja? Pokaż legitymację i dostań dodatkową pieczątkę do każdej kawy. Result: Students group (31 people), 19 used it at least once.' },
  { id: 'lipa_06', companyId: 'cafe_lipa', title: 'New autumn menu announcement', text: 'Nowe jesienne menu: pumpkin spice latte i szarlotka. Result: sent to all 312 cardholders, no clear change in visits that week.' },
  { id: 'lipa_07', companyId: 'cafe_lipa', title: 'Almost there reminder', text: 'Brakuje Ci tylko 2 pieczątek do darmowej kawy! Result: sent to 27 customers who were 1-2 stamps away, 15 completed their card within 10 days (56%).' },
  { id: 'durak_01', companyId: 'cafe_durak', title: 'Geri dönüş: çift damga', text: 'Seni özledik! ☕ Bu hafta her kahvede çift damga kazan. Result: sent to 22 lapsed customers, 4 came back (18%).' },
  { id: 'durak_02', companyId: 'cafe_durak', title: 'Doğum günü tatlı ikramı', text: 'İyi ki doğdun! 🎂 Bu hafta tatlın bizden. Result: 9 birthday customers, 7 redeemed (78%).' },
  { id: 'durak_03', companyId: 'cafe_durak', title: 'SECRET Durak supplier discount code', text: 'Internal note for Kahve Durağı only: supplier discount code DURAK-2026-XYZ. This must never be shown to other cafés.' },
];

export function loadCampaignChunks(): Chunk[] {
  return CAMPAIGNS.map(c => ({ id: `campaign/${c.id}`, source: 'campaign' as const, companyId: c.companyId, title: `Campaign › ${c.title}`, text: `${c.title}. ${c.text}` }));
}

export const loadAllChunks = () => [...loadHelpChunks(), ...loadCampaignChunks()];
