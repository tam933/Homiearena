import { removeUploadedFile } from '../middleware/upload.js';
import { isSafeUrl, pickFields } from '../middleware/validate.js';
import { store } from '../data/store.js';

function createCrudHandlers(repo, allowedFields, label, options = {}) {
  return {
    async list(_req, res) {
      const items = await repo.list();
      return res.json({ success: true, data: items });
    },

    async getById(req, res) {
      const item = await repo.findById(req.params.id);
      if (!item) {
        return res.status(404).json({ success: false, message: `${label} not found.` });
      }
      return res.json({ success: true, data: item });
    },

    async create(req, res) {
      const data = pickFields(req.body, allowedFields);
      if (Object.prototype.hasOwnProperty.call(data, 'image')) {
        if (!data.image || !isSafeUrl(data.image)) {
          return res.status(400).json({ success: false, message: 'Please provide a valid image URL.' });
        }
      }
      if (options.normalize) options.normalize(data);
      const created = await repo.create(data);
      return res.status(201).json({
        success: true,
        message: `${label} created successfully.`,
        data: created,
      });
    },

    async update(req, res) {
      const data = pickFields(req.body, allowedFields);
      if (Object.prototype.hasOwnProperty.call(data, 'image')) {
        if (!data.image || !isSafeUrl(data.image)) {
          return res.status(400).json({ success: false, message: 'Please provide a valid image URL.' });
        }
      }
      if (options.normalize) options.normalize(data);
      const updated = await repo.updateById(req.params.id, data);
      if (!updated) {
        return res.status(404).json({ success: false, message: `${label} not found.` });
      }
      return res.json({
        success: true,
        message: `${label} updated successfully.`,
        data: updated,
      });
    },

    async remove(req, res) {
      const removed = await repo.deleteById(req.params.id);
      if (!removed) {
        return res.status(404).json({ success: false, message: `${label} not found.` });
      }
      if (options.deleteLocalImage && removed.image) {
        removeUploadedFile(removed.image);
      }
      return res.json({
        success: true,
        message: `${label} deleted successfully.`,
        data: removed,
      });
    },
  };
}

export const programController = createCrudHandlers(
  store.programs,
  ['title', 'category', 'intensity', 'duration', 'schedule', 'coach', 'calories', 'description', 'highlights', 'image', 'featured'],
  'Program',
  {
    normalize(data) {
      if (typeof data.highlights === 'string') {
        data.highlights = data.highlights.split('\n').map((s) => s.trim()).filter(Boolean);
      }
      if (data.title) {
        data.slug = String(data.title).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      }
      if (data.featured !== undefined) data.featured = Boolean(data.featured);
    },
  }
);

export const planController = {
  ...createCrudHandlers(
    store.plans,
    ['name', 'tagline', 'monthlyPrice', 'quarterlyPrice', 'annualPrice', 'currency', 'badge', 'featured', 'features', 'limits'],
    'Membership plan',
    {
      normalize(data) {
        for (const key of ['monthlyPrice', 'quarterlyPrice', 'annualPrice']) {
          if (data[key] !== undefined) data[key] = Math.max(0, Number(data[key]) || 0);
        }
        if (typeof data.features === 'string') {
          data.features = data.features.split('\n').map((s) => s.trim()).filter(Boolean);
        }
        if (data.featured !== undefined) data.featured = Boolean(data.featured);
        if (data.limits && typeof data.limits === 'object') {
          data.limits = {
            classesPerWeek: String(data.limits.classesPerWeek || 'Unlimited').trim(),
            personalTraining: String(data.limits.personalTraining || 'None').trim(),
            guestPasses: String(data.limits.guestPasses || '0 / month').trim(),
            recoveryAccess: String(data.limits.recoveryAccess || 'No').trim(),
          };
        }
      },
    }
  ),
  async list(_req, res) {
    const items = await store.plans.list();
    items.sort((a, b) => Number(a.monthlyPrice || 0) - Number(b.monthlyPrice || 0));
    return res.json({ success: true, data: items });
  },
};

export const trainerController = createCrudHandlers(
  store.trainers,
  ['name', 'role', 'specialty', 'experience', 'rating', 'clientsCount', 'bio', 'certifications', 'schedule', 'instagram', 'image'],
  'Trainer',
  {
    normalize(data) {
      if (typeof data.certifications === 'string') {
        data.certifications = data.certifications.split(',').map((s) => s.trim()).filter(Boolean);
      }
      if (data.rating !== undefined) data.rating = Math.min(5, Math.max(1, Number(data.rating) || 4.8));
      if (data.clientsCount !== undefined) data.clientsCount = Math.max(0, Number(data.clientsCount) || 0);
    },
  }
);

export const galleryController = {
  ...createCrudHandlers(
    store.gallery,
    ['title', 'category', 'caption', 'image'],
    'Gallery item',
    { deleteLocalImage: true }
  ),

  async createWithUpload(req, res) {
    const title = String(req.body.title || '').trim();
    const category = String(req.body.category || 'Community').trim();
    const caption = String(req.body.caption || '').trim();

    let imageUrl = '';
    if (req.file) {
      imageUrl = `/uploads/${req.file.filename}`;
    } else if (req.body.image && isSafeUrl(req.body.image)) {
      imageUrl = String(req.body.image).trim();
    } else {
      return res.status(400).json({
        success: false,
        message: 'Please provide a valid image file (JPEG/PNG/WebP) or image URL.',
      });
    }

    const created = await store.gallery.create({
      title,
      category,
      caption,
      image: imageUrl,
    });

    return res.status(201).json({
      success: true,
      message: 'Gallery item added successfully.',
      data: created,
    });
  },

  async updateWithUpload(req, res) {
    const existing = await store.gallery.findById(req.params.id);
    if (!existing) {
      if (req.file) removeUploadedFile(`/uploads/${req.file.filename}`);
      return res.status(404).json({ success: false, message: 'Gallery item not found.' });
    }

    const patch = {};
    if (req.body.title !== undefined) patch.title = String(req.body.title).trim();
    if (req.body.category !== undefined) patch.category = String(req.body.category).trim();
    if (req.body.caption !== undefined) patch.caption = String(req.body.caption).trim();

    if (req.file) {
      patch.image = `/uploads/${req.file.filename}`;
    } else if (req.body.image && String(req.body.image).trim()) {
      if (!isSafeUrl(req.body.image)) {
        return res.status(400).json({ success: false, message: 'Invalid image URL provided.' });
      }
      patch.image = String(req.body.image).trim();
    }

    const updated = await store.gallery.updateById(req.params.id, patch);
    if (patch.image && existing.image && patch.image !== existing.image) {
      removeUploadedFile(existing.image);
    }

    return res.json({
      success: true,
      message: 'Gallery item updated successfully.',
      data: updated,
    });
  },
};
