import React, { useState, useEffect } from "react";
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

  useEffect(() => {
    const container = document.getElementById("particles");
    if (!container) return;
    for (let i = 0; i < 40; i++) {
      const p = document.createElement("div");
      p.className = "particle";
      const size = Math.random() * 4 + 2;
      p.style.width = size + "px";
      p.style.height = size + "px";
      p.style.left = Math.random() * 100 + "%";
      p.style.top = Math.random() * 100 + "%";
      p.style.animationDuration = Math.random() * 20 + 15 + "s";
      p.style.animationDelay = Math.random() * 10 + "s";
      p.style.opacity = Math.random() * 0.5 + 0.1;
      container.appendChild(p);
    }

    const cursorGlow = document.querySelector(".cursor-glow");
    const cards = document.querySelectorAll(".output-section, .notes-input");
    const magneticEls = document.querySelectorAll(".btn, .option, .btn-copy, .btn-reset, .btn-clear, .title-glow");
    let mx = 0, my = 0;

    const onMove = (e) => {
      mx = e.clientX;
      my = e.clientY;

      if (cursorGlow) {
        cursorGlow.style.left = mx + "px";
        cursorGlow.style.top = my + "px";
      }

      cards.forEach((card) => {
        const rect = card.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const dx = mx - cx;
        const dy = my - cy;
        const dist = Math.sqrt(dx * dx + dy * dy);
        const maxDist = 500;
        if (dist < maxDist) {
          const intensity = 1 - dist / maxDist;
          const rotateX = -(dy / rect.height) * 8 * intensity;
          const rotateY = (dx / rect.width) * 8 * intensity;
          card.style.transform = `perspective(800px) rotateX(${rotateX}deg) rotateY(${rotateY}deg) scale(${1 + intensity * 0.015})`;
          card.style.boxShadow = `${-rotateY * 2}px ${rotateX * 2}px 30px rgba(139, 92, 246, ${0.12 * intensity}), 0 0 60px rgba(139, 92, 246, ${0.06 * intensity})`;
        } else {
          card.style.transform = "";
          card.style.boxShadow = "";
        }
      });

      magneticEls.forEach((el) => {
        const rect = el.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const dx = mx - cx;
        const dy = my - cy;
        const dist = Math.sqrt(dx * dx + dy * dy);
        const maxDist = 150;
        if (dist < maxDist) {
          const intensity = 1 - dist / maxDist;
          const pullX = dx * intensity * 0.4;
          const pullY = dy * intensity * 0.4;
          el.style.transform = `translate(${pullX}px, ${pullY}px) scale(${1 + intensity * 0.08})`;
          el.style.transition = "transform 0.2s cubic-bezier(0.23, 1, 0.32, 1)";
        } else {
          el.style.transform = "";
          el.style.transition = "transform 0.5s cubic-bezier(0.23, 1, 0.32, 1)";
        }
      });
    };

    window.addEventListener("mousemove", onMove, { passive: true });

    return () => {
      window.removeEventListener("mousemove", onMove);
    };
  }, []);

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

      if (!res.ok) {
        const errData = await res.json().catch(() => ({ error: "Server error" }));
        setSummary("Error: " + (errData.error || `HTTP ${res.status}`));
        setLoadingSummary(false);
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let result = "";
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed || !trimmed.startsWith("data: ")) continue;
          const data = trimmed.slice(6);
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
    } catch (err) {
      setSummary("Error: Failed to connect to server. " + err.message);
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
      if (!res.ok || data.error) {
        setQuiz({ error: data.error || `Server error (HTTP ${res.status})` });
      } else {
        setQuiz(data);
      }
    } catch (err) {
      setQuiz({ error: "Failed to connect to server. " + err.message });
    }

    setLoadingQuiz(false);
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(summary);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const answeredCount = Object.keys(selectedAnswers).length;
  const totalQuestions = quiz?.questions?.length || 0;
  const score = quiz?.questions
    ? quiz.questions.filter((q, i) => selectedAnswers[i] === q.correct).length
    : 0;

  const handleAnswerSelect = (qIndex, option) => {
    if (selectedAnswers[qIndex] !== undefined) return;
    setSelectedAnswers((prev) => ({ ...prev, [qIndex]: option }));
  };

  const handleResetQuiz = () => {
    setSelectedAnswers({});
  };

  const handleClear = () => {
    setNotes("");
    setSummary("");
    setQuiz(null);
    setSelectedAnswers({});
  };

  return (
    <div className="app">
      <div className="bg-layer">
        <div className="cursor-glow"></div>
        <div className="particles" id="particles"></div>
      </div>

      <header className="header">
        <h1 className="title-glow">StudyMate AI</h1>
        <p className="subtitle">Paste your study notes, get a summary and quiz in seconds</p>
      </header>

      <main className="main">
        <section className="input-section">
          <div className="textarea-wrapper">
            <textarea
              className="notes-input"
              placeholder="Paste your study notes here..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={10}
            />
            {notes && (
              <button className="btn-clear" onClick={handleClear} title="Clear all">
                &#10005;
              </button>
            )}
          </div>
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
          <section className="output-section quiz-section">
            <div className="section-header">
              <h2>Quiz</h2>
              {answeredCount > 0 && (
                <div className="quiz-meta">
                  <span className="score-badge">{score}/{totalQuestions}</span>
                  {answeredCount === totalQuestions && (
                    <button className="btn-reset" onClick={handleResetQuiz}>Try Again</button>
                  )}
                </div>
              )}
            </div>
            {quiz.questions.map((q, i) => {
              const isAnswered = selectedAnswers[i] !== undefined;
              return (
                <div key={i} className={`quiz-question ${isAnswered ? "answered" : ""}`}>
                  <p className="question-text">
                    <span className="q-number">Q{i + 1}</span> {q.question}
                  </p>
                  <div className="options">
                    {Object.entries(q.options).map(([key, text]) => {
                      const isSelected = selectedAnswers[i] === key;
                      const isCorrect = q.correct === key;
                      let optionClass = "option";
                      if (isAnswered) {
                        if (isSelected && isCorrect) optionClass += " correct";
                        else if (isSelected && !isCorrect) optionClass += " wrong";
                        else if (!isSelected && isCorrect) optionClass += " show-correct";
                      }

                      return (
                        <button
                          key={key}
                          className={optionClass}
                          onClick={() => handleAnswerSelect(i, key)}
                          disabled={isAnswered}
                        >
                          <span className="option-key">{key}</span>
                          <span className="option-text">{text}</span>
                          {isAnswered && isCorrect && <span className="option-icon">&#10003;</span>}
                          {isAnswered && isSelected && !isCorrect && <span className="option-icon">&#10007;</span>}
                        </button>
                      );
                    })}
                  </div>
                  {isAnswered && (
                    <div className={`answer-feedback ${selectedAnswers[i] === q.correct ? "correct" : "wrong"}`}>
                      {selectedAnswers[i] === q.correct
                        ? "Correct!"
                        : `Incorrect. The correct answer is ${q.correct}`}
                    </div>
                  )}
                </div>
              );
            })}
          </section>
        )}

        {quiz && quiz.error && (
          <section className="output-section error">
            <p>{quiz.error}</p>
          </section>
        )}
      </main>
    </div>
  );
}

export default App;
