from fastapi import FastAPI, HTTPException, Query, UploadFile, File
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager
import gzip
import json
import os
import io
import re

from app.models import SubgraphResponse
from app.inference import FIRAnalysisEngine
from pypdf import PdfReader

# Global in-memory storage for graph intelligence
GRAPH_DB = {
    "nodes": [],
    "edges": [],
    "predicted_links": [],
    "node_lookup": {},
    "adjacency": {}
}

EXCLUDED_INSTITUTION_KEYWORDS = [
    "court", "state of", "union of india", "police", "judicature",
    "section", "tribunal", "bench", "republic", "government", "dept",
    "department", "commission", "ministry", "station", "ps", "appellant",
    "respondent", "hon'ble", "vs", "versus", "bank", "branch", "ltd", "corp"
]

EXCLUDED_TERMS = [
    "court", "state of", "union of india", "police", "judicature", "section",
    "tribunal", "bench", "republic", "government", "dept", "department",
    "commission", "ministry", "station", "ps", "appellant", "respondent",
    "hon'ble", "versus", "vs", "cbi", "cr.p.c", "ipc", "constitution",
    "appeal", "petition", "suit", "case", "t.r.c", "dated", "order",
    "judgement", "bank", "branch", "ltd", "corp", "delhi", "karnataka", "m. p."
]

EXPANDED_EXCLUSIONS = [
    "cbcid", "cid", "ats", "stf", "nia", "cbi", "ed", "sit", "sho", "acp", "dsp", "sp",
    "police", "judicature", "tribunal", "bench", "republic", "government", "ministry",
    "article", "section", "sec", "act", "clause", "sub-section", "rule", "order", "ipc", "crpc",
    "appellant", "respondent", "petitioner", "plaintiff", "defendant", "counsel", "advocate",
    "hyderabad", "cyberabad", "secunderabad", "telangana", "andhra", "delhi", "mumbai",
    "bengaluru", "kolkata", "chennai", "gujarat", "maharashtra", "karnataka", "punjab",
    "ranga reddy", "banjara hills", "taluk", "taluka", "district"
]

LEGAL_ARTICLE_REGEX = re.compile(r"\b(article|section|sec|act|order|rule)\s+\d+", re.IGNORECASE)
CASE_CITATION_REGEX = re.compile(r"^\s*(?:no\.\s*)?\d+[\d\s./():-]*$|\b(?:19|20)\d{2}\b", re.IGNORECASE)

METADATA_REGEX = re.compile(
    r"(\b\d{1,2}(?:st|nd|rd|th)?\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*[\s,]+\d{2,4}\b)|"
    r"(\b(?:19|20)\d{2}\b)|(^[\d\s\.\-/\(\):]+$)",
    re.IGNORECASE,
)

EXCLUDED_ENTITY_TYPES = ["COURT", "LEGAL_SECTION", "GOVT_BODY", "INSTITUTION", "BANK", "LOCATION"]

LEGAL_STOPWORDS = {
    "FIRST INFORMATION REPORT", "FIR", "SECTION", "CRPC", "IPC", "IT ACT",
    "POLICE STATION", "CYBER CRIME", "COMPLAINANT", "DETAILS", "INCIDENT",
    "NARRATIVE", "INVESTIGATION", "OFFICER", "PRELIMINARY", "INFORMATION",
    "UNDER", "BANK", "CRIME", "UNION OF INDIA", "CONSTITUTION OF INDIA",
    "HIGH COURT", "SUPREME COURT", "JUDICATURE", "STATE OF", "APPELLANT", "RESPONDENT"
}
COMMON_NOUNS = {
    "the", "this", "that", "with", "from", "into", "under", "against", "near",
    "incident", "details", "information", "crime", "bank", "police", "report"
}

