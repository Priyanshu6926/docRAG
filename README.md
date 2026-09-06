# DocTalk — Verifiable AI Research Copilot 📄🔎

**DocTalk** is an evidence-first Retrieval-Augmented Generation (RAG) web application for researching private PDFs. It combines semantic and keyword retrieval, refuses weakly supported questions, and gives every accepted answer inspectable, page-level evidence.

---

## 🌟 Key Features

- **Page-Level Citations**: Answers explicitly cite the exact page numbers (`[Sources: Page 4, Page 7]`) used to construct the response.
- **Evidence Scorecard**: Every answer exposes grounded/refused status, retrieval confidence, source count, and retrieval latency.
- **Hybrid Retrieval**: Vector similarity and BM25 keyword search are fused with reciprocal-rank fusion, improving retrieval of clauses, dates, and identifiers.
- **Citation Validation**: Gemini returns structured chunk IDs; the server accepts citations only when they belong to retrieved evidence.
- **Research Workspaces**: Select up to five owned documents and ask a cross-document question with document-labelled citations.
- **Expiring Source Links**: Citation links are signed for five minutes and open the original PDF directly to the cited page.
- **Strict Context Boundary**: Built-in system prompt preventing the LLM from hallucinating or answering from outside knowledge ("I couldn't find that in this document").
- **Per-Document Vector Isolation**: Each document generates a dedicated ChromaDB collection (`doc_<id>`), ensuring zero cross-contamination between user files.
- **Zero Embedding Cost**: Uses local `sentence-transformers/all-MiniLM-L6-v2` embeddings for zero API inference cost.
- **Scanned PDF Safeguard**: Detects image-only / non-searchable scanned PDFs and provides clear error feedback.
- **Microservices Architecture**: Node.js/Express handling web user accounts, auth & chat persistence + Python FastAPI managing PDF parsing, vector search, and RAG execution.

---

## 🏗️ System Architecture

```
[React Frontend (Vite + Tailwind/CSS)]
         |
         | REST (JWT Auth)
         v
[Node.js / Express Backend] <-----> MongoDB (Users, Documents metadata, Chat history)
         |
         | Internal REST API
         v
[Python FastAPI RAG Service]
   ├── PyMuPDF (PDF Parsing with Page Tracking)
   ├── LangChain Text Splitter (500 tokens / 50 overlap)
   ├── SentenceTransformers (all-MiniLM-L6-v2)
   ├── ChromaDB Vector Store (Per-document Collections: doc_<id>)
   └── Gemini / Anthropic LLM (Strict Context Prompt & Citation Parser)
```

---

## 🛠️ Tech Stack

| Layer | Technology | Role |
|---|---|---|
| **Frontend** | React + Vite + Tailwind/CSS + Lucide Icons | Responsive UI, drag-and-drop PDF dropzone, interactive citations & chat thread |
| **Node API** | Node.js + Express + Mongoose + JWT | Auth (signup/login), Document metadata, Chat history storage |
| **AI/RAG API** | Python + FastAPI + PyMuPDF + LangChain | PDF page extraction, text chunking, embeddings, ChromaDB vector search |
| **Vector DB** | ChromaDB (Persistent) | Isolated per-document vector storage |
| **Embeddings** | `sentence-transformers/all-MiniLM-L6-v2` | Fast, zero-cost local vector embeddings |
| **LLM Engine** | Google Gemini API / Anthropic API | Context-constrained natural language Q&A |
| **Database** | MongoDB | Persistent application state (Users, Documents, Chats) |
| **Containers**| Docker & Docker Compose | Multi-container orchestration |

---

## 🚀 Getting Started

### Prerequisites

- Node.js (v18+)
- Python (v3.10+)
- MongoDB (running locally or MongoDB Atlas URI)
- Docker & Docker Compose (optional for full stack containerized run)

### Environment Setup

1. Copy `.env.example` to `.env`:
   ```bash
   cp .env.example .env
   ```

2. Set the required environment variables in `.env`:
   ```env
   JWT_SECRET=generate-a-long-random-secret
   GEMINI_API_KEY=your_gemini_api_key_here
   CLIENT_ORIGIN=http://localhost:3000,http://localhost:5173
   ```

---

### Running via Docker Compose (Recommended)

Run the full stack (MongoDB, Python RAG Service, Node API, React Frontend) in one command:

```bash
docker-compose up --build
```

