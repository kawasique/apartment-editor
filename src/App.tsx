import { useEffect, useRef, useState } from 'react';
import {
  openingDimensions,
  fits,
  type Room,
  type Opening,
  wallWidth,
  wallHeight,
  initialProject,
  openingRange,
  names,
  parts,
  kitchenRole,
  roles,
  type Role,
  type FurnitureType,
  type Furniture,
  lengthOf,
  walls,
  dimensionRange,
  ratioLimits,
} from './core';
import { History } from './History';
import { Reset } from './Reset';
import { useEditorStore as useStore } from './store';
import { createViewport } from './viewport';
import { levels, pack, rectangle, skyLoft, deckFor } from './building';
import { nordicHouse } from './nordic';

const symbols = {
  sofa: 'M5 12V6Q5 4 7 4H17Q19 4 19 6V12M5 14H19M5 14V10H2V19H22V10H19V14M6 19V21M18 19V21',
  bed: 'M3 20V4H21V20M3 10H21M3 18H21M6 10V7H11V10M13 10V7H18V10',
  cabinet: 'M4 21V3H20V21ZM12 3V21M9 11V13M15 11V13',
  table: 'M2 7H22V10H2ZM5 10V20M19 10V20',
  door: 'M3 21H6V3H19V21H22M6 3L15 6V21L6 21ZM12 13V14',
  window: 'M3 4H21V19H3ZM12 4V19M1 21H23M6 11L9 8M15 14L18 11',
  balcony: 'M5 13V3H19V13M12 3V13M2 13H22M3 13V20H21V13M7 13V20M12 13V20M17 13V20M1 21H23',
  loggia: 'M2 3H22V20H2ZM2 14H22M7 3V14M17 3V14M12 3V14M1 21H23',
  chair: 'M6 12V3H18V12M4 12H20V15H4ZM6 15V21M18 15V21M9 5V9M15 5V9',
  armchair: 'M5 11V5Q12 1 19 5V11M7 14V10H3V19H21V10H17V14ZM6 19V21M18 19V21',
  stool: 'M5 7H19V10H5ZM8 10L5 21M16 10L19 21M7 16H17',
  desk: 'M2 9H22V12H2ZM4 12V20M14 12V20H21V12M14 16H21M8 9V4H16V9',
  coffeeTable: 'M2 10Q12 4 22 10Q12 16 2 10ZM5 12V17M19 12V17M12 13V20',
  nightstand: 'M4 6H20V19H4ZM4 12H20M10 9H14M10 15H14M6 19V21M18 19V21',
  dresser: 'M2 6H22V19H2ZM2 12H22M12 6V19M6 9H8M16 9H18M6 15H8M16 15H18',
  shelf: 'M4 2H20V22H4ZM4 9H20M4 16H20M9 2V9M15 9V16M11 16V22',
  kitchen: 'M2 3H22V9H2ZM2 13H22V21H2ZM9 3V9M15 3V9M9 13V21M15 13V21M5 13V11H7M16 16H21',
  fridge: 'M6 2H18V22H6ZM6 15H18M9 5V10M9 17V19',
  washer: 'M4 2H20V22H4ZM4 7H20M7 5H11M17 5H18M17 14A5 5 0 1 1 7 14A5 5 0 1 1 17 14',
  bath: 'M2 11H22L20 18H4ZM5 11V5Q6 2 9 5M6 18V21M18 18V21',
  shower: 'M4 21V5Q4 1 10 4L13 7M8 11L16 4M12 12L14 14M16 9L18 11M15 16L17 18M3 21H21',
  toilet: 'M3 3H8V12H3ZM5 12H21Q20 18 14 18V21H7V17L5 12',
  basin: 'M2 10H22Q21 17 12 17Q3 17 2 10ZM11 10V4H15V6M11 17V21H13V17',
  tv: 'M2 4H22V17H2ZM12 17V20M7 20H17M5 12L10 7',
  plant: 'M7 14H17L16 21H8ZM12 14V8Q5 9 5 3Q12 3 12 8M12 12Q13 5 20 5Q20 12 12 12',
};
const groups: { name: string; items: FurnitureType[] }[] = [
  { name: 'Гостиная', items: ['sofa', 'armchair', 'coffeeTable', 'tv', 'shelf', 'plant'] },
  { name: 'Спальня', items: ['bed', 'nightstand', 'cabinet', 'dresser'] },
  { name: 'Столовая и кабинет', items: ['table', 'chair', 'desk', 'stool'] },
  { name: 'Кухня', items: ['kitchen', 'fridge'] },
  { name: 'Санузел', items: ['bath', 'shower', 'toilet', 'basin', 'washer'] },
];
function Catalog() {
  const [query, search] = useState('');
  const add = useStore((s) => s.addFurniture);
  const matches = groups
    .map((g) => ({
      ...g,
      items: g.items.filter((k) =>
        (names[k] + ' ' + g.name).toLowerCase().includes(query.trim().toLowerCase()),
      ),
    }))
    .filter((g) => g.items.length);
  return (
    <>
      <input
        type="search"
        className="search"
        placeholder="Найти мебель…"
        aria-label="Найти мебель"
        value={query}
        onChange={(e) => search(e.target.value)}
      />
      {!matches.length && <p>Ничего не найдено</p>}
      {matches.map((g) => (
        <details open key={g.name + query}>
          <summary>{g.name}</summary>
          <div className="catalog">
            {g.items.map((k) => (
              <button key={k} onClick={() => add(k)}>
                <svg viewBox="0 0 24 24">
                  <path d={symbols[k]} />
                </svg>
                {names[k]}
              </button>
            ))}
          </div>
        </details>
      ))}
    </>
  );
}
function Options({ item: f }: { item: Furniture }) {
  const update = useStore((s) => s.updateFurniture);
  const [slot, choose] = useState(0);
  const count = parts(f),
    index = Math.min(slot, count - 1);
  function sizes(list: [string, number][]) {
    return (
      <div className="presets">
        {list.map(([label, width]) => (
          <button
            key={label}
            aria-pressed={Math.abs(f.width - width) < 0.001}
            onClick={() => update(f.id, { width })}
          >
            {label}
          </button>
        ))}
      </div>
    );
  }
  if (f.type === 'bed')
    return (
      <>
        <p>
          {count === 2 ? 'Двуспальная' : 'Односпальная'} · {Math.round(f.width * 100)} см
        </p>
        {sizes([
          ['90 см', 0.9],
          ['120 см', 1.2],
          ['140 см', 1.4],
          ['160 см', 1.6],
          ['180 см', 1.8],
        ])}
      </>
    );
  if (f.type === 'sofa')
    return (
      <>
        <p>Посадочных мест: {count}</p>
        {sizes([2, 3, 4, 5].map((n) => [`${n}`, n * 0.62 + 0.22]))}
      </>
    );
  if (f.type === 'cabinet' || f.type === 'dresser')
    return (
      <p>
        Секций: {count} · по {Math.round((f.width * 100) / count)} см
      </p>
    );
  if (f.type === 'table' || f.type === 'coffeeTable')
    return (
      <label>
        <input
          type="checkbox"
          checked={!!f.round}
          onChange={(e) => update(f.id, { round: e.target.checked })}
        />{' '}
        Овальная столешница
      </label>
    );
  if (f.type !== 'kitchen') return null;
  return (
    <>
      <p>
        {count} мод. по {Math.round((f.width * 100) / count)} см · от левого края фасада
      </p>
      <div className="presets">
        {Array.from({ length: count }, (_, i) => (
          <button
            key={i}
            title={roles[kitchenRole(f, i)]}
            aria-pressed={index === i}
            onClick={() => choose(i)}
          >
            {i + 1}
          </button>
        ))}
      </div>
      <label>
        Модуль {index + 1}
        <select
          value={kitchenRole(f, index)}
          onChange={(e) => {
            const modules: Record<number, Role> = { ...f.modules };
            for (let i = 0; i < count; i++) modules[i] = kitchenRole(f, i);
            modules[index] = e.target.value as Role;
            update(f.id, { modules });
          }}
        >
          {Object.entries(roles).map(([k, v]) => (
            <option value={k} key={k}>
              {v}
            </option>
          ))}
        </select>
      </label>
      <label>
        <input
          type="checkbox"
          checked={!!f.upper}
          onChange={(e) => update(f.id, { upper: e.target.checked })}
        />{' '}
        Верхние шкафы
      </label>
      <div className="presets">
        <button onClick={() => update(f.id, { width: count * 0.6 })}>Шаг 60 см</button>
        <button onClick={() => update(f.id, { modules: undefined })}>Автосборка</button>
      </div>
    </>
  );
}
const set = useStore.setState;
function Field({
  label,
  value,
  change,
  min,
  max,
  unit = 'м',
  live = false,
}: {
  label: string;
  value: number;
  change: (n: number) => void;
  min?: number;
  max?: number;
  unit?: string;
  live?: boolean;
}) {
  const text = +value.toFixed(3);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (input.current && document.activeElement !== input.current) input.current.value = String(text);
  }, [text]);
  return (
    <label>
      {label}
      <span className="field">
        <input
          ref={input}
          data-live={live || undefined}
          onInput={(e) => {
            const v = e.currentTarget.valueAsNumber;
            if (live && Number.isFinite(v) && v !== text && v >= (min ?? -Infinity) && v <= (max ?? Infinity))
              change(v);
          }}
          type="number"
          defaultValue={text}
          step={unit === 'м' ? 0.05 : 15}
          min={min}
          max={max}
          title={max !== undefined ? `${min} – ${max} ${unit}` : undefined}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur();
          }}
          onBlur={(e) => {
            const el = e.currentTarget,
              v = el.valueAsNumber;
            el.value = String(text);
            if (
              Number.isFinite(v) &&
              v !== text &&
              (max !== undefined || v >= (min ?? -Infinity)) &&
              (!live || (v <= (max ?? Infinity) && v >= (min ?? -Infinity)))
            )
              change(v);
          }}
        />
        {unit}
      </span>
    </label>
  );
}
function Thickness({ room, index, change }: { room: Room; index: number; change: (room: Room) => void }) {
  return (
    <Field
      live
      label="Толщина стены"
      min={0.05}
      max={0.6}
      value={wallWidth(room, index)}
      change={(v) => {
        const wallWidths = walls(room).map((_, i) => (i === index ? v : wallWidth(room, i)));
        change({ ...room, wallWidths });
      }}
    />
  );
}
function FacadeInspector() {
  const s = useStore();
  const hall = s.below[0],
    room = hall.room;
  const { wall, opening } = s.facade!;
  const o = opening === undefined ? undefined : room.openings?.[opening];
  const change = (room: Room) => set({ below: [{ ...hall, room }], message: '' });
  function edit(patch: Partial<Opening>) {
    if (!o || opening === undefined) return;
    const next = { ...o, ...patch };
    if (!fits(room, next, opening))
      return set({ message: 'Окно выходит за край стены или пересекает другой проём.' });
    change({ ...room, openings: room.openings!.map((p, i) => (i === opening ? next : p)) });
  }
  return (
    <>
      <h2>
        {o ? 'Окно' : 'Стена'} · {(opening ?? wall) + 1}
      </h2>
      <p>Общий фасад двух уровней. Высоты указаны от пола первого этажа.</p>
      {o && (
        <>
          <Field
            live
            label="Ширина"
            value={o.width}
            {...openingRange(room, o, 'width')}
            change={(width) => edit({ width })}
          />
          <Field
            live
            label="Высота"
            value={openingDimensions(room, o).height}
            {...openingRange(room, o, 'height')}
            change={(height) => edit({ height })}
          />
          <Field
            label="Подоконник"
            value={openingDimensions(room, o).bottom}
            min={0}
            change={(sill) => edit({ sill })}
          />
          <Field
            label="До центра от начала стены"
            value={o.offset}
            min={0}
            change={(offset) => edit({ offset })}
          />
        </>
      )}
      <Thickness room={room} index={wall} change={change} />
      <button className="wide" onClick={() => set({ wall: -1, facade: null, message: '' })}>
        Готово
      </button>
    </>
  );
}
function Inspector({ draft }: { draft: Furniture | null }) {
  const s = useStore(),
    f = draft && draft.id === s.selectedId ? draft : s.furniture.find((v) => v.id === s.selectedId),
    openings = s.room.openings ?? [],
    o = openings[s.opening];
  const segment = walls(s.room)[s.wall];
  if (s.workspace === 'plan' && s.wall === -3 && s.facade && s.room.loft === 'gallery')
    return <FacadeInspector />;
  if (s.workspace === 'plan' && s.wall === -2 && s.room.loft) {
    const deck = deckFor(s.room);
    return (
      <>
        <h2>Лестница</h2>
        <p>
          {Math.round(deck.rise / 0.18)} ступеней · уклон{' '}
          {Math.round((Math.atan2(deck.rise, deck.run) * 180) / Math.PI)}°
        </p>
        <Field
          live
          label="Длина марша"
          min={3}
          max={Math.min(6, 4.15 - deck.end)}
          value={deck.run}
          change={(run) => s.changeDeck({ run })}
        />
        <Field
          live
          label="Ширина марша"
          min={0.8}
          max={1.4}
          value={deck.width}
          change={(width) => s.changeDeck({ width })}
        />
        <h3>Площадка и перекрытие</h3>
        <Field
          live
          label="Ширина антресоли"
          min={3.5}
          max={Math.min(7, 10.15 - deck.run)}
          value={6 + deck.end}
          change={(v) => s.changeDeck({ end: v - 6 })}
        />
        <Field
          live
          label="Отметка плиты"
          min={2.2}
          max={s.room.nordic ? 3.45 : 4.2}
          value={deck.rise}
          change={(rise) => s.changeDeck({ rise })}
        />
        <p>Марш примыкает к краю плиты. Изменения видны на обоих этажах.</p>
        <button className="wide" onClick={() => set({ wall: -1 })}>
          Готово
        </button>
      </>
    );
  }
  if (s.workspace === 'plan' && segment) {
    const outer = s.wall < s.room.points.length;
    const length = lengthOf(segment);
    return (
      <>
        <h2>
          {outer ? 'Стена' : 'Перегородка'} · {s.wall + 1}
        </h2>
        {!(outer && s.room.loft === 'gallery') && (
          <Thickness room={s.room} index={s.wall} change={(room) => set({ room, message: '' })} />
        )}
        {outer && s.room.loft ? (
          <p>Контур связан с лестницей и антресолью. Длина {length.toFixed(2)} м.</p>
        ) : (
          <>
            <Field
              label="Длина от точки A"
              min={0.1}
              value={length}
              change={(n) =>
                s.editWall('b', {
                  x: segment.a.x + ((segment.b.x - segment.a.x) * n) / length,
                  z: segment.a.z + ((segment.b.z - segment.a.z) * n) / length,
                })
              }
            />
            {(['a', 'b'] as const).map((end) => (
              <div key={end}>
                <h3>Точка {end.toUpperCase()}</h3>
                <div className="fields">
                  {(['x', 'z'] as const).map((k) => (
                    <Field
                      key={k}
                      label={k.toUpperCase()}
                      value={segment[end][k]}
                      change={(n) => s.editWall(end, { ...segment[end], [k]: n })}
                    />
                  ))}
                </div>
              </div>
            ))}
            <p>Тяните концы на плане или задайте координаты в метрах.</p>
          </>
        )}
        {!outer && (
          <button className="danger" onClick={s.deleteWall}>
            Удалить перегородку
          </button>
        )}
        <button className="wide" onClick={() => set({ wall: -1 })}>
          Готово
        </button>
      </>
    );
  }
  if (s.workspace === 'plan' && o)
    return (
      <>
        <h2>
          {o.balcony ? (o.balcony.glazed ? 'Лоджия' : 'Балкон') : o.type === 'door' ? 'Дверь' : 'Окно'} ·{' '}
          {s.opening + 1}
        </h2>
        {o.balcony && (
          <>
            <Field
              live
              label="Ширина балкона"
              value={o.balcony.width}
              min={o.width}
              change={(width) => s.changeOpening({ balcony: { ...o.balcony!, width } })}
            />
            <Field
              live
              label="Вылет"
              value={o.balcony.depth}
              min={0.5}
              max={4}
              change={(depth) => s.changeOpening({ balcony: { ...o.balcony!, depth } })}
            />
            <label>
              <input
                type="checkbox"
                checked={o.balcony.glazed}
                onChange={(e) => s.changeOpening({ balcony: { ...o.balcony!, glazed: e.target.checked } })}
              />{' '}
              Остекление
            </label>
            <button onClick={() => s.changeOpening({ balcony: undefined })}>Убрать балкон</button>
            <h3>Связанный проём</h3>
          </>
        )}
        {o.type === 'window' && (
          <div className="presets">
            <button
              onClick={() =>
                s.changeOpening({ sill: 0, height: Math.max(0.1, wallHeight(s.room, o.wall) - 0.18) })
              }
            >
              В пол
            </button>
            <button onClick={() => s.changeOpening({ sill: undefined, height: undefined })}>Стандарт</button>
            <button
              onClick={() =>
                s.changeOpening({ sill: 0.5, height: Math.max(0.1, wallHeight(s.room, o.wall) - 0.8) })
              }
            >
              Низкое
            </button>
          </div>
        )}
        <Field
          label="Ширина"
          value={o.width}
          live
          {...openingRange(s.room, o, 'width')}
          change={(width) => s.changeOpening({ width })}
        />
        <Field
          label="Высота"
          value={openingDimensions(s.room, o).height}
          live
          {...openingRange(s.room, o, 'height')}
          change={(height) => s.changeOpening({ height })}
        />
        {o.type === 'window' && (
          <Field
            label="От пола до подоконника"
            value={openingDimensions(s.room, o).bottom}
            min={0}
            change={(sill) => s.changeOpening({ sill })}
          />
        )}
        <Field
          label="До центра от начала стены"
          value={o.offset}
          min={0}
          change={(offset) => s.changeOpening({ offset })}
        />
        {o.type === 'door' && (
          <button onClick={() => s.changeOpening({ flip: !o.flip })}>Сменить открывание</button>
        )}
        <p>
          Для перемещения тяните {o.balcony ? 'балкон' : o.type === 'door' ? 'сектор двери' : 'окно'} вдоль
          стены.
        </p>
        {!o.balcony && o.wall < s.room.points.length && (
          <>
            <button
              className="wide"
              onClick={() =>
                s.changeOpening({
                  balcony: {
                    width: Math.max(
                      o.width,
                      Math.min(2.4, 2 * o.offset, 2 * (lengthOf(walls(s.room)[o.wall]) - o.offset)),
                    ),
                    depth: 1.15,
                    glazed: false,
                  },
                })
              }
            >
              ＋ Добавить балкон
            </button>
          </>
        )}
        <button className="danger" onClick={() => s.changeOpening(null)}>
          Удалить проём
        </button>
      </>
    );
  if (f)
    return (
      <div key={f.id}>
        <h2>{names[f.type]}</h2>
        <Options item={f} />
        <h3>Габариты</h3>
        <div className="fields">
          {(['width', 'depth', 'height'] as const).map((k, i) => (
            <Field
              key={k}
              label={['Ширина', 'Глубина', 'Высота'][i]}
              live
              {...dimensionRange(f, k)}
              value={f[k]}
              change={(v) => s.updateFurniture(f.id, { [k]: v })}
            />
          ))}
        </div>
        <p>
          Ш / Г: {(f.width / f.depth).toFixed(2)} · пределы {ratioLimits(f.type).join(' – ')}. Диапазон
          размера — при наведении на поле.
        </p>
        <h3>Положение</h3>
        <div className="fields">
          {(['x', 'z'] as const).map((k) => (
            <Field
              key={k}
              label={k.toUpperCase()}
              value={f[k]}
              change={(v) => s.updateFurniture(f.id, { [k]: v })}
            />
          ))}
          <Field
            label="Угол"
            unit="°"
            value={(f.rotation * 180) / Math.PI}
            change={(v) => s.updateFurniture(f.id, { rotation: (v * Math.PI) / 180 })}
          />
        </div>
        <h3>Оформление</h3>
        <select value={f.style} onChange={(e) => s.updateFurniture(f.id, { style: e.target.value })}>
          <option value="scandi">Сканди</option>
          <option value="classic">Классика</option>
          <option value="loft">Лофт</option>
        </select>
        {f.type === 'sofa' && (
          <label>
            <input
              type="checkbox"
              checked={!!f.ottoman}
              onChange={(e) => s.updateFurniture(f.id, { ottoman: e.target.checked })}
            />{' '}
            Угловой модуль
          </label>
        )}
        <button className="danger" onClick={() => s.deleteFurniture(f.id)}>
          Удалить предмет
        </button>
      </div>
    );
  const pts = s.room.points;
  const area =
    Math.abs(
      pts.reduce((sum, p, i) => {
        const q = pts[(i + 1) % pts.length];
        return sum + p.x * q.z - p.z * q.x;
      }, 0),
    ) / 2;
  return (
    <>
      <h2>Помещение</h2>
      <strong className="area">{area.toFixed(1)} м²</strong>
      <p>По контуру · без вычета стен</p>
      {s.room.loft ? (
        <p>Высота уровня · {+(s.room.loft === 'hall' ? deckFor(s.room).rise : s.room.height).toFixed(2)} м</p>
      ) : (
        <Field label="Высота стен" min={0.3} value={s.room.height} change={s.setRoomHeight} />
      )}
      {s.workspace === 'furniture' ? (
        <>
          <h3>Обстановка · {s.furniture.length}</h3>
          {s.furniture.map((item, i) => (
            <button className="row" key={item.id} onClick={() => s.select(item.id)}>
              {names[item.type]}
              <span>{i + 1}</span>
            </button>
          ))}
        </>
      ) : (
        <>
          {s.room.loft && (
            <button className="row" onClick={() => set({ wall: -2, opening: -1, placement: null })}>
              Лестница <span>↗</span>
            </button>
          )}
          {s.room.loft === 'gallery' && (
            <>
              <h3>Окна фасада</h3>
              {s.below[0].room.openings?.map((o, i) => {
                const { height, bottom } = openingDimensions(s.below[0].room, o);
                if (o.type !== 'window' || bottom + height <= deckFor(s.room).rise) return null;
                return (
                  <button
                    key={i}
                    className="row"
                    onClick={() =>
                      set({ wall: -3, opening: -1, facade: { wall: o.wall, opening: i }, placement: null })
                    }
                  >
                    Окно {i + 1}
                    <span>{o.width} м</span>
                  </button>
                );
              })}
            </>
          )}
          <h3>Проёмы · {openings.length}</h3>
          {openings.map((v, i) => (
            <button className="row" key={i} onClick={() => set({ opening: i, wall: -1, placement: null })}>
              {v.balcony ? (v.balcony.glazed ? 'Лоджия' : 'Балкон') : v.type === 'door' ? 'Дверь' : 'Окно'}{' '}
              {i + 1}
              <span>{v.width} м</span>
            </button>
          ))}
        </>
      )}
    </>
  );
}
export default function App() {
  const [draftFurniture,setDraftFurniture]=useState<Furniture|null>(null);
  const s = useStore(),
    { room, furniture, view, selectedId } = s;
  const f = furniture.find((v) => v.id === selectedId);
  const plan = s.workspace === 'plan',
    preview = view === 'walk' || view === 'building';
  const mode = preview ? s.previewMode : s.contextMode;
  const projectDialog = useRef<HTMLDialogElement>(null);
  const [width, setWidth] = useState(8),
    [depth, setDepth] = useState(6);
  function workspace(next: 'plan' | 'furniture') {
    s.setView(next === 'plan' ? 'top' : preview ? '3d' : view);
    set({ workspace: next, wall: -1, selectedId: null, opening: -1 });
    toggleLeft(true);
    setAutoOpen(false);
  }
  function newScene(example: 'loft' | 'flat' | 'empty' | 'nordic') {
    s.importProject(
      example === 'nordic'
        ? pack(nordicHouse())
        : example === 'loft'
          ? pack(skyLoft())
          : example === 'flat'
            ? initialProject()
            : rectangle(width, depth),
    );
    set({
      workspace: example === 'empty' ? 'plan' : 'furniture',
      view: example === 'loft' || example === 'nordic' ? 'building' : example === 'flat' ? '3d' : 'top',
      cad: false,
      display: 'auto',
      previewMode: 'full',
    });
    toggleLeft(true);
    projectDialog.current?.close();
  }
  const [autoOpen, setAutoOpen] = useState(false);
  const canvas = useRef<HTMLDivElement>(null),
    menu = useRef<HTMLDivElement>(null),
    file = useRef<HTMLInputElement>(null);
  const vp = useRef<ReturnType<typeof createViewport> | null>(null);
  const [left, toggleLeft] = useState(window.innerWidth > 740),
    [right, toggleRight] = useState(window.innerWidth > 740);
  useEffect(() => {
    const stage = canvas.current!;
    const viewport = createViewport(stage, {
      onFurniturePreview: setDraftFurniture,
      onFacade: (wall: number, opening?: number) => {
        set({ wall: -3, opening: -1, facade: { wall, opening }, message: '' });
        toggleRight(true);
      },
      onWall: (wall: number) => {
        set({ wall, opening: -1, message: '' });
        if (wall !== -1) toggleRight(true);
      },
      onSelect: s.select,
      onMove: s.move,
      onAddPoint: s.addPoint,
      onPlace: (x: number, z: number) => {
        s.place(x, z);
        toggleRight(true);
      },
      onChange: s.updateFurniture,
      onOffset: (offset: number) => s.changeOpening({ offset }),
      onOpening: (opening: number) => {
        set({ opening, wall: -1, selectedId: null, message: '' });
        toggleRight(true);
      },
      onAnchor: (a: { x: number; y: number; visible: boolean } | null) => {
        const el = menu.current;
        if (!el) return;
        el.hidden = !a?.visible;
        if (a?.visible) {
          const x = Math.max(94, Math.min(stage.clientWidth - 94, a.x));
          el.style.left = `${x}px`;
          el.style.top = `${Math.max(98, a.y - 25)}px`;
        }
      },
    });
    vp.current = viewport;
    const key = (e: KeyboardEvent) => {
      if (document.querySelector('dialog[open]')) return;
      if (e.code === 'Escape') {
        const current = useStore.getState();
        if (['walk', 'building'].includes(current.view)) current.setView('3d');
        s.cancelDrawing();
        setAutoOpen(false);
        set({ placement: null, opening: -1, wall: -1, selectedId: null, message: '' });
        return;
      }
      if (e.ctrlKey || e.altKey || e.metaKey || document.activeElement?.matches('input,select,textarea'))
        return;
      const current = useStore.getState();
      if (current.drawing && !current.partition && e.code === 'Enter') current.finishDrawing();
      if (current.wall >= 0 && e.code === 'Delete' && !e.repeat) current.deleteWall();
      if (current.opening >= 0 && e.code === 'Delete') current.changeOpening(null);
      if (current.selectedId) {
        if (e.code === 'KeyR' && !e.repeat) {
          const item = current.furniture.find((f) => f.id === current.selectedId);
          if (item) current.updateFurniture(item.id, { rotation: item.rotation + Math.PI / 2 });
        }
        if (e.code === 'Delete') current.deleteFurniture(current.selectedId);
      }
    };
    window.addEventListener('keydown', key);
    return () => {
      window.removeEventListener('keydown', key);
      viewport.dispose();
    };
  }, []);
  useEffect(() => {
    vp.current?.update(s);
  }, [s]);
  const save = () => {
    const a = document.createElement('a');
    a.download = 'apartment.json';
    a.href = URL.createObjectURL(new Blob([JSON.stringify(pack(s), null, 2)], { type: 'application/json' }));
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  return (
    <>
      <header>
        <b>⌂　ПЛАН</b>
        <button onClick={() => projectDialog.current?.showModal()}>Проект</button>
        <button onClick={() => workspace('plan')} aria-pressed={!preview && plan}>
          Планировка
        </button>
        <button onClick={() => workspace('furniture')} aria-pressed={!preview && !plan}>
          Мебель
        </button>
        {levels(s).length === 2 ? (
          <div className="floor-switch" role="group" aria-label="Этажи">
            {levels(s).map((p, i) => (
              <button key={i} aria-pressed={i === s.below.length} onClick={() => s.chooseFloor(i)}>
                {i === 1 && p.room.loft === 'gallery'
                  ? p.room.nordic
                    ? 'Мансарда'
                    : 'Антресоль'
                  : `${i + 1} этаж`}
              </button>
            ))}
          </div>
        ) : (
          <select
            aria-label="Этаж"
            value={s.below.length}
            onChange={(e) => {
              s.chooseFloor(+e.target.value);
              e.target.blur();
            }}
          >
            {levels(s).map((l, i) => (
              <option key={i} value={i}>
                {i + 1} этаж
                {l.room.loft === 'gallery' ? (l.room.nordic ? ' · Мансарда' : ' · Антресоль') : ''}
              </option>
            ))}
          </select>
        )}
        {levels(s).length > 1 && (
          <select
            aria-label="Другие этажи"
            title="Другие этажи · на плане показаны контуры"
            value={mode}
            onChange={(e) => {
              const value = e.target.value as typeof mode;
              set(preview ? { previewMode: value } : { contextMode: value });
              e.target.blur();
            }}
          >
            <option value="off">Только текущий</option>
            <option value="ghost">Подложка этажей</option>
            <option value="full">Все полностью</option>
          </select>
        )}
        <button title="Добавить этаж по внешнему контуру последнего" onClick={s.addFloor}>
          ＋ Этаж
        </button>
        <History />
        <Reset fit={() => vp.current?.fit()} />
        <i />
        <button onClick={() => file.current?.click()}>Импорт</button>
        <button onClick={save}>Экспорт</button>
        {!preview && (
          <button aria-pressed={right} onClick={() => toggleRight(!right)}>
            Свойства
          </button>
        )}
        <input
          hidden
          type="file"
          accept=".json"
          ref={file}
          onChange={async (e) => {
            const input = e.currentTarget,
              doc = input.files?.[0];
            if (!doc) return;
            try {
              s.importProject(JSON.parse(await doc.text()));
            } catch {
              alert('Не удалось прочитать проект. Проверьте формат JSON и размеры.');
            } finally {
              input.value = '';
            }
          }}
        />
      </header>
      <dialog className="reset-dialog projects" ref={projectDialog}>
        <button className="close" onClick={() => projectDialog.current?.close()}>
          ×
        </button>
        <h2>Начать проект</h2>
        <p>Текущая сцена будет заменена. Для отдельной копии используйте «Экспорт».</p>
        <button className="loft-card" onClick={() => newScene('loft')}>
          Sky Loft · 2 этажа<small>Панорамное остекление, антресоль и балкон</small>
        </button>
        <button className="loft-card flat-card" onClick={() => newScene('flat')}>
          Квартира · 73,8 м²<small>Один этаж, спальня, детская и лоджия</small>
        </button>
        <button className="loft-card nordic-card" onClick={() => newScene('nordic')}>
          Финский дом · мансарда<small>Сосновый участок, веранда и остеклённые фронтоны</small>
        </button>
        <h3>Чистая планировка</h3>
        <div className="fields">
          <Field label="Ширина" value={width} min={2} change={(v) => setWidth(Math.min(v, 80))} />
          <Field label="Глубина" value={depth} min={2} change={(v) => setDepth(Math.min(v, 80))} />
        </div>
        <button className="wide" onClick={() => newScene('empty')}>
          Создать пустой этаж
        </button>
        {levels(s).length > 1 && (
          <button
            className="danger"
            onClick={() => {
              if (confirm('Удалить текущий этаж со всеми предметами?')) {
                s.removeFloor();
                projectDialog.current?.close();
              }
            }}
          >
            Удалить этаж {s.below.length + 1}
          </button>
        )}
      </dialog>
      <main>
        {left && !preview && (
          <aside>
            <button className="close" title="Свернуть панель" onClick={() => toggleLeft(false)}>
              ‹
            </button>
            {!plan ? (
              <>
                <h3>Каталог · 21</h3>
                <Catalog />
              </>
            ) : (
              <>
                <h3>Стены</h3>
                <button className="wide" aria-pressed={s.partition} onClick={s.beginPartition}>
                  Перегородка
                </button>
                {!room.loft && (
                  <button className="wide" aria-pressed={s.drawing && !s.partition} onClick={s.startDrawing}>
                    Новый контур
                  </button>
                )}
                {s.drawing ? (
                  <>
                    <p>
                      {s.partition
                        ? 'Укажите начало и конец стены.'
                        : 'Нажмите на первую точку для замыкания. Контур заменит стены и проёмы.'}
                    </p>
                    {!s.partition && (
                      <button className="wide" onClick={s.finishDrawing}>
                        Готово · Enter
                      </button>
                    )}
                  </>
                ) : (
                  <p>
                    {room.loft
                      ? 'Наведите на стену, лестницу или проём и нажмите для настройки.'
                      : 'Выберите стену, чтобы изменить длину, толщину или перетащить концы.'}
                  </p>
                )}
                <label>
                  <input
                    type="checkbox"
                    checked={s.showContext}
                    onChange={(e) => set({ showContext: e.target.checked })}
                  />{' '}
                  Показывать мебель
                </label>
                <h3>Проёмы</h3>
                <div className="catalog">
                  {(['door', 'window', 'balcony', 'loggia'] as const).map((k) => {
                    return (
                      <button
                        key={k}
                        aria-pressed={s.placement === k}
                        onClick={() => {
                          set({
                            placement: k,
                            view: 'top',
                            selectedId: null,
                            drawing: false,
                            opening: -1,
                            wall: -1,
                            message: '',
                          });
                        }}
                      >
                        <svg viewBox="0 0 24 24">
                          <path d={symbols[k]} />
                        </svg>
                        {{ door: 'Дверь', window: 'Окно', balcony: 'Балкон', loggia: 'Лоджия' }[k]}
                      </button>
                    );
                  })}
                </div>
                <p>
                  {room.loft === 'gallery'
                    ? 'Нажмите на окно для настройки. Новые наружные проёмы добавляются на первом этаже.'
                    : 'Нажмите на стену. Балкон добавит дверь или заменит выбранное окно выходом.'}
                </p>
                <h3>Перекрытие</h3>
                <Field
                  live
                  label="Толщина плиты"
                  min={0.08}
                  max={0.5}
                  value={room.slab ?? (room.loft === 'gallery' ? 0.14 : 0.16)}
                  change={(slab) =>
                    set(
                      slab >= 0.08 && slab <= 0.5
                        ? { room: { ...room, slab }, message: '' }
                        : { message: 'Толщина плиты от 0,08 до 0,50 м.' },
                    )
                  }
                />
                {room.loft && (
                  <>
                    <h3>{room.nordic ? 'Мансарда' : 'Антресоль'}</h3>
                    <button
                      className="wide"
                      onClick={() => {
                        s.cancelDrawing();
                        set({ wall: -2, opening: -1, placement: null, message: '' });
                        toggleRight(true);
                      }}
                    >
                      Изменить лестницу
                    </button>
                  </>
                )}
              </>
            )}
            <h3>Навигация</h3>
            <p>
              WASD — перемещение
              <br />
              Колесо — масштаб
              <br />
              ПКМ — панорама
              <br />
              ЛКМ — орбита в 3D
              <br />F — показать весь план
            </p>
          </aside>
        )}
        <section>
          <div id="viewport" ref={canvas} />
          {!left && !preview && (
            <button className="expand" onClick={() => toggleLeft(true)}>
              ›
            </button>
          )}
          <nav className="top bar">
            {(['top', '3d', 'front', 'building', 'walk'] as const).map((v, i) => (
              <button
                key={v}
                aria-pressed={view === v}
                onClick={() => {
                  if (v === 'walk') vp.current?.lock();
                  view === v ? vp.current?.fit() : s.setView(v);
                }}
              >
                {['Сверху', '3D', 'Спереди', 'Все этажи', 'Прогулка'][i]}
              </button>
            ))}
            {view !== 'walk' && (
              <button aria-pressed={s.cad} onClick={() => s.setCad(!s.cad)}>
                CAD
              </button>
            )}
            {!preview && (
              <select
                aria-label="Отображение сцены"
                value={s.display}
                onChange={(e) => {
                  setAutoOpen(false);
                  set({ display: e.target.value as typeof s.display });
                  e.target.blur();
                }}
              >
                <option value="auto">Авто · без помех</option>
                <option value="solid">Всё в объёме</option>
                <option value="walls">Стены на полу</option>
                <option value="plan">Всё на плане</option>
              </select>
            )}
            {!preview && s.display === 'auto' && (
              <button
                aria-label="Настройки без помех"
                title="Настройки без помех"
                aria-expanded={autoOpen}
                onClick={() => setAutoOpen(!autoOpen)}
              >
                ⚙
              </button>
            )}
            <button title="Вписать в окно (F)" onClick={() => vp.current?.fit()}>
              {view === 'walk' ? 'На старт' : 'Вписать'}
            </button>
          </nav>
          {view === 'walk' && (
            <>
              <div className="aim">+</div>
              <div className="bar bottom walk-help">
                WASD · идти　 Мышь · осмотр　 E / клик · дверь　 Esc · освободить мышь
              </div>
            </>
          )}
          {s.display === 'plan' && view === 'front' && (
            <div className="notice">
              Чертёж виден с торца. <button onClick={() => s.setView('top')}>Смотреть сверху</button>
            </div>
          )}
          {!preview && autoOpen && s.display === 'auto' && (
            <div className="prefs">
              <button className="close" onClick={() => setAutoOpen(false)}>
                ×
              </button>
              <strong>Без помех</strong>
              <label>
                Что открыть для обзора
                <select
                  value={s.visibility.focus}
                  onChange={(e) =>
                    set({
                      visibility: { ...s.visibility, focus: e.target.value as typeof s.visibility.focus },
                    })
                  }
                >
                  <option value="selected">Выбранный объект</option>
                  <option value="all">Всю обстановку</option>
                  <option value="center">Центр обзора</option>
                </select>
              </label>
              {(['outer', 'inner', 'furniture'] as const).map((k, i) => (
                <label key={k}>
                  <input
                    type="checkbox"
                    disabled={k === 'furniture' && s.visibility.focus !== 'selected'}
                    checked={s.visibility[k]}
                    onChange={(e) => set({ visibility: { ...s.visibility, [k]: e.target.checked } })}
                  />{' '}
                  {['Наружные стены', 'Перегородки', 'Мебель перед выбранным'][i]}
                </label>
              ))}
            </div>
          )}
          <div className="floating bar" hidden ref={menu}>
            {f && (
              <>
                <button onClick={() => s.updateFurniture(f.id, { rotation: f.rotation + Math.PI / 2 })}>
                  ↻ 90°
                </button>
                <button onClick={() => s.deleteFurniture(f.id)}>Удалить</button>
                <button onClick={() => s.select(null)}>×</button>
              </>
            )}
          </div>
          {!plan && !preview && s.showZones && (
            <div className="legend">
              {f
                ? ((
                    {
                      cabinet: '70 см перед фасадом для открывания дверей',
                      table: '90 см вокруг стола для отодвигания стульев',
                      sofa: '60 см для прохода перед диваном',
                      bed: '60 см для подхода к кровати с двух сторон',
                      kitchen: 'Рабочая зона перед кухней',
                      toilet: 'Проход перед унитазом',
                    } as Partial<Record<FurnitureType, string>>
                  )[f.type] ?? 'Рекомендуемая зона доступа')
                : 'Рекомендуемые отступы · выберите предмет для пояснения'}
            </div>
          )}
          {(s.message || s.placement || s.drawing) && (
            <div className="notice">
              {s.message ||
                (s.placement === 'balcony' || s.placement === 'loggia'
                  ? 'Нажмите на наружную стену или проём'
                  : s.placement
                    ? 'Укажите центр проёма на стене'
                    : s.partition
                      ? s.draftPoints.length
                        ? 'Конец перегородки'
                        : 'Начало перегородки'
                      : `Вершин: ${s.draftPoints.length} · Enter — замкнуть`)}{' '}
              <button
                onClick={() => {
                  s.cancelDrawing();
                  set({ placement: null, message: '' });
                }}
              >
                Отмена · Esc
              </button>
            </div>
          )}
          {!preview && (
            <nav className="bottom bar">
              <button aria-pressed={s.grid} onClick={() => set({ grid: !s.grid })}>
                Сетка
              </button>
              <select aria-label="Шаг сетки" value={s.step} onChange={(e) => set({ step: +e.target.value })}>
                {[0.05, 0.1, 0.2, 0.5].map((step) => (
                  <option key={step} value={step}>
                    {step * 100} см
                  </option>
                ))}
              </select>
              <button
                aria-pressed={s.snap}
                title="По шагу сетки, вращение по 15°"
                onClick={() => set({ snap: !s.snap })}
              >
                Привязка
              </button>
              {!plan && (
                <>
                  <button
                    title="Не пропускать мебель сквозь стены и проёмы"
                    aria-pressed={s.wallLock}
                    onClick={() => set({ wallLock: !s.wallLock })}
                  >
                    Барьер стен
                  </button>
                  <button aria-pressed={s.showZones} onClick={() => s.setZones(!s.showZones)}>
                    Зоны доступа
                  </button>
                </>
              )}
            </nav>
          )}
        </section>
        {right && !preview && (
          <aside className="right" key={`${s.wall}/${s.opening}/${s.selectedId}`}>
            <Inspector draft={draftFurniture} />
          </aside>
        )}
      </main>
    </>
  );
}