ACCOUNT_RE = re.compile(r"\b\d{9,18}\b")
PHONE_RE = re.compile(r"(?:\+91|91)?[-\s]?[6-9]\d{9}\b")
CURRENCY_RE = re.compile(r"(?:Rs\.?|INR|₹)\s*[\d,]+", re.IGNORECASE)
TITLE_CASE_NAME_RE = re.compile(r"\b[A-Z][a-z]+(?:\s+[A-Z][a-z]+)+\b")
NAME_PREFIX_RE = re.compile(
    r"(?:(?i:Mr\.?|Ms\.?|Mrs\.?|identified\s+as|alias|held\s+by|associate|suspect|complainant))"
    r"\s*[:,-]?\s*(?P<name>[A-Z][a-z]+(?:\s+[A-Z][a-z]+)+)",
)


def is_valid_human_suspect(node_data: dict) -> bool:
    return is_strictly_human_suspect(node_data)


def is_valid_suspect_entity(label: str, entity_type: str = "") -> bool:
    if not label or len(label.strip()) < 3:
        return False
    clean = label.strip().lower()

    if any(term in clean for term in EXCLUDED_TERMS):
        return False
    if METADATA_REGEX.search(label):
        return False
    if str(entity_type).upper() in ["COURT", "LEGAL_SECTION", "GOVT_BODY", "INSTITUTION", "METADATA"]:
        return False
    return True


def is_strictly_human_suspect(node_data: dict) -> bool:
    label = str(node_data.get("label", "")).strip()
    entity_type = str(node_data.get("entity_type", "")).upper()
    if len(label) < 3 or len(label) > 45:
        return False
    if entity_type in {"COURT", "LEGAL_SECTION", "GOVT_BODY", "INSTITUTION", "METADATA", "LOCATION", "GPE"}:
        return False

    label_lower = label.lower()
    if any(re.search(r"\b" + re.escape(term) + r"\b", label_lower) for term in EXPANDED_EXCLUSIONS):
        return False
    if LEGAL_ARTICLE_REGEX.search(label) or CASE_CITATION_REGEX.search(label):
        return False
    return True


def _clean_candidate(candidate: str) -> str:
    return re.sub(r"\s+", " ", candidate.strip(" \t\r\n,.;:()[]{}\"'"))


def _is_legal_stopword(candidate: str) -> bool:
    normalized = _clean_candidate(candidate).upper()
    return not normalized or normalized in LEGAL_STOPWORDS or normalized.startswith("SECTION ")


def extract_fir_entities(text: str) -> tuple[list[str], list[str]]:
    """Extract useful identifiers and person names while rejecting FIR boilerplate."""
    candidates = []
    phone_matches = list(PHONE_RE.finditer(text))
    candidates.extend(match.group(0) for match in phone_matches)
    candidates.extend(
        match.group(0)
        for match in ACCOUNT_RE.finditer(text)
        if not any(match.start() < phone.end() and phone.start() < match.end() for phone in phone_matches)
    )
    candidates.extend(match.group(0) for match in CURRENCY_RE.finditer(text))
    prefixed_names = list(NAME_PREFIX_RE.finditer(text))
    candidates.extend(match.group("name") for match in prefixed_names)
    if not prefixed_names:
        candidates.extend(TITLE_CASE_NAME_RE.findall(text))

    entities = []
    amounts = []
    seen = set()
    for raw_candidate in candidates:
        candidate = _clean_candidate(raw_candidate)
        normalized = candidate.casefold()
        if _is_legal_stopword(candidate) or normalized in COMMON_NOUNS or normalized in seen:
            continue
        seen.add(normalized)
        if CURRENCY_RE.fullmatch(candidate):
            amounts.append(candidate)
        else:
            entities.append(candidate)
    return entities[:20], amounts[:20]

# Initialize live inference engine
engine = FIRAnalysisEngine()

