import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

// All image slots that exist on the portfolio
const IMAGE_SEED = [
  // ── Header ──────────────────────────────────────────────
  { key: 'logo_light',  label: 'Logo (Light Mode)',    section: 'header',    sortOrder: 1 },
  { key: 'logo_dark',   label: 'Logo (Dark Mode)',     section: 'header',    sortOrder: 2 },

  // ── Hero ─────────────────────────────────────────────────
  { key: 'hero_bg',     label: 'Hero Background',      section: 'hero',      sortOrder: 1 },
  ...Array.from({ length: 6 }, (_, i) => ({
    key: `hero_gallery_${i + 1}`,
    label: `Hero Gallery Image ${i + 1}`,
    section: 'hero',
    sortOrder: i + 2,
  })),

  // ── About ─────────────────────────────────────────────────
  { key: 'about_story', label: 'About / Story Image',  section: 'about',     sortOrder: 1 },

  // ── Applications & Services (1-18) ───────────────────────
  ...Array.from({ length: 18 }, (_, i) => ({
    key: `application_${i + 1}`,
    label: `Application / Service ${i + 1}`,
    section: 'applications',
    sortOrder: i + 1,
  })),

  // ── Suppliers (s1–s11) ───────────────────────────────────
  ...Array.from({ length: 11 }, (_, i) => ({
    key: `supplier_s${i + 1}`,
    label: `Supplier ${i + 1}`,
    section: 'suppliers',
    sortOrder: i + 1,
  })),

  // ── Partners (p1–p15) ────────────────────────────────────
  ...Array.from({ length: 15 }, (_, i) => ({
    key: `partner_p${i + 1}`,
    label: `Partner ${i + 1}`,
    section: 'partners',
    sortOrder: i + 1,
  })),

  // ── Favicons (auto-generated — placeholders) ─────────────
  { key: 'favicon_16',  label: 'Favicon 16×16',        section: 'favicon',   sortOrder: 16  },
  { key: 'favicon_32',  label: 'Favicon 32×32',        section: 'favicon',   sortOrder: 32  },
  { key: 'favicon_48',  label: 'Favicon 48×48',        section: 'favicon',   sortOrder: 48  },
  { key: 'favicon_180', label: 'Apple Touch Icon',     section: 'favicon',   sortOrder: 180 },
  { key: 'favicon_192', label: 'PWA Icon 192×192',     section: 'favicon',   sortOrder: 192 },
  { key: 'favicon_512', label: 'PWA Icon 512×512',     section: 'favicon',   sortOrder: 512 },
];

async function main() {
  console.log('🌱 Seeding database...');

  // Seed image config rows (skip if already exist)
  for (const img of IMAGE_SEED) {
    await prisma.imageConfig.upsert({
      where: { key: img.key },
      update: {},
      create: {
        key: img.key,
        label: img.label,
        section: img.section,
        sortOrder: img.sortOrder,
        url: '',       // Will be filled when admin uploads
        publicId: '',
      },
    });
  }
  console.log(`✅ Seeded ${IMAGE_SEED.length} image config rows`);

  // Seed default admin user
  const existing = await prisma.adminUser.findUnique({ where: { email: 'admin@energetic.com' } });
  if (!existing) {
    const hash = await bcrypt.hash('Admin@123', 12);
    await prisma.adminUser.create({
      data: {
        email: 'admin@energetic.com',
        passwordHash: hash,
        role: 'superadmin',
      },
    });
    console.log('✅ Created default admin: admin@energetic.com / Admin@123');
  } else {
    console.log('⚠️  Admin user already exists, skipping');
  }

  console.log('🎉 Seed complete!');
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
