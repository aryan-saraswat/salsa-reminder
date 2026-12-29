FROM node:26-slim

WORKDIR /app

COPY package*.json ./

RUN npm ci

COPY vite.config.ts ./
COPY tsconfig.json ./
COPY src ./src
COPY index.html ./
COPY public ./public

CMD ["npm", "run", "dev"]
