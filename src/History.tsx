import { useEffect, useRef, useState } from 'react';
import type { Point } from './core';
import { pack } from './building';
type Project = ReturnType<typeof pack>;
import { useEditorStore } from './store';

const LIMIT = 80;

export function History() {
  const history = useRef({
    undo: [] as Project[],
    redo: [] as Project[],
    draftUndo: [] as Point[][],
    draftRedo: [] as Point[][],
    applying: false,
  });
  const [, refresh] = useState(0);

  useEffect(() => {
    const h = history.current;
    let editing: Element | null = null;
    const endField = () => {
      editing = null;
    };
    document.addEventListener('focusout', endField);
    const update = () => refresh((value) => value + 1);
    const unsubscribe = useEditorStore.subscribe((state, previous) => {
      if (!h.applying) {
        if (
          state.room !== previous.room ||
          state.furniture !== previous.furniture ||
          state.below !== previous.below ||
          state.above !== previous.above
        ) {
          const before = pack(previous),
            after = pack(state);
          if (
            before.levels.length !== after.levels.length ||
            before.levels.some(
              (p, i) => p.room !== after.levels[i].room || p.furniture !== after.levels[i].furniture,
            )
          ) {
            const field = document.activeElement?.closest('input[data-live]') ?? null;
            if (!field || editing !== field) h.undo.push(before);
            editing = field;
            if (h.undo.length > LIMIT) h.undo.shift();
            h.redo = [];
          }
        }
        if (state.drawing !== previous.drawing) {
          h.draftUndo = [];
          h.draftRedo = [];
        } else if (state.drawing && state.draftPoints !== previous.draftPoints) {
          h.draftUndo.push(previous.draftPoints);
          if (h.draftUndo.length > LIMIT) h.draftUndo.shift();
          h.draftRedo = [];
        }
      }
      update();
    });

    function keydown(event: KeyboardEvent) {
      if (event.defaultPrevented || event.altKey || !(event.ctrlKey || event.metaKey)) return;
      if (document.querySelector('dialog[open]')) return;
      const target = event.target;
      if (
        target instanceof Element &&
        (target.closest('input, select, textarea, dialog') ||
          (target instanceof HTMLElement && target.isContentEditable))
      )
        return;
      const redo =
        (event.code === 'KeyZ' && event.shiftKey) ||
        (event.code === 'KeyY' && event.ctrlKey && !event.shiftKey);
      const undo = event.code === 'KeyZ' && !event.shiftKey;
      if (!undo && !redo) return;
      event.preventDefault();
      apply(redo);
    }

    window.addEventListener('keydown', keydown);
    return () => {
      unsubscribe();
      document.removeEventListener('focusout', endField);
      window.removeEventListener('keydown', keydown);
    };
  }, []);

  function apply(redo: boolean) {
    const h = history.current;
    const state = useEditorStore.getState();
    if (state.drawing) {
      const source = redo ? h.draftRedo : h.draftUndo;
      const destination = redo ? h.draftUndo : h.draftRedo;
      const points = source.pop();
      if (!points) return;
      destination.push(state.draftPoints);
      if (destination.length > LIMIT) destination.shift();
      h.applying = true;
      try {
        useEditorStore.setState({ draftPoints: points });
      } finally {
        h.applying = false;
      }
    } else {
      const source = redo ? h.redo : h.undo;
      const destination = redo ? h.undo : h.redo;
      const project = source.pop();
      if (!project) return;
      destination.push(pack(state));
      if (destination.length > LIMIT) destination.shift();
      h.applying = true;
      try {
        state.importProject(project);
        useEditorStore.setState({ view: state.view });
      } finally {
        h.applying = false;
      }
    }
  }

  const drawing = useEditorStore((state) => state.drawing);
  const h = history.current;
  return (
    <>
      <button
        type="button"
        title="Отменить"
        aria-label="Отменить"
        disabled={!(drawing ? h.draftUndo : h.undo).length}
        onClick={() => apply(false)}
      >
        ↶
      </button>
      <button
        type="button"
        title="Повторить"
        aria-label="Повторить"
        disabled={!(drawing ? h.draftRedo : h.redo).length}
        onClick={() => apply(true)}
      >
        ↷
      </button>
    </>
  );
}
