# syntax=docker/dockerfile:1

##########################
# Stage 1 — builder
##########################
FROM node:22-alpine AS builder

WORKDIR /app

# Install ALL dependencies (including devDependencies: @nestjs/cli, typescript)
COPY package*.json ./
RUN npm ci

# Compile TypeScript -> dist/
COPY . .
RUN npm run build

##########################
# Stage 2 — runner
##########################
FROM node:22-alpine AS runner

ENV NODE_ENV=production

WORKDIR /app

# Production dependencies only
COPY package*.json ./
RUN npm ci --omit=dev && npm cache clean --force

# Compiled output from the builder stage
COPY --from=builder /app/dist ./dist

# Run as an unprivileged user
RUN addgroup -S nodejs && adduser -S nestjs -G nodejs \
    && chown -R nestjs:nodejs /app
USER nestjs

EXPOSE 3000

# Alpine ships without curl/wget-ssl; use the bundled node runtime instead.
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "require('node:http').get({host:'127.0.0.1',port:process.env.PORT||3000,path:'/api/v1/health',timeout:4000},r=>process.exit(r.statusCode>=200&&r.statusCode<400?0:1)).on('error',()=>process.exit(1))"

# Set RUN_MIGRATIONS=true to apply pending migrations before the API starts.
# Leave it off when several replicas boot at once — run the migration as a
# separate one-shot task instead, so two instances cannot race on the schema.
CMD ["sh", "-c", "if [ \"$RUN_MIGRATIONS\" = \"true\" ]; then node node_modules/typeorm/cli.js -d dist/database/data-source.js migration:run || exit 1; fi; exec node dist/main.js"]
