import express from 'express';
import Parcel from '../models/Parcel.js';
import User from '../models/User.js';
import { authorizeRoles } from '../middleware/auth.js';

const router = express.Router();

// Dashboard analytics
router.get('/dashboard', authorizeRoles('admin'), async (req, res) => {
  try {
    const today = new Date();
    const startOfDay = new Date(today.setHours(0, 0, 0, 0));
    const endOfDay = new Date(today.setHours(23, 59, 59, 999));

    // Today's stats
    const todayBookings = await Parcel.countDocuments({
      createdAt: { $gte: startOfDay, $lte: endOfDay }
    });

    const todayDeliveries = await Parcel.countDocuments({
      status: 'delivered',
      actualDelivery: { $gte: startOfDay, $lte: endOfDay }
    });

    const failedDeliveries = await Parcel.countDocuments({
      status: 'failed'
    });

    // COD amounts
    const codAmounts = await Parcel.aggregate([
      { $match: { 'payment.type': 'cod', 'payment.status': 'paid' } },
      { $group: { _id: null, total: { $sum: '$payment.amount' } } }
    ]);

    // Status distribution
    const statusDistribution = await Parcel.aggregate([
      { $group: { _id: '$status', count: { $sum: 1 } } }
    ]);

    // Monthly trend
    const monthlyTrend = await Parcel.aggregate([
      {
        $group: {
          _id: {
            year: { $year: '$createdAt' },
            month: { $month: '$createdAt' }
          },
          count: { $sum: 1 }
        }
      },
      { $sort: { '_id.year': 1, '_id.month': 1 } },
      { $limit: 12 }
    ]);

    // Active agents
    const activeAgents = await User.countDocuments({
      role: 'agent',
      'agentDetails.isOnDuty': true
    });

    const totalCustomers = await User.countDocuments({ role: 'customer' });

    res.json({
      todayBookings,
      todayDeliveries,
      failedDeliveries,
      codTotal: codAmounts[0]?.total || 0,
      statusDistribution,
      monthlyTrend,
      activeAgents,
      totalCustomers
    });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// Agent performance
router.get('/agents/performance', authorizeRoles('admin'), async (req, res) => {
  try {
    const agentStats = await Parcel.aggregate([
      { $match: { agent: { $exists: true } } },
      {
        $group: {
          _id: '$agent',
          totalParcels: { $sum: 1 },
          delivered: {
            $sum: { $cond: [{ $eq: ['$status', 'delivered'] }, 1, 0] }
          },
          failed: {
            $sum: { $cond: [{ $eq: ['$status', 'failed'] }, 1, 0] }
          }
        }
      },
      {
        $lookup: {
          from: 'users',
          localField: '_id',
          foreignField: '_id',
          as: 'agent'
        }
      },
      { $unwind: '$agent' },
      {
        $project: {
          agentName: '$agent.name',
          totalParcels: 1,
          delivered: 1,
          failed: 1,
          successRate: {
            $multiply: [
              { $divide: ['$delivered', '$totalParcels'] },
              100
            ]
          }
        }
      }
    ]);

    res.json(agentStats);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

export default router;