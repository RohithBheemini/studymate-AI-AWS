# Product Requirements Document (PRD)
## StudyMate AI

**Version:** 1.0
**Prepared for:** IBM Vibe Coding Internship — AI Web Application on AWS
**Team size:** 4

---

## 1. Overview

StudyMate AI is a web application that helps students revise faster by turning their study notes into a short summary and an auto-generated quiz, using the Claude Sonnet API.

---

## 2. Problem Statement

Students often have long notes or textbook content to revise before exams but limited time. Manually summarizing content and creating self-test questions is slow and tedious. There is no quick, free tool that does both in one place.

---

## 3. Target Users

- College students preparing for exams
- Students revising large volumes of lecture notes or textbook chapters
- Anyone who wants a fast way to self-test their understanding of a topic

---

## 4. Goals

| Goal | Description |
|---|---|
| Primary goal | Let a user go from raw notes to a summary + quiz in under 30 seconds |
| Secondary goal | Demonstrate a complete AI-assisted development lifecycle (Vibe Coding) with live AWS deployment |
| Learning goal | Give the team hands-on experience with LLM API integration, streaming responses, containerization, and cloud deployment |

### Success Criteria
- App is live and publicly accessible via an AWS HTTPS URL
- Summary and quiz generation both work correctly on real student notes
- Response streams in progressively rather than appearing all at once
- App works on both desktop and mobile browsers
- No API keys exposed in frontend code or version control

---

## 5. Scope

### In Scope (v1)
- Paste-text input for notes (no file upload in v1, to keep build time low)
- AI-generated summary of the notes
- AI-generated 5-question multiple choice quiz based on the notes
- Streamed AI responses
- Responsive UI (desktop + mobile)
- Dockerized deployment on AWS

### Out of Scope (v1)
- PDF/file upload and parsing
- User accounts / login / saved history
- Multi-language support
- Editing or regenerating individual quiz questions
- Difficulty-level selection for the quiz

---

## 6. Functional Requirements

| ID | Requirement | Priority |
|---|---|---|
| FR1 | User can paste text into an input box | Must have |
| FR2 | User can click "Get Summary" to receive a streamed AI summary of the notes | Must have |
| FR3 | User can click "Generate Quiz" to receive 5 multiple choice questions with answers | Must have |
| FR4 | Summary text renders progressively (streaming), not all at once | Must have |
| FR5 | Quiz displays questions, 4 options each, and the correct answer | Must have |
| FR6 | App displays a loading state while waiting for AI response | Should have |
| FR7 | User can copy the summary text | Nice to have |

---

## 7. Non-Functional Requirements

| ID | Requirement |
|---|---|
| NFR1 | API key (Claude Sonnet API key) must never appear in frontend code or be committed to version control — stored as an environment variable on the backend only |
| NFR2 | App must be responsive and usable on both desktop and mobile screen sizes |
| NFR3 | App must be packaged in a single Docker container with a working Dockerfile |
| NFR4 | App must be deployed on AWS (App Runner) and accessible via a public HTTPS URL |
| NFR5 | Backend must handle basic errors gracefully (e.g., empty input, API failure) without crashing |
| NFR6 | AWS budget alerts must be configured to avoid unexpected charges (free tier usage only) |

---

## 8. Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React (JavaScript) |
| Backend | Node.js + Express |
| AI Model | **Claude Sonnet API** (Anthropic) — used for both summarization and quiz generation |
| Containerization | Docker (single multi-stage Dockerfile for frontend + backend) |
| Cloud Deployment | AWS App Runner |
| Secrets Management | Environment variables (`.env` locally, App Runner environment variables in production) |

---

## 9. User Flow

1. User opens the StudyMate AI web app.
2. User pastes their study notes into the text box.
3. User clicks **"Get Summary"** → backend sends notes + prompt to Claude Sonnet API → summary streams into the UI in real time.
4. User clicks **"Generate Quiz"** → backend sends notes + prompt to Claude Sonnet API → 5 MCQs (with answers) are returned and displayed.
5. User can revise using the summary, then self-test using the quiz.

---

## 10. System Architecture

```
[ User Browser ]
       |
       v
[ React Frontend ] --- static files served by ---> [ Express Backend ]
       |
       v  (HTTPS request)
[ Express Backend (AWS App Runner) ]
       |
       v  (API call with server-side key)
[ Claude Sonnet API (Anthropic) ]
       |
       v  (streamed response)
[ Express Backend ] ---> [ React Frontend ] ---> [ User sees streamed summary / quiz ]
```

- Frontend never talks to the Claude Sonnet API directly.
- All API calls go through the Express backend, which holds the API key securely as an environment variable.
- Entire app (frontend build + backend) is packaged into one Docker container and deployed to AWS App Runner.

---

## 11. API Usage Details

- **Model used:** Claude Sonnet (`claude-sonnet-4-5`) via Anthropic's Messages API
- **Endpoint 1 — `/api/summarize`:** Sends notes with a summarization prompt; response is streamed back to the frontend as plain text chunks.
- **Endpoint 2 — `/api/quiz`:** Sends notes with a prompt instructing the model to return exactly 5 MCQs in strict JSON format; backend parses and returns structured JSON to the frontend.

---

## 12. Milestones / Timeline (2-day build)

| Day | Milestone |
|---|---|
| Day 1 (morning–afternoon) | Backend API (summarize + quiz endpoints) and frontend UI built in parallel; local testing |
| Day 1 (evening) | Frontend + backend connected and tested together end-to-end |
| Day 2 (morning) | Docker image built and tested locally |
| Day 2 (afternoon) | Deployed to AWS App Runner; live URL tested on desktop + mobile |
| Day 2 (evening) | Concept Note and Project Report finalized with live URL, screenshots, and prompts documented |

---

## 13. Risks & Mitigations

| Risk | Mitigation |
|---|---|
| AWS account setup/verification delays | Start AWS account creation on Day 1, in parallel with coding |
| Streaming implementation is unfamiliar | Use the tested code pattern (Anthropic streaming SDK + fetch reader API) rather than building from scratch |
| Running out of time before deployment | Keep scope to only 3 core features (input, summary, quiz) — no file upload, login, or extra polish |
| API key accidentally exposed | Add `.env` to `.gitignore` from the very first commit; double-check before pushing to GitHub |

---

## 14. Team Ownership

| Area | Owner |
|---|---|
| Frontend (React UI) | Person A |
| Backend (Express + Claude Sonnet API + streaming) | Person B |
| Docker + AWS Deployment | Person C |
| Concept Note + Project Report | Person D |

*Note: All 4 members should be able to explain the full architecture and any part of the project independently, as required by the evaluation guidelines.*
