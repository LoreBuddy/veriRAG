npx tsx --env-file=.env src/server.ts

Set `CORS_ORIGINS` in the deployment environment to a comma-separated list of allowed frontend origins. It defaults to `https://dividend-ai.ca` in production and also allows local Vite origins in development.
