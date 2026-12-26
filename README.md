# Bajar Tracker — Production Monorepo (v4)

Full-stack **Bajar Tracker** progressive web app built for mobile browsers:
- **Backend:** NestJS modular monolith (`libs/common`, `libs/database`, `libs/redis`, `src/modules/*`) + strict `class-validator` DTOs + Prisma ORM (multi-file schema + initial SQL migration) + PostgreSQL 16 + Redis 7
- **Frontend:** Next.js 14 (App Router) + Tailwind CSS + Ferio Design System (`components/ui/*`) + Live API Client + Loading/Error states + Service Worker PWA

## Quick Start (Docker)

```bash
cp .env.example .env
docker compose up -d --build
```

## Local Development

### Backend
```bash
cd backend-nest-prisma
pnpm install
pnpm prisma generate
pnpm prisma migrate deploy
pnpm prisma db seed
pnpm start:dev
```

### Frontend
```bash
cd frontend-next
pnpm install
pnpm dev
```

## Key Endpoints (`/api/v1`)
- `GET /health`
- `GET /taxonomy`, `POST /taxonomy`, `PATCH /taxonomy/:id`, `DELETE /taxonomy/:id`
- `GET /foods`, `POST /foods`, `PATCH /foods/:id`, `DELETE /foods/:id`
- `GET /ingredients`, `POST /ingredients`, `PATCH /ingredients/:id`, `DELETE /ingredients/:id`, `PATCH /ingredients/:id/price`
