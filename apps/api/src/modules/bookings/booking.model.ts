import mongoose, { Schema, type Document, type Types } from 'mongoose';
import { BOOKING_STATUS, type BookingStatus } from '@property-ops/shared';

export interface AmenityBookingDocument extends Document {
  propertyId: Types.ObjectId;
  amenityId: Types.ObjectId;
  userId: Types.ObjectId;
  unitId?: Types.ObjectId;
  startTime: Date;
  endTime: Date;
  status: BookingStatus;
  cancelledAt?: Date;
  cancelledBy?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const amenityBookingSchema = new Schema<AmenityBookingDocument>(
  {
    propertyId: { type: Schema.Types.ObjectId, ref: 'Property', required: true },
    amenityId: { type: Schema.Types.ObjectId, ref: 'Amenity', required: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    unitId: { type: Schema.Types.ObjectId, ref: 'Unit' },
    startTime: { type: Date, required: true },
    endTime: { type: Date, required: true },
    status: {
      type: String,
      required: true,
      enum: Object.values(BOOKING_STATUS),
      default: BOOKING_STATUS.CONFIRMED,
    },
    cancelledAt: { type: Date },
    cancelledBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true },
);

amenityBookingSchema.index({ amenityId: 1, startTime: 1, status: 1 });
amenityBookingSchema.index({ propertyId: 1, startTime: -1 });
amenityBookingSchema.index({ userId: 1, startTime: -1 });

export const AmenityBookingModel = mongoose.model<AmenityBookingDocument>(
  'AmenityBooking',
  amenityBookingSchema,
);
