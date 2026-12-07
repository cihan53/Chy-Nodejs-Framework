FROM alpine:latest

WORKDIR /app

# Install Node.js, npm, and curl using Alpine repositories
RUN apk add --no-cache nodejs npm curl

# Copy dependency manifests first for better Docker layer caching
COPY package.json package-lock.json* ./
RUN npm install

# Copy framework source, configs, and Examples app
COPY tsconfig.json README.md ./
COPY src ./src
COPY Examples ./Examples

# Ensure log directory exists and compile TypeScript distribution
RUN mkdir -p /app/log && npm run build:raw

ENV NODE_ENV=development
ENV PORT=3001

EXPOSE 3001

CMD ["npx", "ts-node", "Examples/index.ts"]
