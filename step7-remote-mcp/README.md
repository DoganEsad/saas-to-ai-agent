# Step 7: Remote MCP over HTTP

From a local process to a hosted endpoint: **Streamable HTTP on `/mcp`** with Bearer tokens.

| File | Role |
|---|---|
| `tokens.ts` | Demo tokens (stored hashed, compared in constant time) → identity: company, user, role |
| `server-http.ts` | Stateless server. The tool list depends on who calls: anonymous users get help search only, staff add read tools, owners/admins add `draft_campaign` |
| `client-demo-http.ts` | 5 callers (anonymous, owner, staff, another venue, a bad token) and what each one gets |

```bash
node --experimental-strip-types --no-warnings --env-file=../.env server-http.ts      # tab 1
node --experimental-strip-types --no-warnings client-demo-http.ts                    # tab 2
```
(`search_knowledge` needs the step 4 index: run `build-index.ts` there first.)

**Notes**
- A bad token gets a hard `401`, not an empty tool list. Calls are rate-limited per caller and audited to stderr.
- **Defence in depth:** tools are hidden by role *and* the role is checked again inside `run()`.
- In production, use OAuth with short-lived, scoped tokens, plus a "Connected apps" page where users can revoke access, and revoke tokens when a user is deactivated.
- To publish, host the URL, then users add it as a custom connector. After that come the MCP Registry and client directories.
