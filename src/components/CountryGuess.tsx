"use client";

import { type KeyboardEvent, type ReactNode, type SubmitEvent, useEffect, useRef, useState } from "react";
import type { Country } from "@/lib/game/types";
import { Icon } from "./ui";

// Common short names, so players are not stuck on the official one.
const SHORT_NAMES: Record<string, string> = { usa: "US", us: "US", america: "US", uk: "GB", uae: "AE" };
const MAX_SUGGESTIONS = 6;

const fold = (text: string) =>
  text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();

function suggest(countries: Country[], typed: string): Country[] {
  const query = fold(typed);
  if (!query) return [];
  const rank = (country: Country) => {
    const name = fold(country.name);
    if (country.code === SHORT_NAMES[query] || name === query) return 0;
    if (name.startsWith(query)) return 1;
    return name.includes(` ${query}`) ? 2 : 3;
  };
  return countries
    .filter((country) => rank(country) < 3)
    .sort((a, b) => rank(a) - rank(b))
    .slice(0, MAX_SUGGESTIONS);
}

/** The country box. Suggestions sit below it, because above it they would cover Google's logo. */
export function CountryGuess(props: {
  /** Countries on the round's continent. */
  countries: Country[];
  /** Every country, to explain why one from elsewhere is not in the list. */
  allCountries: Country[];
  continentName: string;
  guessed: string[];
  ready: boolean;
  busy: boolean;
  /** Past guesses, shown beside the label. */
  children: ReactNode;
  /** Resolves to true once the server has taken the guess. */
  onGuess: (country: Country) => Promise<boolean>;
}) {
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [message, setMessage] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const { ready } = props;

  const suggestions = suggest(
    props.countries.filter((country) => !props.guessed.includes(country.code)),
    text,
  );

  useEffect(() => {
    // On a touch screen this would throw the keyboard over the photo before anyone has looked.
    if (ready && matchMedia("(pointer: fine)").matches) input.current?.focus();
  }, [ready]);

  function type(value: string) {
    setText(value);
    setOpen(value.trim() !== "");
    setActive(-1);
    setMessage(null);
  }

  function choose(country: Country) {
    setText(country.name);
    setOpen(false);
    setActive(-1);
    setMessage(null);
    input.current?.focus();
  }

  function complain(problem: string) {
    setOpen(false);
    setMessage(problem);
  }

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    if (props.busy) return;
    if (open && active >= 0) return choose(suggestions[active]);
    const typed = fold(text);
    if (!typed) return complain("Type a country first.");
    const country =
      props.countries.find((c) => fold(c.name) === typed || c.code === SHORT_NAMES[typed]) ??
      (suggestions.length === 1 ? suggestions[0] : undefined);
    // None of these mistakes uses up a try.
    const elsewhere =
      !country &&
      props.allCountries.find((c) => fold(c.name) === typed || c.code === SHORT_NAMES[typed]);
    if (elsewhere) {
      return complain(`${elsewhere.name} isn't in ${props.continentName}. No try used.`);
    }
    if (!country) return complain("Pick a country from the list. No try used.");
    if (props.guessed.includes(country.code)) {
      return complain(`You already tried ${country.name}. No try used.`);
    }
    setOpen(false);
    setMessage(null);
    if (await props.onGuess(country)) type("");
    if (matchMedia("(pointer: fine)").matches) input.current?.focus();
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.key === "Escape") setOpen(false);
    if (!open || suggestions.length === 0) return;
    const step = event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const from = active < 0 && step < 0 ? 0 : active;
    const next = (from + step + suggestions.length) % suggestions.length;
    setActive(next);
    document.getElementById(`country-${next}`)?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }

  return (
    <>
      <form className="cbox" onSubmit={submit}>
        <label htmlFor="country">Which country is this?</label>
        {props.children}
        <div className="f">
          <input
            ref={input}
            id="country"
            role="combobox"
            aria-expanded={open && suggestions.length > 0}
            aria-controls="country-list"
            aria-autocomplete="list"
            aria-activedescendant={active >= 0 ? `country-${active}` : undefined}
            aria-describedby="country-message"
            autoComplete="off"
            spellCheck={false}
            enterKeyHint="go"
            placeholder="Start typing a country"
            value={text}
            readOnly={props.busy}
            onChange={(event) => type(event.target.value)}
            onKeyDown={onKeyDown}
          />
          <button type="submit" className="btn main" disabled={props.busy}>
            Guess
          </button>
        </div>
      </form>
      {open && suggestions.length > 0 && (
        <ul className="sugg open" id="country-list" role="listbox" aria-label="Countries">
          {suggestions.map((country, index) => (
            <li
              key={country.code}
              id={`country-${index}`}
              role="option"
              aria-selected={index === active}
              onMouseDown={(event) => event.preventDefault()} // keep the keyboard open
              onClick={() => choose(country)}
            >
              <Match name={country.name} typed={text.trim()} />
            </li>
          ))}
        </ul>
      )}
      <p id="country-message" role="status" className={message || (open && !suggestions.length) ? "note open" : "sr"}>
        {message ? (
          <>
            <Icon name="warning" />
            {message}
          </>
        ) : (
          open && suggestions.length === 0 && "No country matches that."
        )}
      </p>
    </>
  );
}

function Match({ name, typed }: { name: string; typed: string }) {
  const at = name.toLowerCase().indexOf(typed.toLowerCase());
  if (at < 0) return name;
  return (
    <>
      {name.slice(0, at)}
      <mark>{name.slice(at, at + typed.length)}</mark>
      {name.slice(at + typed.length)}
    </>
  );
}
