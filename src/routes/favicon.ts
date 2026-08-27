import { Router, Request, Response } from 'express';
import sharp from 'sharp';
import { cloudinary } from '../config/cloudinary';
import { prisma } from '../lib/prisma';
import { authMiddleware, AuthRequest } from '../middleware/auth';

export const faviconRouter = Router();

const FAVICON_SIZES = [16, 32, 48, 180, 192, 512];

// Upload a buffer to Cloudinary and return the result
async function uploadBuffer(
  buffer: Buffer,
  publicId: string,
  folder: string
): Promise<{ secure_url: string; public_id: string }> {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      { folder, public_id: publicId, resource_type: 'image', overwrite: true, invalidate: true },
      (err, result) => {
        if (err || !result) return reject(err ?? new Error('Cloudinary upload failed'));
        resolve({ secure_url: result.secure_url, public_id: result.public_id });
      }
    );
    stream.end(buffer);
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// Core favicon generation — called internally when logo is updated
// ─────────────────────────────────────────────────────────────────────────────
export async function generateFavicons(sourceUrl: string): Promise<void> {
  console.log('[favicon] Starting generation from:', sourceUrl);

  // 1. Fetch the source image
  const response = await fetch(sourceUrl);
  if (!response.ok) throw new Error(`Failed to fetch source image: ${response.statusText}`);
  const buffer = Buffer.from(await response.arrayBuffer());

  // 2. Resize & upload each size in parallel
  const results = await Promise.all(
    FAVICON_SIZES.map(async (size) => {
      const resized = await sharp(buffer)
        .resize(size, size, {
          fit: 'contain',
          background: { r: 0, g: 0, b: 0, alpha: 0 },
        })
        .png()
        .toBuffer();

      const result = await uploadBuffer(
        resized,
        `favicon_${size}x${size}`,
        'energetic/favicons'
      );

      return { size, ...result };
    })
  );

  // 3. Upsert each favicon row in the DB
  for (const { size, secure_url, public_id } of results) {
    const key = `favicon_${size}`;
    await prisma.imageConfig.upsert({
      where:  { key },
      update: { url: secure_url, publicId: public_id },
      create: {
        key,
        url:       secure_url,
        publicId:  public_id,
        label:     `Favicon ${size}×${size}`,
        section:   'favicon',
        sortOrder: size,
      },
    });
  }

  console.log(`[favicon] ✅ Generated ${results.length} favicons`);
}

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/favicon/generate   [Protected]
// Manually trigger favicon generation (e.g. from Admin UI button)
// ─────────────────────────────────────────────────────────────────────────────
faviconRouter.post('/generate', authMiddleware, async (req: AuthRequest, res: Response) => {
  const { sourceUrl } = req.body as { sourceUrl?: string };

  if (!sourceUrl) {
    // Fall back to the current logo_light URL in DB
    const logoRow = await prisma.imageConfig.findUnique({ where: { key: 'logo_light' } });
    if (!logoRow?.url) {
      res.status(400).json({ error: 'No sourceUrl provided and logo_light has no URL set yet' });
      return;
    }
    await generateFavicons(logoRow.url);
    res.json({ success: true, message: 'Favicons generated from current logo_light' });
    return;
  }

  try {
    await generateFavicons(sourceUrl);
    const favicons = await prisma.imageConfig.findMany({
      where:   { section: 'favicon' },
      orderBy: { sortOrder: 'asc' },
    });
    res.json({ success: true, favicons });
  } catch (err) {
    console.error('[favicon/generate]', err);
    res.status(500).json({ error: 'Favicon generation failed', detail: String(err) });
  }
});
