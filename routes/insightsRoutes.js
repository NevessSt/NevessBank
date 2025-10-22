const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/authMiddleware');
const { summary, suggestions } = require('../controllers/insightsController');

router.get('/summary', protect, summary);
router.get('/suggestions', protect, suggestions);

module.exports = router;