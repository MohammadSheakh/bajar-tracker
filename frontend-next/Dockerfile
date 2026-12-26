FROM node:20-alpine AS builder
WORKDIR /app
RUN corepack enable pnpm && corepack prepare pnpm@9.15.9 --activate
COPY package.json ./
RUN pnpm install
COPY . .
ARG NEXT_PUBLIC_API_URL=https://apibajar.sheakh.qzz.io/api/v1
ARG NEXT_PUBLIC_GOOGLE_CLIENT_ID=
ENV NEXT_PUBLIC_API_URL=${NEXT_PUBLIC_API_URL}
ENV NEXT_PUBLIC_GOOGLE_CLIENT_ID=${NEXT_PUBLIC_GOOGLE_CLIENT_ID}
RUN pnpm build

FROM node:20-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
COPY --from=builder /app/.next ./.next
COPY --from=builder /app/public ./public
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/package.json ./
EXPOSE 3008
CMD ["npx", "next", "start"]
