import React, { createContext, useContext, useReducer, useCallback, useMemo } from "react";
import { fetchHealth, fetchSubgraph } from "../api/client";

const GraphContext = createContext(null);

const initialState = {
  health: { status: "connecting", total_nodes: 0 },
  apiOffline: false,
  nodes: [],
  edges: [],
  predictedLinks: [],
  selectedNodeId: null,
  showPredicted: true,
  activeClusterFilter: null, // null = all clusters
  loading: false,
  lastAction: null, // human-readable trace of last operation, for the top bar
  newlyInjectedIds: [], // ids to render with the pulsing gold ingestion ring
  rightTab: "inspector", // 'inspector' | 'ingestion' | 'copilot'
  drawerOpen: true,
};

function mergeUnique(existing, incoming, keyFn) {
  const map = new Map(existing.map((item) => [keyFn(item), item]));
  incoming.forEach((item) => map.set(keyFn(item), item));
  return Array.from(map.values());
}

function reducer(state, action) {
  switch (action.type) {
    case "SET_HEALTH":
      return { ...state, health: action.payload.data, apiOffline: action.payload.offline };
    case "SET_LOADING":
      return { ...state, loading: action.payload };
    case "LOAD_SUBGRAPH": {
      const { nodes, edges, predicted_links } = action.payload;
      return {
        ...state,
        nodes: mergeUnique(state.nodes, nodes, (n) => n.data.id),
        edges: mergeUnique(state.edges, edges, (e) => `${e.data.source}->${e.data.target}->${e.data.type}`),
        predictedLinks: mergeUnique(
          state.predictedLinks,
          predicted_links,
          (p) => `${p.data.source}->${p.data.target}`
        ),
        loading: false,
      };
    }
    case "REPLACE_GRAPH":
      return {
        ...state,
        nodes: action.payload.nodes,
        edges: action.payload.edges,
        predictedLinks: action.payload.predictedLinks,
      };
    case "SELECT_NODE":
      return { ...state, selectedNodeId: action.payload, rightTab: "inspector", drawerOpen: true };
    case "TOGGLE_PREDICTED":
      return { ...state, showPredicted: !state.showPredicted };
    case "SET_CLUSTER_FILTER":
      return { ...state, activeClusterFilter: action.payload };
    case "SET_LAST_ACTION":
      return { ...state, lastAction: action.payload };
    case "INJECT_ENTITIES": {
      const { nodes, edges, predicted_links, injectedIds } = action.payload;
      return {
        ...state,
        nodes: mergeUnique(state.nodes, nodes, (n) => n.data.id),
        edges: mergeUnique(state.edges, edges, (e) => `${e.data.source}->${e.data.target}->${e.data.type}`),
        predictedLinks: mergeUnique(
          state.predictedLinks,
          predicted_links,
          (p) => `${p.data.source}->${p.data.target}`
        ),
        newlyInjectedIds: injectedIds,
      };
    }
    case "CLEAR_INJECTED":
      return { ...state, newlyInjectedIds: [] };
    case "SET_RIGHT_TAB":
      return { ...state, rightTab: action.payload, drawerOpen: true };
    case "TOGGLE_DRAWER":
      return { ...state, drawerOpen: !state.drawerOpen };
    default:
      return state;
  }
}

export function GraphProvider({ children }) {
  const [state, dispatch] = useReducer(reducer, initialState);

  const refreshHealth = useCallback(async () => {
    const result = await fetchHealth();
    dispatch({ type: "SET_HEALTH", payload: result });
  }, []);

  const loadEgoNetwork = useCallback(async (nodeId) => {
    dispatch({ type: "SET_LOADING", payload: true });
    dispatch({ type: "SELECT_NODE", payload: nodeId });
    const { data } = await fetchSubgraph(nodeId, true);
    dispatch({ type: "LOAD_SUBGRAPH", payload: data });
    dispatch({ type: "SET_LAST_ACTION", payload: `Loaded ego-network for entity #${nodeId}` });
  }, []);

  const selectedNode = useMemo(
    () => state.nodes.find((n) => n.data.id === String(state.selectedNodeId)) || null,
    [state.nodes, state.selectedNodeId]
  );

  const value = useMemo(
    () => ({
      state,
      dispatch,
      refreshHealth,
      loadEgoNetwork,
      selectedNode,
    }),
    [state, refreshHealth, loadEgoNetwork, selectedNode]
  );

  return <GraphContext.Provider value={value}>{children}</GraphContext.Provider>;
}

export function useGraph() {
  const ctx = useContext(GraphContext);
  if (!ctx) throw new Error("useGraph must be used within a GraphProvider");
  return ctx;
}
