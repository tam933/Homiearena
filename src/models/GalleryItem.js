import mongoose from 'mongoose';

const galleryItemSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    category: { type: String, required: true, trim: true },
    caption: { type: String, default: '' },
    image: { type: String, required: true },
  },
  { timestamps: true }
);

export const GalleryItemModel =
  mongoose.models.GalleryItem || mongoose.model('GalleryItem', galleryItemSchema);
