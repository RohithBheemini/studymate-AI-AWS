require("dotenv").config();
const express = require("express");
const cors = require("cors");
const path = require("path");
const { GoogleGenerativeAI } = require("@google/generative-ai");

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json({ limit: "10mb" }));

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
const MODEL = "gemini-2.0-flash-lite";

// ── Health check ──────────────────────────────────────────────
app.get("/api/health", (_req, res) => {
  res.json({ status: "ok" });
});

// ── Summarize (streaming) ─────────────────────────────────────
app.post("/api/summarize", async (req, res) => {
  const { notes } = req.body;

  if (!notes || !notes.trim()) {
    return res.status(400).json({ error: "Please provide study notes to summarize." });
  }

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders();

  try {
    const model = genAI.getGenerativeModel({ model: MODEL });
    const result = await model.generateContentStream(
      `You are a helpful study assistant. Summarize the following study notes into a clear, concise summary that a student can use for quick revision. Focus on key concepts, definitions, and important points. Use bullet points where appropriate.

Study Notes:
${notes}`
    );

    for await (const chunk of result.stream) {
      const text = chunk.text();
      if (text) {
        res.write(`data: ${JSON.stringify({ text })}\n\n`);
      }
    }

    res.write("data: [DONE]\n\n");
    res.end();
  } catch (err) {
    console.error("Summarize error:", err.message);
    res.write(`data: ${JSON.stringify({ error: err.message })}\n\n`);
    res.end();
  }
});

// ── Quiz (structured JSON) ────────────────────────────────────
app.post("/api/quiz", async (req, res) => {
  const { notes } = req.body;

  if (!notes || !notes.trim()) {
    return res.status(400).json({ error: "Please provide study notes to generate a quiz." });
  }

  try {
    const model = genAI.getGenerativeModel({ model: MODEL });
    const result = await model.generateContent(
      `You are a quiz generator for students. Based on the following study notes, generate exactly 5 multiple-choice questions. Each question must have 4 options (A, B, C, D) and indicate the correct answer.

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
}

Study Notes:
${notes}`
    );

    const rawText = result.response.text().trim();

    // Extract JSON from possible markdown code fences
    const jsonMatch = rawText.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      return res.status(500).json({ error: "Failed to parse quiz from AI response." });
    }

    const quiz = JSON.parse(jsonMatch[0]);
    res.json(quiz);
  } catch (err) {
    console.error("Quiz error:", err.message);
    res.status(500).json({ error: "Failed to generate quiz. Please try again." });
  }
});

// ── Serve React build in production ───────────────────────────
if (process.env.NODE_ENV === "production") {
  app.use(express.static(path.join(__dirname, "client", "build")));
  app.get("*", (_req, res) => {
    res.sendFile(path.join(__dirname, "client", "build", "index.html"));
  });
}

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
