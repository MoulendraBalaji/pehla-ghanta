FROM node:20-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:20-alpine AS runtime
ENV NODE_ENV=production \
    PORT=3000
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && addgroup -S app && adduser -S app -G app
COPY --from=build --chown=app:app /app/dist ./dist
COPY --chown=app:app src/shared ./src/shared
COPY --chown=app:app src/features.js ./src/features.js
COPY --chown=app:app server ./server
USER app
EXPOSE 3000
CMD ["node", "server/index.js"]
