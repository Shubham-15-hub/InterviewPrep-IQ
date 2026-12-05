"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { FirebaseError } from "firebase/app";
import { useRouter } from "next/navigation";
import { Logo } from "@/components/Logo";
import { useAuth } from "@/context/AuthContext";
import { useAppState } from "@/context/AppStateContext";

export function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const router = useRouter();
  const {
    user,
    loading,
    configurationError,
    authError,
    signIn,
    signUp,
  } = useAuth();
  const { reset } = useAppState();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isSignUp = mode === "signup";

  useEffect(() => {
    if (!loading && user) router.replace("/upload");
  }, [loading, router, user]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (isSignUp && password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    if (password.length < 6) {
      setError("Your password must be at least 6 characters.");
      return;
    }

    setSubmitting(true);
    try {
      if (isSignUp) await signUp(email.trim(), password);
      else await signIn(email.trim(), password);
      reset();
      router.push("/upload");
    } catch (authError) {
      setError(getAuthErrorMessage(authError));
      setSubmitting(false);
    }
  }

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden px-6 py-12">
      <div
        className="pointer-events-none absolute -top-56 left-1/2 h-[560px] w-[760px] -translate-x-1/2 rounded-full opacity-20 blur-[60px]"
        style={{ background: "radial-gradient(circle, var(--blue) 0%, transparent 70%)" }}
      />
      <div className="relative z-10 w-full max-w-md">
        <div className="mb-8 flex justify-center">
          <Logo />
        </div>
        <section className="rounded-3xl border border-border bg-surface p-8 shadow-xl">
          <div className="mb-7 text-center">
            <h1 className="text-3xl font-bold">
              {isSignUp ? "Create your account" : "Welcome back"}
            </h1>
            <p className="mt-2 text-sm text-text-2">
              {isSignUp
                ? "Save your interview preparation and pick up where you left off."
                : "Sign in to continue preparing for your next interview."}
            </p>
          </div>

          {configurationError && (
            <p
              role="alert"
              className="mb-5 rounded-xl border border-border-strong bg-surface-2 p-3 text-sm text-warning"
            >
              {configurationError}
            </p>
          )}

          {authError && (
            <p
              role="alert"
              className="mb-5 rounded-xl border border-border-strong bg-surface-2 p-3 text-sm text-danger"
            >
              {authError}
            </p>
          )}

          <form onSubmit={handleSubmit} className="flex flex-col gap-5">
            <label className="flex flex-col gap-2 text-sm font-semibold text-text-2">
              Email
              <input
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="you@example.com"
                className="rounded-xl border border-border bg-surface-2 px-4 py-3.5 text-text outline-none placeholder:text-text-3 focus:border-blue"
              />
            </label>
            <label className="flex flex-col gap-2 text-sm font-semibold text-text-2">
              Password
              <input
                type="password"
                autoComplete={isSignUp ? "new-password" : "current-password"}
                minLength={6}
                required
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="At least 6 characters"
                className="rounded-xl border border-border bg-surface-2 px-4 py-3.5 text-text outline-none placeholder:text-text-3 focus:border-blue"
              />
            </label>
            {isSignUp && (
              <label className="flex flex-col gap-2 text-sm font-semibold text-text-2">
                Confirm password
                <input
                  type="password"
                  autoComplete="new-password"
                  minLength={6}
                  required
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  placeholder="Re-enter your password"
                  className="rounded-xl border border-border bg-surface-2 px-4 py-3.5 text-text outline-none placeholder:text-text-3 focus:border-blue"
                />
              </label>
            )}

            {error && (
              <p role="alert" className="text-sm font-medium text-danger">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting || Boolean(configurationError)}
              className="grad-bg mt-1 rounded-xl px-5 py-3.5 font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting
                ? "Please wait..."
                : isSignUp
                  ? "Create account"
                  : "Sign in"}
            </button>
          </form>

          <p className="mt-6 text-center text-sm text-text-2">
            {isSignUp ? "Already have an account?" : "New to InterviewIQ?"}{" "}
            <Link
              href={isSignUp ? "/login" : "/signup"}
              className="font-semibold"
            >
              {isSignUp ? "Sign in" : "Create an account"}
            </Link>
          </p>
        </section>
      </div>
    </main>
  );
}

function getAuthErrorMessage(error: unknown) {
  if (error instanceof FirebaseError) {
    if (error.code.startsWith("auth/api-key-not-valid")) {
      return "Firebase rejected this API key. In Google Cloud Console → APIs & Services → Credentials, allow both Identity Toolkit API and Token Service API for this key. Verify it matches this Firebase project's Web API key, then restart or rebuild the app.";
    }

    switch (error.code) {
      case "auth/email-already-in-use":
        return "An account with this email already exists. Sign in instead.";
      case "auth/invalid-email":
        return "Enter a valid email address.";
      case "auth/invalid-credential":
      case "auth/user-not-found":
      case "auth/wrong-password":
        return "Email or password is incorrect.";
      case "auth/weak-password":
        return "Choose a stronger password with at least 6 characters.";
      case "auth/too-many-requests":
        return "Too many attempts. Please wait a moment and try again.";
      case "auth/network-request-failed":
        return "Could not reach Firebase. Check your internet connection and try again.";
      case "auth/operation-not-allowed":
        return "Email/password sign-in is disabled. Enable it in Firebase Console under Authentication → Sign-in method.";
      case "auth/unauthorized-domain":
        return "This site is not authorized for Firebase Authentication. Add its hostname under Authentication → Settings → Authorized domains.";
      default:
        return error.message;
    }
  }
  return error instanceof Error ? error.message : "Authentication failed. Please try again.";
}
