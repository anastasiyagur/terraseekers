"use client";

import { useEffect, useState } from "react";
import { DIFFICULTIES, type Difficulty } from "@/lib/content/location-pool";
import type { Country, GameState, Round } from "@/lib/game/types";
import { CountryGuess } from "./CountryGuess";
import { Panorama } from "./Panorama";

const SAVED_GAME = "terraseekers-game";
const BUTTON = "min-h-11 rounded border px-4 disabled:opacity-50";
const CONTINENTS: Record<string, string> = {
  AF: "Africa",
  AN: "Antarctica",
  AS: "Asia",
  EU: "Europe",
  NA: "North America",
  OC: "Oceania",
  SA: "South America",
};

async function request<T>(url: string, body?: object): Promise<T> {
  const response = await fetch(url, {
    method: body ? "POST" : "GET",
    headers: body && { "Content-Type": "application/json" },
    body: body && JSON.stringify(body),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(data?.error?.message ?? "Something went wrong. Please try again.");
  }
  return data;
}

export function Game() {
  const [loading, setLoading] = useState(true);
  const [countries, setCountries] = useState<Country[]>([]);
  const [game, setGame] = useState<GameState | null>(null);
  const [showResults, setShowResults] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      setCountries(await request<Country[]>("/api/countries"));
      const saved = localStorage.getItem(SAVED_GAME);
      if (!saved) return;
      // An old or expired game is not an error: just show the start screen.
      setGame(await request<GameState>(`/api/games/${saved}`).catch(() => null));
    }
    load()
      .catch((cause) => setError(cause.message))
      .finally(() => setLoading(false));
  }, []);

  async function run(action: () => Promise<GameState>) {
    setBusy(true);
    setError(null);
    try {
      setGame(await action());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  const start = (difficulty: Difficulty) =>
    run(async () => {
      const started = await request<GameState>("/api/games", { difficulty });
      localStorage.setItem(SAVED_GAME, started.gameId);
      setShowResults(false);
      return started;
    });

  const play = (action: "country" | "town" | "skip" | "next", extra?: object) =>
    run(() =>
      request<GameState>(`/api/games/${game!.gameId}/${action}`, {
        roundId: game!.round.id,
        ...extra,
      }),
    );

  function leave() {
    localStorage.removeItem(SAVED_GAME);
    setGame(null);
    setError(null);
  }

  return (
    <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-4 p-4">
      <h1 className="text-2xl font-bold">TerraSeekers</h1>
      {error && (
        <p role="alert" className="border border-red-600 p-2">
          {error}
        </p>
      )}
      {loading ? (
        <p>Loading...</p>
      ) : !game ? (
        <Start busy={busy} onStart={start} />
      ) : showResults && game.summary ? (
        <Results game={game} onLeave={leave} />
      ) : (
        <>
          <p>
            Round {game.round.number} of {game.totalRounds} · Score {game.score}
          </p>
          <Panorama view={game.round.view} />
          <Guesses round={game.round} />
          {game.round.stage === "country" && (
            <CountryGuess
              key={game.round.id}
              countries={countries}
              guessed={game.round.guesses.map((guess) => guess.code)}
              guessesLeft={game.round.guessesLeft}
              busy={busy}
              onGuess={(countryCode) => play("country", { countryCode })}
            />
          )}
          {game.round.stage === "town" && (
            <TownGuess round={game.round} busy={busy} onGuess={(town) => play("town", { town })} />
          )}
          {game.round.stage === "done" ? (
            <RoundResult
              round={game.round}
              isLast={game.status === "completed"}
              busy={busy}
              onNext={() => (game.status === "completed" ? setShowResults(true) : play("next"))}
            />
          ) : (
            <button
              type="button"
              className={`${BUTTON} self-start`}
              disabled={busy}
              onClick={() => play("skip")}
            >
              Photo broken? Skip round
            </button>
          )}
        </>
      )}
      <footer className="mt-auto pt-6 text-sm">
        Place data from{" "}
        <a className="underline" href="https://www.geonames.org/">
          GeoNames
        </a>{" "}
        (
        <a className="underline" href="https://creativecommons.org/licenses/by/4.0/">
          CC BY 4.0
        </a>
        ), adapted.
      </footer>
    </main>
  );
}

function Start({ busy, onStart }: { busy: boolean; onStart: (difficulty: Difficulty) => void }) {
  return (
    <>
      <p>Look around the photo and work out where in the world it is.</p>
      <ol className="list-decimal pl-6">
        <li>Guess the country. You have five tries, and each miss can unlock a hint.</li>
        <li>Then pick the town from four choices for 100 more points.</li>
      </ol>
      <p>Five rounds, up to 200 points each.</p>
      <div className="flex flex-wrap gap-2">
        {DIFFICULTIES.map((difficulty) => (
          <button
            key={difficulty}
            type="button"
            className={`${BUTTON} capitalize`}
            disabled={busy}
            onClick={() => onStart(difficulty)}
          >
            {difficulty}
          </button>
        ))}
      </div>
    </>
  );
}

function Guesses({ round }: { round: Round }) {
  const { continent, population, firstLetter } = round.hints;
  return (
    <div aria-live="polite">
      {round.guesses.length > 0 && (
        <ul>
          {round.guesses.map((guess) => (
            <li key={guess.code}>
              {guess.correct ? "✓ Correct" : "✗ Wrong"}: {guess.name}
            </li>
          ))}
        </ul>
      )}
      {continent && <p>Hint: it is in {CONTINENTS[continent] ?? continent}.</p>}
      {population !== null && (
        <p>Hint: about {population.toLocaleString("en")} people live in this town.</p>
      )}
      {firstLetter && <p>Hint: the country starts with {firstLetter}.</p>}
    </div>
  );
}

function TownGuess(props: { round: Round; busy: boolean; onGuess: (town: string) => void }) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 font-bold">
        +{props.round.countryPoints} points. Which town in {props.round.country!.name}?
      </legend>
      {props.round.townOptions!.map((town) => (
        <button
          key={town}
          type="button"
          className={`${BUTTON} text-left`}
          disabled={props.busy}
          onClick={() => props.onGuess(town)}
        >
          {town}
        </button>
      ))}
    </fieldset>
  );
}

function RoundResult(props: { round: Round; isLast: boolean; busy: boolean; onNext: () => void }) {
  const { round } = props;
  return (
    <div className="flex flex-col items-start gap-2" aria-live="polite">
      <p className="font-bold">
        It was {round.town}, {round.country!.name}.
      </p>
      {round.chosenTown && (
        <p>
          {round.chosenTown === round.town ? "✓ Correct town" : "✗ Wrong town"}: {round.chosenTown}
        </p>
      )}
      <p>
        {round.skipped ? "Round skipped. " : ""}
        {round.countryPoints + round.townPoints} points this round.
      </p>
      <button type="button" className={BUTTON} disabled={props.busy} onClick={props.onNext}>
        {props.isLast ? "See results" : "Next round"}
      </button>
    </div>
  );
}

function Results({ game, onLeave }: { game: GameState; onLeave: () => void }) {
  return (
    <div className="flex flex-col items-start gap-3">
      <h2 className="text-xl font-bold">
        You scored {game.score} out of {game.totalRounds * 200}
      </h2>
      <ol className="list-decimal pl-6">
        {game.summary!.map((round) => (
          <li key={round.number}>
            {round.town}, {round.country}: {round.points} points{round.skipped ? " (skipped)" : ""}
          </li>
        ))}
      </ol>
      <button type="button" className={BUTTON} onClick={onLeave}>
        Play again
      </button>
    </div>
  );
}
