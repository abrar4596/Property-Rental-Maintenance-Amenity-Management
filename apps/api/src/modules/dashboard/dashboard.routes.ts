import { Router } from 'express';
import { ROLES, managerDashboardQuerySchema } from '@property-ops/shared';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validateQuery } from '../../middleware/validate.js';
import * as controller from './dashboard.controller.js';

export const dashboardRouter = Router();

dashboardRouter.use(requireAuth);

dashboardRouter.get('/tenant', requireRole(ROLES.TENANT), controller.getTenantDashboard);
dashboardRouter.get(
  '/manager',
  requireRole(ROLES.MANAGER),
  validateQuery(managerDashboardQuerySchema),
  controller.getManagerDashboard,
);
