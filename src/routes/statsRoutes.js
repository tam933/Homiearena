import { Router } from 'express';
import { store } from '../data/store.js';

const router = Router();

// Real aggregated public metrics directly from MongoDB / active store
router.get('/public', async (_req, res) => {
  const [programs, plans, trainers, gallery, memberships] = await Promise.all([
    store.programs.list(),
    store.plans.list(),
    store.trainers.list(),
    store.gallery.list(),
    store.memberships.list(),
  ]);

  const activeMembers = memberships.filter((m) => m.status === 'Active').length;
  const avgTrainerRating =
    trainers.length > 0
      ? Number((trainers.reduce((sum, t) => sum + Number(t.rating || 0), 0) / trainers.length).toFixed(1))
      : 0;
  const totalClientsCoached = trainers.reduce((sum, t) => sum + Number(t.clientsCount || 0), 0);

  return res.json({
    success: true,
    data: {
      totalPrograms: programs.length,
      totalPlans: plans.length,
      totalTrainers: trainers.length,
      totalGalleryItems: gallery.length,
      activeMembers,
      totalMemberships: memberships.length,
      avgTrainerRating,
      totalClientsCoached,
    },
  });
});

export default router;
