import mongoose from 'mongoose';

/**
 * One document per marker code (M01..M99). `active` holds the order that currently uses it;
 * the reservation is a single-document conditional update, so it is atomic without
 * transactions (the MongoDB deployment is not a replica set). The history of assignments is
 * kept in the orders themselves (order.deliveryMarker).
 */
const deliveryMarkerSchema = new mongoose.Schema(
  {
    _id: { type: String },
    active: {
      type: new mongoose.Schema(
        {
          orderId: { type: String, required: true },
          submissionKey: { type: String, required: true },
          reservedAt: { type: Date, required: true },
        },
        { _id: false },
      ),
      default: null,
    },
  },
  { versionKey: false, minimize: false },
);

export default mongoose.model('DeliveryMarker', deliveryMarkerSchema, 'deliveryMarkers');
