import crypto from 'node:crypto';
import {
  ERROR_CODES,
  ROLES,
  TICKET_STATUS,
  type AssignTicketInput,
  type CreateTicketInput,
  type ListTicketsQuery,
  type PaginationMeta,
  type TicketDto,
  type TicketStatus,
  type UpdateTicketStatusInput,
  type UploadSignatureDto,
} from '@property-ops/shared';
import { getEnv } from '../../config/env.js';
import { domainEvents } from '../../events/domainEvents.js';
import type { AuthUser } from '../../middleware/auth.js';
import { AppError } from '../../utils/AppError.js';
import { parseObjectId } from '../../utils/objectId.js';
import { buildPaginationMeta } from '../../utils/pagination.js';
import * as propertiesService from '../properties/properties.service.js';
import * as usersService from '../users/users.service.js';
import { MaintenanceRequestModel, type MaintenanceRequestDocument } from './ticket.model.js';

const VALID_TRANSITIONS: Record<TicketStatus, TicketStatus[]> = {
  [TICKET_STATUS.PENDING]: [TICKET_STATUS.IN_PROGRESS],
  [TICKET_STATUS.IN_PROGRESS]: [TICKET_STATUS.COMPLETED],
  [TICKET_STATUS.COMPLETED]: [],
};

const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const ALLOWED_FORMATS = ['jpg', 'jpeg', 'png', 'webp'];

