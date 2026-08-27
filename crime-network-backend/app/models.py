from typing import List, Optional
from pydantic import BaseModel

class NodeData(BaseModel):
    id: str
    label: str
    entity_type: str
    syndicate_cluster: int
    pagerank: float
    betweenness: float
    degree: int

class Node(BaseModel):
    data: NodeData

class EdgeData(BaseModel):
    source: str
    target: str
    type: str

class Edge(BaseModel):
    data: EdgeData

class PredictedEdgeData(BaseModel):
    source: str
    target: str
    confidence: float
    type: str

class PredictedEdge(BaseModel):
    data: PredictedEdgeData

class SubgraphResponse(BaseModel):
    nodes: List[Node]
    edges: List[Edge]
    predicted_links: List[PredictedEdge]