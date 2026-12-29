import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from '@app/database';
import { RedisModule } from '@app/redis';
import { AuthModule } from './modules/auth/auth.module';
import { ListsModule } from './modules/lists/lists.module';
import { HealthModule } from './modules/health/health.module';
import { TaxonomyModule } from './modules/taxonomy/taxonomy.module';
import { FoodsModule } from './modules/foods/foods.module';
import { IngredientsModule } from './modules/ingredients/ingredients.module';
import { BadgesModule } from './modules/badges/badges.module';
import { FamilyModule } from './modules/family/family.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    PrismaModule,
    RedisModule,
    AuthModule,
    FamilyModule,
    ListsModule,
    HealthModule,
    TaxonomyModule,
    FoodsModule,
    IngredientsModule,
    BadgesModule,
  ],
})
export class AppModule {}
