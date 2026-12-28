import mongoose from 'mongoose';
import { createReservationSchema } from './reservation.schema.js';

/** BCK17: the cooking that uses each oven slot of a kitchen configuration (ADR-0066). */
export default mongoose.model('OvenSlot', createReservationSchema(), 'ovenSlots');
