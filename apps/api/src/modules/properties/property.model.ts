import mongoose, { Schema, type Document, type Types } from 'mongoose';

export interface PropertyDocument extends Document {
  name: string;
  address: string;
  timezone: string;
  managerId: Types.ObjectId;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const propertySchema = new Schema<PropertyDocument>(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 120 },
    address: { type: String, required: true, trim: true, minlength: 5, maxlength: 300 },
    timezone: { type: String, required: true, default: 'UTC' },
    managerId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    isActive: { type: Boolean, required: true, default: true },
  },
  { timestamps: true },
);

propertySchema.index({ managerId: 1, isActive: 1, createdAt: -1 });

export const PropertyModel = mongoose.model<PropertyDocument>('Property', propertySchema);
