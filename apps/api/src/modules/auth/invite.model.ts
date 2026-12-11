import mongoose, { Schema, type Document, type Types } from 'mongoose';
import { ROLES, type Role } from '@property-ops/shared';

export type InviteStatus = 'PENDING' | 'ACCEPTED' | 'REVOKED';

export interface InviteDocument extends Document {
  email: string;
  role: Role;
  propertyId?: Types.ObjectId;
  unitId?: Types.ObjectId;
  tokenHash: string;
  status: InviteStatus;
  invitedBy: Types.ObjectId;
  expiresAt: Date;
  acceptedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const inviteSchema = new Schema<InviteDocument>(
  {
    email: { type: String, required: true, lowercase: true, trim: true },
    role: { type: String, required: true, enum: Object.values(ROLES) },
    propertyId: { type: Schema.Types.ObjectId, ref: 'Property' },
    unitId: { type: Schema.Types.ObjectId, ref: 'Unit' },
    tokenHash: { type: String, required: true },
    status: {
      type: String,
      required: true,
      enum: ['PENDING', 'ACCEPTED', 'REVOKED'],
      default: 'PENDING',
    },
    invitedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    expiresAt: { type: Date, required: true },
    acceptedAt: { type: Date },
  },
  { timestamps: true },
);

inviteSchema.index({ tokenHash: 1 }, { unique: true });
inviteSchema.index({ email: 1, status: 1 });
inviteSchema.index({ propertyId: 1, status: 1, createdAt: -1 });

export const InviteModel = mongoose.model<InviteDocument>('Invite', inviteSchema);
