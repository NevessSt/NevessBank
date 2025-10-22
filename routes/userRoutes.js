const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/authMiddleware');

// For future: extend user-profile endpoints. Currently proxy to /auth/profile
router.get('/profile', protect, (req, res) => {
  res.json({ user: req.user });
});

module.exports = router;