npx -y @modelcontextprotocol/inspector npx tsx src/stdio.ts
curl https://elicitmrtr.onrender.com/health

curl -X POST https://elicitmrtr.onrender.com/mcp \
  -H "Content-Type: application/json" \
  -H "Accept: application/json, text/event-stream" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'

