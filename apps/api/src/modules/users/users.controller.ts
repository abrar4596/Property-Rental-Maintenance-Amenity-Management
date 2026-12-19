import type { RequestHandler } from 'express';
import type { LinkTenantInput, ListUsersQuery, ReassignUnitInput } from '@property-ops/shared';
import type { AuthenticatedRequest } from '../../middleware/auth.js';
import * as usersService from './users.service.js';

export const listUsers: RequestHandler = async (req, res, next) => {
  try {
    const { user } = req as AuthenticatedRequest;
    const query = (req as unknown as { validatedQuery: ListUsersQuery }).validatedQuery;
    const result = await usersService.listUsers(user.id, query);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
};

export const deactivateUser: RequestHandler = async (req, res, next) => {
  try {
    const { user } = req as AuthenticatedRequest;
    const updated = await usersService.setUserActive(user.id, String(req.params.id), false);
    res.status(200).json({ data: { user: updated } });
  } catch (err) {
    next(err);
  }
};

export const reactivateUser: RequestHandler = async (req, res, next) => {
  try {
    const { user } = req as AuthenticatedRequest;
    const updated = await usersService.setUserActive(user.id, String(req.params.id), true);
    res.status(200).json({ data: { user: updated } });
  } catch (err) {
    next(err);
  }
};

export const reassignUnit: RequestHandler = async (req, res, next) => {
  try {
    const { user } = req as AuthenticatedRequest;
    const { unitId } = req.body as ReassignUnitInput;
    const updated = await usersService.reassignTenantUnit(user.id, String(req.params.id), unitId);
    res.status(200).json({ data: { user: updated } });
  } catch (err) {
    next(err);
  }
};

export const linkTenant: RequestHandler = async (req, res, next) => {
  try {
    const { user } = req as AuthenticatedRequest;
    const { email, propertyId, unitId } = req.body as LinkTenantInput;
    const linked = await usersService.linkUnassignedTenant(user.id, email, propertyId, unitId);
    res.status(200).json({ data: { user: linked } });
  } catch (err) {
    next(err);
  }
};
