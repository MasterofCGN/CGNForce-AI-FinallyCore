FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages ./packages
COPY apps ./apps
COPY workers ./workers
COPY tsconfig.json ./
RUN npm ci --no-audit --no-fund
RUN npm run build

FROM node:22-bookworm-slim
ENV NODE_ENV=production
WORKDIR /app
RUN apt-get update \
  && apt-get install -y --no-install-recommends ffmpeg ca-certificates \
  && rm -rf /var/lib/apt/lists/*
COPY --from=build /app ./
RUN mkdir -p /data/queue /data/media && chown -R node:node /data
USER node
EXPOSE 8080
CMD ["npm", "run", "start", "--workspace", "@cgn/worker-cgnmeta-auto-bot"]
