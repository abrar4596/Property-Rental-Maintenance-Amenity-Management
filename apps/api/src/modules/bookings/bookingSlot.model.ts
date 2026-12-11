import mongoose, { Schema, type Document, type Types } from 'mongoose';

export interface BookingSlotDocument extends Document {
  amenityId: Types.ObjectId;
  bookingId: Types.ObjectId;
  slotStart: Date;
  slotEnd: Date;
}

const bookingSlotSchema = new Schema<BookingSlotDocument>({
  amenityId: { type: Schema.Types.ObjectId, ref: 'Amenity', required: true },
  bookingId: { type: Schema.Types.ObjectId, ref: 'AmenityBooking', required: true },
  slotStart: { type: Date, required: true },
  slotEnd: { type: Date, required: true },
});

bookingSlotSchema.index({ amenityId: 1, slotStart: 1 }, { unique: true });
bookingSlotSchema.index({ bookingId: 1 });

export const BookingSlotModel = mongoose.model<BookingSlotDocument>(
  'BookingSlot',
  bookingSlotSchema,
);
