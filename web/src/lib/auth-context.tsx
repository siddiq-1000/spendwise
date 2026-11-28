import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { ApiError, api, beginLogin, getAuthMe, setExpectedApiOwner } from "@/lib/api";
import { hasCachedOwner, rememberedOwner, rememberOwner } from "@/lib/local-db";
import type { AuthUser } from "@/lib/types";

interface AuthContextValue {
  user: AuthUser | null;
  offlineUser: AuthUser | null;
  status: "checking" | "ready";
  offlineAvailable: boolean;
  offlineStorageOwner: string | null;
  durableStorage: boolean;
  loginBusy: boolean;
  loginError: string | null;
  signIn: () => Promise<void>;
  continueOffline: () => void;
  signOut: () => Promise<void>;
  invalidateSession: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);
const PENDING_LOGOUT = "spendwise:pending-logout";
function pendingLogout(): boolean {
  try { return window.localStorage.getItem(PENDING_LOGOUT) === "1"; } catch { return false; }
}
function setPendingLogout(pending: boolean): void {
  try {
    if (pending) window.localStorage.setItem(PENDING_LOGOUT, "1");
    else window.localStorage.removeItem(PENDING_LOGOUT);
  } catch { /* Browser storage restrictions cannot clear an HttpOnly cookie offline. */ }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [offlineUser, setOfflineUser] = useState<AuthUser | null>(null);
  const [status, setStatus] = useState<"checking" | "ready">("checking");
  const [offlineAvailable, setOfflineAvailable] = useState(false);
  const [offlineStorageOwner, setOfflineStorageOwner] = useState<string | null>(null);
  const [durableStorage, setDurableStorage] = useState(false);
  const [loginBusy, setLoginBusy] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    const remembered = rememberedOwner();
    setOfflineStorageOwner(remembered);
    void (async () => {
      try {
        if (pendingLogout()) {
          if (!navigator.onLine) throw new ApiError("Offline sign-out is pending. The server session will be cleared when a connection is available.", 0, null);
          await api("/api/auth/logout", { method: "POST", body: {} });
          setPendingLogout(false);
        }
        const me = await getAuthMe();
        if (!current) return;
        setExpectedApiOwner(me.user?.id ?? null);
        setUser(me.user);
        setDurableStorage(me.durable_storage);
        setOfflineUser(null);
        if (me.user) rememberOwner(me.user.id);
        const cacheOwner = me.user?.id ?? remembered;
        setOfflineStorageOwner(cacheOwner ?? null);
        setOfflineAvailable(cacheOwner ? await hasCachedOwner(cacheOwner) : false);
      } catch (error) {
        if (!current) return;
        setExpectedApiOwner(null);
        setUser(null);
        setDurableStorage(false);
        setOfflineStorageOwner(remembered);
        setOfflineAvailable(remembered ? await hasCachedOwner(remembered) : false);
        if (error instanceof ApiError && error.status === 401) setLoginError(null);
        if (pendingLogout()) setLoginError("Signed out of this view. Reconnect to clear the server session; offline cached data still requires explicit access.");
      } finally {
        if (current) setStatus("ready");
      }
    })();
    return () => { current = false; };
  }, []);

  const signIn = useCallback(async () => {
    if (user) {
      navigate("/overview");
      return;
    }
    setLoginBusy(true);
    setLoginError(null);
    try {
      if (pendingLogout()) {
        await api("/api/auth/logout", { method: "POST", body: {} });
        setPendingLogout(false);
      }
      await beginLogin();
    } catch (error) {
      setLoginError(error instanceof Error ? error.message : "Sign-in could not be started.");
    } finally {
      setLoginBusy(false);
    }
  }, [navigate, user]);

  const continueOffline = useCallback(() => {
    if (!offlineStorageOwner || !offlineAvailable) return;
    setExpectedApiOwner(offlineStorageOwner);
    setOfflineUser({ id: offlineStorageOwner, name: "Offline account" });
    navigate("/overview");
  }, [navigate, offlineAvailable, offlineStorageOwner]);

  const signOut = useCallback(async () => {
    window.dispatchEvent(new Event("spendwise:session-ending"));
    setPendingLogout(true);
    try {
      await api<{ ok?: boolean }>("/api/auth/logout", { method: "POST", body: {} });
      setPendingLogout(false);
    } catch {
      // Always clear visible values and stop the private workspace, even when disconnected.
      setLoginError("Signed out locally. Reconnect before signing in to clear the server session.");
    } finally {
      setExpectedApiOwner(null);
      setUser(null);
      setOfflineUser(null);
      navigate("/", { replace: true });
    }
  }, [navigate]);

  const invalidateSession = useCallback(() => {
    window.dispatchEvent(new Event("spendwise:session-ending"));
    setExpectedApiOwner(null);
    setUser(null);
    setOfflineUser(null);
    navigate("/", { replace: true });
  }, [navigate]);

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      const activeId = user?.id ?? offlineUser?.id;
      if (event.key === PENDING_LOGOUT || (event.key === "spendwise:remembered-owner" && activeId && event.newValue !== activeId)) {
        invalidateSession();
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [user?.id, offlineUser?.id, invalidateSession]);

  const value = useMemo<AuthContextValue>(() => ({
    user,
    offlineUser,
    status,
    offlineAvailable,
    offlineStorageOwner,
    durableStorage,
    loginBusy,
    loginError,
    signIn,
    continueOffline,
    signOut,
    invalidateSession,
  }), [user, offlineUser, status, offlineAvailable, offlineStorageOwner, durableStorage, loginBusy, loginError, signIn, continueOffline, signOut, invalidateSession]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuthSession(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuthSession must be used inside AuthProvider.");
  return context;
}
