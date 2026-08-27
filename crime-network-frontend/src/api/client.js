import axios from "axios";
import { MOCK_HEALTH, MOCK_TOP_MASTERMINDS, MOCK_SEARCH, MOCK_SUBGRAPH, MOCK_FIR_RESULT } from "../utils/mockData";

export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000";

const http = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
});

/**
 * Every call below falls back to realistic mock data if the live FastAPI
 * backend at API_BASE_URL is unreachable, so the UI always renders something
 * meaningful for demoing/dev without the backend running.
 */

async function safeGet(path, params, mockFallback, mockDelay = 250) {
  try {
    const res = await http.get(path, { params });
    return { data: res.data, offline: false };
  } catch (err) {
    await new Promise((r) => setTimeout(r, mockDelay));
    return { data: mockFallback, offline: true, error: err };
  }
}

export async function fetchHealth() {
  return safeGet("/api/health", undefined, MOCK_HEALTH, 150);
}

export async function searchEntities(query, limit = 12) {
  if (!query || !query.trim()) return { data: [], offline: false };
  const fallback = MOCK_SEARCH(query, limit);
  return safeGet("/api/search", { q: query, limit }, fallback);
}

export async function fetchTopMasterminds(limit = 15) {
  return safeGet("/api/top-masterminds", { limit }, MOCK_TOP_MASTERMINDS(limit));
}

export async function fetchKeyBrokers(limit = 15) {
  const fallback = MOCK_TOP_MASTERMINDS(limit).sort(
    (a, b) => (b.data.betweenness || 0) - (a.data.betweenness || 0)
  );
  return safeGet("/api/key-brokers", { limit }, fallback);
}

export async function fetchSubgraph(nodeId, includePredicted = true) {
  const fallback = MOCK_SUBGRAPH(nodeId, includePredicted);
  return safeGet(`/api/subgraph/${encodeURIComponent(nodeId)}`, { include_predicted: includePredicted }, fallback);
}

export async function analyzeFIR(file, onProgress) {
  const form = new FormData();
  form.append("file", file);
  try {
    const res = await http.post("/api/analyze-fir", form, {
      headers: { "Content-Type": "multipart/form-data" },
      onUploadProgress: (evt) => {
        if (onProgress && evt.total) {
          onProgress(Math.round((evt.loaded / evt.total) * 100));
        }
      },
    });
    return { data: res.data, offline: false };
  } catch (err) {
    // Simulate progress + latency so the UI still demonstrates the flow offline
    if (onProgress) {
      for (const p of [20, 45, 70, 90, 100]) {
        await new Promise((r) => setTimeout(r, 180));
        onProgress(p);
      }
    }
    return { data: MOCK_FIR_RESULT(file?.name), offline: true, error: err };
  }
}

export default http;
