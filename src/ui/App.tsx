import { useState } from 'react';
import { createGame } from '../engine/game';
import { COLORS, DEFAULT_CONFIG, type Config } from '../engine/types';
import { Settings } from './Settings';
import { Shape } from './Shape';
import { Simulation } from './Simulation';
import { Table } from './Table';

const newSeed = () => Math.floor(Math.random() * 2 ** 31);

const TABS = { partie: 'Jouer', simulation: 'Simuler', reglages: 'Réglages' };
type Tab = keyof typeof TABS;

export function App() {
  const [tab, setTab] = useState<Tab>('partie');
  const [config, setConfig] = useState<Config>(DEFAULT_CONFIG);
  const [game, setGame] = useState(() => createGame(DEFAULT_CONFIG, newSeed()));
  const [gameNumber, setGameNumber] = useState(0);

  const newGame = () => {
    setGame(createGame(config, newSeed()));
    setGameNumber((n) => n + 1);
    setTab('partie');
  };
  const pending = JSON.stringify(game.config) !== JSON.stringify(config);

  return (
    <main>
      <header className="top">
        <h1>
          {COLORS.map((color) => (
            <Shape key={color} color={color} mood="content" />
          ))}
          <span>Prototype</span>
        </h1>
        <nav className="segmented">
          {(Object.keys(TABS) as Tab[]).map((id) => (
            <button key={id} type="button" aria-pressed={tab === id} onClick={() => setTab(id)}>
              {TABS[id]}
            </button>
          ))}
        </nav>
      </header>
      {tab === 'partie' && <Table key={gameNumber} game={game} onChange={setGame} onNewGame={newGame} />}
      {tab === 'simulation' && <Simulation config={config} />}
      {tab === 'reglages' && (
        <>
          <Settings config={config} onChange={setConfig} />
          <div className="row">
            <button type="button" className="primary" onClick={newGame}>
              Lancer une partie
            </button>
            {pending && <span>Ces réglages ne s'appliquent pas à la partie en cours.</span>}
          </div>
        </>
      )}
    </main>
  );
}
