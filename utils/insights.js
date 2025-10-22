const Expense = require('../models/Expense');
const Goal = require('../models/Goal');

async function spendingSummary(userId, { from, to } = {}) {
  const match = { user: userId };
  if (from || to) {
    match.date = {};
    if (from) match.date.$gte = from;
    if (to) match.date.$lte = to;
  }
  const agg = await Expense.aggregate([
    { $match: match },
    {
      $group: {
        _id: '$category',
        total: { $sum: '$amount' },
        count: { $sum: 1 },
      },
    },
  ]);

  const total = agg.reduce((sum, c) => sum + c.total, 0);
  const breakdown = {};
  agg.forEach((c) => (breakdown[c._id] = c.total));
  return { total, breakdown, categories: agg.map((a) => a._id) };
}

async function suggestions(userId) {
  const now = new Date();
  const from = new Date(now.getFullYear(), now.getMonth(), 1);
  const to = new Date(now.getFullYear(), now.getMonth() + 1, 0);
  const summary = await spendingSummary(userId, { from, to });
  const goals = await Goal.find({ user: userId });

  const tips = [];
  if (summary.total > 0) {
    const maxCategory = Object.entries(summary.breakdown).sort((a, b) => b[1] - a[1])[0];
    if (maxCategory) tips.push(`Highest spend this month: ${maxCategory[0]} (${maxCategory[1].toFixed(2)})`);
  }
  goals.forEach((g) => {
    if (g.targetAmount > 0) {
      const pct = (g.currentAmount / g.targetAmount) * 100;
      tips.push(`Goal '${g.name}' progress: ${pct.toFixed(1)}%`);
    }
  });

  return { summary, tips };
}

module.exports = { spendingSummary, suggestions };