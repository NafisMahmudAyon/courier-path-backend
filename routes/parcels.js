import express from 'express';
import QRCode from 'qrcode';
import Parcel from '../models/Parcel.js';
import { authorizeRoles } from '../middleware/auth.js';

const router = express.Router();

// Create parcel booking
router.post('/book', async (req, res) => {
  try {
    const parcelData = {
      ...req.body,
      customer: req.user._id
    };
    console.log(parcelData)
    
    const parcel = new Parcel(parcelData);
    
    // Generate QR code
    const qrCodeData = JSON.stringify({
      trackingId: parcel.trackingId,
      customerId: req.user._id
    });
    
    parcel.qrCode = await QRCode.toDataURL(qrCodeData);
    
    // Add initial status
    parcel.statusHistory.push({
      status: 'pending',
      notes: 'Parcel booking created',
      updatedBy: req.user._id
    });

    await parcel.save();
    await parcel.populate('customer', 'name email phone');

    // Emit real-time update
    if (global.io) {
      global.io.emit('new-parcel', parcel);
    }

    res.status(201).json({
      message: 'Parcel booked successfully',
      parcel
    });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// Get parcels (filtered by user role)
router.get('/', async (req, res) => {
  try {
    let query = {};
    
    if (req.user.role === 'customer') {
      query.customer = req.user._id;
    } else if (req.user.role === 'agent') {
      query.agent = req.user._id;
    }
    // Admin can see all parcels

    const parcels = await Parcel.find(query)
      .populate('customer', 'name email phone')
      .populate('agent', 'name email phone')
      .sort({ createdAt: -1 });

    res.json(parcels);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// Get parcel by tracking ID
router.get('/track/:trackingId', async (req, res) => {
  try {
    const parcel = await Parcel.findOne({ trackingId: req.params.trackingId })
      .populate('customer', 'name email phone')
      .populate('agent', 'name email phone')
      .populate('statusHistory.updatedBy', 'name');

    if (!parcel) {
      return res.status(404).json({ message: 'Parcel not found' });
    }

    res.json(parcel);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// Assign agent to parcel
router.put('/:id/assign', authorizeRoles('admin'), async (req, res) => {
  try {
    const { agentId } = req.body;
    
    const parcel = await Parcel.findById(req.params.id);
    if (!parcel) {
      return res.status(404).json({ message: 'Parcel not found' });
    }

    parcel.agent = agentId;
    parcel.status = 'assigned';
    parcel.statusHistory.push({
      status: 'assigned',
      notes: 'Agent assigned to parcel',
      updatedBy: req.user._id
    });

    await parcel.save();
    await parcel.populate(['customer', 'agent']);

    // Emit real-time update
    if (global.io) {
      global.io.emit('parcel-updated', parcel);
    }

    res.json({ message: 'Agent assigned successfully', parcel });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// Update parcel status
router.put('/:id/status', async (req, res) => {
  try {
    const { status, notes, location } = req.body;
    
    const parcel = await Parcel.findById(req.params.id);
    if (!parcel) {
      return res.status(404).json({ message: 'Parcel not found' });
    }

    // Check permissions
    if (req.user.role === 'agent' && parcel.agent.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Not authorized to update this parcel' });
    }

    parcel.status = status;
    parcel.statusHistory.push({
      status,
      notes,
      location,
      updatedBy: req.user._id
    });

    if (status === 'delivered') {
      parcel.actualDelivery = new Date();
      if (parcel.payment.type === 'cod') {
        parcel.payment.status = 'paid';
      }
    }

    await parcel.save();
    await parcel.populate(['customer', 'agent', 'statusHistory.updatedBy']);

    // Emit real-time update
    if (global.io) {
      global.io.emit('parcel-updated', parcel);
    }

    res.json({ message: 'Status updated successfully', parcel });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// Get available agents
router.get('/agents/available', authorizeRoles('admin'), async (req, res) => {
  try {
    const agents = await User.find({
      role: 'agent',
      isActive: true,
      'agentDetails.isOnDuty': true
    }).select('name email phone agentDetails');

    res.json(agents);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

export default router;