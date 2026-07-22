import React, { useState } from "react";
import "./App.css";

const API_BASE = process.env.REACT_APP_API_URL || "";

function App() {
  const [notes, setNotes] = useState("");
  const [summary, setSummary] = useState("");
  const [quiz, setQuiz] = useState(null);
  const [loadingSummary, setLoadingSummary] = useState(false);
  const [loadingQuiz, setLoadingQuiz] = useState(false);
  const [copied, setCopied] = useState(false);
  const [selectedAnswers, setSelectedAnswers] = useState({});

  const handleSummarize = async () => {
    if (!notes.trim()) return;
    setLoadingSummary(true);
    setSummary("");

    try {
      const res = await fetch(`${API_BASE}/api/summarize`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ notes }),
      });

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let result = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value, { stream: true });
        const lines = chunk.split("\n");

        for (const line of lines) {
          if (line.startsWith("data: ")) {
            const data = line.slice(6);
            if (data === "[DONE]") break;
            try {
              const parsed = JSON.parse(data);
              if (parsed.text) {
                result += parsed.text;
                setSummary(result);
              }
              if (parsed.error) {
                setSummary("Error: " + parsed.error);
              }
            } catch {}
          }
        }
      }
    } catch (err) {
      setSummary("Error: Failed to connect to server.");
    }

    setLoadingSummary(false);
  };

  const handleQuiz = async () => {
    if (!notes.trim()) return;
    setLoadingQuiz(true);
    setQuiz(null);
    setSelectedAnswers({});

    try {
      const res = await fetch(`${API_BASE}/api/quiz`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ notes }),
      });

      const data = await res.json();
      if (data.error) {
        setQuiz({ error: data.error });
      } else {
        setQuiz(data);
      }
    } catch (err) {
      setQuiz({ error: "Failed to connect to server." });
    }

    setLoadingQuiz(false);
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(summary);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleAnswerSelect = (qIndex, option) => {
    setSelectedAnswers((prev) => ({ ...prev, [qIndex]: option }));
  };

  return (
    <div className="app">
      <header className="header">
        <h1>StudyMate AI</h1>
        <p>Paste your study notes, get a summary and quiz in seconds</p>
      </header>

      <main className="main">
        <section className="input-section">
          <textarea
            className="notes-input"
            placeholder="Paste your study notes here..."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={10}
          />
          <div className="button-group">
            <button
              className="btn btn-summary"
              onClick={handleSummarize}
              disabled={loadingSummary || !notes.trim()}
            >
              {loadingSummary ? "Summarizing..." : "Get Summary"}
            </button>
            <button
              className="btn btn-quiz"
              onClick={handleQuiz}
              disabled={loadingQuiz || !notes.trim()}
            >
              {loadingQuiz ? "Generating..." : "Generate Quiz"}
            </button>
          </div>
        </section>

        {summary && (
          <section className="output-section">
            <div className="section-header">
              <h2>Summary</h2>
              <button className="btn-copy" onClick={handleCopy}>
                {copied ? "Copied!" : "Copy"}
              </button>
            </div>
            <div className="summary-output">{summary}</div>
          </section>
        )}

        {quiz && !quiz.error && (
          <section className="output-section">
            <h2>Quiz</h2>
            {quiz.questions.map((q, i) => (
              <div key={i} className="quiz-question">
                <p className="question-text">
                  <strong>Q{i + 1}.</strong> {q.question}
                </p>
                <div className="options">
                  {Object.entries(q.options).map(([key, text]) => {
                    const isSelected = selectedAnswers[i] === key;
                    const isCorrect = q.correct === key;
                    let optionClass = "option";
                    if (isSelected && isCorrect) optionClass += " correct";
                    else if (isSelected && !isCorrect) optionClass += " wrong";
                    else if (!isSelected && isCorrect) optionClass += " show-correct";

                    return (
                      <button
                        key={key}
                        className={optionClass}
                        onClick={() => handleAnswerSelect(i, key)}
                        disabled={selectedAnswers[i] !== undefined}
                      >
                        <span className="option-key">{key}</span> {text}
                      </button>
                    );
                  })}
                </div>
                {selectedAnswers[i] !== undefined && (
                  <p className="answer-feedback">
                    {selectedAnswers[i] === q.correct ? "Correct!" : `Wrong. Correct answer: ${q.correct}`}
                  </p>
                )}
              </div>
            ))}
          </section>
        )}

        {quiz && quiz.error && (
          <section className="output-section error">
            <p>{quiz.error}</p>
          </section>
        )}
      </main>

      <footer className="footer">
        <p>StudyMate AI &mdash; Powered by Gemini</p>
      </footer>
    </div>
  );
}

export default App;
