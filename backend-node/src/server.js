import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import authRoutes from './routes/auth.js';
import documentRoutes from './routes/documents.js';
import chatRoutes from './routes/chat.js';
import workspaceRoutes from './routes/workspaces.js';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;
const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/doctalk';

// Middleware
const allowedOrigins = (process.env.CLIENT_ORIGIN || 'http://localhost:3000,http://localhost:5173').split(',').map((origin) => origin.trim());
app.use(cors({ origin(origin, callback) { return !origin || allowedOrigins.includes(origin) ? callback(null, true) : callback(new Error('Origin not allowed')); } }));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

const requestWindow = new Map();
app.use('/api', (req, res, next) => {
  const now = Date.now(); const key = req.ip; const state = requestWindow.get(key) || { start: now, count: 0 };
  if (now - state.start > 60_000) { state.start = now; state.count = 0; }
  state.count += 1; requestWindow.set(key, state);
  if (state.count > Number(process.env.RATE_LIMIT_PER_MINUTE || 120)) return res.status(429).json({ error: 'Too many requests. Please retry shortly.' });
  next();
});

// Healthcheck endpoint
app.get('/health', (req, res) => {
  res.json({
    status: 'healthy',
    service: 'DocTalk Node API',
    mongoStatus: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected'
  });
});

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/documents', documentRoutes);
app.use('/api/chat', chatRoutes);
app.use('/api/workspaces', workspaceRoutes);

// Global Error Handler
app.use((err, req, res, next) => {
  console.error('Unhandled Server Error:', err);
  res.status(500).json({ error: err.message || 'Internal Server Error' });
});

// Database Connection & Server Listener
mongoose.connect(MONGO_URI)
  .then(() => {
    console.log(`Connected to MongoDB at ${MONGO_URI}`);
    app.listen(PORT, () => {
      console.log(`DocTalk Node Server listening on port ${PORT}`);
    });
  })
  .catch((err) => {
    console.error('MongoDB Connection Failure:', err);
    // Allow server to run even if MongoDB is delayed, but log error
    app.listen(PORT, () => {
      console.log(`DocTalk Node Server listening on port ${PORT} (MongoDB pending...)`);
    });
  });
