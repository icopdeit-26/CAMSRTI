FROM node:22-alpine AS base
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

FROM base AS deps
COPY package.json package-lock.json ./
RUN npm ci

FROM base AS builder
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN mkdir -p public && DATABASE_URL=postgresql://build:build@127.0.0.1:5432/build SESSION_SECRET=ci-build-placeholder-secret-not-for-production-use-only npm run build

FROM base AS migrator
ENV NODE_ENV=production
COPY --from=deps /app/node_modules ./node_modules
COPY --from=builder /app/src ./src
COPY --from=builder /app/drizzle ./drizzle
COPY --from=builder /app/tsconfig.json ./tsconfig.json
COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/scripts/verify-migration-manifest.mjs ./scripts/verify-migration-manifest.mjs
CMD ["npm", "run", "db:migrate"]

FROM base AS runner
ENV NODE_ENV=production
RUN addgroup --system --gid 1001 nodejs && adduser --system --uid 1001 nextjs \
    && apk add --no-cache python3 py3-pip font-dejavu clamav clamav-clamdscan \
    && python3 -m venv /opt/lms-pdf \
    && /opt/lms-pdf/bin/pip install --no-cache-dir reportlab==4.4.4 \
    && mkdir -p /var/lib/rti-lms-media /app/ops \
    && chown nextjs:nodejs /var/lib/rti-lms-media \
    && chmod 0700 /var/lib/rti-lms-media

COPY --from=builder /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
COPY --from=builder --chown=nextjs:nodejs /app/drizzle ./drizzle

COPY --from=builder /app/ops/render-transcript.py ./ops/render-transcript.py
COPY --from=builder /app/ops/clamd-client.conf ./ops/clamd-client.conf
USER nextjs
EXPOSE 3000
ENV PORT=3000
ENV HOSTNAME="0.0.0.0"

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000/api/health || exit 1

CMD ["node", "server.js"]
