import mongoose, { Schema, type Document, type Types } from 'mongoose';
import {
  ROLES,
  TICKET_CATEGORY,
  TICKET_PRIORITY,
  TICKET_STATUS,
  type Role,
  type TicketCategory,
  type TicketPriority,
  type TicketStatus,
} from '@property-ops/shared';

export interface TicketPhoto {
  url: string;
  publicId: string;
}

export interface TicketHistoryEntry {
  action: 'CREATED' | 'ASSIGNED' | 'STATUS_CHANGED';
  fromStatus?: TicketStatus;
  toStatus?: TicketStatus;
  assignedTo?: Types.ObjectId;
  actorId: Types.ObjectId;
  actorRole: Role;
  note?: string;
  timestamp: Date;
}

export interface MaintenanceRequestDocument extends Document {
  propertyId: Types.ObjectId;
  unitId: Types.ObjectId;
  createdBy: Types.ObjectId;
  assignedTo?: Types.ObjectId;
  title: string;
  description: string;
  category: TicketCategory;
  priority: TicketPriority;
  status: TicketStatus;
  photos: TicketPhoto[];
  history: TicketHistoryEntry[];
  startedAt?: Date;
  completedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const ticketPhotoSchema = new Schema<TicketPhoto>(
  {
    url: { type: String, required: true },
    publicId: { type: String, required: true },
  },
  { _id: false },
);

const ticketHistorySchema = new Schema<TicketHistoryEntry>(
  {
    action: { type: String, required: true, enum: ['CREATED', 'ASSIGNED', 'STATUS_CHANGED'] },
    fromStatus: { type: String, enum: Object.values(TICKET_STATUS) },
    toStatus: { type: String, enum: Object.values(TICKET_STATUS) },
    assignedTo: { type: Schema.Types.ObjectId, ref: 'User' },
    actorId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    actorRole: { type: String, required: true, enum: Object.values(ROLES) },
    note: { type: String, maxlength: 500 },
    timestamp: { type: Date, required: true },
  },
  { _id: false },
);

const maintenanceRequestSchema = new Schema<MaintenanceRequestDocument>(
  {
    propertyId: { type: Schema.Types.ObjectId, ref: 'Property', required: true },
    unitId: { type: Schema.Types.ObjectId, ref: 'Unit', required: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    assignedTo: { type: Schema.Types.ObjectId, ref: 'User' },
    title: { type: String, required: true, trim: true, minlength: 3, maxlength: 120 },
    description: { type: String, required: true, trim: true, minlength: 5, maxlength: 2000 },
    category: { type: String, required: true, enum: Object.values(TICKET_CATEGORY) },
    priority: {
      type: String,
      required: true,
      enum: Object.values(TICKET_PRIORITY),
      default: TICKET_PRIORITY.MEDIUM,
    },
    status: {
      type: String,
      required: true,
      enum: Object.values(TICKET_STATUS),
      default: TICKET_STATUS.PENDING,
    },
    photos: { type: [ticketPhotoSchema], default: [] },
    history: { type: [ticketHistorySchema], default: [] },
    startedAt: { type: Date },
    completedAt: { type: Date },
  },
  { timestamps: true },
);

maintenanceRequestSchema.index({ propertyId: 1, status: 1, createdAt: -1 });
maintenanceRequestSchema.index({ propertyId: 1, assignedTo: 1, status: 1, createdAt: -1 });
maintenanceRequestSchema.index({ unitId: 1, createdAt: -1 });
maintenanceRequestSchema.index({ createdBy: 1, createdAt: -1 });
maintenanceRequestSchema.index({ propertyId: 1, completedAt: 1 });

export const MaintenanceRequestModel = mongoose.model<MaintenanceRequestDocument>(
  'MaintenanceRequest',
  maintenanceRequestSchema,
);
