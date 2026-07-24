require("dotenv").config();
const express = require("express");
const cors = require("cors");
const path = require("path");
const { GoogleGenerativeAI } = require("@google/generative-ai");
const Groq = require("groq-sdk");

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json({ limit: "10mb" }));

const geminiKey = process.env.GEMINI_API_KEY;
const groqKey = process.env.GROQ_API_KEY;

if (!geminiKey && !groqKey) {
  console.error("FATAL: Set at least one of GEMINI_API_KEY or GROQ_API_KEY in .env");
  process.exit(1);
}

const genAI = geminiKey ? new GoogleGenerativeAI(geminiKey) : null;
const groq = groqKey ? new Groq({ apiKey: groqKey }) : null;

let activeProvider = groqKey ? "groq" : "gemini";
let activeModel = groqKey ? "llama-3.3-70b-versatile" : "gemini-2.0-flash-lite";

function isQuotaError(err) {
  const msg = (err.message || "").toLowerCase();
  return msg.includes("429") || msg.includes("quota") || msg.includes("rate limit");
}

const PROMPTS = {
  summarize: `You are a helpful study assistant. Summarize the following study notes into a clear, concise summary that a student can use for quick revision. Focus on key concepts, definitions, and important points. Use bullet points where appropriate.`,
  quiz: `You are an expert quiz maker for students. Based on the following study notes, generate exactly 5 high-quality multiple-choice questions.

Rules for creating questions:
- Mix difficulty levels: 2 easy recall, 2 medium comprehension, 1 hard application/analysis
- Each question must test understanding, not just memorization
- The correct answer must be unambiguous
- Distractors (wrong options) must be plausible — related to the topic but clearly incorrect
- Questions should cover different parts of the notes, not just the first paragraph
- Vary question formats: "Which...", "What is the primary...", "According to...", "Why...", "How..."

Return ONLY valid JSON in this exact format, no markdown, no code fences:
{
  "questions": [
    {
      "question": "Question text here?",
      "options": {
        "A": "Option A text",
        "B": "Option B text",
        "C": "Option C text",
        "D": "Option D text"
      },
      "correct": "A"
    }
  ]
}`,
};

async function callGemini(prompt) {
  if (!genAI) throw new Error("Gemini not configured");
  const model = genAI.getGenerativeModel({ model: "gemini-2.0-flash-lite" });
  return model.generateContent(prompt);
}

async function callGeminiStream(prompt) {
  if (!genAI) throw new Error("Gemini not configured");
  const model = genAI.getGenerativeModel({ model: "gemini-2.0-flash-lite" });
  return model.generateContentStream(prompt);
}

async function callGroq(prompt) {
  if (!groq) throw new Error("Groq not configured");
  return groq.chat.completions.create({
    messages: [{ role: "user", content: prompt }],
    model: "llama-3.3-70b-versatile",
    temperature: 0.7,
    max_tokens: 2048,
    stream: false,
  });
}

async function callGroqStream(prompt) {
  if (!groq) throw new Error("Groq not configured");
  return groq.chat.completions.create({
    messages: [{ role: "user", content: prompt }],
    model: "llama-3.3-70b-versatile",
    temperature: 0.7,
    max_tokens: 2048,
    stream: true,
  });
}

// ── Health check ──────────────────────────────────────────────
app.get("/api/health", (_req, res) => {
  res.json({
    status: "ok",
    provider: activeProvider,
    model: activeModel,
    available: { gemini: !!geminiKey, groq: !!groqKey },
  });
});

// ── Summarize (streaming) ─────────────────────────────────────
app.post("/api/summarize", async (req, res) => {
  const { notes } = req.body;

  if (!notes || !notes.trim()) {
    return res.status(400).json({ error: "Please provide study notes to summarize." });
  }

  const prompt = `${PROMPTS.summarize}\n\nStudy Notes:\n${notes}`;

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders();

  const errors = [];

  // Try Groq first (more reliable free tier), then Gemini
  const providers = [
    { name: "groq", stream: callGroqStream, enabled: !!groqKey },
    { name: "gemini", stream: callGeminiStream, enabled: !!geminiKey },
  ];

  for (const provider of providers) {
    if (!provider.enabled) continue;
    try {
      const stream = await provider.stream(prompt);

      if (provider.name === "groq") {
        for await (const chunk of stream) {
          const text = chunk.choices[0]?.delta?.content;
          if (text) res.write(`data: ${JSON.stringify({ text })}\n\n`);
        }
      } else {
        for await (const chunk of stream) {
          try {
            const text = chunk.text();
            if (text) res.write(`data: ${JSON.stringify({ text })}\n\n`);
          } catch {}
        }
      }

      activeProvider = provider.name;
      res.write("data: [DONE]\n\n");
      res.end();
      return;
    } catch (err) {
      console.error(`${provider.name} summarize error:`, err.message);
      errors.push(`${provider.name}: ${err.message}`);
      if (isQuotaError(err)) continue;
      break;
    }
  }

  const msg = errors.length > 0
    ? "All providers failed. " + errors.join("; ")
    : "No API providers configured.";
  console.error("Summarize failed:", msg);
  if (!res.headersSent) {
    res.status(500).json({ error: msg });
  } else {
    res.write(`data: ${JSON.stringify({ error: msg })}\n\n`);
    res.write("data: [DONE]\n\n");
    res.end();
  }
});

// ── Quiz (structured JSON) ────────────────────────────────────
app.post("/api/quiz", async (req, res) => {
  const { notes } = req.body;

  if (!notes || !notes.trim()) {
    return res.status(400).json({ error: "Please provide study notes to generate a quiz." });
  }

  const prompt = `${PROMPTS.quiz}\n\nStudy Notes:\n${notes}`;
  const errors = [];

  const providers = [
    { name: "groq", fn: callGroq, enabled: !!groqKey },
    { name: "gemini", fn: callGemini, enabled: !!geminiKey },
  ];

  for (const provider of providers) {
    if (!provider.enabled) continue;
    try {
      let rawText;
      if (provider.name === "groq") {
        const result = await provider.fn(prompt);
        rawText = result.choices[0].message.content.trim();
      } else {
        const result = await provider.fn(prompt);
        rawText = result.response.text().trim();
      }

      const jsonMatch = rawText.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        console.error(`${provider.name} quiz parse failed. Raw:`, rawText);
        errors.push(`${provider.name}: Failed to parse JSON from response`);
        continue;
      }

      activeProvider = provider.name;
      res.json(JSON.parse(jsonMatch[0]));
      return;
    } catch (err) {
      console.error(`${provider.name} quiz error:`, err.message);
      errors.push(`${provider.name}: ${err.message}`);
      if (isQuotaError(err)) continue;
      break;
    }
  }

  const msg = errors.length > 0
    ? "All providers failed. " + errors.join("; ")
    : "No API providers configured.";
  res.status(500).json({ error: msg });
});

// ── Serve React build in production ───────────────────────────
if (process.env.NODE_ENV === "production") {
  app.use(express.static(path.join(__dirname, "client", "build")));
  app.get("*", (_req, res) => {
    res.sendFile(path.join(__dirname, "client", "build", "index.html"));
  });
}

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT} | provider: ${activeProvider} | model: ${activeModel}`);
});
