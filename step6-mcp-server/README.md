# Step 6: MCP server (stdio)

The same tools from steps 3 and 5, published through the **Model Context Protocol**. Any MCP client (Claude Desktop, Claude Code, Cursor…) runs its own model and loop and calls our tools.

| File | Role |
|---|---|
| `server.ts` | Registers the 11 tools (with `readOnlyHint` annotations), a resource (`sadakart://campaign-rules`) and a prompt (`win-back`) |
| `client-demo.ts` | Starts the server and lists and calls tools the way a client would, with no model involved |

```bash
node --experimental-strip-types --no-warnings client-demo.ts
```

**Claude Desktop** (`claude_desktop_config.json`):
```json
{
  "mcpServers": {
    "sadakart": {
      "command": "node",
      "args": ["--experimental-strip-types", "--no-warnings", "/ABSOLUTE/PATH/step6-mcp-server/server.ts"],
      "env": { "SADAKART_COMPANY_ID": "cafe_lipa" }
    }
  }
}
```

**Notes**
- With stdio, **never write to stdout**. It's the protocol channel, so log to stderr.
- *Tools* are chosen by the model, *resources* are attached by the user or app, and *prompts* are picked by the user.
- Annotations are hints, not security. MCP has no system prompt, so facts like "today" must travel inside tool results.
- Tool results are sent to the client's model provider, so decide what data you expose.
