FROM node:20-alpine

WORKDIR /app

RUN apk add --no-cache libc6-compat curl

COPY package.json ./
RUN npm install

COPY . .

EXPOSE 3000

HEALTHCHECK --interval=10s --timeout=3s --retries=15 \
    CMD curl -fsS http://localhost:3000 || exit 1

CMD ["npm", "run", "dev"]
