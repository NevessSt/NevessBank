const { spendingSummary, suggestions } = require('../utils/insights');

exports.summary = async (req, res) => {
  try {
    const data = await spendingSummary(req.user._id);
    res.json(data);
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
};

exports.suggestions = async (req, res) => {
  try {
    const data = await suggestions(req.user._id);
    res.json(data);
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
};