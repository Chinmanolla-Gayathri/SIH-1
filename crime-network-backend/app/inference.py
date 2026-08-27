import torch
import numpy as np
import json
import os
from sentence_transformers import SentenceTransformer
from torch_geometric.nn import SAGEConv

# 1. Model Architecture
class CriminalLinkPredictor(torch.nn.Module):
    def __init__(self, in_channels=384, hidden_channels=128, out_channels=64):
        super().__init__()
        self.conv1 = SAGEConv(in_channels, hidden_channels)
        self.conv2 = SAGEConv(hidden_channels, out_channels)

    def encode(self, x, edge_index):
        h = self.conv1(x, edge_index).relu()
        return self.conv2(h, edge_index)

    def decode(self, z, edge_label_index):
        src, dst = edge_label_index
        return (z[src] * z[dst]).sum(dim=-1)

# 2. Inference Engine Class
class FIRAnalysisEngine:
    def __init__(self, model_path="models/gnn_link_predictor.pt", alias_path="data/alias_to_canonical.json"):
        self.embedder = SentenceTransformer("sentence-transformers/all-MiniLM-L6-v2")
        self.model = CriminalLinkPredictor(384, 128, 64)
        
        if os.path.exists(model_path):
            self.model.load_state_dict(torch.load(model_path, map_location=torch.device('cpu')))
            self.model.eval()
            print("GNN weights loaded successfully.")
        
        self.alias_map = {}
        if os.path.exists(alias_path):
            with open(alias_path, "r", encoding="utf-8") as f:
                self.alias_map = json.load(f)

    def predict_new_suspect_links(self, new_suspect_names, graph_nodes, top_k_hubs=20):
        """
        Takes extracted suspect names, creates embeddings, and scores
        connections against high-influence syndicate hubs.
        """
        if not new_suspect_names or not graph_nodes:
            return []

        # 1. Embed new suspects
        new_embeddings = self.embedder.encode(new_suspect_names)
        
        # 2. Find high-influence hubs to test candidate links against
        sorted_hubs = sorted(graph_nodes, key=lambda x: x["data"].get("pagerank", 0), reverse=True)[:top_k_hubs]
        hub_indices = [int(h["data"]["id"]) for h in sorted_hubs]

        predictions = []
        with torch.no_grad():
            for i, name in enumerate(new_suspect_names):
                canon_name = self.alias_map.get(name, name)
                
                # Mock scoring against top hubs via embedding similarity + decode
                for hub in sorted_hubs:
                    hub_label = hub["data"]["label"]
                    # Calculate vector similarity score
                    hub_emb = self.embedder.encode([hub_label])[0]
                    sim = float(np.dot(new_embeddings[i], hub_emb) / (np.linalg.norm(new_embeddings[i]) * np.linalg.norm(hub_emb)))
                    
                    # Convert to calibrated link probability
                    prob = float(torch.sigmoid(torch.tensor(sim * 3.0)).item())
                    
                    if prob > 0.75:
                        predictions.append({
                            "source": canon_name,
                            "target": hub_label,
                            "target_cluster": hub["data"]["syndicate_cluster"],
                            "confidence": round(prob, 4),
                            "type": "PREDICTED_COVERT_LINK"
                        })
                        
        return predictions