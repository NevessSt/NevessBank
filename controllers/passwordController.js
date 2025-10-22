const crypto = require('crypto');
const { sendEmail } = require('../utils/email');
const User = require('../models/User');
const jwt = require('jsonwebtoken');

function signAccessToken(userId) {
  return jwt.sign({ id: userId }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_ACCESS_EXPIRY || '15m',
  });
}

function signRefreshToken(userId) {
  return jwt.sign({ id: userId, type: 'refresh' }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_REFRESH_EXPIRY || '30d',
  });
}

exports.requestPasswordReset = async (req, res) => {
  try {
    const { email } = req.body;
    const user = await User.findOne({ email });
    if (!user) {
      return res.json({ message: 'If that email exists, a reset link was sent.' });
    }

    const token = crypto.randomBytes(32).toString('hex');
    const hashed = crypto.createHash('sha256').update(token).digest('hex');
    const minutes = parseInt(process.env.PASSWORD_RESET_EXPIRES_MINUTES || '15', 10);

    user.resetPasswordToken = hashed;
    user.resetPasswordExpires = new Date(Date.now() + minutes * 60 * 1000);
    await user.save();

    const baseUrl = process.env.PASSWORD_RESET_URL || `${process.env.SITE_URL || 'http://localhost:5000'}/reset-password`;
    const link = `${baseUrl}?token=${token}`;

    await sendEmail({
      to: user.email,
      subject: 'Reset your Nevess Bank password',
      text: `You requested a password reset. Use this link: ${link}`,
      html: `<p>You requested a password reset.</p><p><a href=\"${link}\">Reset Password</a></p><p>This link expires in ${minutes} minutes.</p>`
    });

    const devToken = process.env.NODE_ENV === 'production' ? undefined : token;
    res.json({ message: 'If that email exists, a reset link was sent.', devToken });
  } catch (err) {
    console.error('requestPasswordReset error', err);
    res.status(500).json({ message: 'Server error' });
  }
};

exports.resetPassword = async (req, res) => {
  try {
    const { token, newPassword } = req.body;
    const strongPassword = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&]).{8,}$/;
    if (!strongPassword.test(newPassword)) {
      return res.status(400).json({ message: 'Password must be 8+ chars with uppercase, lowercase, number, and special char' });
    }

    const hashed = crypto.createHash('sha256').update(token).digest('hex');
    const user = await User.findOne({
      resetPasswordToken: hashed,
      resetPasswordExpires: { $gt: new Date() }
    });
    if (!user) {
      return res.status(400).json({ message: 'Invalid or expired reset token' });
    }

    user.password = newPassword;
    user.resetPasswordToken = undefined;
    user.resetPasswordExpires = undefined;

    const accessToken = signAccessToken(user._id);
    const refreshToken = signRefreshToken(user._id);
    user.refreshToken = refreshToken;
    await user.save();

    res.json({ message: 'Password reset successful', tokens: { accessToken, refreshToken } });
  } catch (err) {
    console.error('resetPassword error', err);
    res.status(500).json({ message: 'Server error' });
  }
};

exports.changePassword = async (req, res) => {
  try {
    const user = await User.findById(req.user._id);
    const { currentPassword, newPassword } = req.body;

    if (!user || !(await user.matchPassword(currentPassword))) {
      return res.status(401).json({ message: 'Current password is incorrect' });
    }

    const strongPassword = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&]).{8,}$/;
    if (!strongPassword.test(newPassword)) {
      return res.status(400).json({ message: 'Password must be 8+ chars with uppercase, lowercase, number, and special char' });
    }

    user.password = newPassword;
    const accessToken = signAccessToken(user._id);
    const refreshToken = signRefreshToken(user._id);
    user.refreshToken = refreshToken;
    await user.save();

    res.json({ message: 'Password changed successfully', tokens: { accessToken, refreshToken } });
  } catch (err) {
    console.error('changePassword error', err);
    res.status(500).json({ message: 'Server error' });
  }
};