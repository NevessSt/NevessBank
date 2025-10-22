const mongoose = require('mongoose');
const Wallet = require('../models/Wallet');
const Transaction = require('../models/Transaction');
const User = require('../models/User');
const { sendResponse, AppError, catchAsync } = require('../middleware/errorHandler');

// Topup increases the wallet balance. Uses $inc for atomic per-doc update.
exports.topup = catchAsync(async (req, res, next) => {
  const { amount, description } = req.body;
  if (!amount || amount <= 0) return next(new AppError('amount must be > 0', 400));

  let session;
  try {
    session = await mongoose.startSession();
    session.startTransaction();

    const wallet = await Wallet.findOneAndUpdate(
      { user: req.user._id },
      { $inc: { balance: amount } },
      { new: true, session }
    );
    if (!wallet) throw new AppError('Wallet not found', 404);

    await Transaction.create([
      {
        user: req.user._id,
        type: 'topup',
        amount,
        description,
        wallet: wallet._id,
        status: 'completed',
      },
    ], { session });

    await session.commitTransaction();
    session.endSession();
    return res.status(200).json({ balance: wallet.balance });
  } catch (err) {
    if (session) {
      try { await session.abortTransaction(); } catch (_) {}
      session.endSession();
    }

    if (err?.message?.toLowerCase().includes('replica set')) {
      const wallet = await Wallet.findOneAndUpdate(
        { user: req.user._id },
        { $inc: { balance: amount } },
        { new: true }
      );
      if (!wallet) return next(new AppError('Wallet not found', 404));

      await Transaction.create({
        user: req.user._id,
        type: 'topup',
        amount,
        description,
        wallet: wallet._id,
        status: 'completed',
      });

      return res.status(200).json({ balance: wallet.balance });
    }

    return next(err instanceof AppError ? err : new AppError('Server error', 500));
  }
});

// Transfer performs an atomic two-document update when transactions are supported.
// - If the MongoDB cluster supports transactions (replica set), we use a session to guarantee atomicity.
// - Otherwise, we fall back to a best-effort approach: debit with conditional check, then credit.
exports.transfer = catchAsync(async (req, res, next) => {
  const { recipientEmail, toUserId, amount, description } = req.body;
  if ((!recipientEmail && !toUserId) || !amount || amount <= 0) {
    return next(new AppError('recipientEmail or toUserId and positive amount are required', 400));
  }

  const receiverUser = recipientEmail
    ? await User.findOne({ email: recipientEmail })
    : await User.findById(toUserId);
  if (!receiverUser) return next(new AppError('Recipient not found', 404));

  let session;
  try {
    session = await mongoose.startSession();
    session.startTransaction();

    const senderWallet = await Wallet.findOneAndUpdate(
      { user: req.user._id, balance: { $gte: amount } },
      { $inc: { balance: -amount } },
      { new: true, session }
    );
    if (!senderWallet) throw new AppError('Insufficient funds or wallet not found', 400);

    const receiverWallet = await Wallet.findOneAndUpdate(
      { user: receiverUser._id },
      { $inc: { balance: amount } },
      { new: true, session }
    );
    if (!receiverWallet) throw new AppError('Receiver wallet not found', 404);

    await Transaction.create([
      {
        user: req.user._id,
        type: 'transfer',
        amount,
        description,
        wallet: senderWallet._id,
        fromUser: req.user._id,
        toUser: receiverUser._id,
        status: 'completed',
      }
    ], { session });

    await session.commitTransaction();
    session.endSession();

    return res.status(200).json({
      fromBalance: senderWallet.balance,
      toBalance: receiverWallet.balance,
    });
  } catch (err) {
    if (session) {
      try { await session.abortTransaction(); } catch (_) {}
      session.endSession();
    }

    if (err?.message?.toLowerCase().includes('replica set')) {
      const senderWallet = await Wallet.findOneAndUpdate(
        { user: req.user._id, balance: { $gte: amount } },
        { $inc: { balance: -amount } },
        { new: true }
      );
      if (!senderWallet) return next(new AppError('Insufficient funds or wallet not found', 400));

      const receiverWallet = await Wallet.findOneAndUpdate(
        { user: receiverUser._id },
        { $inc: { balance: amount } },
        { new: true }
      );
      if (!receiverWallet) {
        await Wallet.updateOne({ user: req.user._id }, { $inc: { balance: amount } });
        return next(new AppError('Receiver wallet not found', 404));
      }

      await Transaction.create({
        user: req.user._id,
        type: 'transfer',
        amount,
        description,
        wallet: senderWallet._id,
        fromUser: req.user._id,
        toUser: receiverUser._id,
        status: 'completed',
      });

      return res.status(200).json({
        fromBalance: senderWallet.balance,
        toBalance: receiverWallet.balance,
      });
    }

    return next(err instanceof AppError ? err : new AppError('Transfer failed', 500));
  }
});

exports.summary = catchAsync(async (req, res, next) => {
  const page = Math.max(parseInt(req.query.page || '1', 10), 1);
  const limit = Math.min(Math.max(parseInt(req.query.limit || '10', 10), 1), 100);
  const skip = (page - 1) * limit;

  const wallet = await Wallet.findOne({ user: req.user._id });
  if (!wallet) return next(new AppError('Wallet not found', 404));

  const [transactions, total] = await Promise.all([
    Transaction.find({ user: req.user._id })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    Transaction.countDocuments({ user: req.user._id }),
  ]);

  const totalPages = Math.ceil(total / limit) || 1;

  return sendResponse(res, 200, 'Wallet summary', {
    wallet,
    transactions,
    pagination: {
      currentPage: page,
      totalPages,
      totalTransactions: total,
      hasNext: page < totalPages,
      hasPrev: page > 1,
    },
  });
});