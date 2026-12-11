import { Router } from 'express';
import { ROLES, createBookingSchema, listBookingsQuerySchema } from '@property-ops/shared';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validateBody, validateQuery } from '../../middleware/validate.js';
import * as controller from './bookings.controller.js';

export const bookingsRouter = Router();

bookingsRouter.use(requireAuth, requireRole(ROLES.TENANT, ROLES.MANAGER));

bookingsRouter.get('/', validateQuery(listBookingsQuerySchema), controller.listBookings);
bookingsRouter.post('/', validateBody(createBookingSchema), controller.createBooking);
bookingsRouter.patch('/:id/cancel', controller.cancelBooking);
