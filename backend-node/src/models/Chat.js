import mongoose from 'mongoose';

const citationSchema = new mongoose.Schema({
  page: {
    type: Number,
    required: true
  },
  snippet: {
    type: String,
    default: ''
  },
  documentId: { type: String, default: '' },
  documentName: { type: String, default: '' },
  chunkId: { type: String, default: '' },
  excerpt: { type: String, default: '' },
  score: { type: Number, default: 0 },
  sourceUrl: { type: String, default: '' }
}, { _id: false });

const messageSchema = new mongoose.Schema({
  role: {
    type: String,
    enum: ['user', 'assistant'],
    required: true
  },
  content: {
    type: String,
    required: true
  },
  citations: [citationSchema],
  grounded: { type: Boolean, default: false },
  confidence: { type: Number, default: 0 },
  retrievalMetrics: { type: Object, default: {} },
  timestamp: {
    type: Date,
    default: Date.now
  }
}, { _id: false });

const chatSchema = new mongoose.Schema({
  documentId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Document',
    required: true,
    index: true
  },
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true
  },
  messages: [messageSchema],
  createdAt: {
    type: Date,
    default: Date.now
  }
});

export default mongoose.model('Chat', chatSchema);
