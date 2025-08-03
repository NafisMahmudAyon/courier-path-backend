import express from 'express';
import mongoose from 'mongoose';
import cors from 'cors';
import { createServer } from 'http';
import { Server } from 'socket.io';
import dotenv from 'dotenv';
import authRoutes from './routes/auth.js';
import parcelRoutes from './routes/parcels.js';
import trackRoutes from './routes/track.js';
import userRoutes from './routes/users.js';
import reportRoutes from './routes/reports.js';
import { authenticateToken } from './middleware/auth.js';

dotenv.config();

const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer, {
	cors: {
		origin: ['https://courier-path.vercel.app', 'http://localhost:3000'],
		methods: ["GET", "POST", "PUT", "DELETE"],
	},
});

// Middleware
app.use(
	cors({
		origin: ["http://localhost:3000", "https://courier-path.vercel.app"],
		credentials: true,
	})
);

app.use(express.json());
app.use('/uploads', express.static('uploads'));

// MongoDB Connection
mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/courier-system')
  .then(() => console.log('Connected to MongoDB'))
  .catch((error) => console.error('MongoDB connection error:', error));

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/parcels', authenticateToken, parcelRoutes);
app.use("/api/track", trackRoutes);
app.use('/api/users', authenticateToken, userRoutes);
app.use('/api/reports', authenticateToken, reportRoutes);

// Socket.IO for real-time updates
io.on('connection', (socket) => {
  console.log('User connected:', socket.id);

  socket.on('join-room', (userId) => {
    socket.join(userId);
  });

  socket.on('parcel-status-update', (data) => {
    io.emit('parcel-updated', data);
  });

  socket.on('disconnect', () => {
    console.log('User disconnected:', socket.id);
  });
});

// Global socket instance
global.io = io;

const PORT = process.env.PORT || 5000;
httpServer.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);


});