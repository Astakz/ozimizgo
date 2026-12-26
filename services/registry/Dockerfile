FROM node:24-alpine AS checked
WORKDIR /app
COPY engine/*.ts supabase/functions/debtor-registry/
COPY verify-once.mjs ./
RUN node verify-once.mjs
FROM node:24-alpine
WORKDIR /app
COPY server.mjs services/registry/server.mjs
COPY --from=checked /app/supabase/ supabase/
ENV NODE_ENV=production PORT=8080
EXPOSE 8080
USER node
CMD ["node","services/registry/server.mjs"]
