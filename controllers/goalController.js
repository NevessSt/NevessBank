const Goal = require('../models/Goal');

exports.createGoal = async (req, res) => {
  try {
    const { name, targetAmount, deadline } = req.body;
    if (!name || !targetAmount) return res.status(400).json({ message: 'name and targetAmount required' });
    const goal = await Goal.create({ user: req.user._id, name, targetAmount, deadline });
    res.status(201).json(goal);
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
};

exports.listGoals = async (req, res) => {
  try {
    const goals = await Goal.find({ user: req.user._id }).sort({ createdAt: -1 });
    res.json(goals);
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
};

exports.updateGoal = async (req, res) => {
  try {
    const { id } = req.params;
    const update = req.body;
    const goal = await Goal.findOneAndUpdate({ _id: id, user: req.user._id }, update, { new: true });
    if (!goal) return res.status(404).json({ message: 'Goal not found' });
    res.json(goal);
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
};

exports.deleteGoal = async (req, res) => {
  try {
    const { id } = req.params;
    const goal = await Goal.findOneAndDelete({ _id: id, user: req.user._id });
    if (!goal) return res.status(404).json({ message: 'Goal not found' });
    res.json({ message: 'Deleted' });
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
};