@asynccontextmanager
async def lifespan(app: FastAPI):
    # 1. Startup: Load compressed JSON directly into memory
    data_path = os.path.join("data", "task2_network_intelligence.json.gz")
    fallback_path = os.path.join("data", "task2_network_intelligence.json")
    
    if os.path.exists(data_path):
        print(f"Loading intelligence from {data_path}...")
        with gzip.open(data_path, "rt", encoding="utf-8") as f:
            raw_data = json.load(f)
    elif os.path.exists(fallback_path):
        print(f"Loading intelligence from {fallback_path}...")
        with open(fallback_path, "r", encoding="utf-8") as f:
            raw_data = json.load(f)
    else:
        raise FileNotFoundError("Missing network intelligence file in data/ folder!")

    GRAPH_DB["nodes"] = raw_data.get("nodes", [])
    GRAPH_DB["edges"] = raw_data.get("edges", [])
    GRAPH_DB["predicted_links"] = raw_data.get("predicted_links", [])

    # 2. Build fast indexed lookups
    print("Indexing graph nodes and adjacency lists...")
    for n in GRAPH_DB["nodes"]:
        node_id = str(n["data"]["id"])
        GRAPH_DB["node_lookup"][node_id] = n
        GRAPH_DB["adjacency"][node_id] = {"recorded": set(), "predicted": set()}

    for e in GRAPH_DB["edges"]:
        u, v = str(e["data"]["source"]), str(e["data"]["target"])
        if u in GRAPH_DB["adjacency"]: 
            GRAPH_DB["adjacency"][u]["recorded"].add(v)
        if v in GRAPH_DB["adjacency"]: 
            GRAPH_DB["adjacency"][v]["recorded"].add(u)

    for p in GRAPH_DB["predicted_links"]:
        u, v = str(p["data"]["source"]), str(p["data"]["target"])
        if u in GRAPH_DB["adjacency"]: 
            GRAPH_DB["adjacency"][u]["predicted"].add(v)
        if v in GRAPH_DB["adjacency"]: 
            GRAPH_DB["adjacency"][v]["predicted"].add(u)

    print(f"Server ready with {len(GRAPH_DB['nodes'])} nodes and {len(GRAPH_DB['edges'])} edges.")
    yield
    # Shutdown cleanup
    GRAPH_DB.clear()

app = FastAPI(
    title="Criminal Syndicate Intelligence API",
    description="Backend API serving NLP-extracted entities, GNN-predicted covert ties, graph centrality, and live FIR upload intelligence.",
    version="1.0.0",
    lifespan=lifespan
)

# Enable CORS for React / Vite frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ==========================================
# 1. CORE GRAPH & EXPLORATION ENDPOINTS
# ==========================================

@app.get("/api/health")
def health_check():
    return {"status": "online", "total_nodes": len(GRAPH_DB["nodes"])}

@app.get("/api/search")
def search_entities(q: str = Query(..., min_length=1), limit: int = 15):
    """Search for suspects, organizations, or locations by name."""
    query = q.lower()
    matches = [
        n for n in GRAPH_DB["nodes"]
        if query in n["data"]["label"].lower()
    ]
    return matches[:limit]

@app.get("/api/top-masterminds")
def get_top_masterminds(limit: int = 15):
    """Retrieve top syndicates and key kingpins ranked by PageRank."""
    valid_suspects = [
        n for n in GRAPH_DB["nodes"]
        if is_valid_human_suspect(n.get("data", {}))
    ]
    return sorted(
        valid_suspects,
        key=lambda x: x["data"].get("pagerank", 0),
        reverse=True
    )[:limit]


@app.get("/api/key-brokers")
def get_key_brokers(limit: int = 15):
    """Find genuine boundary spanners by betweenness relative to degree."""
    valid_suspects = [
        n for n in GRAPH_DB["nodes"]
        if is_strictly_human_suspect(n.get("data", {}))
    ]

    def bridge_score(node):
        degree = max(1, node["data"].get("degree", 1))
        betweenness = node["data"].get("betweenness", 0)
        return betweenness / (degree ** 0.5)

    return sorted(
        valid_suspects,
        key=bridge_score,
        reverse=True
    )[:limit]

