# Backend API Rules
- Prefix all routes with `/api/v1`.
- Wrap responses via `TransformResponseInterceptor`.
- Validate all inputs with `class-validator` + `ValidationPipe({ whitelist: true, transform: true })`.
- Map Prisma errors via `DatabaseExceptionFilter`.
