import { useEffect, useRef, useState } from 'react';
import { emptySummary, simulateInto, type Summary } from '../engine/simulate';
import type { Config } from '../engine/types';
import { CONTROLLER_LABEL } from './labels';

const number = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 });
const percent = (part: number, total: number) => (total === 0 ? '–' : `${number.format((100 * part) / total)} %`);

export function Simulation({ config }: { config: Config }) {
  const [count, setCount] = useState(1000);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [running, setRunning] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const stop = () => {
    clearTimeout(timer.current);
    setRunning(false);
  };

  // Des résultats obtenus avec d'autres réglages seraient trompeurs.
  useEffect(() => {
    setSummary(null);
    return stop;
  }, [config]);

  const run = () => {
    const total = emptySummary(config);
    const seed = Math.floor(Math.random() * 2 ** 31);
    setRunning(true);
    const batch = () => {
      const end = performance.now() + 40;
      while (total.games < count && performance.now() < end) simulateInto(total, config, seed + total.games);
      setSummary(structuredClone(total));
      if (total.games < count) timer.current = setTimeout(batch, 0);
      else setRunning(false);
    };
    batch();
  };

  return (
    <section className="simulation">
      <div className="controls">
        <label>
          Parties
          <select value={count} disabled={running} onChange={(e) => setCount(Number(e.target.value))}>
            {[100, 1000, 5000].map((n) => (
              <option key={n} value={n}>
                {number.format(n)}
              </option>
            ))}
          </select>
        </label>
        <button type="button" className="primary" onClick={running ? stop : run}>
          {running ? 'Arrêter' : 'Lancer la simulation'}
        </button>
        {running && <span>{number.format(summary?.games ?? 0)} parties jouées</span>}
      </div>
      {config.controllers.includes('humain') && <p>Ta place est jouée par le bot équilibré. Le premier joueur change à chaque partie.</p>}
      {!config.controllers.includes('humain') && <p>Le premier joueur change à chaque partie.</p>}
      {summary && summary.games > 0 && (
        <>
          <dl>
            <div>
              <dt>Tours par partie</dt>
              <dd>{number.format(summary.turns / summary.games)}</dd>
            </div>
            <div>
              <dt>Drames par partie</dt>
              <dd>{number.format(summary.drames / summary.games)}</dd>
            </div>
            <div>
              <dt>Fins par Apocalypse</dt>
              <dd>{percent(summary.apocalypses, summary.games)}</dd>
            </div>
            <div>
              <dt>Égalités</dt>
              <dd>{percent(summary.ties, summary.games)}</dd>
            </div>
            <div>
              <dt>Plateaux bloqués par partie</dt>
              <dd>{number.format(summary.blockedBoards / summary.games)}</dd>
            </div>
          </dl>
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  <th>Joueur</th>
                  <th>Victoires</th>
                  <th>Points moyens</th>
                  <th>Cartes réussies</th>
                  <th>Attaques par partie</th>
                  <th>Attaques réussies</th>
                  <th>Drames par partie</th>
                  <th>Éradiqué</th>
                </tr>
              </thead>
              <tbody>
                {summary.seats.map((seat, i) => (
                  <tr key={i}>
                    <th>
                      {i + 1}. {CONTROLLER_LABEL[seat.controller]}
                    </th>
                    <td>{percent(seat.wins, summary.games)}</td>
                    <td>{number.format(seat.score / summary.games)}</td>
                    <td>{percent(seat.hits, seat.played)}</td>
                    <td>{number.format(seat.strikes / summary.games)}</td>
                    <td>{percent(seat.strikeHits, seat.strikes)}</td>
                    <td>{number.format(seat.drames / summary.games)}</td>
                    <td>{percent(seat.eliminated, summary.games)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
