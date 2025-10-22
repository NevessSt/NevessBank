const mongoose = require('mongoose');

const WalletSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', unique: true, required: true },
    balance: { type: Number, required: true, default: 0 },
    currency: { type: String, required: true, default: 'NGN' },
  },
  { timestamps: true }
);


module.exports = mongoose.model('Wallet', WalletSchema);