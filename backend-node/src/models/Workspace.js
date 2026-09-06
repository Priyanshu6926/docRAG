import mongoose from 'mongoose';

const workspaceMessage = new mongoose.Schema({
  role: { type: String, enum: ['user', 'assistant'], required: true },
  content: { type: String, required: true },
  citations: { type: [Object], default: [] },
  grounded: { type: Boolean, default: false },
  confidence: { type: Number, default: 0 },
  timestamp: { type: Date, default: Date.now }
}, { _id: false });

const workspaceSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  name: { type: String, required: true, trim: true, maxlength: 80 },
  documentIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Document', required: true }],
  messages: { type: [workspaceMessage], default: [] },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now }
});

export default mongoose.model('Workspace', workspaceSchema);
