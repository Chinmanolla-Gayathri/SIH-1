# Criminal Syndicate Intelligence API

FastAPI backend for serving criminal-network intelligence to a frontend. The service loads NLP-extracted entities, recorded relationships, and GNN-predicted covert links into memory, then provides search, ranking, health, and 1-hop subgraph endpoints.

## Features

- In-memory graph indexing for fast node and relationship lookups
- Entity search by label
- Top entities ranked by PageRank
- Recorded and predicted relationships in Cytoscape-compatible format
- Automatic interactive API documentation through FastAPI

## Requirements

- Python 3.10 or newer
- The graph data file at `data/task2_network_intelligence.json.gz`

## Setup

From the repository root, create and activate a virtual environment:

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
```

Install dependencies:

```powershell
python -m pip install --upgrade pip
pip install -r requirements.txt
```

## Run the API

Start the development server from the repository root:

```powershell
uvicorn app.main:app --reload
```

The API is available at `http://127.0.0.1:8000`.

Interactive documentation:

- Swagger UI: `http://127.0.0.1:8000/docs`
- ReDoc: `http://127.0.0.1:8000/redoc`

The server first looks for the compressed dataset at `data/task2_network_intelligence.json.gz`. It also supports an uncompressed fallback at `data/task2_network_intelligence.json`.

## API Endpoints

### `GET /api/health`

Returns the service status and number of loaded nodes.

```json
{
	"status": "online",
	"total_nodes": 1234
}
```

### `GET /api/search?q={query}&limit={limit}`

Searches node labels case-insensitively. `q` is required and `limit` defaults to `15`.

Example:

```text
GET /api/search?q=mumbai&limit=10
```

### `GET /api/top-masterminds?limit={limit}`

Returns nodes sorted by descending PageRank. `limit` defaults to `10`.

### `GET /api/subgraph/{node_id}?include_predicted={boolean}`

Returns the selected entity and its immediate 1-hop neighborhood.

- `include_predicted=true` (default) includes GNN-predicted links.
- `include_predicted=false` returns only recorded relationships.
- Unknown node IDs return `404`.

The response contains:

```json
{
	"nodes": [],
	"edges": [],
	"predicted_links": []
}
```

## Data Format

The dataset must be a JSON object with `nodes`, `edges`, and `predicted_links` arrays. Each node contains metrics used by the API:

```json
{
	"data": {
		"id": "entity-1",
		"label": "Example Entity",
		"entity_type": "PERSON",
		"syndicate_cluster": 1,
		"pagerank": 0.12,
		"betweenness": 0.08,
		"degree": 4
	}
}
```

Recorded edges use `source`, `target`, and `type`. Predicted links use those fields plus a numeric `confidence` value.

## Project Structure

```text
.
├── app/
│   ├── main.py       # FastAPI application and graph endpoints
│   └── models.py     # Pydantic response models
├── data/
│   ├── task1_gnn_ready_dataset.zip
│   └── task2_network_intelligence.json.gz
├── requirements.txt
└── Readme.md
```

## Development Notes

Graph data is loaded and indexed during application startup. The process must be started from the repository root so the relative `data/` path resolves correctly. The current CORS configuration allows requests from any origin for frontend development.
