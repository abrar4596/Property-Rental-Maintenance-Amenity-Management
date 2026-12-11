import type { RequestHandler } from 'express';
import type {
  AssignTicketInput,
  CreateTicketInput,
  ListTicketsQuery,
  UpdateTicketStatusInput,
} from '@property-ops/shared';
import type { AuthenticatedRequest } from '../../middleware/auth.js';
import * as ticketsService from './tickets.service.js';

export const getUploadSignature: RequestHandler = async (req, res, next) => {
  try {
    const { user } = req as AuthenticatedRequest;
    const propertyId = typeof req.query.propertyId === 'string' ? req.query.propertyId : undefined;
    const signature = await ticketsService.getUploadSignature(user, propertyId);
    res.status(200).json({ data: signature });
  } catch (err) {
    next(err);
  }
};

export const listTickets: RequestHandler = async (req, res, next) => {
  try {
    const { user } = req as AuthenticatedRequest;
    const query = (req as unknown as { validatedQuery: ListTicketsQuery }).validatedQuery;
    const result = await ticketsService.listTickets(user, query);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
};

export const createTicket: RequestHandler = async (req, res, next) => {
  try {
    const { user } = req as AuthenticatedRequest;
    const ticket = await ticketsService.createTicket(user, req.body as CreateTicketInput);
    res.status(201).json({ data: { ticket } });
  } catch (err) {
    next(err);
  }
};

export const getTicketById: RequestHandler = async (req, res, next) => {
  try {
    const { user } = req as AuthenticatedRequest;
    const ticket = await ticketsService.getTicketById(user, String(req.params.id));
    res.status(200).json({ data: { ticket } });
  } catch (err) {
    next(err);
  }
};

export const assignTicket: RequestHandler = async (req, res, next) => {
  try {
    const { user } = req as AuthenticatedRequest;
    const ticket = await ticketsService.assignTicket(
      user,
      String(req.params.id),
      req.body as AssignTicketInput,
    );
    res.status(200).json({ data: { ticket } });
  } catch (err) {
    next(err);
  }
};

export const updateTicketStatus: RequestHandler = async (req, res, next) => {
  try {
    const { user } = req as AuthenticatedRequest;
    const ticket = await ticketsService.updateTicketStatus(
      user,
      String(req.params.id),
      req.body as UpdateTicketStatusInput,
    );
    res.status(200).json({ data: { ticket } });
  } catch (err) {
    next(err);
  }
};