Access the application:
- **Frontend App**: `http://localhost:3000`
- **Node Backend API**: `http://localhost:5000`
- **Python RAG Service**: `http://localhost:8000/health`

---

### Running Services Locally for Development

#### 1. Python RAG Service (`backend-python/`)
```bash
cd backend-python
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --host 0.0.0.0 --port 8000 --reload
```

#### 2. Node.js Backend (`backend-node/`)
```bash
cd backend-node
npm install
npm run dev
```

#### 3. React Frontend (`frontend/`)
```bash
cd frontend
npm install
npm run dev
```

---

## 📡 API Endpoints

### Node.js Backend (`http://localhost:5000/api`)

- `POST /api/auth/signup` — User registration
- `POST /api/auth/login` — User authentication & JWT issuance
- `POST /api/documents/upload` — Upload PDF & trigger vector indexing
- `GET /api/documents` — Fetch logged-in user's documents
- `GET /api/documents/:id/status` — Document indexing status polling
- `DELETE /api/documents/:id` — Delete document, vector collection, and chat history
- `POST /api/chat/:documentId/message` — Send message, retrieve answer & citations
- `GET /api/chat/:documentId` — Fetch chat history for document

### Python RAG Service (`http://localhost:8000`)

- `POST /rag/ingest` — Parse PDF, split into chunks with page metadata, store vectors in ChromaDB
- `POST /rag/query` — Embed query, retrieve top-5 chunks, prompt LLM, parse source page citations
- `DELETE /rag/document/{id}` — Purge ChromaDB collection
- `GET /health` — Microservice health status

---

## 🧪 Test Verification & Edge Cases Handled

1. **Scanned / Non-Searchable PDFs**: Automatically detected if total text < 30 characters. Returns clear warning: *"This looks like a scanned or image-only PDF. OCR is not supported in v1."*
2. **Strict Citation Parsing**: Regex extraction of `[Sources: Page X, Page Y]` with fallback to retrieved vector metadata.
3. **Data Privacy**: ChromaDB collections named `doc_<documentId>` ensure vector spaces are partitioned per document.

---

## Evidence pipeline

```text
PDF → page-aware chunks → MiniLM vectors + BM25 index
    → reciprocal-rank fusion → confidence gate
    → Gemini structured JSON → validated chunk citations
    → answer + Evidence Scorecard + expiring page link
```

The model is never trusted to invent a source. It receives retrieved chunk IDs and its output is validated against those IDs before an answer is stored or displayed. A low-confidence retrieval or invalid citation becomes a transparent refusal instead of an unsupported response.

## Evaluation

`backend-python/evaluation/benchmark.json` contains a 20-case evaluation blueprint spanning direct lookup, cross-document questions, and unanswerable questions. After ingesting the safe demo PDFs with matching collection IDs, run:

```bash
cd backend-python/evaluation
python evaluate.py
```

The offline benchmark does not call Gemini. Report Recall@k and MRR in the README only after running it against your seeded documents; do not invent results.

## Deployment

For a portfolio demo, deploy the React app to Vercel, Node and FastAPI as separate Docker services, MongoDB on Atlas, and the Python service with a persistent disk for ChromaDB. Configure the optional `S3_*` variables for Cloudflare R2/S3: Node uploads to object storage, generates a short-lived ingestion URL for FastAPI, and generates a separate short-lived citation URL for the browser. Without those variables, Docker's shared local upload volume remains the development fallback.

## Resume bullets (use only after you run and record your own benchmark)

- Built DocTalk, a full-stack verifiable RAG copilot using React, Node.js, FastAPI, MongoDB, ChromaDB, and local MiniLM embeddings; designed a Node/Python microservice boundary for AI workloads.
- Implemented hybrid BM25 + vector retrieval with reciprocal-rank fusion, confidence-gated refusals, validated structured citations, and signed PDF page links for auditable answers.
- Evaluated retrieval on a 20-case benchmark using Recall@k and MRR; containerized the system with Docker Compose for reproducible demonstrations.

## 2-minute demo flow

1. Sign in and upload a text-based contract, policy, or research PDF.
2. Ask a direct question, then open the Evidence Scorecard and source page link.
3. Ask an unsupported question and show the explicit refusal.
4. Create a two-document workspace and ask a comparison question; point out document-labelled sources.
5. Close with the benchmark command and architecture diagram above.
# docRAG
