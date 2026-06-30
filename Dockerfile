FROM node:22-alpine AS dependencies
WORKDIR /app
COPY package*.json ./
RUN npm ci

FROM node:22-alpine AS build
WORKDIR /app
COPY --from=dependencies /app/node_modules ./node_modules
COPY package*.json tsconfig.json ./
COPY src ./src
RUN npm run build
RUN npm prune --omit=dev

FROM node:22-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production
ENV KAFKAJS_NO_PARTITIONER_WARNING=1
LABEL org.opencontainers.image.authors="Atif Khan (itsatif)"
LABEL org.opencontainers.image.title="comfort-index-service"
LABEL org.opencontainers.image.description="Comfort Index Calculation Service for IoT HVAC Systems"
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/package*.json ./
COPY --from=build /app/dist ./dist
EXPOSE 7000
CMD ["node", "dist/index.js"]
