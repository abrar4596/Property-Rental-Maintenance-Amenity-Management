import { Types } from 'mongoose';
import { ERROR_CODES } from '@property-ops/shared';
import { AppError } from './AppError.js';

export function parseObjectId(id: string, fieldName = 'id'): Types.ObjectId {
  if (!Types.ObjectId.isValid(id)) {
    throw new AppError(400, ERROR_CODES.VALIDATION_ERROR, `Invalid ${fieldName}`);
  }
  return new Types.ObjectId(id);
}
