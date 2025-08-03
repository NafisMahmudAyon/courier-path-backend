import express from 'express';
import QRCode from 'qrcode';
import Parcel from '../models/Parcel.js';
import { authorizeRoles } from '../middleware/auth.js';

const router = express.Router();

// Create parcel booking


// Get parcel by tracking ID
router.get('/:trackingId', async (req, res) => {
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



export default router;