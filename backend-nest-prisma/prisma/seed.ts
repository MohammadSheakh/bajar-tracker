import { PrismaClient, TaxonomyType } from '@prisma/client';

const prisma = new PrismaClient();

async function upsertTaxonomy(
  userId: string,
  listId: string,
  type: TaxonomyType,
  name: string,
  slug: string,
  sortOrder: number,
  isGeneral = false,
) {
  return prisma.bajarTaxonomy.upsert({
    where: { listId_type_slug: { listId, type, slug } },
    update: {},
    create: { userId, listId, type, name, slug, isGeneral, sortOrder },
  });
}

async function main() {
  const demoUser = await prisma.user.upsert({
    where: { email: 'demo@bajar.local' },
    update: {},
    create: { email: 'demo@bajar.local', name: 'Demo User' },
  });

  const demoList =
    (await prisma.bajarList.findFirst({ where: { userId: demoUser.id, isDefault: true } })) ||
    (await prisma.bajarList.create({
      data: { userId: demoUser.id, name: 'General List', isDefault: true, isPublic: false },
    }));

  const general = await upsertTaxonomy(demoUser.id, demoList.id, TaxonomyType.CATEGORY, 'General', 'general', 0, true);
  const spices = await upsertTaxonomy(demoUser.id, demoList.id, TaxonomyType.CATEGORY, 'Spices', 'spices', 1);
  const cleaning = await upsertTaxonomy(demoUser.id, demoList.id, TaxonomyType.CATEGORY, 'Cleaning', 'cleaning', 2);
  const monthly = await upsertTaxonomy(demoUser.id, demoList.id, TaxonomyType.SEGMENT, 'Monthly Bazar', 'monthly-bazar', 0);

  const items = [
    { name: 'Shukna morich', qualityNote: 'deshi, chikon dekhe', isGeneral: false, taxonomyId: spices.id },
    { name: 'Shosha', qualityNote: 'holud dekhe', isGeneral: true, taxonomyId: general.id },
    { name: 'Pakistani valo kismis', qualityNote: 'gol mishti', lastPrice: 60, isGeneral: true, taxonomyId: general.id },
    { name: 'Shuji', brand: 'ACI / Teer', defaultQty: 0.5, unit: 'kg packet', isGeneral: true, taxonomyId: general.id },
    { name: 'Lal chini', defaultQty: 1, unit: 'kg', isGeneral: true, taxonomyId: monthly.id },
    { name: 'Kulshan shemai', defaultQty: 1, unit: 'ta', isGeneral: true, taxonomyId: general.id },
    { name: 'Mr Noodles', defaultQty: 4, unit: 'packet', isGeneral: true, taxonomyId: general.id },
    { name: 'Harpic powder', qualityNote: 'choto ekta', isGeneral: true, taxonomyId: cleaning.id },
    { name: 'Dherosh', qualityNote: 'boti na baccha dekhe', lastPrice: 80, minPrice: 20, maxPrice: 40, priceUnit: 'kg', isGeneral: true, taxonomyId: general.id },
    { name: 'Bashundhara ata', brand: 'Bashundhara', defaultQty: 5, unit: 'kg', lastPrice: 230, isGeneral: true, taxonomyId: monthly.id },
    { name: 'Dim', defaultQty: 1, unit: 'dojon', isGeneral: true, taxonomyId: general.id },
    { name: 'Era rut / mar er powder', defaultQty: 250, unit: 'g', minPrice: 60, maxPrice: 70, isGeneral: true, taxonomyId: general.id },
    { name: 'Shada gol morich', lastPrice: 50, isGeneral: false, taxonomyId: spices.id },
    { name: 'Choto corn flower', lastPrice: 70, isGeneral: true, taxonomyId: general.id },
    { name: 'Polao chal', brand: 'Erfan 1 number', lastPrice: 210, isGeneral: true, taxonomyId: monthly.id },
    { name: 'Deshi shona mukhi mug dal', qualityNote: 'choto choto dana', defaultQty: 0.5, unit: 'kg', isGeneral: true, taxonomyId: general.id },
    { name: 'Mushuri er dal', qualityNote: 'choto choto dana', defaultQty: 0.5, unit: 'kg', isGeneral: true, taxonomyId: general.id },
    { name: 'Aci molla salt', brand: 'ACI', defaultQty: 1, unit: 'kg', isGeneral: true, taxonomyId: monthly.id },
  ];

  for (const item of items) {
    const { taxonomyId, ...data } = item;
    const created = await prisma.ingredient.create({ data: { ...data, userId: demoUser.id, listId: demoList.id } });
    if (taxonomyId) {
      await prisma.ingredientTaxonomy.create({
        data: { ingredientId: created.id, taxonomyId },
      });
    }
    if (data.lastPrice) {
      await prisma.ingredientPriceLog.create({
        data: { ingredientId: created.id, price: data.lastPrice, unit: data.priceUnit || data.unit },
      });
    }
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
