"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { FirebaseError } from "firebase/app";
import { AppState, EMPTY_STATE } from "@/lib/types";
import { useAuth } from "@/context/AuthContext";
import {
  createInterviewSessionId,
  InterviewActivity,
  InterviewActivityType,
  InterviewSessionSummary,
  listInterviewActivity,
  listInterviewSessions,
  loadInterviewSession,
  logInterviewActivity,
  saveInterviewSession,
} from "@/lib/interviewStore";

interface AppStateContextValue {
  state: AppState;
  hydrated: boolean;
  sessionId: string | null;
  sessions: InterviewSessionSummary[];
  activities: InterviewActivity[];
  persistenceError: string | null;
  setState: (updater: (prev: AppState) => AppState) => void;
  reset: () => void;
  startNewSession: (
    initialState: AppState,
    activity: { type: InterviewActivityType; label: string },
  ) => string;
  recordActivity: (
    type: InterviewActivityType,
    label: string,
  ) => Promise<void>;
  loadSession: (id: string) => Promise<AppState>;
  refreshHistory: () => Promise<void>;
  retrySave: () => void;
}

const AppStateContext = createContext<AppStateContextValue | null>(null);

function getPersistenceError(error: unknown) {
  if (error instanceof FirebaseError && error.code === "permission-denied") {
    return "Firestore denied access. Publish the provided firestore.rules and confirm you are signed in.";
  }
  if (
    error instanceof FirebaseError &&
    (error.code === "not-found" || error.code === "failed-precondition")
  ) {
    return "Firestore is not ready. Create a Cloud Firestore database in the Firebase console, then try again.";
  }
  return error instanceof Error
    ? error.message
    : "Could not sync this session with Firestore.";
}

