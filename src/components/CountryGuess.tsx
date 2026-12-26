"use client";

import { useState } from "react";
import type { Country } from "@/lib/game/types";

// Common short names, so players are not stuck on the official one.
const SHORT_NAMES: Record<string, string> = { usa: "US", us: "US", america: "US", uk: "GB", uae: "AE" };

export function CountryGuess(props: {
  countries: Country[];
  guessed: string[];
  guessesLeft: number;
  busy: boolean;
  onGuess: (code: string) => Promise<void>;
}) {
  const [text, setText] = useState("");
  const [message, setMessage] = useState<string | null>(null);

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const typed = text.trim().toLowerCase();
    const country = props.countries.find(
      (c) => c.name.toLowerCase() === typed || c.code === SHORT_NAMES[typed],
    );
    // Neither of these mistakes uses up a guess.
    if (!country) return setMessage("Pick a country from the list.");
    if (props.guessed.includes(country.code)) return setMessage("You already tried that one.");
    setMessage(null);
    setText("");
    void props.onGuess(country.code);
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-2">
      <label htmlFor="country" className="font-bold">
        Which country is this? ({props.guessesLeft} {props.guessesLeft === 1 ? "guess" : "guesses"}{" "}
        left)
      </label>
      <div className="flex gap-2">
        <input
          id="country"
          list="countries"
          autoComplete="off"
          placeholder="Start typing a country"
          value={text}
          onChange={(event) => setText(event.target.value)}
          aria-describedby="country-message"
          className="min-h-11 min-w-0 flex-1 rounded border px-3"
        />
        <button
          type="submit"
          disabled={props.busy || text.trim() === ""}
          className="min-h-11 rounded border px-4 disabled:opacity-50"
        >
          Guess
        </button>
      </div>
      <datalist id="countries">
        {props.countries
          .filter((country) => !props.guessed.includes(country.code))
          .map((country) => (
            <option key={country.code} value={country.name} />
          ))}
      </datalist>
      <p id="country-message" role="status">
        {message}
      </p>
    </form>
  );
}
