import express from 'express';
import axios from 'axios';
import Document from '../models/Document.js';
import Workspace from '../models/Workspace.js';
import { authMiddleware } from '../middleware/auth.js';
import { createSourceUrl } from './documents.js';

const router = express.Router();
const pythonUrl = process.env.PYTHON_SERVICE_URL || 'http://localhost:8000';

router.post('/', authMiddleware, async (req, res) => {
  const { name, documentIds } = req.body;
  if (!name?.trim() || !Array.isArray(documentIds) || documentIds.length < 1 || documentIds.length > 5) return res.status(400).json({ error: 'Provide a name and 1–5 documents.' });
  const docs = await Document.find({ _id: { $in: documentIds }, userId: req.user._id, status: 'ready' });
  if (docs.length !== new Set(documentIds).size) return res.status(400).json({ error: 'Every workspace document must be ready and belong to you.' });
  const workspace = await Workspace.create({ userId: req.user._id, name: name.trim(), documentIds: docs.map((doc) => doc._id) });
  res.status(201).json(workspace);
});

router.get('/:id', authMiddleware, async (req, res) => {
  const workspace = await Workspace.findOne({ _id: req.params.id, userId: req.user._id }).populate('documentIds', 'fileName status');
  if (!workspace) return res.status(404).json({ error: 'Workspace not found' });
  const result = workspace.toObject();
  result.messages = result.messages.map((message) => ({ ...message, citations: (message.citations || []).map((citation) => ({ ...citation, sourceUrl: citation.documentId ? createSourceUrl(citation.documentId, req.user._id, citation.page) : citation.sourceUrl })) }));
  res.json(result);
});

router.post('/:id/message', authMiddleware, async (req, res) => {
  const message = req.body.message?.trim();
  if (!message || message.length > 4000) return res.status(400).json({ error: 'A question up to 4,000 characters is required.' });
  const workspace = await Workspace.findOne({ _id: req.params.id, userId: req.user._id });
  if (!workspace) return res.status(404).json({ error: 'Workspace not found' });
  const docs = await Document.find({ _id: { $in: workspace.documentIds }, userId: req.user._id, status: 'ready' });
  if (!docs.length) return res.status(400).json({ error: 'No workspace documents are ready.' });
  try {
    const response = await axios.post(`${pythonUrl}/rag/workspace/query`, { question: message, documents: docs.map((doc) => ({ documentId: doc._id.toString(), collectionName: doc.chromaCollectionName, documentName: doc.fileName })), chatHistory: workspace.messages.slice(-6).map(({ role, content }) => ({ role, content })) }, { timeout: 60000 });
    const rag = response.data;
    const citations = (rag.citations || []).map((citation) => ({ ...citation, snippet: citation.excerpt || '', sourceUrl: createSourceUrl(citation.documentId, req.user._id, citation.page) }));
    workspace.messages.push({ role: 'user', content: message });
    workspace.messages.push({ role: 'assistant', content: rag.answer, citations, grounded: rag.grounded, confidence: rag.confidence });
    workspace.updatedAt = new Date(); await workspace.save();
    res.json({ ...rag, citations, messages: workspace.messages });
  } catch (error) {
    res.status(error.response?.status || 500).json({ error: error.response?.data?.detail || 'Unable to generate a workspace answer.' });
  }
});

export default router;
