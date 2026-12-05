"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  type User,
} from "firebase/auth";
import { firebaseAuth, firebaseConfigurationError } from "@/lib/firebase";

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  configurationError: string | null;
  authError: string | null;
  signUp: (email: string, password: string) => Promise<void>;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(Boolean(firebaseAuth));
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    if (!firebaseAuth) return;

    return onAuthStateChanged(
      firebaseAuth,
      (currentUser) => {
        setUser(currentUser);
        setLoading(false);
        setAuthError(null);
      },
      (error) => {
        setAuthError(error.message);
        setLoading(false);
      },
    );
  }, []);

  async function signUp(email: string, password: string) {
    if (!firebaseAuth) {
      throw new Error(firebaseConfigurationError ?? "Firebase is not configured.");
    }
    await createUserWithEmailAndPassword(firebaseAuth, email, password);
  }

  async function signIn(email: string, password: string) {
    if (!firebaseAuth) {
      throw new Error(firebaseConfigurationError ?? "Firebase is not configured.");
    }
    await signInWithEmailAndPassword(firebaseAuth, email, password);
  }

  async function signOut() {
    if (!firebaseAuth) {
      throw new Error(firebaseConfigurationError ?? "Firebase is not configured.");
    }
    await firebaseSignOut(firebaseAuth);
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        configurationError: firebaseConfigurationError,
        authError,
        signUp,
        signIn,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within AuthProvider");
  }
  return context;
}
