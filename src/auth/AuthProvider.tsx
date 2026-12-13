import { useQueryClient } from "@tanstack/react-query";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import * as authApi from "@/api/auth";
import { onSessionEnded } from "@/api/client";
import { isApiError, type ApiError } from "@/api/errors";
import { OFFLINE_SUPPORTED } from "@/offline/db";
import { isOnline, watchConnection } from "@/offline/network";
import { clearOfflineData, isOfflineRole } from "@/offline/runtime";
import type { ChangePasswordInput, RegisterInput, User } from "@/types/api";
import { tokenStore } from "./tokenStore";

type Status = "loading" | "signedIn" | "signedOut";

interface AuthContextValue {
  status: Status;
  user: User | null;
  /** Set while starting up when the saved session couldn't be checked (for example no internet). */
  restoreError: ApiError | null;
  retryRestore: () => void;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (input: RegisterInput) => Promise<void>;
  signOut: () => Promise<void>;
  changePassword: (input: ChangePasswordInput) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

/** How often to look again for S@H while the app was opened without it. */
const RECHECK_MS = 30_000;

/** Remember who is signed in – but only the people who can use the app offline. */
const rememberUser = (user: User): Promise<void> => tokenStore.setSavedUser(isOfflineRole(user.role) ? user : null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<Status>("loading");
  const [user, setUser] = useState<User | null>(null);
  const [restoreError, setRestoreError] = useState<ApiError | null>(null);
  const [restoreAttempt, setRestoreAttempt] = useState(0);
  // True when a technician or trainee opened the app with no way to reach S@H: they work from the saved person and
  // services until the connection returns and the session can be checked.
  const [unchecked, setUnchecked] = useState(false);

  // Ends the session on this phone. Anything still waiting to sync is kept for the next sign-in of the same person.
  const endSession = useCallback(() => {
    setUser(null);
    setUnchecked(false);
    setStatus("signedOut");
    queryClient.clear();
  }, [queryClient]);

  // Restore the session at launch: refresh, then ask who we are.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      setRestoreError(null);
      try {
        const refreshed = await authApi.refresh();
        if (cancelled) return;
        if (!refreshed) {
          await tokenStore.clear();
          endSession();
          return;
        }
        // Read the current role from the server rather than trusting what was saved.
        const { user: current } = await authApi.me();
        if (cancelled) return;
        void rememberUser(current);
        setUser(current);
        setStatus("signedIn");
      } catch (error) {
        if (cancelled) return;
        if (
          isApiError(error) &&
          (error.code === "NETWORK" || error.status === undefined || error.status >= 500 || error.status === 429)
        ) {
          // S@H can't be reached. A technician or trainee goes on from what was saved on this phone.
          const saved = OFFLINE_SUPPORTED ? await tokenStore.getSavedUser() : null;
          if (cancelled) return;
          if (saved && isOfflineRole(saved.role)) {
            setUser(saved);
            setUnchecked(true);
            setStatus("signedIn");
            return;
          }
          setRestoreError(error); // keep the saved session; let the person retry
        } else {
          await tokenStore.clear();
          endSession();
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [restoreAttempt, endSession]);

  // Opened with no connection: check the session as soon as S@H can be reached, and take the role from the server.
  useEffect(() => {
    if (!unchecked) return;
    let stopped = false;
    let checking = false;
    const check = async () => {
      if (checking) return;
      checking = true;
      try {
        const { user: current } = await authApi.me();
        if (stopped) return;
        void rememberUser(current);
        setUser(current);
        setUnchecked(false);
      } catch {
        // No connection yet, or the server is busy: try again later. If the session turns out to be over, the client
        // reports it through onSessionEnded below.
      } finally {
        checking = false;
      }
    };
    const stopWatching = watchConnection((online) => {
      if (online) void check();
    });
    const timer = setInterval(() => {
      if (isOnline()) void check();
    }, RECHECK_MS);
    return () => {
      stopped = true;
      stopWatching();
      clearInterval(timer);
    };
  }, [unchecked]);

  // If a later request finds the session over, go back to sign-in.
  useEffect(() => onSessionEnded(endSession), [endSession]);

  const acceptSignIn = useCallback(
    async (result: { accessToken: string; refreshToken: string; user: User }) => {
      await tokenStore.setTokens({ accessToken: result.accessToken, refreshToken: result.refreshToken });
      await rememberUser(result.user);
      queryClient.clear();
      setUser(result.user);
      setUnchecked(false);
      setStatus("signedIn");
    },
    [queryClient],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      user,
      restoreError,
      retryRestore: () => setRestoreAttempt((n) => n + 1),
      signIn: async (email, password) => acceptSignIn(await authApi.login(email.trim(), password)),
      signUp: async (input) => acceptSignIn(await authApi.register(input)),
      signOut: async () => {
        try {
          await authApi.logoutCurrentSession();
        } catch {
          // Offline or already ended: sign out on this phone anyway.
        }
        await tokenStore.clear();
        // Signing out on purpose also forgets this person's saved services and anything still waiting to sync.
        // (The Profile screen has already warned about unsynced actions.)
        if (user) await clearOfflineData(user.id);
        endSession();
      },
      changePassword: async (input) => {
        await authApi.changePassword(input, await tokenStore.getRefreshToken());
      },
    }),
    [status, user, restoreError, acceptSignIn, endSession],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider");
  return context;
}