function createSummary(
  id: string,
  state: AppState,
  createdAt: Date,
): InterviewSessionSummary {
  return {
    id,
    jobRole: state.jobDetails?.jobRole ?? null,
    company: state.jobDetails?.company ?? null,
    resumeFileName: state.resumeFileName,
    status: state.feedback
      ? "completed"
      : state.transcript.length > 0
        ? "in_progress"
        : state.prep
          ? "ready"
          : "preparation",
    overallScore: state.feedback?.overallScore ?? null,
    createdAt: createdAt.toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

export function AppStateProvider({ children }: { children: ReactNode }) {
  const { user, loading: authLoading } = useAuth();
  const uid = user?.uid ?? null;
  const [state, setStateRaw] = useState<AppState>(EMPTY_STATE);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [sessionCreatedAt, setSessionCreatedAt] = useState<Date | null>(null);
  const [sessions, setSessions] = useState<InterviewSessionSummary[]>([]);
  const [activities, setActivities] = useState<InterviewActivity[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [persistenceError, setPersistenceError] = useState<string | null>(null);
  const revision = useRef(0);
  const savedResumeTexts = useRef(new Map<string, string | null>());

  const refreshHistory = useCallback(async () => {
    if (!uid) return;
    try {
      const [nextSessions, nextActivities] = await Promise.all([
        listInterviewSessions(uid),
        listInterviewActivity(uid),
      ]);
      setSessions(nextSessions);
      setActivities(nextActivities);
    } catch (error) {
      setPersistenceError(getPersistenceError(error));
      throw error;
    }
  }, [uid]);

  useEffect(() => {
    if (authLoading) return;

    let cancelled = false;
    revision.current += 1;
    setHydrated(false);
    setStateRaw(EMPTY_STATE);
    setSessionId(null);
    setSessionCreatedAt(null);
    setSessions([]);
    setActivities([]);
    setDirty(false);
    setPersistenceError(null);
    savedResumeTexts.current.clear();

    if (!uid) {
      setHydrated(true);
      return;
    }

    const authenticatedUid = uid;

    async function loadUserData() {
      try {
        const [nextSessions, nextActivities] = await Promise.all([
          listInterviewSessions(authenticatedUid),
          listInterviewActivity(authenticatedUid),
        ]);
        if (cancelled) return;

        setSessions(nextSessions);
        setActivities(nextActivities);

        const latestSession = nextSessions[0];
        if (latestSession) {
          const loaded = await loadInterviewSession(
            authenticatedUid,
            latestSession.id,
          );
          if (cancelled) return;
          setStateRaw(loaded.state);
          setSessionId(latestSession.id);
          setSessionCreatedAt(
            loaded.createdAt ? new Date(loaded.createdAt) : new Date(),
          );
          savedResumeTexts.current.set(
            latestSession.id,
            loaded.state.resumeText,
          );
        }
      } catch (error) {
        if (!cancelled) setPersistenceError(getPersistenceError(error));
      } finally {
        if (!cancelled) setHydrated(true);
      }
    }

    void loadUserData();
    return () => {
      cancelled = true;
    };
  }, [authLoading, uid]);

  useEffect(() => {
    if (!hydrated || !dirty || !uid || !sessionId || !sessionCreatedAt) return;

    const savedRevision = revision.current;
    const saveResumeText =
      savedResumeTexts.current.get(sessionId) !== state.resumeText;
    const timeout = window.setTimeout(async () => {
      try {
        await saveInterviewSession({
          uid,
          sessionId,
          state,
          createdAt: sessionCreatedAt,
          saveResumeText,
        });
        savedResumeTexts.current.set(sessionId, state.resumeText);
        if (revision.current === savedRevision) {
          setSessions((current) => {
            const summary = createSummary(sessionId, state, sessionCreatedAt);
            return [
              summary,
              ...current.filter((entry) => entry.id !== sessionId),
            ].sort(
              (left, right) =>
                new Date(right.updatedAt ?? 0).getTime() -
                new Date(left.updatedAt ?? 0).getTime(),
            );
          });
          setPersistenceError(null);
          setDirty(false);
        }
      } catch (error) {
        if (revision.current === savedRevision) {
          setPersistenceError(getPersistenceError(error));
        }
      }
    }, 700);

    return () => window.clearTimeout(timeout);
  }, [
    dirty,
    hydrated,
    sessionCreatedAt,
    sessionId,
    state,
    uid,
  ]);

  const setState = (updater: (prev: AppState) => AppState) => {
    revision.current += 1;
    setDirty(true);
    setStateRaw((previous) => updater(previous));
  };

  const reset = () => {
    revision.current += 1;
    setStateRaw(EMPTY_STATE);
    setSessionId(null);
    setSessionCreatedAt(null);
    setDirty(false);
    setPersistenceError(null);
  };

  const recordActivity = async (
    type: InterviewActivityType,
    label: string,
  ) => {
    if (!uid || !sessionId) return;
    try {
      await logInterviewActivity({ uid, sessionId, type, label });
      await refreshHistory();
    } catch (error) {
      setPersistenceError(getPersistenceError(error));
    }
  };

  const startNewSession = (
    initialState: AppState,
    activity: { type: InterviewActivityType; label: string },
  ) => {
    if (!uid) throw new Error("Sign in before starting an interview session.");

    const nextSessionId = createInterviewSessionId(uid);
    const createdAt = new Date();
    revision.current += 1;
    setSessionId(nextSessionId);
    setSessionCreatedAt(createdAt);
    setStateRaw(initialState);
    setDirty(true);
    setPersistenceError(null);
    setSessions((current) => [
      createSummary(nextSessionId, initialState, createdAt),
      ...current,
    ]);

    void logInterviewActivity({
      uid,
      sessionId: nextSessionId,
      type: activity.type,
      label: activity.label,
    })
      .then(refreshHistory)
      .catch((error: unknown) => {
        setPersistenceError(getPersistenceError(error));
      });

    return nextSessionId;
  };

  const loadSession = async (id: string) => {
    if (!uid) throw new Error("Sign in before opening an interview session.");
    if (sessionId === id) return state;

    try {
      const loaded = await loadInterviewSession(uid, id);
      const createdAt = loaded.createdAt
        ? new Date(loaded.createdAt)
        : new Date();
      revision.current += 1;
      setStateRaw(loaded.state);
      setSessionId(id);
      setSessionCreatedAt(createdAt);
      setDirty(false);
      setPersistenceError(null);
      savedResumeTexts.current.set(id, loaded.state.resumeText);
      void logInterviewActivity({
        uid,
        sessionId: id,
        type: "session_opened",
        label: `Opened ${loaded.state.jobDetails?.jobRole ?? "an interview preparation"} session`,
      })
        .then(refreshHistory)
        .catch((error: unknown) => {
          setPersistenceError(getPersistenceError(error));
        });
      return loaded.state;
    } catch (error) {
      setPersistenceError(getPersistenceError(error));
      throw error;
    }
  };

  const retrySave = () => {
    if (!sessionId) return;
    revision.current += 1;
    setDirty(true);
    setPersistenceError(null);
  };

  return (
    <AppStateContext.Provider
      value={{
        state,
        hydrated,
        sessionId,
        sessions,
        activities,
        persistenceError,
        setState,
        reset,
        startNewSession,
        recordActivity,
        loadSession,
        refreshHistory,
        retrySave,
      }}
    >
      {children}
      {persistenceError && uid && (
        <div
          role="alert"
          className="fixed bottom-4 right-4 z-50 max-w-lg rounded-2xl border border-danger/40 bg-surface p-4 shadow-xl"
        >
          <div className="text-sm font-semibold text-danger">
            Session sync needs attention
          </div>
          <p className="mt-1 text-xs leading-relaxed text-text-2">
            {persistenceError}
          </p>
          {sessionId && (
            <button
              type="button"
              onClick={retrySave}
              className="mt-3 rounded-lg border border-border-strong px-3 py-1.5 text-xs font-semibold text-text"
            >
              Retry save
            </button>
          )}
        </div>
      )}
    </AppStateContext.Provider>
  );
}

export function useAppState() {
  const context = useContext(AppStateContext);
  if (!context) {
    throw new Error("useAppState must be used within AppStateProvider");
  }
  return context;
}
