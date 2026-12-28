import mongoose from 'mongoose';
import { createReservationSchema } from './reservation.schema.js';

/** BCK17: the open assembly of each employee (ADR-0067). */
export default mongoose.model('AssemblyEmployee', createReservationSchema(), 'assemblyEmployees');
