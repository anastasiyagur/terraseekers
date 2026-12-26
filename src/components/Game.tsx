"use client";

import { useEffect, useRef, useState } from "react";
import type { Difficulty } from "@/lib/content/location-pool";
import { request, RequestError } from "@/lib/game/client";
import { CONTINENTS, type Country, type GameState } from "@/lib/game/types";
import { Panorama } from "./Panorama";
import { ContinentPanel, CountryPanel, describeResult, hintValues, ResultPanel, TownPanel } from "./RoundPanels";
import { ExpiredScreen, LoadingScreen, ResultsScreen, StartScreen } from "./Screens";
import { endTime, Timer } from "./Timer";
import { LogoMark, Notice, PlaceStamp } from "./ui";
import { usePhoneKeyboard } from "./usePhoneKeyboard";

const SAVED_GAME = "terraseekers-game";

type Problem = { title: string; text: string; label: string; retry: () => void };

export function Game() {
  const root = useRef<HTMLDivElement>(null);
  const [loading, setLoading] = useState<string | null>("Opening the game…");
  const [countries, setCountries] = useState<Country[]>([]);
  const [game, setGame] = useState<GameState | null>(null);
  // When the round's time runs out, on this browser's performance clock.
  const [endsAt, setEndsAt] = useState<number | null>(null);
  // Counts moves, so a late answer to an older request cannot undo a newer one.
  const moves = useRef(0);
  const [showResults, setShowResults] = useState(false);
  const [busy, setBusy] = useState(false);
  const [fresh, setFresh] = useState(false);
  const [expired, setExpired] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [announcement, setAnnouncement] = useState("");
  // Which round the last photo result belongs to. Any other round is still loading.
  const [photo, setPhoto] = useState<{ roundId: string; result: "ready" | "failed" } | null>(null);
  const [attempt, setAttempt] = useState(0);

  usePhoneKeyboard(root);

  function show(next: GameState) {
    setGame(next);
    setEndsAt(endTime(next.round.msLeft));
  }

  async function open() {
    try {
      setCountries(await request<Country[]>("/api/countries"));
      const saved = localStorage.getItem(SAVED_GAME);
      if (!saved) return;
      try {
        show(await request<GameState>(`/api/games/${saved}`));
      } catch (cause) {
        // An old game is not an error: just show the start screen.
        if (!(cause instanceof RequestError && cause.status < 500)) throw cause;
        localStorage.removeItem(SAVED_GAME);
      }
    } catch {
      setProblem({
        title: "The game didn't open.",
        text: "Check your connection, then try again.",
        label: "Try again",
        retry: () => {
          setProblem(null);
          setLoading("Opening the game…");
          void open();
        },
      });
    } finally {
      setLoading(null);
    }
  }

  useEffect(() => {
    void open();
    // Once, when the page opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Sends one move and shows the new state. Sending the same move twice never scores twice. */
  async function move(action: () => Promise<GameState>): Promise<boolean> {
    setBusy(true);
    moves.current += 1;
    try {
      const next = await action();
      setProblem(null);
      setFresh(true);
      show(next);
      setAnnouncement(describeMove(next));
      return true;
    } catch (cause) {
      if (cause instanceof RequestError && cause.code === "GAME_NOT_FOUND") {
        setExpired(true);
      } else if (cause instanceof RequestError && cause.status === 409) {
        setProblem({
          title: cause.message,
          text: "You may have this game open somewhere else.",
          label: "Catch up",
          retry: () => void move(() => request<GameState>(`/api/games/${game!.gameId}`)),
        });
      } else {
        setProblem({
          title: "That didn't go through.",
          text: "Check your connection. Sending it again won't cost an extra try.",
          label: "Send again",
          retry: () => void move(action),
        });
      }
      return false;
    } finally {
      setBusy(false);
    }
  }

  /** Starts the clock once the photo shows. If this fails, the first guess starts it instead. */
  async function begin({ gameId, timed, round }: GameState) {
    if (!timed || round.msLeft !== null || round.stage === "done") return;
    const before = moves.current;
    try {
      const next = await request<GameState>(`/api/games/${gameId}/begin`, { roundId: round.id });
      if (moves.current === before) show(next);
    } catch (cause) {
      console.warn("The clock did not start:", cause);
    }
  }

  async function start(difficulty: Difficulty, timed: boolean) {
    setProblem(null);
    setLoading("Finding five places…");
    try {
      const started = await request<GameState>("/api/games", { difficulty, timed });
      localStorage.setItem(SAVED_GAME, started.gameId);
      setShowResults(false);
      setFresh(false);
      moves.current += 1;
      show(started);
      setAnnouncement(describeMove(started));
    } catch (cause) {
      setProblem({
        title: "The game didn't start.",
        text:
          cause instanceof RequestError && cause.status < 500
            ? cause.message
            : "Check your connection, then try again.",
        label: "Try again",
        retry: () => void start(difficulty, timed),
      });
    } finally {
      setLoading(null);
    }
  }

  const play = (action: "continent" | "country" | "town" | "timeup" | "skip" | "next", extra?: object) => {
    const url = `/api/games/${game!.gameId}/${action}`;
    const body = { roundId: game!.round.id, ...extra };
    return move(() => request<GameState>(url, body));
  };

  function leave() {
    localStorage.removeItem(SAVED_GAME);
    setGame(null);
    setExpired(false);
    setProblem(null);
    setAnnouncement("");
  }

  const notice = problem && (
    <Notice
      title={problem.title}
      action={{ label: problem.label, onClick: problem.retry, disabled: busy }}
    >
      {problem.text}
    </Notice>
  );

  function renderRound(state: GameState) {
    const { round, score, status, totalRounds } = state;
    const photoState = photo?.roundId === round.id ? photo.result : "loading";
    const panel = { round, busy, fresh, notice };
    const ready = photoState === "ready";
    const skip = () => void play("skip");
    return (
      <div className="round">
        <header className="bar">
          <span className="logo">
            <LogoMark size={28} />
            <b className="font-normal">TerraSeekers</b>
          </span>
          <div>
            {endsAt !== null && round.stage !== "done" && (
              <Timer key={endsAt} endsAt={endsAt} onEnd={() => void play("timeup")} />
            )}
            <span className="stat">
              Round{" "}
              <b>
                {round.number} of {totalRounds}
              </b>
            </span>
            <span className="stat">
              Score <b>{score}</b>
            </span>
          </div>
        </header>
        <div className="photo">
          <Panorama
            view={round.view}
            attempt={attempt}
            onResult={(result) => {
              setPhoto({ roundId: round.id, result });
              if (result === "ready") void begin(state);
            }}
          />
          {photoState === "loading" && (
            <div className="cover">
              <div className="wait" role="status">
                <PlaceStamp round={round.number} state="blank" />
                <h2>Loading the photo…</h2>
              </div>
            </div>
          )}
          {photoState === "failed" && (
            <div className="cover">
              <div className="wait" role="alert">
                <h2>This photo didn&apos;t load</h2>
                {round.stage !== "done" && (
                  <p>Try it again, or skip it. A skipped round doesn&apos;t count as wrong.</p>
                )}
                <div className="acts">
                  <button
                    type="button"
                    className="btn main"
                    onClick={() => {
                      setPhoto(null);
                      setAttempt(attempt + 1);
                    }}
                  >
                    Try again
                  </button>
                  {round.stage !== "done" && (
                    <button type="button" className="btn quiet" disabled={busy} onClick={skip}>
                      Skip round
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
        {round.stage === "continent" && (
          <ContinentPanel
            key={round.id}
            {...panel}
            ready={ready}
            onPick={(continent) => void play("continent", { continent })}
            onSkip={skip}
          />
        )}
        {round.stage === "country" && (
          <CountryPanel
            key={round.id}
            {...panel}
            countries={countries}
            ready={ready}
            onGuess={({ code }) => play("country", { countryCode: code })}
            onSkip={skip}
          />
        )}
        {round.stage === "town" && (
          <TownPanel
            {...panel}
            ready={ready}
            onPick={(town) => void play("town", { town })}
            onSkip={skip}
          />
        )}
        {round.stage === "done" && (
          <ResultPanel
            {...panel}
            isLast={status === "completed"}
            onNext={() => (status === "completed" ? setShowResults(true) : void play("next"))}
          />
        )}
      </div>
    );
  }

  return (
    <div ref={root} className="postmark">
      <p className="sr" role="status">
        {announcement}
      </p>
      {loading ? (
        <LoadingScreen text={loading} />
      ) : expired ? (
        <ExpiredScreen onRestart={leave} />
      ) : !game ? (
        <StartScreen disabled={countries.length === 0} notice={notice} onStart={start} />
      ) : showResults && game.summary ? (
        <ResultsScreen game={game} fresh={fresh} onLeave={leave} />
      ) : (
        renderRound(game)
      )}
    </div>
  );
}

/** What just happened, for screen readers. */
function describeMove({ round }: GameState): string {
  if (round.stage === "done") {
    return `${describeResult(round).text} It was ${round.town}, ${round.country!.name}.`;
  }
  if (round.stage === "town") {
    return `Yes, ${round.country!.name}. ${round.countryPoints} points. Now pick the town.`;
  }
  if (round.stage === "continent") return `Round ${round.number}. Which continent is this?`;
  const last = round.guesses.at(-1);
  if (!last) {
    const continent = CONTINENTS[round.continent!];
    return `${round.continentPoints ? "Yes" : "No"}, it is ${continent}. ${round.continentPoints} points. Which country is this?`;
  }
  const hint = hintValues(round)[round.guesses.length - 1];
  return `${last.name} is wrong. ${hint ? `New hint: ${hint}. ` : ""}Tries left: ${round.guessesLeft}.`;
}