function toTicketDto(doc: MaintenanceRequestDocument): TicketDto {
  return {
    id: doc._id.toString(),
    propertyId: doc.propertyId.toString(),
    unitId: doc.unitId.toString(),
    createdBy: doc.createdBy.toString(),
    assignedTo: doc.assignedTo?.toString(),
    title: doc.title,
    description: doc.description,
    category: doc.category,
    priority: doc.priority,
    status: doc.status,
    photos: doc.photos.map((p) => ({ url: p.url, publicId: p.publicId })),
    history: doc.history.map((h) => ({
      action: h.action,
      fromStatus: h.fromStatus,
      toStatus: h.toStatus,
      assignedTo: h.assignedTo?.toString(),
      actorId: h.actorId.toString(),
      actorRole: h.actorRole,
      note: h.note,
      timestamp: h.timestamp.toISOString(),
    })),
    startedAt: doc.startedAt?.toISOString(),
    completedAt: doc.completedAt?.toISOString(),
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

export async function getUploadSignature(
  user: AuthUser,
  requestedPropertyId?: string,
): Promise<UploadSignatureDto> {
  const env = getEnv();
  if (!env.CLOUDINARY_CLOUD_NAME || !env.CLOUDINARY_API_KEY || !env.CLOUDINARY_API_SECRET) {
    throw new AppError(
      503,
      ERROR_CODES.SERVICE_UNAVAILABLE,
      'Cloudinary uploads are not configured on this server',
    );
  }

  let propertyId: string;
  if (user.role === ROLES.TENANT) {
    if (!user.propertyId) {
      throw new AppError(403, ERROR_CODES.FORBIDDEN, 'Tenant is not assigned to a property');
    }
    propertyId = user.propertyId;
  } else {
    if (!requestedPropertyId) {
      throw new AppError(400, ERROR_CODES.VALIDATION_ERROR, 'propertyId is required');
    }
    await propertiesService.assertManagerOwnsProperty(requestedPropertyId, user.id);
    propertyId = requestedPropertyId;
  }

  const timestamp = Math.floor(Date.now() / 1000);
  const folder = `tickets/${propertyId}`;
  const paramsToSign = `allowed_formats=${ALLOWED_FORMATS.join(',')}&folder=${folder}&timestamp=${timestamp}`;
  const signature = crypto
    .createHash('sha1')
    .update(`${paramsToSign}${env.CLOUDINARY_API_SECRET}`)
    .digest('hex');

  return {
    signature,
    timestamp,
    apiKey: env.CLOUDINARY_API_KEY,
    cloudName: env.CLOUDINARY_CLOUD_NAME,
    folder,
    maxFileSize: MAX_PHOTO_BYTES,
    allowedFormats: ALLOWED_FORMATS,
  };
}

export async function createTicket(user: AuthUser, input: CreateTicketInput): Promise<TicketDto> {
  let propertyId: string;
  let unitId: string;

  if (user.role === ROLES.TENANT) {
    if (!user.propertyId || !user.unitId) {
      throw new AppError(403, ERROR_CODES.FORBIDDEN, 'Tenant must belong to an active unit');
    }
    propertyId = user.propertyId;
    unitId = user.unitId;
  } else {
    if (!input.propertyId || !input.unitId) {
      throw new AppError(
        400,
        ERROR_CODES.VALIDATION_ERROR,
        'propertyId and unitId are required when manager creates a ticket',
      );
    }
    await propertiesService.assertManagerOwnsProperty(input.propertyId, user.id);
    await propertiesService.assertUnitInProperty(input.unitId, input.propertyId);
    propertyId = input.propertyId;
    unitId = input.unitId;
  }

  const expectedPrefix = `tickets/${propertyId}/`;
  for (const photo of input.photos) {
    if (!photo.publicId.startsWith(expectedPrefix)) {
      throw new AppError(
        400,
        ERROR_CODES.VALIDATION_ERROR,
        'Photo publicId does not match the property upload folder',
      );
    }
  }

  const now = new Date();
  const doc = await MaintenanceRequestModel.create({
    propertyId: parseObjectId(propertyId, 'propertyId'),
    unitId: parseObjectId(unitId, 'unitId'),
    createdBy: parseObjectId(user.id, 'userId'),
    title: input.title,
    description: input.description,
    category: input.category,
    priority: input.priority,
    status: TICKET_STATUS.PENDING,
    photos: input.photos,
    history: [
      {
        action: 'CREATED',
        toStatus: TICKET_STATUS.PENDING,
        actorId: parseObjectId(user.id, 'userId'),
        actorRole: user.role,
        timestamp: now,
      },
    ],
  });

  domainEvents.emitEvent('ticket.created', {
    ticketId: doc._id.toString(),
    propertyId,
    unitId,
  });

  return toTicketDto(doc);
}

export async function listTickets(
  user: AuthUser,
  query: ListTicketsQuery,
): Promise<{ data: TicketDto[]; pagination: PaginationMeta }> {
  const filter: Record<string, unknown> = {};

  if (user.role === ROLES.TENANT) {
    if (!user.unitId) {
      throw new AppError(403, ERROR_CODES.FORBIDDEN, 'Tenant is not assigned to a unit');
    }
    filter.unitId = parseObjectId(user.unitId, 'unitId');
  } else if (user.role === ROLES.STAFF) {
    filter.assignedTo = parseObjectId(user.id, 'userId');
  } else {
    if (query.propertyId) {
      await propertiesService.assertManagerOwnsProperty(query.propertyId, user.id);
      filter.propertyId = parseObjectId(query.propertyId, 'propertyId');
    } else {
      const propertyIds = await propertiesService.getManagerPropertyIds(user.id);
      filter.propertyId = { $in: propertyIds.map((id) => parseObjectId(id, 'propertyId')) };
    }
    if (query.assignedTo) {
      filter.assignedTo = parseObjectId(query.assignedTo, 'assignedTo');
    }
  }

  if (query.status) filter.status = query.status;
  if (query.category) filter.category = query.category;
  if (query.priority) filter.priority = query.priority;

  const skip = (query.page - 1) * query.limit;
  const [docs, total] = await Promise.all([
    MaintenanceRequestModel.find(filter).sort({ createdAt: -1 }).skip(skip).limit(query.limit),
    MaintenanceRequestModel.countDocuments(filter),
  ]);

  return {
    data: docs.map(toTicketDto),
    pagination: buildPaginationMeta(query.page, query.limit, total),
  };
}

async function getAuthorizedTicket(
  user: AuthUser,
  ticketId: string,
): Promise<MaintenanceRequestDocument> {
  const doc = await MaintenanceRequestModel.findById(parseObjectId(ticketId, 'ticketId'));
  if (!doc) {
    throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Ticket not found');
  }

  if (user.role === ROLES.TENANT) {
    if (doc.unitId.toString() !== user.unitId && doc.createdBy.toString() !== user.id) {
      throw new AppError(403, ERROR_CODES.FORBIDDEN, 'You cannot access another unit ticket');
    }
  } else if (user.role === ROLES.STAFF) {
    if (doc.assignedTo?.toString() !== user.id) {
      throw new AppError(403, ERROR_CODES.FORBIDDEN, 'Ticket is not assigned to you');
    }
  } else {
    await propertiesService.assertManagerOwnsProperty(doc.propertyId.toString(), user.id);
  }

  return doc;
}

export async function getTicketById(user: AuthUser, ticketId: string): Promise<TicketDto> {
  const doc = await getAuthorizedTicket(user, ticketId);
  return toTicketDto(doc);
}

export async function assignTicket(
  manager: AuthUser,
  ticketId: string,
  input: AssignTicketInput,
): Promise<TicketDto> {
  const doc = await getAuthorizedTicket(manager, ticketId);
  const staff = await usersService.findById(input.assignedTo);

  if (!staff || !staff.isActive || staff.role !== ROLES.STAFF) {
    throw new AppError(400, ERROR_CODES.VALIDATION_ERROR, 'Assignee must be an active STAFF user');
  }
  if (staff.propertyId?.toString() !== doc.propertyId.toString()) {
    throw new AppError(
      400,
      ERROR_CODES.VALIDATION_ERROR,
      'Staff member does not belong to this property',
    );
  }

  doc.assignedTo = staff._id;
  doc.history.push({
    action: 'ASSIGNED',
    assignedTo: staff._id,
    actorId: parseObjectId(manager.id, 'managerId'),
    actorRole: manager.role,
    note: input.note,
    timestamp: new Date(),
  });
  await doc.save();

  domainEvents.emitEvent('ticket.assigned', {
    ticketId: doc._id.toString(),
    propertyId: doc.propertyId.toString(),
    assignedTo: staff._id.toString(),
  });

  return toTicketDto(doc);
}

export async function updateTicketStatus(
  user: AuthUser,
  ticketId: string,
  input: UpdateTicketStatusInput,
): Promise<TicketDto> {
  const doc = await getAuthorizedTicket(user, ticketId);
  const allowedNext = VALID_TRANSITIONS[doc.status];

  if (!allowedNext.includes(input.status)) {
    throw new AppError(
      409,
      ERROR_CODES.INVALID_TRANSITION,
      `Cannot transition ticket from ${doc.status} to ${input.status}`,
    );
  }

  const now = new Date();
  const previousStatus = doc.status;
  doc.status = input.status;
  if (input.status === TICKET_STATUS.IN_PROGRESS && !doc.startedAt) {
    doc.startedAt = now;
  }
  if (input.status === TICKET_STATUS.COMPLETED) {
    doc.completedAt = now;
  }

  doc.history.push({
    action: 'STATUS_CHANGED',
    fromStatus: previousStatus,
    toStatus: input.status,
    actorId: parseObjectId(user.id, 'userId'),
    actorRole: user.role,
    note: input.note,
    timestamp: now,
  });

  await doc.save();

  domainEvents.emitEvent('ticket.statusChanged', {
    ticketId: doc._id.toString(),
    propertyId: doc.propertyId.toString(),
    fromStatus: previousStatus,
    toStatus: input.status,
  });

  return toTicketDto(doc);
}

export async function getTicketStatsForProperties(
  propertyIds: string[],
  from?: Date,
  to?: Date,
): Promise<{
  ticketsByStatus: { PENDING: number; IN_PROGRESS: number; COMPLETED: number };
  completionRate: number;
  avgResolutionHours: number;
}> {
  if (propertyIds.length === 0) {
    return {
      ticketsByStatus: { PENDING: 0, IN_PROGRESS: 0, COMPLETED: 0 },
      completionRate: 0,
      avgResolutionHours: 0,
    };
  }

  const filter: Record<string, unknown> = {
    propertyId: { $in: propertyIds.map((id) => parseObjectId(id, 'propertyId')) },
  };
  if (from || to) {
    filter.createdAt = {
      ...(from ? { $gte: from } : {}),
      ...(to ? { $lte: to } : {}),
    };
  }

  const docs = await MaintenanceRequestModel.find(filter)
    .select('status createdAt completedAt')
    .lean();

  const ticketsByStatus = { PENDING: 0, IN_PROGRESS: 0, COMPLETED: 0 };
  let totalResolutionMs = 0;
  let completedWithTimestamp = 0;

  for (const doc of docs) {
    ticketsByStatus[doc.status] += 1;
    if (doc.status === TICKET_STATUS.COMPLETED && doc.completedAt) {
      totalResolutionMs += doc.completedAt.getTime() - doc.createdAt.getTime();
      completedWithTimestamp += 1;
    }
  }

  const total = docs.length;
  const completionRate = total > 0 ? Number((ticketsByStatus.COMPLETED / total).toFixed(4)) : 0;
  const avgResolutionHours =
    completedWithTimestamp > 0
      ? Number((totalResolutionMs / completedWithTimestamp / (1000 * 60 * 60)).toFixed(2))
      : 0;

  return { ticketsByStatus, completionRate, avgResolutionHours };
}
