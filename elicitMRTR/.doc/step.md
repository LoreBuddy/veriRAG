npx -y @modelcontextprotocol/inspector npx tsx src/stdio.ts
curl https://elicitmrtr.onrender.com/health

npx -y @modelcontextprotocol/inspector

npx tsc --noEmit

npx tsx --env-file=.env src/index.ts

npx @modelcontextprotocol/inspector --cli http://localhost:3000/mcp --transport http --header "Authorization: Bearer <token>" --method tools/list


