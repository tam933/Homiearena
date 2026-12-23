import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { isMongoConnected } from '../config/db.js';
import { env } from '../config/env.js';
import { UserModel } from '../models/User.js';
import { ProgramModel } from '../models/Program.js';
import { PlanModel } from '../models/Plan.js';
import { TrainerModel } from '../models/Trainer.js';
import { GalleryItemModel } from '../models/GalleryItem.js';
import { MembershipModel } from '../models/Membership.js';
import { ContactMessageModel } from '../models/ContactMessage.js';
import { OtpCodeModel } from '../models/OtpCode.js';
import { buildSeedData } from './seed.js';

const DB_FILE = path.join(env.dataDir, 'db.json');

let memoryDb = null;

function normalizeDoc(doc) {
  if (!doc) return null;
  const plain = typeof doc.toObject === 'function' ? doc.toObject() : { ...doc };
  plain.id = String(plain.id || plain._id);
  delete plain._id;
  delete plain.__v;
  return plain;
}

function loadJsonDb() {
  try {
    fs.mkdirSync(env.dataDir, { recursive: true });
    if (fs.existsSync(DB_FILE)) {
      const raw = fs.readFileSync(DB_FILE, 'utf8');
      memoryDb = JSON.parse(raw);
      return memoryDb;
    }
  } catch {
    // Corrupt file or read-only filesystem fallback — recreate in memory
  }
  return null;
}

function saveJsonDb() {
  if (!memoryDb) return;
  try {
    fs.mkdirSync(env.dataDir, { recursive: true });
    const tmpFile = `${DB_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(memoryDb, null, 2), 'utf8');
    fs.renameSync(tmpFile, DB_FILE);
  } catch (err) {
    console.warn(`[DB] Could not persist JSON store to disk: ${err.message}`);
  }
}

export async function initStore() {
  if (isMongoConnected()) {
    const userCount = await UserModel.countDocuments();
    if (userCount === 0) {
      const seed = await buildSeedData();
      await UserModel.insertMany(seed.users.map(({ id, ...rest }) => rest));
      await ProgramModel.insertMany(seed.programs.map(({ id, ...rest }) => rest));
      await PlanModel.insertMany(seed.plans.map(({ id, ...rest }) => rest));
      await TrainerModel.insertMany(seed.trainers.map(({ id, ...rest }) => rest));
      await GalleryItemModel.insertMany(seed.gallery.map(({ id, ...rest }) => rest));
      await MembershipModel.insertMany(seed.memberships.map(({ id, ...rest }) => rest));
      await ContactMessageModel.insertMany(seed.contacts.map(({ id, ...rest }) => rest));
      console.log('[DB] Seeded initial HomieArena data into MongoDB.');
    }
    return;
  }

  if (!loadJsonDb()) {
    memoryDb = await buildSeedData();
    memoryDb.otps = [];
    saveJsonDb();
    console.log('[DB] Seeded initial HomieArena data into src/data/db.json.');
  } else if (!Array.isArray(memoryDb.otps)) {
    memoryDb.otps = [];
    saveJsonDb();
  }
}

function createCollectionRepo(collectionName, MongooseModel, prefix) {
  return {
    async list(filter = {}) {
      if (isMongoConnected()) {
        const docs = await MongooseModel.find(filter).sort({ createdAt: -1 }).lean();
        return docs.map(normalizeDoc);
      }
      const items = memoryDb?.[collectionName] || [];
      const filtered = items.filter((item) =>
        Object.entries(filter).every(([k, v]) => item[k] === v)
      );
      return filtered.map((d) => ({ ...d }));
    },

    async findById(id) {
      if (!id) return null;
      if (isMongoConnected()) {
        try {
          const doc = await MongooseModel.findById(id).lean();
          return normalizeDoc(doc);
        } catch {
          return null;
        }
      }
      const found = (memoryDb?.[collectionName] || []).find((i) => String(i.id) === String(id));
      return found ? { ...found } : null;
    },

    async findOne(filter) {
      if (isMongoConnected()) {
        const doc = await MongooseModel.findOne(filter).lean();
        return normalizeDoc(doc);
      }
      const found = (memoryDb?.[collectionName] || []).find((item) =>
        Object.entries(filter).every(([k, v]) => {
          if (typeof v === 'string' && k === 'email') {
            return String(item[k] || '').toLowerCase() === v.toLowerCase();
          }
          return item[k] === v;
        })
      );
      return found ? { ...found } : null;
    },

    async create(data) {
      if (isMongoConnected()) {
        const doc = await MongooseModel.create(data);
        return normalizeDoc(doc);
      }
      const record = {
        ...data,
        id: `${prefix}-${crypto.randomUUID().slice(0, 8)}`,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      if (!Array.isArray(memoryDb[collectionName])) memoryDb[collectionName] = [];
      memoryDb[collectionName].unshift(record);
      saveJsonDb();
      return { ...record };
    },

    async updateById(id, patch) {
      if (isMongoConnected()) {
        try {
          const doc = await MongooseModel.findByIdAndUpdate(id, { $set: patch }, { new: true }).lean();
          return normalizeDoc(doc);
        } catch {
          return null;
        }
      }
      const list = memoryDb[collectionName];
      const idx = list.findIndex((i) => String(i.id) === String(id));
      if (idx === -1) return null;
      list[idx] = { ...list[idx], ...patch, id: list[idx].id, updatedAt: new Date().toISOString() };
      saveJsonDb();
      return { ...list[idx] };
    },

    async deleteById(id) {
      if (isMongoConnected()) {
        try {
          const doc = await MongooseModel.findByIdAndDelete(id).lean();
          return normalizeDoc(doc);
        } catch {
          return null;
        }
      }
      const list = memoryDb[collectionName];
      const idx = list.findIndex((i) => String(i.id) === String(id));
      if (idx === -1) return null;
      const [removed] = list.splice(idx, 1);
      saveJsonDb();
      return removed;
    },
  };
}

export const store = {
  users: createCollectionRepo('users', UserModel, 'usr'),
  programs: createCollectionRepo('programs', ProgramModel, 'prog'),
  plans: createCollectionRepo('plans', PlanModel, 'plan'),
  trainers: createCollectionRepo('trainers', TrainerModel, 'tr'),
  gallery: createCollectionRepo('gallery', GalleryItemModel, 'gal'),
  memberships: createCollectionRepo('memberships', MembershipModel, 'mem'),
  contacts: createCollectionRepo('contacts', ContactMessageModel, 'msg'),
  otps: createCollectionRepo('otps', OtpCodeModel, 'otp'),
};
