const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const User = require('../models/User');
const Wallet = require('../models/Wallet');
const { sendEmail } = require('../utils/email');
const RefreshToken = require('../models/RefreshToken');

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

function hashToken(t) { return crypto.createHash('sha256').update(t).digest('hex'); }
function getExpDateFromJWT(t) {
  const dec = jwt.decode(t);
  return dec && dec.exp ? new Date(dec.exp * 1000) : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
}

exports.register = async (req, res) => {
  try {
    let { name, firstName, middleName, lastName, email, password } = req.body;
    if (!name && (firstName || lastName)) {
      name = [firstName, middleName, lastName].filter(Boolean).join(' ').trim();
    }
    if (!name || !email || !password) {
      return res.status(400).json({ message: 'name, email, password are required' });
    }

    // Enforce strong password policy (duplicate to validation for safety)
    const strongPassword = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&#]).{8,}$/;
    if (!strongPassword.test(password)) {
      return res.status(400).json({ message: 'Password must be 8+ chars with uppercase, lowercase, number, and special char' });
    }

    const exists = await User.findOne({ email });
    if (exists) {
      return res.status(400).json({ message: 'Email already registered' });
    }

    const user = await User.create({ name, email, password, firstName, middleName, lastName });
    await Wallet.create({ user: user._id });

    const accessToken = signAccessToken(user._id);
    const refreshToken = signRefreshToken(user._id);
    user.refreshToken = refreshToken;
    await user.save();
    // Persist refresh token record
    try {
      await RefreshToken.create({
        user: user._id,
        tokenHash: hashToken(refreshToken),
        expiresAt: getExpDateFromJWT(refreshToken),
        ip: req.ip,
        userAgent: req.headers['user-agent'],
      });
    } catch (e) {
      console.warn('Persist refresh token failed:', e.message);
    }

    // Prepare verification token and send email if enabled
    try {
      const tokenPlain = crypto.randomBytes(32).toString('hex');
      const tokenHash = crypto.createHash('sha256').update(tokenPlain).digest('hex');
      const ttlHours = parseInt(process.env.VERIFICATION_TOKEN_TTL_HOURS || '24', 10);
      const expiresAt = new Date(Date.now() + ttlHours * 60 * 60 * 1000);
      user.verificationToken = tokenHash;
      user.verificationExpires = expiresAt;
      user.isVerified = user.isVerified || false;
      await user.save();

      if (process.env.SEND_VERIFICATION_EMAIL === 'true' && process.env.NODE_ENV !== 'test') {
        const base = process.env.VERIFY_REDIRECT_URL; // e.g., https://app.nevessbank.com/verify
        const link = base ? (base.includes('?') ? `${base}&token=${tokenPlain}` : `${base}?token=${tokenPlain}`) : null;
        const subject = 'Verify your Nevess Bank email';
        const text = `Hi ${user.name},\n\nPlease verify your email to activate your account.\n\nYour verification token: ${tokenPlain}${link ? `\n\nOr click this link: ${link}` : ''}\n\nIf you did not create an account, please ignore this email.`;
        const html = `<p>Hi ${user.name},</p><p>Please verify your email to activate your account.</p><p><strong>Your verification token:</strong> ${tokenPlain}</p>${link ? `<p>Or click this link: <a href="${link}">${link}</a></p>` : ''}<p>If you did not create an account, please ignore this email.</p>`;
        await sendEmail({ to: user.email, subject, text, html });
      }

      // Attach dev token for non-production
      if (process.env.NODE_ENV !== 'production') {
        req._devVerificationToken = tokenPlain; // stash to include in response later
      }
    } catch (e) {
      console.warn('Verification token/email process failed:', e.message);
    }

    // Optional welcome email (enable with SEND_WELCOME_EMAIL=true)
    if (process.env.SEND_WELCOME_EMAIL === 'true' && process.env.NODE_ENV !== 'test') {
      try {
        await sendEmail({
          to: user.email,
          subject: 'Welcome to Nevess Bank',
          text: `Hi ${user.name}, your account was created successfully.`,
          html: `<p>Hi ${user.name},</p><p>Your Nevess Bank account was created successfully.</p>`
        });
      } catch (e) {
        // Non-blocking: log and continue
        console.warn('Welcome email failed:', e.message);
      }
    }

    const response = {
      user: { id: user._id, name: user.name, email: user.email },
      tokens: { accessToken, refreshToken },
    };
    if (process.env.NODE_ENV !== 'production' && req._devVerificationToken) {
      response.devVerificationToken = req._devVerificationToken;
    }
    res.status(201).json(response);
  } catch (err) {
    console.error('Register error', err);
    res.status(500).json({ message: 'Server error' });
  }
};

