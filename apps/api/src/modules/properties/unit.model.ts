import mongoose, { Schema, type Document, type Types } from 'mongoose';

export interface UnitDocument extends Document {
  propertyId: Types.ObjectId;
  unitNumber: string;
  floor?: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const unitSchema = new Schema<UnitDocument>(
  {
    propertyId: { type: Schema.Types.ObjectId, ref: 'Property', required: true },
    unitNumber: { type: String, required: true, trim: true, maxlength: 30 },
    floor: { type: String, trim: true, maxlength: 30 },
    isActive: { type: Boolean, required: true, default: true },
  },
  { timestamps: true },
);

unitSchema.index({ propertyId: 1, unitNumber: 1 }, { unique: true });
unitSchema.index({ propertyId: 1, isActive: 1 });

export const UnitModel = mongoose.model<UnitDocument>('Unit', unitSchema);
