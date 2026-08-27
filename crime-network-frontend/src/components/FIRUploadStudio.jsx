import React, { useState, useCallback, useRef } from "react";
import { UploadCloud, FileText, Loader2, Sparkles, Link2, CheckCircle2, AlertTriangle } from "lucide-react";
import { useGraph } from "../context/GraphContext.jsx";
import { analyzeFIR } from "../api/client.js";

function slugId(name) {
  return `fir-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${Math.floor(Math.random() * 9000 + 1000)}`;
}

export default function FIRUploadStudio() {
  const { state, dispatch } = useGraph();
  const [dragActive, setDragActive] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const inputRef = useRef(null);

  const handleFiles = useCallback(
    async (fileList) => {
      const file = fileList?.[0];
      if (!file) return;
      const ok = /\.(pdf|txt|csv)$/i.test(file.name);
      if (!ok) {
        setError("Unsupported file type. Please upload a .pdf, .txt (FIR) or .csv (CDR) file.");
        return;
      }
      setError(null);
      setResult(null);
      setUploading(true);
      setProgress(0);

      const { data, offline } = await analyzeFIR(file, setProgress);
      setUploading(false);
      setResult({ ...data, offline });

      // Inject newly extracted entities into the live graph
      const newNodeIds = [];
      const newNodes = data.extracted_entities.map((name) => {
        const id = slugId(name);
        newNodeIds.push(id);
        return {
          data: {
            id,
            label: name,
            entity_type: /account|bank|mule|^\d{9,18}$|^(?:\+91|91)[-\s]?[6-9]\d{9}$/i.test(name)
              ? "BANK_ACCOUNT"
              : /hills|road|nagar|colony|depot/i.test(name)
              ? "LOCATION"
              : "PERSON",
            syndicate_cluster: Math.floor(Math.random() * 5),
            pagerank: 0.0006 + Math.random() * 0.001,
            betweenness: Math.random() * 0.02,
            degree: 1,
          },
        };
      });

      const findExistingByLabel = (label) => state.nodes.find((n) => n.data.label === label);

      const newPredicted = (data.predicted_covert_links || []).map((link) => {
        const sourceNode = newNodes.find((n) => n.data.label === link.source) || findExistingByLabel(link.source);
        const targetNode = findExistingByLabel(link.target) || newNodes.find((n) => n.data.label === link.target);
        return {
          data: {
            source: sourceNode?.data.id || slugId(link.source),
            target: targetNode?.data.id || slugId(link.target),
            confidence: link.confidence,
            type: "PREDICTED_COVERT_LINK",
          },
        };
      });

      dispatch({
        type: "INJECT_ENTITIES",
        payload: { nodes: newNodes, edges: [], predicted_links: newPredicted, injectedIds: newNodeIds },
      });
      dispatch({ type: "SET_LAST_ACTION", payload: `Ingested ${file.name} · ${data.extracted_entities.length} entities extracted` });

      setTimeout(() => dispatch({ type: "CLEAR_INJECTED" }), 6000);
    },
    [dispatch, state.nodes]
  );

  return (
    <div className="p-4 space-y-4 overflow-y-auto scrollbar-thin h-full animate-fade-in">
      <div>
        <h3 className="mono-label text-[11px] text-slate-400 tracking-wider mb-1">FIR / CDR INGESTION</h3>
        <p className="text-xs text-slate-500">
          Upload a First Information Report (PDF/TXT) or Call Detail Records (CSV) to extract entities and run live GNN
          link inference against the syndicate network.
        </p>
      </div>

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragActive(false);
          handleFiles(e.dataTransfer.files);
        }}
        onClick={() => inputRef.current?.click()}
        className={`rounded-xl border-2 border-dashed p-6 text-center cursor-pointer transition-colors ${
          dragActive ? "border-cyanaccent bg-cyanaccent/5" : "border-slate-700 hover:border-slate-600"
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".pdf,.txt,.csv"
          className="hidden"
          onChange={(e) => handleFiles(e.target.files)}
        />
        <UploadCloud size={28} className="mx-auto mb-2 text-cyanaccent" />
        <p className="text-sm text-slate-300">Drag & drop FIR or CDR file here</p>
        <p className="text-[11px] text-slate-500 mt-1">.pdf · .txt · .csv supported</p>
      </div>

      {error && (
        <div className="flex items-center gap-2 text-xs text-amber bg-amber/10 border border-amber/30 rounded-lg px-3 py-2">
          <AlertTriangle size={13} />
          {error}
        </div>
      )}

      {uploading && (
        <div className="panel rounded-lg p-3 space-y-2">
          <div className="flex items-center gap-2 text-xs text-cyanaccent">
            <Loader2 size={13} className="animate-spin" />
            Extracting entities & running GNN inference…
          </div>
          <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden">
            <div className="h-full bg-cyanaccent transition-all duration-200" style={{ width: `${progress}%` }} />
          </div>
        </div>
      )}

      {result && (
        <div className="space-y-3 animate-fade-in">
          <div className="flex items-center gap-2 text-xs text-glow">
            <CheckCircle2 size={14} />
            Extraction complete — {result.filename}
            {result.offline && <span className="text-amber ml-1">(demo data)</span>}
          </div>

          <div className="panel rounded-lg p-3">
            <h4 className="mono-label text-[10px] text-slate-400 mb-2 flex items-center gap-1.5">
              <Sparkles size={11} /> EXTRACTED ENTITIES ({result.extracted_entities.length})
            </h4>
            <div className="flex flex-wrap gap-1.5">
              {result.extracted_entities.map((e, i) => (
                <span
                  key={i}
                  className="text-[11px] px-2 py-1 rounded-md bg-amber/10 border border-amber/30 text-amber"
                >
                  {e}
                </span>
              ))}
            </div>
          </div>

          {result.extracted_amounts?.length > 0 && (
            <div className="panel rounded-lg p-3">
              <h4 className="mono-label text-[10px] text-slate-400 mb-2">AMOUNTS REFERENCED</h4>
              <div className="flex flex-wrap gap-1.5">
                {result.extracted_amounts.map((amount, i) => (
                  <span key={i} className="text-[11px] px-2 py-1 rounded-md bg-slate-800 text-slate-300">
                    {amount}
                  </span>
                ))}
              </div>
            </div>
          )}

          <div className="panel rounded-lg p-3">
            <h4 className="mono-label text-[10px] text-crimson mb-2 flex items-center gap-1.5">
              <Link2 size={11} /> PREDICTED COVERT LINKS ({(result.predicted_covert_links || []).length})
            </h4>
            <div className="space-y-1.5">
              {(result.predicted_covert_links || []).map((link, i) => (
                <div key={i} className="flex items-center justify-between text-xs bg-obsidian/50 rounded-md px-2.5 py-1.5">
                  <span className="text-slate-300 truncate">
                    {link.source} <span className="text-slate-600">→</span> {link.target}
                  </span>
                  <span className="mono-label text-crimson shrink-0 ml-2">{(link.confidence * 100).toFixed(0)}%</span>
                </div>
              ))}
              {(!result.predicted_covert_links || result.predicted_covert_links.length === 0) && (
                <p className="text-[11px] text-slate-600">No high-confidence covert links inferred.</p>
              )}
            </div>
          </div>

          <div className="panel rounded-lg p-3">
            <h4 className="mono-label text-[10px] text-slate-400 mb-1.5 flex items-center gap-1.5">
              <FileText size={11} /> NARRATIVE PREVIEW
            </h4>
            <p className="text-[11px] text-slate-400 leading-relaxed line-clamp-6">{result.preview_text}</p>
          </div>

          <p className="text-[10px] text-slate-600 italic">
            New entities have been injected onto the canvas with a pulsing gold ring for ~6 seconds.
          </p>
        </div>
      )}
    </div>
  );
}
