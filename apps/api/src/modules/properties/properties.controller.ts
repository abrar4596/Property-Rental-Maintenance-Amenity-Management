import type { RequestHandler } from 'express';
import type {
  CreatePropertyInput,
  CreateUnitInput,
  ListUnitsQuery,
  PaginationQuery,
  UpdatePropertyInput,
  UpdateUnitInput,
} from '@property-ops/shared';
import type { AuthenticatedRequest } from '../../middleware/auth.js';
import * as propertiesService from './properties.service.js';

export const listProperties: RequestHandler = async (req, res, next) => {
  try {
    const { user } = req as AuthenticatedRequest;
    const query = (req as unknown as { validatedQuery: PaginationQuery }).validatedQuery;
    const result = await propertiesService.listProperties(user, query);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
};

export const createProperty: RequestHandler = async (req, res, next) => {
  try {
    const { user } = req as AuthenticatedRequest;
    const property = await propertiesService.createProperty(
      user.id,
      req.body as CreatePropertyInput,
    );
    res.status(201).json({ data: { property } });
  } catch (err) {
    next(err);
  }
};

export const getPropertyById: RequestHandler = async (req, res, next) => {
  try {
    const { user } = req as AuthenticatedRequest;
    const property = await propertiesService.getPropertyById(user, String(req.params.id));
    res.status(200).json({ data: { property } });
  } catch (err) {
    next(err);
  }
};

export const updateProperty: RequestHandler = async (req, res, next) => {
  try {
    const { user } = req as AuthenticatedRequest;
    const property = await propertiesService.updateProperty(
      user.id,
      String(req.params.id),
      req.body as UpdatePropertyInput,
    );
    res.status(200).json({ data: { property } });
  } catch (err) {
    next(err);
  }
};

export const listUnits: RequestHandler = async (req, res, next) => {
  try {
    const { user } = req as AuthenticatedRequest;
    const query = (req as unknown as { validatedQuery: ListUnitsQuery }).validatedQuery;
    const result = await propertiesService.listUnits(user.id, String(req.params.propertyId), query);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
};

export const createUnit: RequestHandler = async (req, res, next) => {
  try {
    const { user } = req as AuthenticatedRequest;
    const unit = await propertiesService.createUnit(
      user.id,
      String(req.params.propertyId),
      req.body as CreateUnitInput,
    );
    res.status(201).json({ data: { unit } });
  } catch (err) {
    next(err);
  }
};

export const updateUnit: RequestHandler = async (req, res, next) => {
  try {
    const { user } = req as AuthenticatedRequest;
    const unit = await propertiesService.updateUnit(
      user.id,
      String(req.params.propertyId),
      String(req.params.unitId),
      req.body as UpdateUnitInput,
    );
    res.status(200).json({ data: { unit } });
  } catch (err) {
    next(err);
  }
};
