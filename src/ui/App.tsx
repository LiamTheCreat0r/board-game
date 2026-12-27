import { useState } from 'react';
import { createGame } from '../engine/game';
import { DEFAULT_CONFIG, type Config } from '../engine/types';
import { Settings } from './Settings';
import { Simulation } from './Simulation';
import { Table } from './Table';

const newSeed = () => Math.floor(Math.random() * 2 ** 31);

export function App() {
  const [tab, setTab] = useState<'partie' | 'simulation'>('partie');
  const [config, setConfig] = useState<Config>(DEFAULT_CONFIG);
  const [game, setGame] = useState(() => createGame(DEFAULT_CONFIG, newSeed()));
  const [gameNumber, setGameNumber] = useState(0);

  const newGame = () => {
    setGame(createGame(config, newSeed()));
    setGameNumber((n) => n + 1);
  };
  const pending = tab === 'partie' && JSON.stringify(game.config) !== JSON.stringify(config);

  return (
    <main>
      <header className="top">
        <h1>Prototype jeu de plateau</h1>
        <nav className="segmented">
          <button type="button" aria-pressed={tab === 'partie'} onClick={() => setTab('partie')}>
            Partie
          </button>
          <button type="button" aria-pressed={tab === 'simulation'} onClick={() => setTab('simulation')}>
            Simulation
          </button>
        </nav>
      </header>
      <details>
        <summary>Joueurs et règles</summary>
        <Settings config={config} onChange={setConfig} />
      </details>
      {pending && (
        <p className="pending">
          Les nouveaux réglages s'appliqueront à la prochaine partie.{' '}
          <button type="button" onClick={newGame}>
            Relancer avec ces réglages
          </button>
        </p>
      )}
      {tab === 'partie' ? (
        <Table key={gameNumber} game={game} onChange={setGame} onNewGame={newGame} />
      ) : (
        <Simulation config={config} />
      )}
    </main>
  );
}
