// Step 1: same meaning, different languages, different token counts.
// The texts are sample birthday messages a loyalty app might send, in five languages.
// Run: node --env-file=../.env count-tokens.ts
const model = process.env.GEMINI_MODEL ?? 'gemini-3.8-flash';
const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:countTokens`;

const texts: Record<string, string> = {
  en: 'Happy birthday {#firstname}! 🎂 Your next coffee is on us this week.',
  tr: 'İyi ki doğdun {#firstname}! 🎂 Bu hafta bir sonraki kahven bizden.',
  pl: 'Wszystkiego najlepszego {#firstname}! 🎂 W tym tygodniu następna kawa na nasz koszt.',
  de: 'Alles Gute zum Geburtstag {#firstname}! 🎂 Diese Woche geht dein nächster Kaffee auf uns.',
  fr: 'Joyeux anniversaire {#firstname} ! 🎂 Cette semaine, ton prochain café est offert.',
};

let enTokens = 0;
for (const [lang, text] of Object.entries(texts)) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY! },
    body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text }] }] }),
  });
  const data: any = await res.json();
  if (!res.ok) { console.error(res.status, data); process.exit(1); }
  const tokens = data.totalTokens;
  if (lang === 'en') enTokens = tokens;
  const ratio = enTokens ? (tokens / enTokens).toFixed(2) + 'x EN' : '';
  console.log(`${lang}  chars ${String(text.length).padStart(3)}  tokens ${String(tokens).padStart(3)}  ${ratio}`);
}
