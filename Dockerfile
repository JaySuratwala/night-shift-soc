# Builds the game and serves it from the grader on :7600
FROM node:22-alpine AS build
WORKDIR /src
COPY game/package.json game/package-lock.json game/
RUN cd game && npm ci --no-audit --no-fund
COPY game game
COPY content content
RUN cd game && npm run build

FROM node:22-alpine
WORKDIR /app
COPY grader/ ./
COPY --from=build /src/game/dist ./public
ENV PORT=7600 NODE_ENV=production
EXPOSE 7600
CMD ["node", "server.mjs"]
