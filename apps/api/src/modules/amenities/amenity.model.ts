import mongoose, { Schema, type Document, type Types } from 'mongoose';

export interface AmenityDocument extends Document {
  propertyId: Types.ObjectId;
  name: string;
  description?: string;
  openTime: string;
  closeTime: string;
  slotDurationMinutes: number;
  maxSlotsPerBooking: number;
  advanceBookingDays: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const amenitySchema = new Schema<AmenityDocument>(
  {
    propertyId: { type: Schema.Types.ObjectId, ref: 'Property', required: true },
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 100 },
    description: { type: String, trim: true, maxlength: 500 },
    openTime: { type: String, required: true },
    closeTime: { type: String, required: true },
    slotDurationMinutes: { type: Number, required: true, min: 15, max: 240 },
    maxSlotsPerBooking: { type: Number, required: true, min: 1, max: 8, default: 2 },
    advanceBookingDays: { type: Number, required: true, min: 1, max: 60, default: 14 },
    isActive: { type: Boolean, required: true, default: true },
  },
  { timestamps: true },
);

amenitySchema.index({ propertyId: 1, isActive: 1, name: 1 });

export const AmenityModel = mongoose.model<AmenityDocument>('Amenity', amenitySchema);
