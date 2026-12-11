import { Router } from 'express';
import {
  ROLES,
  assignTicketSchema,
  createTicketSchema,
  listTicketsQuerySchema,
  updateTicketStatusSchema,
} from '@property-ops/shared';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validateBody, validateQuery } from '../../middleware/validate.js';
import * as controller from './tickets.controller.js';

export const ticketsRouter = Router();

ticketsRouter.use(requireAuth);

ticketsRouter.get(
  '/upload-signature',
  requireRole(ROLES.TENANT, ROLES.MANAGER),
  controller.getUploadSignature,
);

ticketsRouter.get(
  '/',
  requireRole(ROLES.TENANT, ROLES.STAFF, ROLES.MANAGER),
  validateQuery(listTicketsQuerySchema),
  controller.listTickets,
);

ticketsRouter.post(
  '/',
  requireRole(ROLES.TENANT, ROLES.MANAGER),
  validateBody(createTicketSchema),
  controller.createTicket,
);

ticketsRouter.get(
  '/:id',
  requireRole(ROLES.TENANT, ROLES.STAFF, ROLES.MANAGER),
  controller.getTicketById,
);

ticketsRouter.patch(
  '/:id/assign',
  requireRole(ROLES.MANAGER),
  validateBody(assignTicketSchema),
  controller.assignTicket,
);

ticketsRouter.patch(
  '/:id/status',
  requireRole(ROLES.STAFF, ROLES.MANAGER),
  validateBody(updateTicketStatusSchema),
  controller.updateTicketStatus,
);
