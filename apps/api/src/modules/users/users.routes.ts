import { Router } from 'express';
import {
  ROLES,
  linkTenantSchema,
  listUsersQuerySchema,
  reassignUnitSchema,
} from '@property-ops/shared';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validateBody, validateQuery } from '../../middleware/validate.js';
import * as controller from './users.controller.js';

export const usersRouter = Router();

usersRouter.use(requireAuth, requireRole(ROLES.MANAGER));

usersRouter.get('/', validateQuery(listUsersQuerySchema), controller.listUsers);
usersRouter.post('/link-tenant', validateBody(linkTenantSchema), controller.linkTenant);
usersRouter.patch('/:id/deactivate', controller.deactivateUser);
usersRouter.patch('/:id/reactivate', controller.reactivateUser);
usersRouter.patch('/:id/unit', validateBody(reassignUnitSchema), controller.reassignUnit);
