"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Logo } from "@/components/Logo";
import { SignOutButton } from "@/components/SignOutButton";
import { useAppState } from "@/context/AppStateContext";
import {
  InterviewActivity,
  InterviewSessionSummary,
} from "@/lib/interviewStore";
import { AppState } from "@/lib/types";

export default function HistoryPage() {
  const router = useRouter();
  const {
    sessions,
    activities,
    hydrated,
    loadSession,
    refreshHistory,
  } = useAppState();
  const [openingId, setOpeningId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleRefresh() {
    setError(null);
    try {
      await refreshHistory();
    } catch (refreshError) {
      setError(
        refreshError instanceof Error
          ? refreshError.message
          : "Could not load your history.",
      );
    }
  }

  async function openSession(session: InterviewSessionSummary) {
    setOpeningId(session.id);
    setError(null);
    try {
      const state = await loadSession(session.id);
      router.push(destinationForState(state));
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Could not open this interview session.",
      );
      setOpeningId(null);
    }
  }

  if (!hydrated) {
    return (
      <main className="flex min-h-screen items-center justify-center text-sm text-text-2">
        Loading your interview history...
      </main>
    );
  }

  return (
    <div className="min-h-screen">
      <header className="flex h-[88px] items-center justify-between border-b border-border px-6 md:px-24">
        <Logo />
        <div className="flex items-center gap-5">
          <Link href="/upload" className="text-sm font-semibold text-text-2">
            Start a new session
          </Link>
          <SignOutButton />
        </div>
      </header>

      <main className="mx-auto max-w-[1180px] px-6 py-10 md:px-12">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold tracking-[0.08em] text-blue">
              YOUR ACCOUNT
            </p>
            <h1 className="mt-2 text-3xl font-bold">Interview history</h1>
            <p className="mt-2 text-sm text-text-2">
              Saved interview sessions and key activity from your account.
            </p>
          </div>
          <button
            type="button"
            onClick={handleRefresh}
            className="rounded-xl border border-border-strong px-4 py-2.5 text-sm font-semibold text-text-2"
          >
            Refresh
          </button>
        </div>

        {error && (
          <p role="alert" className="mb-6 text-sm font-medium text-danger">
            {error}
          </p>
        )}

        <div className="grid gap-8 lg:grid-cols-[1.4fr_1fr]">
          <section>
            <h2 className="mb-4 text-lg font-semibold">Saved sessions</h2>
            {sessions.length === 0 ? (
              <div className="rounded-2xl border border-border bg-surface p-8 text-center">
                <p className="text-sm text-text-2">
                  No saved sessions yet. Upload a resume to start your first
                  interview prep.
                </p>
                <Link
                  href="/upload"
                  className="grad-bg mt-5 inline-flex rounded-xl px-5 py-3 text-sm font-semibold text-white"
                >
                  Start preparing
                </Link>
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                {sessions.map((session) => (
                  <SessionCard
                    key={session.id}
                    session={session}
                    opening={openingId === session.id}
                    onOpen={() => openSession(session)}
                  />
                ))}
              </div>
            )}
          </section>

          <section>
            <h2 className="mb-4 text-lg font-semibold">Recent activity</h2>
            {activities.length === 0 ? (
              <div className="rounded-2xl border border-border bg-surface p-6 text-sm text-text-3">
                Your interview milestones will appear here.
              </div>
            ) : (
              <ol className="flex flex-col divide-y divide-border rounded-2xl border border-border bg-surface px-5">
                {activities.map((activity) => (
                  <ActivityRow key={activity.id} activity={activity} />
                ))}
              </ol>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}

function SessionCard({
  session,
  opening,
  onOpen,
}: {
  session: InterviewSessionSummary;
  opening: boolean;
  onOpen: () => void;
}) {
  return (
    <article className="rounded-2xl border border-border bg-surface p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-semibold">
            {session.jobRole ?? "Interview preparation"}
          </h3>
          <p className="mt-1 text-sm text-text-2">
            {session.company ?? session.resumeFileName ?? "Resume uploaded"}
          </p>
        </div>
        <span className="rounded-full border border-border px-3 py-1 text-xs capitalize text-text-2">
          {session.status.replace("_", " ")}
        </span>
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-text-3">
        <span>Updated {formatDate(session.updatedAt ?? session.createdAt)}</span>
        {session.overallScore !== null && (
          <span>Score: {Math.round(session.overallScore)}/100</span>
        )}
      </div>
      <button
        type="button"
        onClick={onOpen}
        disabled={opening}
        className="mt-4 rounded-lg border border-border-strong px-3.5 py-2 text-sm font-semibold text-text disabled:opacity-50"
      >
        {opening ? "Opening..." : "Open session"}
      </button>
    </article>
  );
}

function ActivityRow({ activity }: { activity: InterviewActivity }) {
  return (
    <li className="py-4">
      <p className="text-sm font-medium text-text">{activity.label}</p>
      <p className="mt-1 text-xs text-text-3">{formatDate(activity.createdAt)}</p>
    </li>
  );
}

function destinationForState(state: AppState) {
  if (state.feedback) return "/feedback";
  if (state.transcript.length > 0) return "/interview";
  if (state.prep && state.jobDetails) return "/dashboard";
  if (state.resumeText) return "/job-details";
  return "/upload";
}

function formatDate(value: string | null) {
  if (!value) return "just now";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "date unavailable" : date.toLocaleString();
}
