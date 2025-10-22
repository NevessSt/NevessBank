const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/authMiddleware');
const { createExpense, listExpenses, updateExpense, deleteExpense } = require('../controllers/expenseController');

router.post('/', protect, createExpense);
router.get('/', protect, listExpenses);
router.put('/:id', protect, updateExpense);
router.delete('/:id', protect, deleteExpense);

module.exports = router;