import { Router } from 'express';
import { ROLES, availabilityQuerySchema, updateAmenitySchema } from '@property-ops/shared';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validateBody, validateQuery } from '../../middleware/validate.js';
import * as bookingsController from '../bookings/bookings.controller.js';
import * as controller from './amenities.controller.js';

export const amenitiesRouter = Router();

amenitiesRouter.use(requireAuth);

amenitiesRouter.get(
  '/:id/availability',
  requireRole(ROLES.TENANT, ROLES.MANAGER),
  validateQuery(availabilityQuerySchema),
  bookingsController.getAvailability,
);

amenitiesRouter.patch(
  '/:id',
  requireRole(ROLES.MANAGER),
  validateBody(updateAmenitySchema),
  controller.updateAmenity,
);
