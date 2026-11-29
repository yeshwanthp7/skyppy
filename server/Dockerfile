# Production backend image using Node.js 20 LTS Alpine
FROM node:20-alpine AS runtime

WORKDIR /app

# Install production dependencies deterministically
COPY package*.json ./
RUN npm ci --omit=dev && npm cache clean --force

# Copy application source (never includes .env via .dockerignore)
COPY --chown=node:node src ./src
COPY --chown=node:node package*.json ./

ENV NODE_ENV=production
ENV PORT=5000

EXPOSE 5000

# Run as non-root node user
USER node

HEALTHCHECK --interval=15s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 5000) + '/api/health').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "src/server.js"]
