"use client";

import { type ReactNode, useEffect, useRef } from "react";
import { CONTINENTS, type Continent, type Country, type Round } from "@/lib/game/types";
import { CountryGuess } from "./CountryGuess";
import { CountUp, Credit, Icon, PlaceStamp, Postmark, stampState, type StampState } from "./ui";

const TRY_POINTS = [80, 50, 20];

const plural = (count: number, one: string, many: string) => (count === 1 ? one : many);

/** The unlocked hints as text, in order. The server sends null for the ones still locked. */
export function hintValues({ hints }: Round): (string | null)[] {
  return [
    hints.population === null ? null : `About ${hints.population.toLocaleString("en")}`,
    hints.firstLetter,
  ];
}

type PanelProps = {
  round: Round;
  busy: boolean;
  /** True when the player's own move led here, not a page reload. */
  fresh: boolean;
  /** An error message about the last move. */
  notice: ReactNode;
};

export function Foot({ onSkip, busy }: { onSkip?: () => void; busy?: boolean }) {
  return (
    <div className="foot">
      {onSkip ? (
        <button type="button" className="skip" disabled={busy} onClick={onSkip}>
          Photo broken? Skip
        </button>
      ) : (
        <span />
      )}
      <Credit />
    </div>
  );
}

/** The three steps of a round, with what each one earned so far. */
function Steps({ round }: { round: Round }) {
  const current = round.stage === "continent" ? 0 : round.stage === "country" ? 1 : 2;
  const steps = [
    { name: "Continent", answer: round.continent && CONTINENTS[round.continent], points: round.continentPoints },
    { name: "Country", answer: round.country?.name, points: round.countryPoints },
    { name: "Town", answer: null, points: 0 },
  ];
  return (
    <ol className="steps" aria-label="Steps in this round">
      {steps.map(({ name, answer, points }, index) => (
        <li
          key={name}
          className={index === current ? "now" : index < current ? "past" : ""}
          aria-current={index === current ? "step" : undefined}
        >
          {index < current ? (
            <>
              {/* A missed continent shows the right one, so a cross beside it would mislead. */}
              {points > 0 && <Icon name="tick" />}
              <span className="name">{points > 0 ? answer : `It's ${answer}`}</span> <b>+{points}</b>
            </>
          ) : (
            <>
              {index + 1}. {name}
            </>
          )}
        </li>
      ))}
    </ol>
  );
}

export function ContinentPanel(
  props: PanelProps & {
    ready: boolean;
    onPick: (continent: Continent) => void;
    onSkip: () => void;
  },
) {
  const heading = useFocusWhenFresh(props.fresh);
  return (
    <main className="dock continent" inert={!props.ready}>
      <Steps round={props.round} />
      <div className="ask">
        {props.notice}
        <h2 ref={heading} tabIndex={-1}>
          Which continent is this?
        </h2>
        <p className="sub">One try, worth 20 points. You move on either way.</p>
        <div className="continents">
          {(Object.keys(CONTINENTS) as Continent[]).map((code) => (
            <button
              key={code}
              type="button"
              className="pick"
              disabled={props.busy}
              onClick={() => props.onPick(code)}
            >
              {CONTINENTS[code]}
            </button>
          ))}
        </div>
      </div>
      <Foot onSkip={props.onSkip} busy={props.busy} />
    </main>
  );
}

export function CountryPanel(
  props: PanelProps & {
    countries: Country[];
    /** False until the photo shows: guessing without it would be unfair. */
    ready: boolean;
    onGuess: (country: Country) => Promise<boolean>;
    onSkip: () => void;
  },
) {
  const { round, fresh } = props;
  const continent = round.continent!;
  const misses = round.guesses.filter((guess) => !guess.correct);
  const values = hintValues(round);
  const triesLeft = `${round.guessesLeft} ${plural(round.guessesLeft, "try", "tries")} left`;
  return (
    <main className="dock country" inert={!props.ready}>
      <Steps round={round} />
      <p className="mini">
        <b>{triesLeft}</b>. {[CONTINENTS[continent], ...values.filter(Boolean)].join(", ")}
      </p>
      <CountryGuess
        countries={props.countries.filter((country) => country.continents.includes(continent))}
        allCountries={props.countries}
        continentName={CONTINENTS[continent]}
        guessed={round.guesses.map((guess) => guess.code)}
        ready={props.ready}
        busy={props.busy}
        onGuess={props.onGuess}
      >
        {misses.length > 0 && (
          <ul className="wrong" aria-label="Wrong guesses">
            <li className="w">Wrong:</li>
            {misses.map((guess) => (
              <li key={guess.code}>
                <Icon name="cross" />
                {guess.name}
              </li>
            ))}
          </ul>
        )}
      </CountryGuess>
      <div className="tries">
        <p>
          <b>{triesLeft}.</b> This one is worth {TRY_POINTS[misses.length]}.
        </p>
        <ol aria-hidden="true">
          {TRY_POINTS.map((points, index) => {
            const used = index < misses.length;
            const now = index === misses.length;
            const justUsed = fresh && index === misses.length - 1;
            return (
              <li
                key={points}
                className={`try perf ${used ? "used" : now ? "now" : ""} ${justUsed ? "a-cancel" : ""}`}
              >
                {used && <Icon name="cross" />}
                <span>{points}</span>
              </li>
            );
          })}
        </ol>
      </div>
      <ul className="hints" aria-label="Hints">
        <li className={`hint perf ${fresh && misses.length === 0 ? "a-peel" : ""}`}>
          <span>Continent</span>
          <b>{CONTINENTS[continent]}</b>
        </li>
        {["Population", "First letter"].map((name, index) => {
          const missesNeeded = index + 1 - misses.length;
          if (missesNeeded > 0) {
            return (
              <li key={name} className="hint locked">
                <span>{name}</span>
                <b>
                  <Icon name="lock" />
                  {missesNeeded} more {plural(missesNeeded, "miss", "misses")}
                </b>
              </li>
            );
          }
          const justUnlocked = fresh && index === misses.length - 1;
          return (
            <li key={name} className={`hint perf ${justUnlocked ? "a-peel" : ""}`}>
              <span>{name}</span>
              <b>{values[index] ?? "Unknown"}</b>
            </li>
          );
        })}
      </ul>
      {props.notice ?? <Foot onSkip={props.onSkip} busy={props.busy} />}
    </main>
  );
}

