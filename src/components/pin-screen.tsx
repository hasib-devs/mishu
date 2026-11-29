import * as React from "react";

import type { AuthSession } from "@/lib/auth-api";
import { login } from "@/lib/auth-api";

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "Clear", "0", "Backspace"];

type PinScreenProps = {
  name: string;
  onSuccess: (session: AuthSession) => void;
  onSwitchUser: () => void;
};

export function PinScreen({ name, onSuccess, onSwitchUser }: PinScreenProps) {
  const [digits, setDigits] = React.useState<string[]>([]);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");

  const submit = React.useCallback(
    async (pin: string) => {
      setBusy(true);
      setError("");
      try {
        onSuccess(await login(name, pin));
      } catch {
        setError("Incorrect PIN. Try again.");
        setDigits([]);
      } finally {
        setBusy(false);
      }
    },
    [name, onSuccess],
  );

  const append = React.useCallback(
    (digit: string) => {
      if (busy || digits.length >= 4) return;
      const next = [...digits, digit];
      setDigits(next);
      if (next.length === 4) void submit(next.join(""));
    },
    [busy, digits, submit],
  );

  const remove = React.useCallback(() => {
    if (busy) return;
    setError("");
    setDigits((current) => current.slice(0, -1));
  }, [busy]);

  const clear = React.useCallback(() => {
    if (busy) return;
    setError("");
    setDigits([]);
  }, [busy]);

  React.useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (/^\d$/.test(event.key)) {
        event.preventDefault();
        append(event.key);
      } else if (event.key === "Backspace") {
        event.preventDefault();
        remove();
      } else if (event.key === "Escape") {
        clear();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [append, remove, clear]);

  return (
    <div className="flex min-h-dvh items-center justify-center bg-[#080B14] p-4">
      <div className="w-full max-w-sm rounded-[2rem] bg-[#111A2B] px-6 py-9 shadow-2xl">
        <h1 className="text-center text-2xl font-bold text-[#F6F8FB]">Dashboard Access</h1>
        <p className="mt-2 text-center text-sm text-[#8E9BB1]">Enter your PIN to continue</p>
        <p className="mt-1 text-center text-xs text-[#6F7D94]">as {name}</p>

        <div className="mt-8 flex justify-center gap-3" aria-label="PIN entry">
          {[0, 1, 2, 3].map((index) => (
            <div
              key={index}
              aria-label={`Digit ${index + 1} of 4`}
              className="flex size-14 items-center justify-center rounded-2xl border border-[#3D4B63] bg-[#1B2639] text-2xl font-semibold text-[#F6F8FB]"
            >
              {digits[index] ? "•" : ""}
            </div>
          ))}
        </div>

        <p className="mt-3 h-5 text-center text-xs text-red-400" role="alert">
          {error}
        </p>

        <div className="mt-5 grid grid-cols-3 gap-3">
          {KEYS.map((key) => (
            <button
              key={key}
              type="button"
              disabled={busy}
              aria-label={key === "Backspace" ? "Delete last digit" : key}
              onClick={() => {
                if (key === "Clear") clear();
                else if (key === "Backspace") remove();
                else append(key);
              }}
              className="h-14 rounded-2xl border border-[#3D4B63] bg-[#1B2639] text-xl font-semibold text-[#F6F8FB] transition-colors hover:bg-[#26344B] disabled:opacity-50"
            >
              {key === "Backspace" ? "⌫" : key}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={onSwitchUser}
          className="mt-5 w-full text-center text-xs text-[#8E9BB1] underline hover:text-[#F6F8FB]"
        >
          Not {name}? Switch user
        </button>
      </div>
    </div>
  );
}
