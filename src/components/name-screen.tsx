import * as React from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type NameScreenProps = {
  initialName: string;
  onContinue: (name: string) => void;
};

export function NameScreen({ initialName, onContinue }: NameScreenProps) {
  const [name, setName] = React.useState(initialName);

  return (
    <div className="flex min-h-dvh items-center justify-center bg-[#080B14] p-6">
      <form
        className="w-full max-w-sm rounded-[2rem] bg-[#111A2B] p-8 text-center shadow-2xl"
        onSubmit={(event) => {
          event.preventDefault();
          const trimmed = name.trim();
          if (!trimmed) return;
          localStorage.setItem("mishu.userName", trimmed);
          onContinue(trimmed);
        }}
      >
        <h1 className="text-2xl font-semibold text-[#F6F8FB]">Welcome</h1>
        <p className="mt-2 text-sm text-[#8E9BB1]">What&apos;s your name?</p>
        <Input
          autoFocus
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Your name"
          maxLength={40}
          aria-label="Your name"
          className="mt-6 h-12 border-[#3D4B63] bg-[#1B2639] text-center text-[#F6F8FB] placeholder:text-[#8E9BB1]"
        />
        <Button
          type="submit"
          disabled={name.trim().length === 0}
          className="mt-4 h-12 w-full bg-[#24334B] text-[#F6F8FB] hover:bg-[#2D3E5B]"
        >
          Continue
        </Button>
      </form>
    </div>
  );
}
