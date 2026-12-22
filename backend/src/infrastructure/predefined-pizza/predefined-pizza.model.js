import mongoose from 'mongoose';

const predefinedPizzaSchema = new mongoose.Schema(
  {
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Products',
      required: true,
    },
    sizeIds: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Pizza Size',
      },
    ],
    // ADR-0062: menu price per size; a size without an entry costs the sum of its components.
    sizePrices: {
      type: [
        {
          _id: false,
          pizzaSizeId: { type: mongoose.Schema.Types.ObjectId, ref: 'Pizza Size', required: true },
          price: { type: Number, required: true, min: 0 },
        },
      ],
      default: [],
    },
    defaultConfiguration: {
      componentIds: [
        {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'Products',
        },
      ],
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
  },
);

predefinedPizzaSchema.index({ productId: 1 }, { unique: true });

export default mongoose.model('PredefinedPizza', predefinedPizzaSchema);
