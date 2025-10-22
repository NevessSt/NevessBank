const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');

const { 
  generalLimiter, 
  loginLimiter, 
  registerLimiter, 
  buildRateLimiter 
} = require('./middleware/security');

const authRoutes = require('./routes/authRoutes');
const userRoutes = require('./routes/userRoutes');
const walletRoutes = require('./routes/walletRoutes');
const expenseRoutes = require('./routes/expenseRoutes');
const goalRoutes = require('./routes/goalRoutes');
const insightsRoutes = require('./routes/insightsRoutes');

// Swagger documentation
const { swaggerSetup } = require('./config/swagger');

const app = express();
app.set('trust proxy', true);

// Security headers middleware
const securityHeaders = helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      scriptSrc: ["'self'"],
      imgSrc: ["'self'", "data:", "https:"],
    },
  },
  hsts: {
    maxAge: 31536000,
    includeSubDomains: true,
    preload: true,
  },
});

// CORS configuration
const corsOptions = {
  origin: function (origin, callback) {
    if (!origin) return callback(null, true);
    const allowedOrigins = [
      'http://localhost:3000',
      'http://localhost:3001',
      'http://127.0.0.1:3000',
      'http://127.0.0.1:3001',
      'http://localhost:5175',
      'http://127.0.0.1:5175',
    ];
    if (process.env.NODE_ENV === 'production' && process.env.FRONTEND_URL) {
      allowedOrigins.push(process.env.FRONTEND_URL);
    }
    if (allowedOrigins.indexOf(origin) !== -1) {
      callback(null, true);
    } else {
      callback(new Error('Not allowed by CORS'));
    }
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
};

// Security middleware (apply first)
app.use(securityHeaders);
app.use(cors(corsOptions));
app.use(generalLimiter);

// Logging middleware
const { requestLogger } = require('./utils/logger');
const logFormat = process.env.NODE_ENV === 'development' ? 'dev' : 'combined';
app.use(morgan(logFormat));
app.use(requestLogger);

// Body parsing middleware
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// API Documentation
swaggerSetup(app);

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Build endpoint-specific limiters using Redis-backed builder
const resendVerificationLimiter = buildRateLimiter({
  points: parseInt(process.env.VERIFY_RESEND_RATE_LIMIT_MAX || '5', 10),
  duration: Number(process.env.VERIFY_RESEND_RATE_LIMIT_WINDOW_MINUTES || 15) * 60,
  blockDuration: 300,
  limiterName: 'resendVerification',
  keyGenerator: (req) => {
    const key = req.body && req.body.email;
    return (key && typeof key === 'string' && key.trim().length > 0) ? key : req.ip;
  },
});

const refreshLimiter = buildRateLimiter({
  points: parseInt(process.env.REFRESH_RATE_LIMIT_MAX || '20', 10),
  duration: Number(process.env.REFRESH_RATE_LIMIT_WINDOW_MINUTES || 15) * 60,
  limiterName: 'refresh',
  keyGenerator: (req) => {
    const key = req.body && req.body.refreshToken;
    return (key && typeof key === 'string' && key.trim().length > 0) ? key : req.ip;
  },
});

const logoutLimiter = buildRateLimiter({
  points: parseInt(process.env.LOGOUT_RATE_LIMIT_MAX || '20', 10),
  duration: Number(process.env.LOGOUT_RATE_LIMIT_WINDOW_MINUTES || 15) * 60,
  limiterName: 'logout',
  keyGenerator: (req) => {
    const key = req.body && req.body.refreshToken;
    return (key && typeof key === 'string' && key.trim().length > 0) ? key : req.ip;
  },
});

// Routes with specific rate limiting
app.use('/api/auth/login', loginLimiter);
app.use('/api/auth/register', registerLimiter);
app.use('/api/auth/verify/resend', resendVerificationLimiter);
app.use('/api/auth/refresh', refreshLimiter);
app.use('/api/auth/logout', logoutLimiter);
app.use('/api/auth', authRoutes);
app.use('/api/user', userRoutes);
app.use('/api/wallet', walletRoutes);
app.use('/api/expenses', expenseRoutes);
app.use('/api/goals', goalRoutes);
app.use('/api/insights', insightsRoutes);

// Error handling middleware
const { globalErrorHandler, notFound } = require('./middleware/errorHandler');

// 404 handler
app.use(notFound);

// Global error handler (must be last)
app.use(globalErrorHandler);

module.exports = app;