import { DragDropProvider, PointerSensor, useDraggable, useDroppable } from '@dnd-kit/react';
import { useState } from 'react';
import { markerSet } from '../engine/game';
import { shuffle } from '../engine/rng';
import { COLORS, type Color } from '../engine/types';
import { Shape } from './Shape';

type Layout = (Color | null)[];

function DraggableMarker({ id, color, selected, onClick }: { id: string; color: Color; selected: boolean; onClick(): void }) {
  const { ref } = useDraggable({ id });
  return (
    <button ref={ref} type="button" className="marker" aria-pressed={selected} aria-label={`Marqueur ${color}`} onClick={onClick}>
      <Shape color={color} mood="normal" />
    </button>
  );
}

function Place({ index, children, onClick }: { index: number; children: React.ReactNode; onClick(): void }) {
  const { ref, isDropTarget } = useDroppable({ id: `place-${index}` });
  return (
    <div ref={ref} className={`slot setup${isDropTarget ? ' target' : ''}`}>
      {children ?? (
        <button type="button" className="empty" onClick={onClick} aria-label={`Emplacement ${index + 1}`}>
          {index + 1}
        </button>
      )}
    </div>
  );
}

/** Le joueur place ses 9 marqueurs chez son voisin, à la souris ou en deux clics. */
export function MarkerSetup({ target, onDone }: { target: string; onDone(markers: Color[]): void }) {
  const [layout, setLayout] = useState<Layout>(Array(9).fill(null));
  const [selected, setSelected] = useState<Color | null>(null);
  const left = (color: Color) => 3 - layout.filter((c) => c === color).length;
  const complete = layout.every((c) => c !== null);

  const put = (color: Color, index: number) => {
    setLayout((prev) => prev.map((c, i) => (i === index ? color : c)));
    if (left(color) <= 1) setSelected(null);
  };

  const drop = (source: string, index: number) => {
    const [kind, value] = source.split(':');
    if (kind === 'stock') return put(value as Color, index);
    const from = Number(value);
    setLayout((prev) => {
      const next = [...prev];
      [next[from], next[index]] = [next[index], next[from]];
      return next;
    });
  };

  return (
    <DragDropProvider
      sensors={[PointerSensor]}
      onDragEnd={({ canceled, operation }) => {
        if (canceled || !operation.source || !operation.target) return;
        drop(String(operation.source.id), Number(String(operation.target.id).slice('place-'.length)));
      }}
    >
      <section className="setup-panel">
        <div>
          <h2>Place tes marqueurs chez {target}</h2>
          <p>Glisse chaque marqueur sur un emplacement, ou clique le marqueur puis l'emplacement. {target} ne les verra pas.</p>
          <div className="stock">
            {COLORS.map((color) => (
              <div key={color}>
                {left(color) > 0 ? (
                  <DraggableMarker
                    id={`stock:${color}`}
                    color={color}
                    selected={selected === color}
                    onClick={() => setSelected(selected === color ? null : color)}
                  />
                ) : (
                  <span className="marker used" />
                )}
                <span>reste {left(color)}</span>
              </div>
            ))}
          </div>
          <div className="row">
            <button type="button" onClick={() => setLayout(shuffle({ rng: Math.floor(Math.random() * 2 ** 31) }, markerSet()))}>
              Au hasard
            </button>
            <button type="button" onClick={() => setLayout(Array(9).fill(null))}>
              Effacer
            </button>
            <button type="button" className="primary" disabled={!complete} onClick={() => onDone(layout as Color[])}>
              Commencer la partie
            </button>
          </div>
        </div>
        <div className="board">
          <div className="slots">
            {layout.map((color, i) => (
              <Place key={i} index={i} onClick={() => selected && put(selected, i)}>
                {color && (
                  <DraggableMarker
                    id={`pose:${i}`}
                    color={color}
                    selected={false}
                    onClick={() => setLayout((prev) => prev.map((c, j) => (j === i ? null : c)))}
                  />
                )}
              </Place>
            ))}
          </div>
        </div>
      </section>
    </DragDropProvider>
  );
}
