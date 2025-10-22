const crypto = require('crypto');
const User = require('../models/User');
const { sendEmail } = require('../utils/email');

exports.verifyEmail = async (req, res) => {
  try {
    const { token } = req.body;
    if (!token) return res.status(400).json({ message: 'token is required' });

    const hashed = crypto.createHash('sha256').update(token).digest('hex');
    const user = await User.findOne({
      verificationToken: hashed,
      verificationExpires: { $gt: new Date() }
    });

    if (!user) {
      return res.status(400).json({ message: 'Invalid or expired verification token' });
    }

    user.isVerified = true;
    user.emailVerifiedAt = new Date();
    user.verificationToken = undefined;
    user.verificationExpires = undefined;
    await user.save();

    res.json({ message: 'Email verified successfully' });
  } catch (err) {
    console.error('verifyEmail error', err);
    res.status(500).json({ message: 'Server error' });
  }
};

exports.resendVerification = async (req, res) => {
  try {
    const { email } = req.body;
    if (!email) return res.status(400).json({ message: 'email is required' });

    const user = await User.findOne({ email });
    if (!user) {
      // generic response to avoid user enumeration
      return res.json({ message: 'Verification email sent if account exists' });
    }

    if (user.isVerified) {
      return res.status(400).json({ message: 'Account already verified' });
    }

    const tokenPlain = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(tokenPlain).digest('hex');
    const ttlHours = parseInt(process.env.VERIFICATION_TOKEN_TTL_HOURS || '24', 10);
    const expiresAt = new Date(Date.now() + ttlHours * 60 * 60 * 1000);
    user.verificationToken = tokenHash;
    user.verificationExpires = expiresAt;
    await user.save();

    try {
      const base = process.env.VERIFY_REDIRECT_URL;
      const link = base ? (base.includes('?') ? `${base}&token=${tokenPlain}` : `${base}?token=${tokenPlain}`) : null;
      const subject = 'Verify your Nevess Bank email';
      const text = `Hi ${user.name},\n\nPlease verify your email to activate your account.\n\nYour verification token: ${tokenPlain}${link ? `\n\nOr click this link: ${link}` : ''}\n\nIf you did not create an account, please ignore this email.`;
      const html = `<p>Hi ${user.name},</p><p>Please verify your email to activate your account.</p><p><strong>Your verification token:</strong> ${tokenPlain}</p>${link ? `<p>Or click this link: <a href=\"${link}\">${link}</a></p>` : ''}<p>If you did not create an account, please ignore this email.</p>`;
      await sendEmail({ to: user.email, subject, text, html });
    } catch (e) {
      console.warn('Resend verification email failed:', e.message);
    }

    const response = { message: 'Verification email sent' };
    if (process.env.NODE_ENV !== 'production') {
      response.devVerificationToken = tokenPlain;
    }
    res.json(response);
  } catch (err) {
    console.error('resendVerification error', err);
    res.status(500).json({ message: 'Server error' });
  }
};