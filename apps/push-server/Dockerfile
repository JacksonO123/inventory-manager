FROM node:26-alpine

WORKDIR /app

RUN npm i -g pnpm@12.14.0

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
RUN pnpm install --frozen-lockfile

COPY . .

ENV PORT=4000
EXPOSE 4000

CMD ["pnpm", "exec", "tsx", "apps/push-server/src/index.ts"]
