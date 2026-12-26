FROM node:24-alpine
WORKDIR /app
COPY server.mjs services/registry/server.mjs
COPY engine/*.ts supabase/functions/debtor-registry/
ENV NODE_ENV=production PORT=8080
EXPOSE 8080
USER node
CMD ["node","services/registry/server.mjs"]
