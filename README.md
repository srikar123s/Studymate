# StudyMate

StudyMate is an AI-assisted study planning web application that helps students
organize subjects and topics, generate exam-aware study schedules, extract
topics from syllabus images, estimate topic difficulty, track progress, and
interact with an AI study assistant.

![Python](https://img.shields.io/badge/Python-3.x-blue?logo=python)
![React](https://img.shields.io/badge/React-18-61DAFB?logo=react)
![FastAPI](https://img.shields.io/badge/FastAPI-0.104-009688?logo=fastapi)
![AI%2FML](https://img.shields.io/badge/AI%2FML-OCR%20%7C%20scikit--learn-orange)

## 1. Overview

Students often use separate tools for syllabus management, reminders,
calendars, progress tracking, and AI assistance. StudyMate combines these
activities into one application.

The project contains:

- A React/Vite frontend for the user interface.
- A FastAPI backend exposing REST APIs.
- OCR processing for extracting topics from images.
- A machine-learning model for estimating topic difficulty.
- A schedule generator that considers exam dates, difficulty, and user
  preferences.
- An interactive calendar and analytics dashboard.
- An AI chatbot that provides study-related assistance.

The current implementation is a functional prototype. Runtime application data
is stored in an in-memory data structure, so data is lost when the backend
restarts.

## 2. Problem Statement

Students commonly manage academic work using notebooks, spreadsheets, generic
calendar applications, and separate AI tools. These tools do not usually
provide an integrated workflow for:

1. Digitizing a syllabus.
2. Identifying and organizing study topics.
3. Estimating topic difficulty.
4. Prioritizing subjects by examination date.
5. Generating a feasible study plan.
6. Monitoring completion and study performance.
7. Receiving personalized study assistance.

StudyMate addresses this problem by connecting these activities through a
single web application.

## 3. Objectives

The main objectives are to:

- Reduce the effort required to create a study plan.
- Convert syllabus images into editable study topics.
- Estimate the relative difficulty of topics.
- Generate schedules based on examination deadlines.
- Account for daily study capacity and personal preferences.
- Provide calendar-based schedule visualization.
- Track completed study sessions and topic progress.
- Present analytics that help students understand their study habits.
- Provide an integrated AI study assistant.

## 4. Key Features

### Authentication

- User registration.
- User login.
- JWT access-token generation.
- Protected frontend routes.

### Subject and topic management

- Create, view, update, and delete subjects.
- Associate subjects with examination dates.
- Create topics in bulk.
- Assign difficulty levels to topics.
- Mark topics as completed.
- Prevent duplicate topics for the same user and subject.

### OCR topic import

Users can upload a syllabus or notes image. The backend:

1. Converts the image to grayscale.
2. Upscales the image.
3. Enhances contrast.
4. Attempts extraction using EasyOCR.
5. Falls back to Tesseract when necessary.
6. Cleans numbering, separators, and duplicate topics.

### AI/ML difficulty estimation

Extracted topics can be passed to a scikit-learn model that classifies them as
`easy`, `medium`, or `hard`.

### Smart schedule generation

The scheduler:

- Prioritizes subjects with nearer exam dates.
- Assigns more study sessions to harder topics.
- Respects the scheduling horizon.
- Uses a daily capacity based on workload density.
- Applies profile preferences such as start time and weekend availability.
- Adds revision and examination events.
- Rebuilds the user's schedule when requested.

### Interactive calendar

- Displays study sessions in a calendar.
- Shows revision, examination, planned, and completed events differently.
- Supports completion toggling.
- Supports drag-and-drop rescheduling.
- Displays a daily checklist.

### Analytics and dashboard

- Displays study progress.
- Summarizes subjects and sessions.
- Shows completion information.
- Provides chart-based study insights.

### AI study assistant

- Stores chat history.
- Answers questions about the user's study plan.
- Can report today's plan, tomorrow's plan, nearest examination, and topic
  progress.
- Supports an external Hugging Face inference service when configured.

## 5. Screenshots & Demo

The repository currently does not include committed screenshots or a hosted
demo URL.

The main frontend screens are:

- Home page
- Login and registration
- Dashboard
- Make Schedule
- View Schedule
- Analytics
- Profile
- Study Assistant chatbot

To create a local demo, start both services as described in
[Running the Application](#11-running-the-application), then open
`http://localhost:5173`.

Recommended screenshots for future documentation:

1. Home page.
2. OCR topic-import workflow.
3. Generated study schedule.
4. Interactive calendar.
5. Analytics dashboard.
6. AI study assistant.

## 6. System Architecture

```text
+-------------------------+
| React/Vite Frontend     |
|                         |
| Auth, Dashboard,        |
| Schedule, Calendar,     |
| Analytics, Chatbot      |
+------------+------------+
             |
             | REST API / Axios
             v
+-------------------------+
| FastAPI Backend         |
|                         |
| Auth Routes             |
| Subject Routes          |
| Topic Routes            |
| Schedule Routes         |
| Profile Routes          |
| Chat Routes             |
| OCR/ML Routes           |
+------------+------------+
             |
             +----------------------+
             |                      |
             v                      v
+-------------------------+  +----------------------+
| In-memory application   |  | External AI service  |
| data store              |  | Hugging Face API    |
|                         |  |                      |
| Users, subjects,        |  +----------------------+
| topics, sessions,       |
| chat messages           |
+-------------------------+
```

### Frontend architecture

The frontend uses React components, React Router for navigation, Axios for API
communication, and context state for authentication.

The main application routes are defined in
`frontend/src/App.jsx`.

### Backend architecture

The backend uses FastAPI routers separated by responsibility. The API entry
point is `backend/main.py`, which registers:

- Authentication routes.
- Subject routes.
- Schedule routes.
- Chat routes.
- Machine-learning routes.
- Topic routes.
- Profile routes.

### Data architecture

The runtime data store is defined in `backend/core/memory_db.py` and contains:

- `users`
- `subjects`
- `topics`
- `study_sessions`
- `chat_messages`

SQLAlchemy model definitions also exist in `backend/models/models.py`, but the
current route implementation primarily uses the in-memory dictionary.

## 7. Technology Stack

### Frontend

- React 18
- Vite
- React Router DOM
- Axios
- React Big Calendar
- React DnD
- Chart.js
- React Chart.js 2
- Moment.js
- React Hot Toast
- Font Awesome

### Backend

- Python
- FastAPI
- Uvicorn
- Pydantic
- Pydantic Settings
- SQLAlchemy
- python-jose
- HTTPX
- python-dotenv

### AI, machine learning, and image processing

- EasyOCR
- Tesseract OCR
- Pillow
- NumPy
- scikit-learn
- joblib
- Hugging Face inference API

### Development ports

- Frontend: `5173`
- Backend: `8000`

## 8. Project Structure

```text
StudyMate/
├── backend/
│   ├── core/
│   │   ├── config.py
│   │   ├── database.py
│   │   ├── memory_db.py
│   │   └── security.py
│   ├── models/
│   │   └── models.py
│   ├── routes/
│   │   ├── auth.py
│   │   ├── chat.py
│   │   ├── ml.py
│   │   ├── profile.py
│   │   ├── schedule.py
│   │   ├── subjects.py
│   │   └── topics.py
│   ├── schemas/
│   │   └── schemas.py
│   ├── utils/
│   │   ├── difficulty_estimator.py
│   │   ├── ocr.py
│   │   └── topic_extractor.py
│   ├── main.py
│   ├── requirements.txt
│   ├── difficulty_model.pkl
│   └── utils/
│       └── vectorizer.pkl
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   ├── contexts/
│   │   ├── pages/
│   │   ├── App.jsx
│   │   └── index.jsx
│   ├── package.json
│   ├── vite.config.js
│   └── index.html
└── README.md
```

## 9. Installation & Setup

### Prerequisites

- Python 3.10 or later.
- Node.js and npm.
- Git.
- Tesseract OCR executable for the fallback OCR path.
- An optional Hugging Face API token for external chatbot inference.

### Clone the repository

```bash
git clone https://github.com/srikar123s/Studymate.git
cd Studymate
```

### Create and activate a Python virtual environment

#### Windows PowerShell

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
```

#### macOS/Linux

```bash
python3 -m venv .venv
source .venv/bin/activate
```

### Install backend dependencies

```bash
cd backend
pip install -r requirements.txt
```

### Install frontend dependencies

Open another terminal at the repository root:

```bash
cd frontend
npm install
```

## 10. Environment Configuration

Create a `.env` file inside `backend/` for local configuration:

```env
SECRET_KEY=replace-with-a-long-random-secret
ALGORITHM=HS256
ACCESS_TOKEN_EXPIRE_MINUTES=30
DATABASE_URL=sqlite:///./app.db

# Optional chatbot configuration
HUGGING_FACE_TOKEN=your-hugging-face-token
HF_MODEL=google/flan-t5-base
```

### Configuration notes

- Never commit real secrets to the repository.
- Use a cryptographically random `SECRET_KEY` outside local development.
- `DATABASE_URL` is defined in configuration, but the current runtime routes
  use the in-memory store.
- The frontend currently contains several direct references to
  `http://localhost:8000`; these should be replaced with a Vite environment
  variable before production deployment.

## 11. Running the Application

### Start the backend

From the repository root:

```powershell
cd backend
python -m uvicorn main:app --reload --host 127.0.0.1 --port 8000
```

If importing the backend as a package is required by the local environment,
run Uvicorn using the appropriate package module path.

The backend provides:

- API base URL: `http://localhost:8000`
- Swagger UI: `http://localhost:8000/docs`
- ReDoc: `http://localhost:8000/redoc`
- Health check: `http://localhost:8000/health`

### Start the frontend

In a second terminal:

```powershell
cd frontend
npm run dev
```

Open:

```text
http://localhost:5173
```

### Create a production frontend build

```powershell
cd frontend
npm run build
```

The production files are generated in `frontend/dist`.

## 12. API Documentation

FastAPI automatically generates interactive documentation:

- Swagger UI: `http://localhost:8000/docs`
- ReDoc: `http://localhost:8000/redoc`

### Endpoint summary

#### Root and health

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/` | API welcome message |
| GET | `/health` | Health check |

#### Authentication

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/api/auth/signup` | Register a user |
| POST | `/api/auth/login` | Authenticate a user |

#### Subjects

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/api/subjects/` | Create a subject |
| GET | `/api/subjects/?user_id={id}` | List user subjects |
| GET | `/api/subjects/{subject_id}` | Get one subject |
| PUT | `/api/subjects/{subject_id}` | Update a subject |
| DELETE | `/api/subjects/{subject_id}` | Delete a subject and related topics |

#### Topics

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/api/topics/` | Create topics in bulk |
| GET | `/api/topics/subject/{subject_id}` | List subject topics |
| PUT | `/api/topics/{topic_id}` | Update a topic |
| DELETE | `/api/topics/{topic_id}` | Delete a topic |

#### Schedule

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/api/schedule/` | Create a study session |
| GET | `/api/schedule/?user_id={id}` | List user sessions |
| POST | `/api/schedule/generate` | Generate a study schedule |
| PUT | `/api/schedule/{session_id}` | Replace a session |
| PATCH | `/api/schedule/{session_id}` | Partially update a session |
| DELETE | `/api/schedule/{session_id}` | Delete a session |

#### Machine learning

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/api/ml/ocr` | Extract text from an image |
| POST | `/api/ml/estimate-difficulty` | Extract and classify topics |

#### Chat

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/api/chat/` | Send a chat message |
| GET | `/api/chat/{user_id}` | Retrieve chat history |

#### Profile

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/profile/{user_id}` | Retrieve a profile |
| PUT | `/api/profile/{user_id}` | Update a profile |

## 13. Dataset & Data Sources

### Application data

The application works with user-generated data:

- User identity and profile information.
- Subjects and examination dates.
- Study topics.
- Topic difficulty values.
- Study sessions.
- Chat messages.

### Machine-learning artifacts

The difficulty estimator loads:

- `backend/difficulty_model.pkl`
- `backend/utils/vectorizer.pkl`

The repository does not currently document the original training dataset,
sample count, class distribution, preprocessing pipeline, or train/test split.
Those details should be recorded before presenting formal model-performance
claims.

### OCR data source

OCR input consists of image files uploaded by users. The extracted text is
cleaned and converted into candidate topics by the topic-extraction utility.

### External data source

The chatbot can use the Hugging Face inference API when
`HUGGING_FACE_TOKEN` is configured.

## 14. Methodology & Implementation

### Topic extraction methodology

The OCR output is normalized by:

- Converting line endings.
- Replacing bullets and separators with line breaks.
- Removing numbering and page numbers.
- Splitting list-like lines.
- Removing common non-topic headings.
- Deduplicating topics while preserving order.

### Difficulty estimation methodology

The topic text is transformed using the saved vectorizer and passed to the
saved scikit-learn model. The output is normalized to a lower-case difficulty
label.

### Scheduling methodology

For each topic, the system maps difficulty to required study days:

```text
easy   = 1 study day
medium = 2 study days
hard   = 3 study days
```

The total workload density is:

\[
\rho = \frac{\text{total required study sessions}}
{\text{number of available days}}
\]

Daily capacity is then selected:

```text
rho <= 1.2       -> 1 session per day
1.2 < rho <= 2.2 -> 2 sessions per day
rho > 2.2       -> 3 sessions per day
```

The scheduler prioritizes nearer examinations and incomplete topics. It also
supports profile constraints including:

- Start hour.
- Session duration.
- Maximum sessions per day.
- Weekend skipping.

### Completion methodology

A topic is marked complete after enough completed non-revision and non-exam
sessions have been recorded for its difficulty level.

## 15. Results & Evaluation

### Verified implementation metrics

| Metric | Result |
|---|---:|
| Tracked source/configuration files | 56 |
| Approximate source/configuration lines | 7,492 |
| Backend route modules | 7 |
| Backend API endpoints | 23 |
| React JSX files | 16 |
| Frontend production build | Successful |
| JavaScript bundle size | 751.45 KB |
| Gzipped JavaScript bundle | 247.03 KB |

### Current functional results

The implemented prototype supports:

- Registration and login.
- Subject CRUD operations.
- Topic creation and completion.
- OCR-based topic import.
- Difficulty estimation.
- Automated schedule generation.
- Calendar viewing and rescheduling.
- Study progress tracking.
- Profile preferences.
- Chat history and study-plan queries.

### Evaluation limitations

The repository does not currently include formal benchmarks for:

- OCR accuracy.
- Difficulty-classification accuracy.
- Schedule quality.
- Chatbot answer quality.
- Student grade improvement.
- User retention or productivity improvement.

Future evaluation should include a labeled OCR dataset, a labeled difficulty
dataset, scheduling baselines, and user studies.

## 16. Limitations

### Persistence

The primary runtime store is in memory. All runtime data is lost after a
restart, and the application is not suitable for production persistence yet.

### Security

The current prototype contains security work that must be completed before
deployment:

- Password handling must use a secure password hash such as bcrypt or Argon2.
- JWT claims must be verified on protected backend endpoints.
- User-owned resources must be authorized from the authenticated identity rather
  than trusting a client-supplied `user_id`.
- Production secrets must not use fallback values.

### Data model consistency

SQLAlchemy models exist, but the current route implementations primarily use
dictionary-based storage. A production version should use a consistent
repository and database layer.

### AI and OCR reliability

- OCR quality depends on image resolution, contrast, and layout.
- The difficulty model's training information is not documented.
- External chatbot availability depends on network access and API credentials.
- AI output requires validation and appropriate error handling.

### Testing

There is currently no comprehensive project-owned unit, integration, or
end-to-end test suite.

### Frontend performance

The production build reports a JavaScript bundle larger than the recommended
500 KB threshold. Route-level code splitting and manual chunking should be
considered.

## 17. Future Scope

Planned or recommended improvements include:

1. Replace in-memory storage with PostgreSQL or Oracle.
2. Introduce SQLAlchemy migrations using Alembic.
3. Implement secure password hashing.
4. Add dependency-injected JWT authentication.
5. Add role-based access control.
6. Add spaced repetition and adaptive revision.
7. Learn user-specific study patterns over time.
8. Add workload balancing based on historical completion rates.
9. Add multilingual OCR and study assistance.
10. Add mobile and offline support.
11. Add calendar export to Google Calendar or iCalendar.
12. Add notifications and reminders.
13. Add formal model and schedule benchmarks.
14. Add automated API, frontend, and end-to-end tests.
15. Add structured logging, monitoring, rate limiting, and tracing.
16. Use frontend environment variables instead of hard-coded API URLs.
17. Split large frontend bundles using lazy-loaded routes.
18. Containerize the backend and OCR dependencies.

## 18. Contributing

Contributions are welcome.

### Suggested workflow

1. Fork the repository.
2. Create a feature branch.
3. Make focused changes.
4. Add or update tests where applicable.
5. Run the frontend build and relevant checks.
6. Update documentation for user-visible changes.
7. Open a pull request with a clear description.

### Development guidelines

- Keep frontend and backend responsibilities separate.
- Validate API inputs with Pydantic models.
- Do not commit credentials, tokens, generated caches, or model secrets.
- Preserve user data ownership boundaries.
- Prefer small, reviewable commits.
- Document changes to scheduling or AI behavior.

## 19. License

No license file is currently included in the repository. Until a license is
added, reuse, redistribution, and modification rights should be treated as
undefined.

The project maintainers should add an explicit license file, such as MIT,
Apache-2.0, or another license appropriate for the project.

## 20. Authors & Acknowledgements

### Authors

- StudyMate project contributors
- Repository: [srikar123s/Studymate](https://github.com/srikar123s/Studymate)

### Acknowledgements

StudyMate builds on the following open-source technologies and services:

- React and Vite
- FastAPI and Uvicorn
- Pydantic and SQLAlchemy
- EasyOCR
- Tesseract OCR
- Pillow and NumPy
- scikit-learn
- Chart.js
- React Big Calendar
- Hugging Face inference services

