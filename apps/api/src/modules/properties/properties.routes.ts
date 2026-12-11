import { Router } from 'express';
import {
  ROLES,
  createAmenitySchema,
  createPropertySchema,
  createUnitSchema,
  listAmenitiesQuerySchema,
  listUnitsQuerySchema,
  paginationQuerySchema,
  updatePropertySchema,
  updateUnitSchema,
} from '@property-ops/shared';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validateBody, validateQuery } from '../../middleware/validate.js';
import * as amenitiesController from '../amenities/amenities.controller.js';
import * as controller from './properties.controller.js';

export const propertiesRouter = Router();

propertiesRouter.use(requireAuth);

propertiesRouter.get(
  '/',
  requireRole(ROLES.MANAGER, ROLES.STAFF, ROLES.TENANT),
  validateQuery(paginationQuerySchema),
  controller.listProperties,
);

propertiesRouter.post(
  '/',
  requireRole(ROLES.MANAGER),
  validateBody(createPropertySchema),
  controller.createProperty,
);

propertiesRouter.get(
  '/:id',
  requireRole(ROLES.MANAGER, ROLES.STAFF, ROLES.TENANT),
  controller.getPropertyById,
);

propertiesRouter.patch(
  '/:id',
  requireRole(ROLES.MANAGER),
  validateBody(updatePropertySchema),
  controller.updateProperty,
);

propertiesRouter.get(
  '/:propertyId/units',
  requireRole(ROLES.MANAGER),
  validateQuery(listUnitsQuerySchema),
  controller.listUnits,
);

propertiesRouter.post(
  '/:propertyId/units',
  requireRole(ROLES.MANAGER),
  validateBody(createUnitSchema),
  controller.createUnit,
);

propertiesRouter.patch(
  '/:propertyId/units/:unitId',
  requireRole(ROLES.MANAGER),
  validateBody(updateUnitSchema),
  controller.updateUnit,
);

propertiesRouter.get(
  '/:propertyId/amenities',
  requireRole(ROLES.MANAGER, ROLES.STAFF, ROLES.TENANT),
  validateQuery(listAmenitiesQuerySchema),
  amenitiesController.listAmenities,
);

propertiesRouter.post(
  '/:propertyId/amenities',
  requireRole(ROLES.MANAGER),
  validateBody(createAmenitySchema),
  amenitiesController.createAmenity,
);
