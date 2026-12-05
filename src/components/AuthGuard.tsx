"use client";

import { useEffect, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { useAppState } from "@/context/AppStateContext";

const PROTECTED_ROUTES = new Set([
  "/upload",
  "/job-details",
  "/dashboard",
  "/interview",
  "/feedback",
  "/history",
]);

export function AuthGuard({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, loading, configurationError, authError } = useAuth();
  const { hydrated: stateHydrated } = useAppState();
  const requiresAuthentication = PROTECTED_ROUTES.has(pathname);

  useEffect(() => {
    if (
      requiresAuthentication &&
      !loading &&
      !configurationError &&
      !authError &&
      !user
    ) {
      router.replace("/login");
    }
  }, [authError, configurationError, loading, requiresAuthentication, router, user]);

  if (!requiresAuthentication) return children;

  if (configurationError) {
    return (
      <main className="flex min-h-screen items-center justify-center px-6">
        <div className="max-w-xl rounded-3xl border border-border bg-surface p-8 text-center">
          <h1 className="text-2xl font-bold">Firebase setup required</h1>
          <p className="mt-4 text-sm leading-relaxed text-text-2">
            {configurationError}
          </p>
          <Link href="/login" className="mt-6 inline-block font-semibold">
            Go to login
          </Link>
        </div>
      </main>
    );
  }

  if (authError) {
    return (
      <main className="flex min-h-screen items-center justify-center px-6">
        <div className="max-w-xl rounded-3xl border border-border bg-surface p-8 text-center">
          <h1 className="text-2xl font-bold">Could not verify your account</h1>
          <p role="alert" className="mt-4 text-sm leading-relaxed text-danger">
            {authError}
          </p>
          <Link href="/login" className="mt-6 inline-block font-semibold">
            Try again
          </Link>
        </div>
      </main>
    );
  }

  if (loading || !user || !stateHydrated) {
    return (
      <main className="flex min-h-screen items-center justify-center text-sm text-text-2">
        {loading || !user ? "Checking your account…" : "Loading your sessions…"}
      </main>
    );
  }

  return children;
}
