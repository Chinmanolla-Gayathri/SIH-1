// Thin client for Google's Gemini generateContent REST API, used to power
// the AI Copilot's natural-language -> Cypher/GraphRAG-style translation.
// If no API key is configured, callers should fall back to the local
// rule-based simulator in utils/copilotEngine.js — this module never throws
// for a missing key, it simply reports itself unavailable.

const GEMINI_API_KEY = import.meta.env.VITE_GEMINI_API_KEY || "";
const GEMINI_MODEL = import.meta.env.VITE_GEMINI_MODEL || "gemini-2.0-flash";

export function isGeminiConfigured() {
  return Boolean(GEMINI_API_KEY && GEMINI_API_KEY.trim().length > 10);
}

const SYSTEM_INSTRUCTIONS = `You are the GraphRAG query-planning core of KAVACH-NET, a criminal
intelligence network analysis console. You translate an investigator's plain-English question
into a structured JSON "graph query plan" over a property graph of entities (PERSON, ORG,
LOCATION, BANK_ACCOUNT) connected by RECORDED_CO_OCCURRENCE edges (verified) and
PREDICTED_COVERT_LINK edges (GNN-inferred, with a confidence score).

Respond with ONLY minified JSON, no prose, no markdown fences, matching this schema:
{
  "cypher": "string - a plausible Cypher query representing the request",
  "intent": "string - one of SEARCH_ENTITY | EGO_NETWORK | TOP_RANKED | FILTER_CONFIDENCE | SHORTEST_PATH | CLUSTER_FILTER | GENERAL",
  "target_label": "string or null - the primary entity name mentioned, if any",
  "cluster": "number or null - a syndicate cluster id 0-4 if mentioned",
  "min_confidence": "number or null - 0..1 threshold if the user mentions a confidence/likelihood filter",
  "limit": "number or null - a result count if mentioned",
  "explanation": "string - one or two sentences, written for an investigator, explaining what this query surfaces and why it's relevant"
}
Always return valid JSON only.`;

/**
 * Ask Gemini to translate a natural-language investigator prompt into a
 * structured graph query plan. Returns null if Gemini is not configured or
 * the request fails, so the caller can fall back gracefully.
 */
export async function planGraphQueryWithGemini(userPrompt, graphContext = {}) {
  if (!isGeminiConfigured()) return null;

  const contextBlurb = `Current graph context: ${graphContext.totalNodes ?? "unknown"} total nodes loaded, ` +
    `active selection: ${graphContext.selectedLabel ?? "none"}.`;

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${GEMINI_API_KEY}`;

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM_INSTRUCTIONS }] },
        contents: [
          {
            role: "user",
            parts: [{ text: `${contextBlurb}\nInvestigator query: "${userPrompt}"` }],
          },
        ],
        generationConfig: {
          temperature: 0.2,
          responseMimeType: "application/json",
        },
      }),
    });

    if (!res.ok) return null;
    const data = await res.json();
    const text = data?.candidates?.[0]?.content?.parts?.map((p) => p.text).join("") ?? "";
    const cleaned = text.replace(/```json|```/g, "").trim();
    return JSON.parse(cleaned);
  } catch (err) {
    console.warn("Gemini planning failed, falling back to local simulator:", err);
    return null;
  }
}
