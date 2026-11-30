import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import multer from 'multer';
import { authenticate } from '../middleware/auth.ts';

const uploadsDir = path.resolve(process.cwd(), 'uploads');
fs.mkdirSync(uploadsDir, { recursive: true });

const ALLOWED_MIME_EXT: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, uploadsDir);
  },
  filename: (_req, file, cb) => {
    const ext = ALLOWED_MIME_EXT[file.mimetype] || '.jpg';
    cb(null, `${crypto.randomUUID()}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024, files: 5 },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_MIME_EXT[file.mimetype]) {
      cb(null, true);
    } else {
      cb(new Error('Chỉ chấp nhận tệp ảnh định dạng JPG, PNG hoặc WEBP (tối đa 5MB).'));
    }
  },
});

const router = Router();

router.post('/', authenticate, (req, res) => {
  upload.array('files', 5)(req, res, (err) => {
    if (err) {
      res.status(400).json({ error: err.message || 'Tải ảnh thất bại.' });
      return;
    }

    const uploadedFiles = Array.isArray(req.files) ? req.files : [];
    const results = uploadedFiles.map((f) => ({
      fileName: f.originalname,
      mimeType: f.mimetype,
      sizeBytes: f.size,
      url: `/uploads/${f.filename}`,
    }));

    res.status(201).json({ files: results });
  });
});

export default router;
