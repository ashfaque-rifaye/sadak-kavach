# Cloud Run image: build the Vite app, then serve it with server/prod.mjs (static + Gemini/Chirp API + WS relay).
FROM node:22-slim AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npx vite build

FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production
COPY package*.json ./
RUN npm ci --omit=dev --no-audit --no-fund
COPY --from=build /app/dist ./dist
COPY server ./server
CMD ["node", "server/prod.mjs"]
