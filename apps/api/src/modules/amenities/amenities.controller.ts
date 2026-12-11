import type { RequestHandler } from 'express';
import type {
  CreateAmenityInput,
  ListAmenitiesQuery,
  UpdateAmenityInput,
} from '@property-ops/shared';
import type { AuthenticatedRequest } from '../../middleware/auth.js';
import * as amenitiesService from './amenities.service.js';

export const listAmenities: RequestHandler = async (req, res, next) => {
  try {
    const { user } = req as AuthenticatedRequest;
    const query = (req as unknown as { validatedQuery: ListAmenitiesQuery }).validatedQuery;
    const result = await amenitiesService.listAmenities(user, String(req.params.propertyId), query);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
};

export const createAmenity: RequestHandler = async (req, res, next) => {
  try {
    const { user } = req as AuthenticatedRequest;
    const amenity = await amenitiesService.createAmenity(
      user.id,
      String(req.params.propertyId),
      req.body as CreateAmenityInput,
    );
    res.status(201).json({ data: { amenity } });
  } catch (err) {
    next(err);
  }
};

export const updateAmenity: RequestHandler = async (req, res, next) => {
  try {
    const { user } = req as AuthenticatedRequest;
    const amenity = await amenitiesService.updateAmenity(
      user.id,
      String(req.params.id),
      req.body as UpdateAmenityInput,
    );
    res.status(200).json({ data: { amenity } });
  } catch (err) {
    next(err);
  }
};
