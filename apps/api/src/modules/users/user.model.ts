import mongoose, { Schema, type Document, type Types } from 'mongoose';
import { ROLES, type Role } from '@property-ops/shared';

export interface UserDocument extends Document {
  email: string;
  name: string;
  role: Role;
  passwordHash?: string;
  googleId?: string;
  propertyId?: Types.ObjectId;
  unitId?: Types.ObjectId;
  isActive: boolean;
  refreshTokenHash?: string;
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<UserDocument>(
  {
    email: { type: String, required: true, lowercase: true, trim: true },
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 100 },
    role: { type: String, required: true, enum: Object.values(ROLES) },
    passwordHash: { type: String },
    googleId: { type: String },
    propertyId: { type: Schema.Types.ObjectId, ref: 'Property' },
    unitId: { type: Schema.Types.ObjectId, ref: 'Unit' },
    isActive: { type: Boolean, required: true, default: true },
    refreshTokenHash: { type: String },
  },
  { timestamps: true },
);

userSchema.index({ email: 1 }, { unique: true });
userSchema.index(
  { googleId: 1 },
  { unique: true, partialFilterExpression: { googleId: { $type: 'string' } } },
);
userSchema.index({ propertyId: 1, role: 1, isActive: 1 });
userSchema.index({ unitId: 1, isActive: 1 });

export const UserModel = mongoose.model<UserDocument>('User', userSchema);
