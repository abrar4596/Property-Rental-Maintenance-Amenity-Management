import type { RequestHandler } from 'express';
import type {
  AvailabilityQuery,
  CreateBookingInput,
  ListBookingsQuery,
} from '@property-ops/shared';
import type { AuthenticatedRequest } from '../../middleware/auth.js';
import * as bookingsService from './bookings.service.js';

export const getAvailability: RequestHandler = async (req, res, next) => {
  try {
    const { user } = req as AuthenticatedRequest;
    const query = (req as unknown as { validatedQuery: AvailabilityQuery }).validatedQuery;
    const availability = await bookingsService.getAvailability(
      user,
      String(req.params.id),
      query.date,
    );
    res.status(200).json({ data: availability });
  } catch (err) {
    next(err);
  }
};

export const listBookings: RequestHandler = async (req, res, next) => {
  try {
    const { user } = req as AuthenticatedRequest;
    const query = (req as unknown as { validatedQuery: ListBookingsQuery }).validatedQuery;
    const result = await bookingsService.listBookings(user, query);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
};

export const createBooking: RequestHandler = async (req, res, next) => {
  try {
    const { user } = req as AuthenticatedRequest;
    const booking = await bookingsService.createBooking(user, req.body as CreateBookingInput);
    res.status(201).json({ data: { booking } });
  } catch (err) {
    next(err);
  }
};

export const cancelBooking: RequestHandler = async (req, res, next) => {
  try {
    const { user } = req as AuthenticatedRequest;
    const booking = await bookingsService.cancelBooking(user, String(req.params.id));
    res.status(200).json({ data: { booking } });
  } catch (err) {
    next(err);
  }
};
