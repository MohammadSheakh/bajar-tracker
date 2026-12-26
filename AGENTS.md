# Bajar Tracker Engineering Standards

- **Architecture:** NestJS modular monolith (`libs/common`, `libs/database`, `libs/redis`, `src/modules/*`).
- **Validation:** Every controller endpoint must accept a typed `class-validator` DTO. No `any` request bodies.
- **Database:** Multi-file Prisma schema under `prisma/schema/` + versioned SQL migrations under `prisma/migrations/`. Use `$transaction` for multi-write operations.
- **Frontend:** Next.js App Router, Tailwind CSS, Ferio Design grayscale-first rules (`components/ui/*`). Mobile-first PWA connected to live NestJS API.
