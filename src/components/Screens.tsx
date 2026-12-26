"use client";

import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from "react";
import type { Difficulty } from "@/lib/content/location-pool";
import type { GameState, RoundSummary } from "@/lib/game/types";
import { CountUp, Credit, Icon, LogoMark, PlaceStamp, stampState, type StampState } from "./ui";

// Matches how scripts/pick-towns.mts sorts towns by size.
const LEVELS: { difficulty: Difficulty; name: string; places: string }[] = [
  { difficulty: "easy", name: "Easy", places: "Big cities" },
  { difficulty: "medium", name: "Medium", places: "Smaller cities" },
  { difficulty: "hard", name: "Hard", places: "Small towns" },
];

// The pile of stamps: round picture, position, tilt and size. The last one lies on top.
const PILE = [
  { round: 5, x: 4, y: 6, tilt: -8, size: 34 },
  { round: 3, x: 56, y: 0, tilt: 7, size: 36 },
  { round: 2, x: 2, y: 52, tilt: 5, size: 36 },
  { round: 4, x: 60, y: 50, tilt: -6, size: 34 },
  { round: 1, x: 29, y: 22, tilt: -2, size: 42 },
];

export function StartScreen(props: {
  disabled: boolean;
  notice: ReactNode;
  onStart: (difficulty: Difficulty, timed: boolean) => void;
}) {
  const [timed, setTimed] = useState(true);
  return (
    <div className="start">
      <main className="say">
        <h1>
          <LogoMark size="1em" />
          TerraSeekers
        </h1>
        <p className="pitch">Learn to recognize the world, one place at a time.</p>
        <ol className="how">
          <li>
            <b>Look around</b> a real street photo. Drag to turn.
          </li>
          <li>
            <b>Pick the continent.</b> One try, 20 points.
          </li>
          <li>
            <b>Name the country.</b> Three tries, worth 80, 50, then 20. Each miss unlocks a hint.
          </li>
          <li>
            <b>Pick the town</b> from four choices for 100 more.
          </li>
        </ol>
        {props.notice}
        <div className="levels" role="group" aria-label="Choose a level">
          {LEVELS.map(({ difficulty, name, places }) => (
            <div key={difficulty} className="lv">
              <button
                type="button"
                className="level perf"
                disabled={props.disabled}
                onClick={() => props.onStart(difficulty, timed)}
              >
                <b>{name}</b>
                <span>{places}</span>
              </button>
            </div>
          ))}
        </div>
        <label className="timed">
          <input type="checkbox" checked={timed} onChange={(event) => setTimed(event.target.checked)} />
          <span>
            <b>Play against the clock.</b> 90 seconds a round, starting when the photo loads.
          </span>
        </label>
        <p>Five rounds, up to 200 points each.</p>
      </main>
      <div className="art" aria-hidden="true">
        <div className="pile">
          {PILE.map(({ round, x, y, tilt, size }) => (
            <div
              key={round}
              className="pp"
              style={
                { "--x": `${x}%`, "--y": `${y}%`, "--a": `${tilt}deg`, "--pw": `${size}%` } as CSSProperties
              }
            >
              <PlaceStamp round={round} state={round === 1 ? "complete" : "blank"} points={200} />
            </div>
          ))}
        </div>
      </div>
      <Credit />
    </div>
  );
}

export function LoadingScreen({ text }: { text: string }) {
  return (
    <div className="full">
      <main className="wait" role="status">
        <PlaceStamp round={1} state="blank" />
        <h2>{text}</h2>
      </main>
      <Credit />
    </div>
  );
}

export function ExpiredScreen({ onRestart }: { onRestart: () => void }) {
  return (
    <div className="full">
      <main className="wait" role="alert">
        <h2>This game has expired</h2>
        <p>Games are kept for a day. Start a new one and you&apos;ll get five new places.</p>
        <button type="button" className="btn main" onClick={onRestart}>
          Start a new game
        </button>
      </main>
      <Credit />
    </div>
  );
}

function describeSummary(round: RoundSummary): { state: StampState; text: string } {
  if (round.skipped) return { state: "skipped", text: "Skipped" };
  const state = stampState(round);
  if (round.points === 200) return { state, text: "Perfect" };
  if (state === "complete") return { state, text: "Country and town" };
  if (state === "won") return { state, text: "Country only" };
  if (state === "started") return { state, text: "Continent only" };
  return { state, text: round.timedOut ? "Out of time" : "Missed" };
}

export function ResultsScreen(props: { game: GameState; fresh: boolean; onLeave: () => void }) {
  const { game, fresh } = props;
  const rounds = game.summary!;
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus({ preventScroll: true }), []);
  return (
    <div className="over">
      <header className="total">
        <p className="n">
          <CountUp to={game.score} animate={fresh} /> <small>out of 1,000</small>
        </p>
        <div>
          <h1 ref={heading} tabIndex={-1}>
            Your five places
          </h1>
          <p>
            You named {rounds.filter((round) => round.countryRight).length} of 5 countries and{" "}
            {rounds.filter((round) => round.townRight).length} of 5 towns.
          </p>
        </div>
        <button type="button" className="btn main" onClick={props.onLeave}>
          Play again
        </button>
      </header>
      <main>
        <ol className="sheet">
          {rounds.map((round) => {
            const { state, text } = describeSummary(round);
            return (
              <li key={round.number}>
                <PlaceStamp round={round.number} state={state} points={round.points} />
                <div>
                  <h2>{round.town}</h2>
                  <p>{round.country}</p>
                  <p className="pts">{round.points} points</p>
                  <p className="st">
                    {state === "missed" ? (
                      <Icon name="cross" />
                    ) : (
                      state !== "skipped" && <Icon name="tick" />
                    )}
                    {text}
                  </p>
                </div>
              </li>
            );
          })}
        </ol>
      </main>
      <Credit />
    </div>
  );
}