exports.login = async (req, res) => {
  try {
    const { email, password } = req.body;
    const user = await User.findOne({ email });
    if (!user || !(await user.matchPassword(password))) {
      return res.status(401).json({ message: 'Invalid credentials' });
    }

    // Require verification unless explicitly allowed or in test env
    const allowUnverified = (process.env.ALLOW_UNVERIFIED_LOGIN === 'true') || (process.env.NODE_ENV === 'test');
    if (!allowUnverified && !user.isVerified) {
      return res.status(403).json({ message: 'Email not verified', requiresVerification: true });
    }
 
    const accessToken = signAccessToken(user._id);
    const refreshToken = signRefreshToken(user._id);
    user.refreshToken = refreshToken;
    await user.save();
    // Persist refresh token record
    try {
      await RefreshToken.create({
        user: user._id,
        tokenHash: hashToken(refreshToken),
        expiresAt: getExpDateFromJWT(refreshToken),
        ip: req.ip,
        userAgent: req.headers['user-agent'],
      });
    } catch (e) {
      console.warn('Persist refresh token failed:', e.message);
    }

    res.json({
      user: { id: user._id, name: user.name, email: user.email },
      tokens: { accessToken, refreshToken },
    });
  } catch (err) {
    console.error('Login error', err);
    res.status(500).json({ message: 'Server error' });
  }
};

exports.refresh = async (req, res) => {
  try {
    const { refreshToken } = req.body;
    if (!refreshToken) return res.status(400).json({ message: 'refreshToken is required' });

    const payload = jwt.verify(refreshToken, process.env.JWT_SECRET);
    if (payload.type !== 'refresh') throw new Error('Invalid token type');

    const user = await User.findById(payload.id);
    if (!user) return res.status(401).json({ message: 'Invalid refresh token' });

    const oldHash = hashToken(refreshToken);
    const record = await RefreshToken.findOne({ user: user._id, tokenHash: oldHash });

    if (!record || record.revokedAt) {
      const reused = await RefreshToken.findOne({ user: user._id, tokenHash: oldHash, revokedAt: { $ne: null } });
      if (reused) {
        await RefreshToken.updateMany({ user: user._id, revokedAt: null }, { $set: { revokedAt: new Date() } });
        user.refreshToken = null;
        await user.save();
      }
      return res.status(401).json({ message: 'Invalid refresh token' });
    }

    const accessToken = signAccessToken(user._id);
    const newRefreshToken = signRefreshToken(user._id);

    // Revoke old and persist new
    record.revokedAt = new Date();
    await record.save();

    try {
      await RefreshToken.create({
        user: user._id,
        tokenHash: hashToken(newRefreshToken),
        expiresAt: getExpDateFromJWT(newRefreshToken),
        ip: req.ip,
        userAgent: req.headers['user-agent'],
      });
    } catch (e) {
      console.warn('Persist rotated refresh token failed:', e.message);
    }

    user.refreshToken = newRefreshToken;
    await user.save();

    res.json({ tokens: { accessToken, refreshToken: newRefreshToken } });
  } catch (err) {
    console.error('Refresh error', err);
    res.status(401).json({ message: 'Invalid refresh token' });
  }
};

exports.logout = async (req, res) => {
  try {
    const { refreshToken } = req.body;
    if (!refreshToken) return res.status(400).json({ message: 'refreshToken is required' });

    let payload;
    try {
      payload = jwt.verify(refreshToken, process.env.JWT_SECRET);
    } catch (err) {
      return res.status(401).json({ message: 'Invalid refresh token' });
    }
    if (payload.type !== 'refresh') return res.status(401).json({ message: 'Invalid refresh token' });

    const user = await User.findById(payload.id);
    if (!user) return res.status(401).json({ message: 'Invalid refresh token' });

    const hash = hashToken(refreshToken);
    const record = await RefreshToken.findOne({ user: user._id, tokenHash: hash, revokedAt: null });
    if (record) {
      record.revokedAt = new Date();
      await record.save();
    }

    user.refreshToken = null;
    await user.save();

    return res.json({ message: 'Logged out' });
  } catch (err) {
    console.error('Logout error', err);
    res.status(500).json({ message: 'Server error' });
  }
};

exports.me = async (req, res) => {
  try {
    const user = req.user;
    return res.json({
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        emailVerified: !!user.isVerified
      }
    });
  } catch (err) {
    console.error('Me error', err);
    res.status(500).json({ message: 'Server error' });
  }
};

exports.profile = async (req, res) => {
  try {
    const user = req.user;
    const wallet = await Wallet.findOne({ user: user._id });
    res.json({ user, wallet });
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
};