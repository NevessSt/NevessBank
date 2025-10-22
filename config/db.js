const mongoose = require('mongoose');

mongoose.set('strictQuery', true);

async function connectDB() {
  const fallback = 'mongodb://127.0.0.1:27017/nevess_bank';
  const uri = process.env.MONGO_URI || fallback;

  const opts = {
    useNewUrlParser: true,
    useUnifiedTopology: true,
    serverSelectionTimeoutMS: 5000
  };

  const maxAttempts = 5;
  let lastError;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      await mongoose.connect(uri, opts);
      console.log(`MongoDB connected (attempt ${attempt})`);
      return;
    } catch (err) {
      lastError = err;
      const code = err.code || err.name || '';
      const hint = code.includes('ETIMEDOUT') || code.includes('ECONNREFUSED')
        ? 'Check that MongoDB is running and URI/IP whitelist is correct.'
        : '';
      console.warn(`MongoDB connection failed (attempt ${attempt}): ${err.message} ${hint}`);
      const delayMs = Math.min(1000 * attempt, 5000);
      await new Promise(r => setTimeout(r, delayMs));
    }
  }

  console.error('MongoDB connection error:', lastError);
  throw lastError;
}

module.exports = { connectDB };