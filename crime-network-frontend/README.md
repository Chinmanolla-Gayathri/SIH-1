# KAVACH-NET // Criminal Network Intelligence — Frontend

A production-grade investigator console for exploring criminal syndicate networks: PageRank/Louvain
centrality, GNN-predicted covert links, live FIR/CDR ingestion, an explainability inspector, an
AI Copilot (GraphRAG-style natural language queries), and one-click case dossier export.

Built with **React + Vite + Tailwind CSS + Lucide Icons + Cytoscape.js + jsPDF**.

## 1. Requirements

- Node.js 18+ and npm
- The `crime-network-backend` FastAPI server (optional — the app runs fully in a
  self-contained **demo mode** with realistic mock data if the backend isn't running)

## 2. Setup

```bash
npm install
cp .env.example .env   # already pre-filled with sensible defaults
npm run dev
```

Open `http://localhost:5173`.

## 3. Connecting to the FastAPI backend

By default the app talks to `http://127.0.0.1:8000` (see `VITE_API_BASE_URL` in `.env`).
Start the backend separately, e.g.:

```bash
cd crime-network-backend
pip install -r requirements.txt
uvicorn app.main:app --reload
```

The backend already enables permissive CORS (`allow_origins=["*"]`), so no proxy is required —
but a Vite dev proxy for `/api` is also configured in `vite.config.js` as a convenience.

If the backend is unreachable, every API call in `src/api/client.js` gracefully falls back to
generated mock data (clearly labeled "DEMO MODE" in the top bar) so the UI is always fully
demoable.

## 4. AI Copilot / Gemini integration

The **AI Copilot** tab (right drawer) translates natural-language investigator questions into a
structured graph-query plan ("Cypher-like") and applies it to the currently loaded graph.

- **Out of the box**, it uses a local rule-based simulator (`src/utils/copilotEngine.js`) — no
  API key required.
- **To power it with a real LLM**, set a Gemini API key in `.env`:

  ```
  VITE_GEMINI_API_KEY=your-key-here
  VITE_GEMINI_MODEL=gemini-2.0-flash
  ```

  Get a key from [Google AI Studio](https://aistudio.google.com/apikey). With a key configured,
  `src/api/gemini.js` calls Gemini's `generateContent` endpoint to plan the query; if that call
  fails for any reason it transparently falls back to the local simulator.

## 5. Project structure

```
src/
  api/
    client.js         # Axios wrapper for all FastAPI endpoints + mock fallbacks
    gemini.js          # Gemini REST client for the AI Copilot
  components/
    TopNavBar.jsx          # Health indicator, node/edge counters, dossier + CSV export
    Sidebar.jsx             # Search, top masterminds, cluster filters, predicted-link toggle
    GraphCanvas.jsx         # Cytoscape.js graph engine + dynamic styling + controls
    InspectorPanel.jsx      # Explainability Inspector (Tab A)
    FIRUploadStudio.jsx     # FIR/CDR Ingestion Studio (Tab B)
    AICopilot.jsx           # GraphRAG chat interface (Tab C)
    RightDrawer.jsx         # Collapsible tabbed drawer container
  context/
    GraphContext.jsx   # Global graph state (nodes/edges/predicted links, filters, selection)
  utils/
    dossierExport.js   # jsPDF + autoTable case dossier generator, CSV export
    copilotEngine.js    # Rule-based NL→query planner + executor
    mockData.js          # Deterministic mock data generator for offline/demo mode
  hooks/
    useDebounce.js
```

## 6. Build for production

```bash
npm run build
npm run preview
```

## 7. Notes on data & disclaimers

AI-predicted covert links (dashed crimson edges, confidence badges) are the output of a GNN
link-prediction model and represent **probabilistic inference, not confirmed evidence**. The
generated PDF dossier includes a legal disclaimer to this effect on every export.