/** Moves keyboard and screen reader users to the new panel after their own move. */
function useFocusWhenFresh(fresh: boolean) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (fresh) heading.current?.focus({ preventScroll: true });
  }, [fresh]);
  return heading;
}

export function TownPanel(
  props: PanelProps & { ready: boolean; onPick: (town: string) => void; onSkip: () => void },
) {
  const { round, fresh } = props;
  const heading = useFocusWhenFresh(fresh);
  return (
    <main className="dock town" inert={!props.ready}>
      <Steps round={round} />
      <div className="earned">
        <Postmark text={`+${round.countryPoints}`} className={`red ${fresh ? "a-thump" : ""}`} />
        <p>
          <Icon name="tick" /> <b>Yes, {round.country!.name}.</b>
          <br />
          {round.countryPoints} points
        </p>
      </div>
      <div className="ask">
        {props.notice}
        <h2 ref={heading} tabIndex={-1}>
          Which town is it?
        </h2>
        <p className="sub">Get it right for 100 more points.</p>
        <div className="towns">
          {round.townOptions!.map((town) => (
            <button
              key={town}
              type="button"
              className="pick"
              disabled={props.busy}
              onClick={() => props.onPick(town)}
            >
              {town}
            </button>
          ))}
        </div>
      </div>
      <Foot onSkip={props.onSkip} busy={props.busy} />
    </main>
  );
}

export function describeResult(round: Round): { state: StampState; text: string } {
  const points = round.continentPoints + round.countryPoints + round.townPoints;
  const kept = points > 0 ? ` You keep your ${points} points.` : "";
  if (round.skipped) return { state: "skipped", text: `Skipped.${kept || " Not counted as wrong."}` };
  const state = stampState({
    continentRight: round.continentPoints > 0,
    countryRight: round.countryPoints > 0,
    townRight: round.townPoints > 0,
  });
  if (round.timedOut) return { state, text: `Time's up.${kept}` };
  if (state === "missed") return { state, text: "You missed this one." };
  if (state === "started") return { state, text: "You got the continent." };
  if (state === "won") return { state, text: "You got the country." };
  return {
    state,
    text: points === 200 ? "Perfect. Everything right, first try." : "Country and town, both right.",
  };
}

export function ResultPanel(props: PanelProps & { isLast: boolean; onNext: () => void }) {
  const { round, fresh } = props;
  const heading = useFocusWhenFresh(fresh);
  const { state, text } = describeResult(round);
  const points = round.continentPoints + round.countryPoints + round.townPoints;
  const right = state === "complete" || state === "won" || state === "started";
  return (
    <main className="dock done">
      <PlaceStamp round={round.number} state={state} points={points} fresh={fresh} />
      <div className={fresh ? "a-in" : ""}>
        <p className="say">
          {!round.timedOut && right && <Icon name="tick" />}
          {!round.timedOut && state === "missed" && <Icon name="cross" />}
          {text}
        </p>
        <h2 ref={heading} tabIndex={-1}>
          {round.town}, {round.country!.name}
        </h2>
        <dl className="sum">
          {round.chosenContinent && (
            <div>
              <dt>
                <Icon name={round.continentPoints ? "tick" : "cross"} />
                {round.continentPoints
                  ? CONTINENTS[round.chosenContinent]
                  : `You picked ${CONTINENTS[round.chosenContinent]}`}
              </dt>
              <dd>+{round.continentPoints}</dd>
            </div>
          )}
          {round.countryPoints > 0 && (
            <div>
              <dt>
                <Icon name="tick" />
                {round.country!.name}, try {round.guesses.length}
              </dt>
              <dd>+{round.countryPoints}</dd>
            </div>
          )}
          {round.chosenTown && (
            <div>
              <dt>
                <Icon name={round.townPoints ? "tick" : "cross"} />
                {round.townPoints ? round.chosenTown : `You picked ${round.chosenTown}`}
              </dt>
              <dd>+{round.townPoints}</dd>
            </div>
          )}
          {!round.countryPoints && round.guesses.length > 0 && (
            <div>
              <dt>
                <Icon name="cross" />
                You tried {round.guesses.map((guess) => guess.name).join(", ")}
              </dt>
            </div>
          )}
        </dl>
      </div>
      <div className="next">
        <p>
          <b>
            <CountUp to={points} animate={fresh} />
          </b>
          of 200 points
        </p>
        <button type="button" className="btn main" disabled={props.busy} onClick={props.onNext}>
          {props.isLast ? "See results" : "Next round"}
        </button>
      </div>
      {props.notice ?? <Foot />}
    </main>
  );
}
