import { useRef, useState } from 'react';
import type { Project } from './core';
import { useEditorStore, defaultVisibility } from './store';
import './reset.css';

type Scope = 'camera' | 'display' | 'furniture' | 'openings' | 'partitions' | 'empty';

export function Reset({ fit }: { fit: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [scope, setScope] = useState<Scope>('camera');
  const room = useEditorStore((s) => s.room);
  const stateFloor = useEditorStore((s) => s.below.length + 1);
  const furniture = useEditorStore((s) => s.furniture);

  const openings = room.openings ?? [];
  const partitions = room.partitions ?? [];
  const partitionOpenings = openings.filter((o) => o.wall >= room.points.length).length;
  const options: { value: Scope; title: string; detail: string }[] = [
    {
      value: 'camera',
      title: 'Только камера',
      detail: 'Вписать текущий план в окно; данные и настройки не изменятся.',
    },
    {
      value: 'display',
      title: 'Настройки отображения',
      detail:
        'Вид сверху, автоматическое отображение, CAD выключен, сетка и привязка включены, шаг 10 см, зоны выключены, режим перемещения; затем вписать план.',
    },
    {
      value: 'furniture',
      title: 'Очистить мебель',
      detail: `Удалить предметов: ${furniture.length}. Стены и проёмы сохранятся.`,
    },
    {
      value: 'openings',
      title: 'Убрать проёмы',
      detail: `Удалить проёмов: ${openings.length}. Мебель и стены сохранятся.`,
    },
    {
      value: 'partitions',
      title: 'Удалить перегородки',
      detail: `Удалить перегородок: ${partitions.length}, их проёмов: ${partitionOpenings}. Внешние стены, их проёмы и мебель сохранятся.`,
    },
    {
      value: 'empty',
      title: 'Только внешний контур',
      detail: `Удалить всю мебель (${furniture.length}), проёмы (${openings.length}) и перегородки (${partitions.length}). Сохранить форму и высоту стен.`,
    },
  ];

  function reset() {
    const state = useEditorStore.getState();
    if (scope === 'camera') {
      fit();
    } else if (scope === 'display') {
      const displaySettings = {
        view: 'top' as const,
        display: 'auto' as const,
        visibility: defaultVisibility,
        cad: false,
        grid: true,
        step: 0.1,
        snap: true,
        showZones: false,
      };
      useEditorStore.setState(displaySettings);
      requestAnimationFrame(fit);
    } else {
      let project: Project;
      if (scope === 'furniture') project = { room: state.room, furniture: [] };
      else if (scope === 'openings')
        project = { room: { ...state.room, openings: [] }, furniture: state.furniture };
      else if (scope === 'partitions')
        project = {
          room: {
            ...state.room,
            partitions: [],
            wallWidths: state.room.wallWidths?.slice(0, state.room.points.length),
            openings: (state.room.openings ?? []).filter((o) => o.wall < state.room.points.length),
          },
          furniture: state.furniture,
        };
      else
        project = {
          room: {
            ...state.room,
            partitions: [],
            openings: [],
            wallWidths: state.room.wallWidths?.slice(0, state.room.points.length),
          },
          furniture: [],
        };

      useEditorStore.setState({
        ...project,
        wall: -1,
        ...(scope === 'empty'
          ? {
              selectedId: null,
              opening: -1,
              drawing: false,
              draftPoints: [],
              placement: null,
            }
          : {}),
        message: '',
        ...(scope === 'furniture' ? { selectedId: null } : {}),
        ...(scope === 'openings' || scope === 'partitions' ? { opening: -1 } : {}),
      });
      if (scope === 'empty') requestAnimationFrame(fit);
    }
    dialog.current?.close();
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setScope('camera');
          dialog.current?.showModal();
        }}
      >
        Сброс
      </button>
      <dialog
        ref={dialog}
        className="reset-dialog"
        aria-labelledby="reset-title"
        onKeyDown={(e) => e.stopPropagation()}
      >
        <h2 id="reset-title">Сброс</h2>
        <p>
          Очистка действует на этаж {stateFloor}. Примеры доступны в меню «Проект». Отмена — Ctrl+Z до
          перезагрузки страницы.
        </p>
        <div className="reset-options">
          {options.map((option) => (
            <label key={option.value} className="reset-option">
              <input
                type="radio"
                name="reset-scope"
                value={option.value}
                checked={scope === option.value}
                onChange={() => setScope(option.value)}
              />
              <span>
                <strong>{option.title}</strong>
                <small>{option.detail}</small>
              </span>
            </label>
          ))}
        </div>
        <div className="reset-actions">
          <button type="button" onClick={() => dialog.current?.close()}>
            Отмена
          </button>
          <button type="button" className="reset-confirm" onClick={reset}>
            Подтвердить сброс
          </button>
        </div>
      </dialog>
    </>
  );
}
