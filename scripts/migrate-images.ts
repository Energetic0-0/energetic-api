import { PrismaClient } from '@prisma/client';
import { v2 as cloudinary } from 'cloudinary';
import path from 'path';
import fs from 'fs';
import dotenv from 'dotenv';

dotenv.config();

const prisma = new PrismaClient();

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

const IMAGE_DIR = path.join(__dirname, '../../energetic-web/public');

const UPLOADS = [
  { key: 'logo_light', localPath: '/img/energetic.png', folder: 'energetic/logos' },
  { key: 'logo_dark', localPath: '/img/energeticdr.png', folder: 'energetic/logos' },
  { key: 'hero_bg', localPath: '/img/header-page.jpg', folder: 'energetic/hero' },
  { key: 'about_story', localPath: '/img/about/about-1.jpg', folder: 'energetic/about' },
  { key: 'favicon_16', localPath: '/img/favicon/favicon-16x16.png', folder: 'energetic/favicons' },
  { key: 'favicon_32', localPath: '/img/favicon/favicon-32x32.png', folder: 'energetic/favicons' },
  { key: 'favicon_180', localPath: '/img/favicon/apple-touch-icon.png', folder: 'energetic/favicons' },
  { key: 'favicon_192', localPath: '/img/favicon/android-chrome-192x192.png', folder: 'energetic/favicons' },
  { key: 'favicon_512', localPath: '/img/favicon/android-chrome-512x512.png', folder: 'energetic/favicons' },
];

// Hero Gallery (Index I1 - I6)
for (let i = 1; i <= 6; i++) {
  UPLOADS.push({ key: `hero_gallery_${i}`, localPath: `../../img/Index/I${i}.jpg`, folder: 'energetic/hero' });
}

// Applications & Services
const APP_IMAGES = [
  "3.jpg", "5.jpg", "Laboratory-glassware.jpg", "Personal-Protection-Equipment-scaled.jpg",
  "consult.jpg", "control.jpg", "glassware.jpg", "instrumentation.jpg",
  "lab.jpg", "laboratory.jpg", "meter.jpg", "personal-protective-equipment.jpg",
  "planet-earth.jpg", "presentation.jpg", "repair-service.jpg", "repairs.jpg",
  "tablet.jpg", "training.jpg"
];
APP_IMAGES.forEach((filename, i) => {
  UPLOADS.push({ key: `application_${i + 1}`, localPath: `../../img/Applications/${filename}`, folder: 'energetic/applications' });
});

for (let i = 1; i <= 11; i++) {
  UPLOADS.push({ key: `supplier_s${i}`, localPath: `/img/Suppliers/s${i}.png`, folder: 'energetic/suppliers' });
}
for (let i = 1; i <= 15; i++) {
  UPLOADS.push({ key: `partner_p${i}`, localPath: `/img/Partners/p${i}.png`, folder: 'energetic/partners' });
}

async function migrate() {
  console.log('🚀 Starting automated migration to Cloudinary...');
  
  for (const item of UPLOADS) {
    const fullPath = path.join(IMAGE_DIR, item.localPath);
    if (!fs.existsSync(fullPath)) {
      console.warn(`⚠️ [SKIP] File not found locally: ${fullPath}`);
      continue;
    }

    const existing = await prisma.imageConfig.findUnique({ where: { key: item.key } });
    if (existing?.url) {
      console.log(`⏭️  Skipping ${item.key}, already uploaded.`);
      continue;
    }

    try {
      console.log(`📤 Uploading ${item.key}...`);
      const res = await cloudinary.uploader.upload(fullPath, { folder: item.folder });
      
      await prisma.imageConfig.update({
        where: { key: item.key },
        data: { url: res.secure_url, publicId: res.public_id },
      });
      console.log(`✅ Uploaded & saved: ${item.key}`);
    } catch (err) {
      console.error(`❌ Failed to process ${item.key}:`, err);
    }
  }
  
  console.log('🎉 Migration completely successfully!');
}

migrate().finally(() => prisma.$disconnect());
