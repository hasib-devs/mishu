/* eslint-disable react-refresh/only-export-components */
import * as React from "react";

import { NameScreen } from "@/components/name-screen";
import { PinScreen } from "@/components/pin-screen";
import type { AuthSession } from "@/lib/auth-api";
import { getSession, UNAUTHORIZED_EVENT } from "@/lib/auth-api";

const USER_NAME_KEY = "mishu.userName";

type AuthContextValue = {
  session: AuthSession | null;
  setSession: (value: AuthSession | null) => void;
};

const AuthContext = React.createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const value = React.useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside AppGate");
  return value;
}

type Phase = "loading" | "name" | "pin" | "ready" | "error";

export function AppGate({ children }: { children: React.ReactNode }) {
  const [session, setSessionState] = React.useState<AuthSession | null>(null);
  const [phase, setPhase] = React.useState<Phase>("loading");
  const [name, setName] = React.useState("");
  const [attempt, setAttempt] = React.useState(0);

  React.useEffect(() => {
    let active = true;
    getSession()
      .then((current) => {
        if (!active) return;
        if (current) {
          setSessionState(current);
          setPhase("ready");
          return;
        }
        const stored = localStorage.getItem(USER_NAME_KEY) ?? "";
        setName(stored);
        setPhase(stored ? "pin" : "name");
      })
      .catch(() => {
        if (active) setPhase("error");
      });
    return () => {
      active = false;
    };
  }, [attempt]);

  const setSession = React.useCallback((value: AuthSession | null) => {
    setSessionState(value);
    if (value) {
      setPhase("ready");
      return;
    }
    const stored = localStorage.getItem(USER_NAME_KEY) ?? "";
    setName(stored);
    setPhase(stored ? "pin" : "name");
  }, []);

  const switchUser = React.useCallback(() => {
    localStorage.removeItem(USER_NAME_KEY);
    setName("");
    setSessionState(null);
    setPhase("name");
  }, []);

  React.useEffect(() => {
    const onUnauthorized = () => setSession(null);
    window.addEventListener(UNAUTHORIZED_EVENT, onUnauthorized);

    const originalFetch = window.fetch.bind(window);
    window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      const response = await originalFetch(input, init);
      const url =
        typeof input === "string" ? input : input instanceof Request ? input.url : "";
      if (response.status === 401 && !url.includes("/api/auth/")) {
        window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));
      }
      return response;
    };

    return () => {
      window.removeEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
      window.fetch = originalFetch;
    };
  }, [setSession]);

  if (phase === "loading") {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#080B14] text-sm text-[#8E9BB1]">
        Loading…
      </div>
    );
  }

  if (phase === "error") {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#080B14] p-6">
        <div className="rounded-2xl bg-[#111A2B] p-8 text-center">
          <p className="text-sm text-[#F6F8FB]">Could not reach the server.</p>
          <button
            type="button"
            onClick={() => {
              setPhase("loading");
              setAttempt((value) => value + 1);
            }}
            className="mt-4 rounded-xl border border-[#3D4B63] bg-[#1B2639] px-4 py-2 text-sm text-[#F6F8FB]"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  if (phase === "name") {
    return (
      <NameScreen
        initialName={name}
        onContinue={(entered) => {
          localStorage.setItem(USER_NAME_KEY, entered);
          setName(entered);
          setPhase("pin");
        }}
      />
    );
  }

  if (phase === "pin") {
    return <PinScreen name={name} onSuccess={setSession} onSwitchUser={switchUser} />;
  }

  return <AuthContext.Provider value={{ session, setSession }}>{children}</AuthContext.Provider>;
}
