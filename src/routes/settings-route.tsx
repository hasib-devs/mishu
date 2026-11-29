import * as React from "react";
import { Link } from "react-router";

import { useAuth } from "@/components/app-gate";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { changePin, logout } from "@/lib/auth-api";

export function SettingsRoute() {
  const { session, setSession } = useAuth();
  const [currentPin, setCurrentPin] = React.useState("");
  const [newPin, setNewPin] = React.useState("");
  const [message, setMessage] = React.useState("");
  const [error, setError] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  if (!session?.admin) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-background text-sm">
        <p className="text-muted-foreground">Settings are not available for this user.</p>
        <Link to="/" className="text-primary underline">
          Back to chat
        </Link>
      </div>
    );
  }

  return (
    <div className="flex min-h-dvh items-center justify-center bg-background p-6">
      <div className="w-full max-w-sm rounded-2xl border bg-card p-6 shadow-sm">
        <h1 className="text-xl font-semibold">Settings</h1>
        <p className="mt-1 text-sm text-muted-foreground">Signed in as {session.name}</p>

        <form
          className="mt-6 space-y-4"
          onSubmit={async (event) => {
            event.preventDefault();
            setBusy(true);
            setError("");
            setMessage("");
            try {
              await changePin(currentPin, newPin);
              setCurrentPin("");
              setNewPin("");
              setMessage("PIN updated.");
            } catch {
              setError("Could not change the PIN. Check the current PIN and try again.");
            } finally {
              setBusy(false);
            }
          }}
        >
          <label className="block text-sm">
            Current PIN
            <Input
              type="password"
              inputMode="numeric"
              maxLength={4}
              value={currentPin}
              onChange={(event) => setCurrentPin(event.target.value)}
              className="mt-1"
              required
            />
          </label>
          <label className="block text-sm">
            New PIN (4 digits)
            <Input
              type="password"
              inputMode="numeric"
              pattern="[0-9]{4}"
              maxLength={4}
              value={newPin}
              onChange={(event) => setNewPin(event.target.value)}
              className="mt-1"
              required
            />
          </label>
          {error ? <p className="text-sm text-destructive">{error}</p> : null}
          {message ? <p className="text-sm text-emerald-600">{message}</p> : null}
          <Button type="submit" disabled={busy} className="w-full">
            {busy ? "Saving…" : "Change PIN"}
          </Button>
        </form>

        <div className="mt-6 flex items-center justify-between border-t pt-4 text-sm">
          <Link to="/" className="text-primary underline">
            Back to chat
          </Link>
          <button
            type="button"
            className="text-muted-foreground hover:text-foreground"
            onClick={async () => {
              await logout().catch(() => undefined);
              setSession(null);
            }}
          >
            Log out
          </button>
        </div>
      </div>
    </div>
  );
}
