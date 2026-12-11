import type { RequestHandler } from 'express';
import type { ManagerDashboardQuery } from '@property-ops/shared';
import type { AuthenticatedRequest } from '../../middleware/auth.js';
import * as dashboardService from './dashboard.service.js';

export const getTenantDashboard: RequestHandler = async (req, res, next) => {
  try {
    const { user } = req as AuthenticatedRequest;
    const data = await dashboardService.getTenantDashboard(user);
    res.status(200).json({ data });
  } catch (err) {
    next(err);
  }
};

export const getManagerDashboard: RequestHandler = async (req, res, next) => {
  try {
    const { user } = req as AuthenticatedRequest;
    const query = (req as unknown as { validatedQuery: ManagerDashboardQuery }).validatedQuery;
    const data = await dashboardService.getManagerDashboard(user.id, query);
    res.status(200).json({ data });
  } catch (err) {
    next(err);
  }
};
