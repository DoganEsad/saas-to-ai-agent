// Step 7: WHO is calling? Access tokens instead of a config line.
//
// In production the token comes from OAuth: the café owner clicks "Connect SadaKart" in Claude, logs in on
// SadaKart's own login page, clicks "Allow", and Claude receives a token. Claude then sends it with EVERY request:
//     Authorization: Bearer <token>
// Our server turns the token into an identity (company + user + role), exactly like a web app's auth middleware does with a session token.
// The model never sees the token and can't change it. That is the real version of Step 3's "companyId comes
// from the session".
import { createHash, timingSafeEqual } from 'node:crypto';

export type Identity = { companyId: string; userId: string; role: 'owner' | 'admin' | 'staff' };

// Store only a HASH of each token (like passwords). If the database leaks, the tokens still can't be used.
const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');

// Demo tokens. In SadaKart: a collection of issued tokens with company, user, role, scopes, expiry, revoked flag.
const DEMO_TOKENS: Record<string, Identity> = {
  'demo-lipa-owner': { companyId: 'cafe_lipa', userId: 'owner_lipa', role: 'owner' },
  'demo-lipa-staff': { companyId: 'cafe_lipa', userId: 'staff_marek', role: 'staff' },
  'demo-durak-owner': { companyId: 'cafe_durak', userId: 'owner_durak', role: 'owner' },
};
const BY_HASH = new Map(Object.entries(DEMO_TOKENS).map(([t, id]) => [sha256(t), id]));

// null = no token sent (anonymous visitor). 'invalid' = a token was sent but it's wrong, expired or revoked.
export function authenticate(authorization: string | undefined): Identity | null | 'invalid' {
  if (!authorization) return null;
  const m = /^Bearer\s+(.+)$/i.exec(authorization);
  if (!m) return 'invalid';
  const hash = sha256(m[1].trim());
  for (const [h, identity] of BY_HASH) {
    // constant-time compare: an attacker can't guess the token by measuring response times
    if (timingSafeEqual(Buffer.from(h), Buffer.from(hash))) return identity;
  }
  return 'invalid';
}
