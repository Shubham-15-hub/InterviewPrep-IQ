"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAppState } from "@/context/AppStateContext";
import { useAuth } from "@/context/AuthContext";

export function SignOutButton() {
  const router = useRouter();
  const { reset } = useAppState();
  const { signOut } = useAuth();
  const [error, setError] = useState<string | null>(null);

  async function handleSignOut() {
    setError(null);
    try {
      await signOut();
      reset();
      router.replace("/");
    } catch (signOutError) {
      setError(
        signOutError instanceof Error
          ? signOutError.message
          : "Could not sign out. Please try again.",
      );
    }
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <button
        type="button"
        onClick={handleSignOut}
        className="text-sm font-semibold text-text-2 hover:text-text"
      >
        Sign out
      </button>
      {error && (
        <span role="alert" className="max-w-56 text-right text-xs text-danger">
          {error}
        </span>
      )}
    </div>
  );
}
