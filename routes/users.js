import express from 'express';
import User from '../models/User.js';
import { authorizeRoles } from '../middleware/auth.js';

const router = express.Router();

// Get all users (admin only)
router.get('/', authorizeRoles('admin'), async (req, res) => {
  try {
    const users = await User.find().select('-password');
    res.json(users);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// Get agents
router.get('/agents', authorizeRoles('admin', 'agent'), async (req, res) => {
  try {
    const agents = await User.find({ role: 'agent' }).select('-password');
    res.json(agents);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// Update user profile
router.put('/profile', async (req, res) => {
  try {
    const updates = req.body;
    delete updates.password; // Prevent password updates through this route
    delete updates.role; // Prevent role changes

    const user = await User.findByIdAndUpdate(
      req.user._id,
      updates,
      { new: true, runValidators: true }
    ).select('-password');

    res.json({ message: 'Profile updated successfully', user });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// Update agent duty status
router.put('/agent/duty', authorizeRoles('agent'), async (req, res) => {
  try {
    const { isOnDuty, currentLocation } = req.body;
    
    const user = await User.findByIdAndUpdate(
      req.user._id,
      {
        'agentDetails.isOnDuty': isOnDuty,
        'agentDetails.currentLocation': currentLocation
      },
      { new: true }
    ).select('-password');

    res.json({ message: 'Duty status updated', user });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

export default router;