@app.get("/api/subgraph/{node_id}", response_model=SubgraphResponse)
def get_subgraph(node_id: str, include_predicted: bool = True):
    """Retrieve the immediate ego-network (1-hop) for an entity to render on Cytoscape.js."""
    if node_id not in GRAPH_DB["node_lookup"]:
        raise HTTPException(status_code=404, detail="Entity ID not found")

    neighbor_ids = set(GRAPH_DB["adjacency"][node_id]["recorded"])
    if include_predicted:
        neighbor_ids.update(GRAPH_DB["adjacency"][node_id]["predicted"])

    clean_neighbors = [
        GRAPH_DB["node_lookup"][neighbor_id]
        for neighbor_id in neighbor_ids
        if neighbor_id in GRAPH_DB["node_lookup"]
        and is_strictly_human_suspect(GRAPH_DB["node_lookup"][neighbor_id].get("data", {}))
    ]
    clean_neighbors.sort(
        key=lambda node: (
            node["data"].get("pagerank", 0) + node["data"].get("betweenness", 0)
        ),
        reverse=True,
    )
    target_node_ids = {node_id} | {str(node["data"]["id"]) for node in clean_neighbors[:20]}

    # 3. Filter nodes
    subgraph_nodes = [GRAPH_DB["node_lookup"][nid] for nid in target_node_ids if nid in GRAPH_DB["node_lookup"]]

    # 4. Filter edges occurring within this neighborhood
    subgraph_edges = [
        e for e in GRAPH_DB["edges"]
        if str(e["data"]["source"]) in target_node_ids and str(e["data"]["target"]) in target_node_ids
    ]
    
    subgraph_predicted = []
    if include_predicted:
        subgraph_predicted = [
            p for p in GRAPH_DB["predicted_links"]
            if str(p["data"]["source"]) in target_node_ids and str(p["data"]["target"]) in target_node_ids
        ]

    return {
        "nodes": subgraph_nodes,
        "edges": subgraph_edges,
        "predicted_links": subgraph_predicted
    }

# ==========================================
# 2. LIVE FIR UPLOAD & INFERENCE ENDPOINT
# ==========================================

@app.post("/api/analyze-fir")
async def analyze_fir(file: UploadFile = File(...)):
    """
    Accepts an uploaded FIR (PDF or TXT), extracts entity mentions,
    and runs GNN link prediction against the master crime syndicate network.
    """
    content = await file.read()
    
    # 1. Parse text from PDF or plain TXT
    if file.filename.lower().endswith(".pdf"):
        reader = PdfReader(io.BytesIO(content))
        text = " ".join([page.extract_text() or "" for page in reader.pages])
    else:
        text = content.decode("utf-8", errors="ignore")

    if not text.strip():
        raise HTTPException(status_code=400, detail="Could not extract text from the uploaded file.")

    # 2. Extract identifiers and names, keeping amounts separate from graph entities.
    extracted_suspects, extracted_amounts = extract_fir_entities(text)

    if not extracted_suspects:
        return {
            "filename": file.filename,
            "extracted_entities": [],
            "extracted_amounts": extracted_amounts,
            "predicted_covert_links": [],
            "preview_text": text[:350] + ("..." if len(text) > 350 else "")
        }

    # 3. Infer only against new identifiers and keep the response intentionally small.
    graph_labels = {n["data"].get("label", "").casefold() for n in GRAPH_DB["nodes"]}
    new_suspects = [name for name in extracted_suspects if name.casefold() not in graph_labels]
    predicted_links = engine.predict_new_suspect_links(
        new_suspects,
        GRAPH_DB["nodes"],
        top_k_hubs=15
    )
    predicted_links = sorted(
        predicted_links,
        key=lambda link: link.get("confidence", 0),
        reverse=True,
    )[:5]

    return {
        "filename": file.filename,
        "extracted_entities": extracted_suspects,
        "extracted_amounts": extracted_amounts,
        "predicted_covert_links": predicted_links,
        "preview_text": text[:350] + ("..." if len(text) > 350 else "")
    }