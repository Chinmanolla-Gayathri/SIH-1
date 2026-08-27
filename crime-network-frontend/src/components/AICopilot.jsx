import React, { useState, useRef, useEffect } from "react";
import { Bot, Send, Terminal, Sparkles, User2 } from "lucide-react";
import { useGraph } from "../context/GraphContext.jsx";
import { isGeminiConfigured, planGraphQueryWithGemini } from "../api/gemini.js";
import { localPlanGraphQuery, executePlanAgainstGraph } from "../utils/copilotEngine.js";

const QUICK_PROMPTS = [
  "Show Top 5 Kingpins in Syndicate #3",
  "Trace shortest path between Suspect A and Mule Hub B",
  "Highlight all predicted covert connections above 85% confidence",
];

function Message({ role, children }) {
  const isUser = role === "user";
  return (
    <div className={`flex gap-2.5 ${isUser ? "flex-row-reverse" : ""}`}>
      <div
        className={`w-6 h-6 rounded-md flex items-center justify-center shrink-0 mt-0.5 ${
          isUser ? "bg-slate-700" : "bg-cyanaccent/15 border border-cyanaccent/40"
        }`}
      >
        {isUser ? <User2 size={12} className="text-slate-300" /> : <Bot size={12} className="text-cyanaccent" />}
      </div>
      <div className={`max-w-[85%] rounded-xl px-3 py-2 text-xs leading-relaxed ${
        isUser ? "bg-slate-700/60 text-slate-200" : "panel text-slate-300"
      }`}>
        {children}
      </div>
    </div>
  );
}

export default function AICopilot() {
  const { state, dispatch } = useGraph();
  const [messages, setMessages] = useState([
    {
      role: "assistant",
      content:
        "GraphRAG Copilot online. Ask about masterminds, syndicate clusters, covert-link confidence, or shortest paths between suspects.",
    },
  ]);
  const [input, setInput] = useState("");
  const [thinking, setThinking] = useState(false);
  const scrollRef = useRef(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, thinking]);

  const runQuery = async (prompt) => {
    if (!prompt.trim() || thinking) return;
    setMessages((m) => [...m, { role: "user", content: prompt }]);
    setInput("");
    setThinking(true);

    let plan = null;
    if (isGeminiConfigured()) {
      plan = await planGraphQueryWithGemini(prompt, {
        totalNodes: state.nodes.length,
        selectedLabel: state.selectedNodeId ? "active selection" : null,
      });
    }
    if (!plan) plan = localPlanGraphQuery(prompt);

    const { resultNodes, resultEdges, resultPredicted, summaryCount } = executePlanAgainstGraph(plan, {
      nodes: state.nodes,
      edges: state.edges,
      predictedLinks: state.predictedLinks,
    });

    if (resultNodes.length) {
      dispatch({
        type: "REPLACE_GRAPH",
        payload: { nodes: resultNodes, edges: resultEdges, predictedLinks: resultPredicted },
      });
      dispatch({ type: "SET_LAST_ACTION", payload: `Copilot: ${plan.intent} → ${summaryCount} result(s)` });
    }

    setThinking(false);
    setMessages((m) => [
      ...m,
      {
        role: "assistant",
        content: (
          <div className="space-y-2">
            <p>{plan.explanation}</p>
            <div className="bg-obsidian/70 rounded-md p-2 border border-slate-700/50">
              <div className="flex items-center gap-1.5 text-[10px] text-cyanaccent mono-label mb-1">
                <Terminal size={10} /> CYPHER
              </div>
              <pre className="whitespace-pre-wrap text-[10px] text-slate-400 mono-label">{plan.cypher}</pre>
            </div>
            {resultNodes.length > 0 ? (
              <p className="text-[11px] text-glow">✓ Rendered {resultNodes.length} matching entities on canvas.</p>
            ) : (
              <p className="text-[11px] text-amber">
                No entities in the currently loaded graph matched this query — try loading a broader ego-network first.
              </p>
            )}
          </div>
        ),
      },
    ]);
  };

  return (
    <div className="flex flex-col h-full">
      <div className="px-4 pt-4 pb-2">
        <h3 className="mono-label text-[11px] text-slate-400 tracking-wider mb-2 flex items-center gap-1.5">
          <Sparkles size={12} className="text-cyanaccent" /> AI COPILOT / GRAPHRAG
        </h3>
        <div className="flex flex-wrap gap-1.5">
          {QUICK_PROMPTS.map((p) => (
            <button
              key={p}
              onClick={() => runQuery(p)}
              className="text-[10px] px-2 py-1 rounded-md bg-slate-800/70 border border-slate-700 text-slate-400 hover:border-cyanaccent hover:text-cyanaccent transition-colors"
            >
              {p}
            </button>
          ))}
        </div>
        {!isGeminiConfigured() && (
          <p className="text-[10px] text-slate-600 mt-2 italic">
            Running on local rule-based simulator. Set VITE_GEMINI_API_KEY to enable live Gemini reasoning.
          </p>
        )}
      </div>

      <div ref={scrollRef} className="flex-1 overflow-y-auto scrollbar-thin px-4 py-2 space-y-3">
        {messages.map((m, i) => (
          <Message key={i} role={m.role}>
            {m.content}
          </Message>
        ))}
        {thinking && (
          <Message role="assistant">
            <span className="inline-flex gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-cyanaccent animate-bounce [animation-delay:-0.3s]" />
              <span className="w-1.5 h-1.5 rounded-full bg-cyanaccent animate-bounce [animation-delay:-0.15s]" />
              <span className="w-1.5 h-1.5 rounded-full bg-cyanaccent animate-bounce" />
            </span>
          </Message>
        )}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          runQuery(input);
        }}
        className="p-3 border-t border-slate-700/40 flex items-center gap-2"
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask the GraphRAG copilot…"
          className="flex-1 bg-obsidian border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-cyanaccent transition-colors"
        />
        <button
          type="submit"
          disabled={thinking}
          className="p-2 rounded-lg bg-cyanaccent/15 border border-cyanaccent/40 text-cyanaccent hover:bg-cyanaccent/25 transition-colors disabled:opacity-40"
        >
          <Send size={14} />
        </button>
      </form>
    </div>
  );
}
