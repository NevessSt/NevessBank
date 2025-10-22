const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/authMiddleware');
const { createGoal, listGoals, updateGoal, deleteGoal } = require('../controllers/goalController');

router.post('/', protect, createGoal);
router.get('/', protect, listGoals);
router.put('/:id', protect, updateGoal);
router.delete('/:id', protect, deleteGoal);

module.exports = router;