import type { Config, Controller } from '../engine/types';
import { BOT_HELP, CONTROLLER_LABEL } from './labels';

const BOTS: Controller[] = ['hasard', 'prudent', 'equilibre', 'agressif'];

interface NumberFieldProps {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange(value: number): void;
}

function NumberField({ label, value, min, max, onChange }: NumberFieldProps) {
  return (
    <label>
      {label}
      <input
        type="number"
        value={value}
        min={min}
        max={max}
        onChange={(e) => {
          const next = e.target.valueAsNumber;
          if (Number.isInteger(next)) onChange(Math.min(max, Math.max(min, next)));
        }}
      />
    </label>
  );
}

export function Settings({ config, onChange }: { config: Config; onChange(config: Config): void }) {
  const set = (patch: Partial<Config>) => onChange({ ...config, ...patch });
  const setSeat = (seat: number, value: string) =>
    set({ controllers: config.controllers.map((c, i) => (i === seat ? (value as Controller) : c)) });
  const setCount = (count: number) =>
    set({ controllers: Array.from({ length: count }, (_, i) => config.controllers[i] ?? 'equilibre') });

  return (
    <div className="settings">
      <fieldset>
        <legend>Joueurs</legend>
        <label>
          Nombre de joueurs
          <select value={config.controllers.length} onChange={(e) => setCount(Number(e.target.value))}>
            {[2, 3, 4].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
        {config.controllers.map((controller, seat) => (
          <label key={seat}>
            Joueur {seat + 1}
            <select value={controller} onChange={(e) => setSeat(seat, e.target.value)}>
              {(seat === 0 ? (['humain', ...BOTS] as Controller[]) : BOTS).map((c) => (
                <option key={c} value={c}>
                  {CONTROLLER_LABEL[c]}
                </option>
              ))}
            </select>
          </label>
        ))}
        <p>{BOT_HELP}</p>
      </fieldset>
      <fieldset>
        <legend>Règles</legend>
        {config.pointsPerHit.map((points, i) => (
          <NumberField
            key={i}
            label={`Points de la ${i === 0 ? '1re' : `${i + 1}e`} réussite du tour`}
            value={points}
            min={0}
            max={9}
            onChange={(v) => set({ pointsPerHit: config.pointsPerHit.map((p, j) => (j === i ? v : p)) })}
          />
        ))}
        <NumberField
          label="Attaques du dominant par tour (0 = désactivé)"
          value={config.strikesPerTurn}
          min={0}
          max={2}
          onChange={(strikesPerTurn) => set({ strikesPerTurn })}
        />
        <label>
          Effets des cartes
          <select value={config.effects ? 'oui' : 'non'} onChange={(e) => set({ effects: e.target.value === 'oui' })}>
            <option value="oui">Actifs</option>
            <option value="non">Ignorés</option>
          </select>
        </label>
        <NumberField label="Cartes en main" value={config.handSize} min={3} max={9} onChange={(handSize) => set({ handSize })} />
        <NumberField label="Drames par joueur avant l'Apocalypse" value={config.dramesPerPlayer} min={1} max={9} onChange={(dramesPerPlayer) => set({ dramesPerPlayer })} />
        <label>
          À l'Apocalypse
          <select value={config.apocalypse} onChange={(e) => set({ apocalypse: e.target.value as Config['apocalypse'] })}>
            <option value="derniere-manche">Dernière manche</option>
            <option value="fin-immediate">Fin immédiate</option>
          </select>
        </label>
      </fieldset>
    </div>
  );
}
