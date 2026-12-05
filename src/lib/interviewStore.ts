import {
  Timestamp,
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  writeBatch,
  type DocumentData,
} from "firebase/firestore";
import { AppState, EMPTY_STATE } from "@/lib/types";
import { firebaseDb } from "@/lib/firebase";

const RESUME_CHUNK_LENGTH = 100_000;

export type InterviewSessionStatus =
  | "preparation"
  | "ready"
  | "in_progress"
  | "completed";

export type InterviewActivityType =
  | "resume_uploaded"
  | "prep_generated"
  | "interview_started"
  | "interview_completed"
  | "session_opened";

const INTERVIEW_ACTIVITY_TYPES: InterviewActivityType[] = [
  "resume_uploaded",
  "prep_generated",
  "interview_started",
  "interview_completed",
  "session_opened",
];

export interface InterviewSessionSummary {
  id: string;
  jobRole: string | null;
  company: string | null;
  resumeFileName: string | null;
  status: InterviewSessionStatus;
  overallScore: number | null;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface InterviewActivity {
  id: string;
  sessionId: string;
  type: InterviewActivityType;
  label: string;
  createdAt: string | null;
}

function getDatabase() {
  if (!firebaseDb) {
    throw new Error("Firebase Firestore is not configured in this browser.");
  }
  return firebaseDb;
}

function userCollection(uid: string, collectionName: string) {
  return collection(getDatabase(), "users", uid, collectionName);
}

function statusForState(state: AppState): InterviewSessionStatus {
  if (state.feedback) return "completed";
  if (state.transcript.length > 0) return "in_progress";
  if (state.prep) return "ready";
  return "preparation";
}

function toIsoDate(value: unknown): string | null {
  if (value instanceof Timestamp) return value.toDate().toISOString();
  return typeof value === "string" ? value : null;
}

function splitResumeText(text: string): string[] {
  const chunks: string[] = [];
  let chunk = "";
  let length = 0;

  for (const character of text) {
    chunk += character;
    length += character.length;
    if (length >= RESUME_CHUNK_LENGTH) {
      chunks.push(chunk);
      chunk = "";
      length = 0;
    }
  }

  if (chunk || chunks.length === 0) chunks.push(chunk);
  return chunks;
}

export function createInterviewSessionId(uid: string): string {
  return doc(userCollection(uid, "sessions")).id;
}

export async function saveInterviewSession(params: {
  uid: string;
  sessionId: string;
  state: AppState;
  createdAt: Date;
  saveResumeText: boolean;
}) {
  const db = getDatabase();
  const { uid, sessionId, state, createdAt, saveResumeText } = params;
  const sessionRef = doc(db, "users", uid, "sessions", sessionId);
  const summaryRef = doc(db, "users", uid, "sessionSummaries", sessionId);
  const batch = writeBatch(db);
  const { resumeText, ...stateWithoutResume } = state;
  const createdTimestamp = Timestamp.fromDate(createdAt);
  const updatedAt = serverTimestamp();

  batch.set(
    sessionRef,
    {
      state: stateWithoutResume,
      status: statusForState(state),
      createdAt: createdTimestamp,
      updatedAt,
      schemaVersion: 1,
    },
    { merge: true },
  );
  batch.set(
    summaryRef,
    {
      jobRole: state.jobDetails?.jobRole ?? null,
      company: state.jobDetails?.company ?? null,
      resumeFileName: state.resumeFileName,
      status: statusForState(state),
      overallScore: state.feedback?.overallScore ?? null,
      createdAt: createdTimestamp,
      updatedAt,
    },
    { merge: true },
  );

  if (saveResumeText && resumeText !== null) {
    const chunks = splitResumeText(resumeText);
    if (chunks.length + 2 > 500) {
      throw new Error(
        "This resume is too large to save to Firestore. Try a smaller resume file.",
      );
    }
    chunks.forEach((text, index) => {
      const chunkId = String(index).padStart(4, "0");
      batch.set(
        doc(collection(sessionRef, "resumeChunks"), chunkId),
        { index, text },
      );
    });
  }

  await batch.commit();
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isStoredAppState(value: unknown): value is Omit<AppState, "resumeText"> {
  if (!isRecord(value)) return false;

  return (
    (value.resumeFileName === null || typeof value.resumeFileName === "string") &&
    (value.resumeFileSizeLabel === null ||
      typeof value.resumeFileSizeLabel === "string") &&
    (value.jobDetails === null || isRecord(value.jobDetails)) &&
    (value.prep === null || isRecord(value.prep)) &&
    Array.isArray(value.transcript) &&
    (value.feedback === null || isRecord(value.feedback))
  );
}

export async function loadInterviewSession(uid: string, sessionId: string) {
  const db = getDatabase();
  const sessionRef = doc(db, "users", uid, "sessions", sessionId);
  const [sessionSnapshot, resumeSnapshot] = await Promise.all([
    getDoc(sessionRef),
    getDocs(
      query(collection(sessionRef, "resumeChunks"), orderBy("index", "asc")),
    ),
  ]);

  if (!sessionSnapshot.exists()) {
    throw new Error("This saved interview session could not be found.");
  }

  const storedState = sessionSnapshot.data().state;
  if (!isStoredAppState(storedState)) {
    throw new Error("This saved interview session has invalid or outdated data.");
  }

  const resumeText = resumeSnapshot.docs
    .map((chunk) => chunk.data().text)
    .join("");

  return {
    state: { ...EMPTY_STATE, ...storedState, resumeText },
    createdAt: toIsoDate(sessionSnapshot.data().createdAt),
  };
}

function mapSessionSummary(id: string, data: DocumentData): InterviewSessionSummary {
  return {
    id,
    jobRole: typeof data.jobRole === "string" ? data.jobRole : null,
    company: typeof data.company === "string" ? data.company : null,
    resumeFileName:
      typeof data.resumeFileName === "string" ? data.resumeFileName : null,
    status:
      data.status === "ready" ||
      data.status === "in_progress" ||
      data.status === "completed"
        ? data.status
        : "preparation",
    overallScore:
      typeof data.overallScore === "number" ? data.overallScore : null,
    createdAt: toIsoDate(data.createdAt),
    updatedAt: toIsoDate(data.updatedAt),
  };
}

export async function listInterviewSessions(uid: string) {
  const snapshot = await getDocs(
    query(
      userCollection(uid, "sessionSummaries"),
      orderBy("updatedAt", "desc"),
      limit(50),
    ),
  );
  return snapshot.docs.map((entry) =>
    mapSessionSummary(entry.id, entry.data()),
  );
}

export async function listInterviewActivity(uid: string) {
  const snapshot = await getDocs(
    query(
      userCollection(uid, "activity"),
      orderBy("createdAt", "desc"),
      limit(50),
    ),
  );

  return snapshot.docs.flatMap((entry): InterviewActivity[] => {
    const data = entry.data();
    if (
      typeof data.sessionId !== "string" ||
      typeof data.label !== "string"
    ) {
      return [];
    }
    const type = INTERVIEW_ACTIVITY_TYPES.find(
      (activityType) => activityType === data.type,
    );
    if (!type) return [];

    return [
      {
        id: entry.id,
        sessionId: data.sessionId,
        type,
        label: data.label,
        createdAt: toIsoDate(data.createdAt),
      },
    ];
  });
}

export async function logInterviewActivity(params: {
  uid: string;
  sessionId: string;
  type: InterviewActivityType;
  label: string;
}) {
  const { uid, ...activity } = params;
  await addDoc(userCollection(uid, "activity"), {
    ...activity,
    createdAt: serverTimestamp(),
  });
}
