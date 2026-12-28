import mongoose from 'mongoose';

/**
 * BCK17: one document per resource that serves one pizza at a time, created on its first use.
 * `active` holds the pizza that uses the resource; the reservation is a single-document
 * conditional update, so it is atomic without transactions (ADR-0066, ADR-0067). The history is
 * kept in the executions.
 */
export const createReservationSchema = () =>
  new mongoose.Schema(
    {
      _id: { type: String },
      active: {
        type: new mongoose.Schema(
          {
            reservationId: { type: String, required: true },
            executionId: { type: String, required: true },
            workItemId: { type: String, required: true },
            reservedAt: { type: Date, required: true },
          },
          { _id: false },
        ),
        default: null,
      },
    },
    { versionKey: false, minimize: false },
  );
