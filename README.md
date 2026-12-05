# InterviewIQ

Your AI-powered path to interview success.

A working prototype of an AI interview preparation app: upload a resume, describe the target role, and get a personalized set of interview questions with model answers, company research, an expected interview process, a live conversational AI interview, and a scored feedback report.

**🚀 [Try the live demo](https://interview-preparation-ai-webapp.vercel.app/)**

> The live demo runs on the maintainer's Groq API key, shared by everyone who visits. If it's busy or you hit a rate-limit error, wait a minute and try again — or run it locally with your own API key (see below) for a dedicated, uninterrupted experience.

## Stack

- **Next.js 16** (App Router) + **TypeScript**
- **Tailwind CSS** for styling, built on the same design tokens as the [design canvas](./design/)
- **Groq API** for resume-aware question/answer generation, the live interview conversation, and feedback scoring
- **pdf-parse** / **mammoth** for resume text extraction (PDF / DOCX)

The app uses Firebase Authentication for email/password accounts and Cloud Firestore for private, per-user interview sessions and milestone activity.

## Run it locally with your own API key

1. Clone the repo and install dependencies:

   ```bash
   git clone https://github.com/AdarshhSanthosh/Interview-preparation-ai-webapp.git
   cd Interview-preparation-ai-webapp
   npm install
   ```

2. Create a Groq API key in the [Groq console](https://console.groq.com/keys).

3. Add it to a local env file:

   ```bash
   cp .env.local.example .env.local
   ```

   Then open `.env.local` and add your Groq key and Firebase web app settings:

   ```
   GROQ_API_KEY=your-groq-api-key
   GROQ_MODEL=openai/gpt-oss-120b
   NEXT_PUBLIC_FIREBASE_API_KEY=your-firebase-api-key
   NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=your-project.firebaseapp.com
   NEXT_PUBLIC_FIREBASE_PROJECT_ID=your-project-id
   NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=your-project.appspot.com
   NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=your-sender-id
   NEXT_PUBLIC_FIREBASE_APP_ID=your-app-id
   ```

   `.env.local` is git-ignored. Keep your Groq API key out of commits and public conversations.

4. In the Firebase console, create a project, register a web app, and enable **Email/Password** under Authentication → Sign-in method. The web app settings can be found in the Firebase project settings.

5. Create a **Cloud Firestore** database in the Firebase console. In its **Rules** tab, publish the rules from [`firestore.rules`](./firestore.rules). The rules only allow each signed-in user to access their own sessions, resume chunks, summaries, and activity. Do not use public/test rules.

6. Run the dev server:

   ```bash
   npm run dev
   ```

   Open [http://localhost:3000](http://localhost:3000). This copy is fully yours — no shared rate limit, no waiting on anyone else's usage.

### Deploying your own copy

The live demo above is deployed on [Vercel](https://vercel.com) directly from this repo. To deploy your own: import this repo at [vercel.com/new](https://vercel.com/new), leave the default Next.js build settings, and add `GROQ_API_KEY` plus the Firebase `NEXT_PUBLIC_FIREBASE_*` settings.

## How it works

| Step | Page | What happens |
|---|---|---|
| 1 | `/upload` | Drag-and-drop a PDF/DOCX resume; `/api/resume/parse` extracts the raw text server-side. |
| 2 | `/job-details` | Enter job role, company, experience level, optional job description; `/api/prep/generate` asks Groq for a structured prep package (resume highlights, company research, a 5-stage process overview, and personalized questions with model answers) in one call. |
| 3 | `/dashboard` | Browse and filter the generated questions by difficulty/category, reveal answers, review company research and the expected process. |
| 4 | `/interview` | A live, streaming back-and-forth with Groq playing the interviewer — it asks follow-ups based on what you actually say. `/api/interview/turn` streams each response. |
| 5 | `/feedback` | Ending the interview sends the full transcript to `/api/feedback/generate`, which uses Groq to score you on 5 metrics and return strengths, areas to improve, and topics to practice next. |

## Scope & known limitations

- **Authentication and persistence.** Email/password accounts use Firebase Authentication. Firestore stores each user's resume text, job details, generated prep, interview transcript, feedback, and key milestones. Sessions are stored separately per user; resume text is split into chunks to stay within Firestore document limits. Create the Firestore database and publish [`firestore.rules`](./firestore.rules) before using session persistence.
- **Sensitive data.** Saved sessions contain resume text and interview responses. Firestore security rules restrict access by authenticated user ID; users should only use this with the project's rules published.
- **No voice input.** The mic button in the live interview is a placeholder; answers are typed.
- **Model.** The text-generation model is selected by `GROQ_MODEL` and defaults to `openai/gpt-oss-120b`.
- Company research is generated from general knowledge and is not an official or guaranteed process.

## Design

The `design/` folder holds the original visual design canvas (`.dc.html` artboards) this UI was built from.
