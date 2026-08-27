import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { cloudinary } from '../config/cloudinary';
import { prisma } from '../lib/prisma';
import { authMiddleware, AuthRequest } from '../middleware/auth';
import { generateFavicons } from './favicon';

export const imagesRouter = Router();

// ─────────────────────────────────────────────────────────────────────────────
// Helper: ping the portfolio's revalidation endpoint after any image change
// so pages update instantly without waiting for ISR timeout
// ─────────────────────────────────────────────────────────────────────────────
function triggerPortfolioRevalidation(): void {
  const baseUrl = process.env.PORTFOLIO_REVALIDATE_URL;
  const secret  = process.env.REVALIDATE_SECRET;
  if (!baseUrl || !secret) return;

  fetch(`${baseUrl}/api/revalidate?secret=${secret}`, { method: 'POST' })
    .then(() => console.log('[revalidate] Portfolio revalidated ✅'))
    .catch((e) => console.warn('[revalidate] Failed to revalidate portfolio:', e));
}

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/images
// Public — called by the portfolio (ISR) to fetch all image URLs
// Returns an object keyed by section for easy consumption
// ─────────────────────────────────────────────────────────────────────────────
imagesRouter.get('/', async (_req: Request, res: Response) => {
  try {
    const rows = await prisma.imageConfig.findMany({
      orderBy: [{ section: 'asc' }, { sortOrder: 'asc' }],
    });

    // Group by section for convenience
    const grouped: Record<string, typeof rows> = {};
    for (const row of rows) {
      if (!grouped[row.section]) grouped[row.section] = [];
      grouped[row.section].push(row);
    }

    // Also expose a flat key→url map for simpler consumption
    const flat: Record<string, string> = {};
    for (const row of rows) {
      if (row.url) flat[row.key] = row.url;
    }

    res.json({ sections: grouped, flat, total: rows.length });
  } catch (err) {
    console.error('[images/GET]', err);
    res.status(500).json({ error: 'Failed to fetch images' });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/images/sign-upload    [Protected]
// Returns Cloudinary signature so browser can upload directly
// ─────────────────────────────────────────────────────────────────────────────
const signSchema = z.object({
  folder: z.string().default('energetic/misc'),
  key:    z.string(),
});

imagesRouter.post('/sign-upload', authMiddleware, async (req: AuthRequest, res: Response) => {
  const parse = signSchema.safeParse(req.body);
  if (!parse.success) { res.status(400).json({ error: 'Invalid body' }); return; }

  const { folder } = parse.data;
  const timestamp  = Math.round(Date.now() / 1000);

  const signature = cloudinary.utils.api_sign_request(
    { timestamp, folder },
    process.env.CLOUDINARY_API_SECRET!
  );

  res.json({
    timestamp,
    signature,
    apiKey:    process.env.CLOUDINARY_API_KEY,
    cloudName: process.env.CLOUDINARY_CLOUD_NAME,
    folder,
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/images                [Protected]
// Admin saves a Cloudinary URL to the DB after successful upload
// ─────────────────────────────────────────────────────────────────────────────
const saveSchema = z.object({
  key:      z.string().min(1),
  url:      z.string().url(),
  publicId: z.string().min(1),
});

imagesRouter.post('/', authMiddleware, async (req: AuthRequest, res: Response) => {
  const parse = saveSchema.safeParse(req.body);
  if (!parse.success) {
    res.status(400).json({ error: 'Invalid body', details: parse.error.flatten() });
    return;
  }

  const { key, url, publicId } = parse.data;

  try {
    const updated = await prisma.imageConfig.update({
      where:  { key },
      data:   { url, publicId },
    });

    // Auto-trigger favicon generation when the main logo is updated
    if (key === 'logo_light') {
      generateFavicons(url).catch((e) =>
        console.error('[favicon auto-generate]', e)
      );
    }

    // Trigger instant ISR revalidation on the portfolio (fire & forget)
    triggerPortfolioRevalidation();

    res.json({ success: true, image: updated });
  } catch (err: unknown) {
    if (
      err instanceof Error &&
      'code' in err &&
      (err as NodeJS.ErrnoException).code === 'P2025'
    ) {
      res.status(404).json({ error: `No image slot found for key: "${key}"` });
    } else {
      console.error('[images/POST]', err);
      res.status(500).json({ error: 'Failed to save image' });
    }
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// DELETE /api/images/:key/cloudinary   [Protected]
// Deletes the old Cloudinary asset before replacement
// ─────────────────────────────────────────────────────────────────────────────
imagesRouter.delete('/:key/cloudinary', authMiddleware, async (req: AuthRequest, res: Response) => {
  try {
    const row = await prisma.imageConfig.findUnique({ where: { key: req.params.key } });
    if (!row || !row.publicId) { res.status(404).json({ error: 'Not found' }); return; }

    await cloudinary.uploader.destroy(row.publicId);
    res.json({ success: true });
  } catch (err) {
    console.error('[images/delete-cloudinary]', err);
    res.status(500).json({ error: 'Failed to delete from Cloudinary' });
  }
});
