"use client";

import { Loader2, SendHorizonal } from "lucide-react";
import { useState } from "react";

import { cn } from "@/lib/cn";

type Props = {
  disabled?: boolean;
  onSubmit: (query: string) => void;
};

export function QueryInput({ disabled, onSubmit }: Props) {
  const [value, setValue] = useState("");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = value.trim();
    if (!trimmed || disabled) return;
    onSubmit(trimmed);
  };

  return (
    <form
      onSubmit={handleSubmit}
      className={cn(
        "glass-strong flex items-end gap-3 rounded-2xl p-2.5 pl-4 transition-all",
        "focus-within:ring-1 focus-within:ring-accent/40",
      )}
    >
      <textarea
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
            handleSubmit(e);
          }
        }}
        placeholder="Ask anything — e.g. What are the most promising approaches to long-context LLMs in 2026?"
        rows={3}
        className={cn(
          "flex-1 resize-none bg-transparent py-2 text-[15px] leading-relaxed text-fg",
          "placeholder:text-fg-subtle focus:outline-none",
        )}
        disabled={disabled}
      />
      <button
        type="submit"
        disabled={disabled || value.trim().length < 3}
        className="btn-primary"
      >
        {disabled ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <SendHorizonal className="h-4 w-4" />
        )}
        Run
      </button>
    </form>
  );
}
