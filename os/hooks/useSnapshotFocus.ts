import React, { useRef, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useActivityContext } from '../ActivityContext';
import { clearPageState, getRestoredPageState, setPageState } from '../backendPage';
import { KeyboardService } from '../keyboard/KeyboardService';

// Each editable control must have a unique data-action on its route.
export function useSnapshotFocus() {
  const { pathname, search } = useLocation();
  const { activityId } = useActivityContext();
  const shell = useRef<HTMLDivElement>(null);
  const focused = useRef<HTMLElement | null>(null);
  useEffect(() => KeyboardService.subscribe(({ visible }) => {
    if (!visible && focused.current) {
      focused.current = null;
      clearPageState(activityId, 'focusedField');
    }
  }), [activityId]);
  // Reopen the keyboard before scroll restoration measures the available height.
  React.useLayoutEffect(() => {
    // Removing a focused sheet input does not always dispatch a blur event.
    if (focused.current && !focused.current.isConnected) {
      focused.current = null;
      clearPageState(activityId, 'focusedField');
      KeyboardService.hide();
    }
    const field = getRestoredPageState(activityId, pathname + search, 'focusedField');
    if (typeof field !== 'string') return;
    const input = Array.from(shell.current?.querySelectorAll<HTMLElement>('input,textarea') ?? [])
      .find(el => el.dataset.action === field);
    input?.focus({ preventScroll: true });
  }, [activityId, pathname, search]);
  return {
    ref: shell,
    onFocusCapture: (e: React.FocusEvent<HTMLDivElement>) => {
      const el = e.target;
      if ((el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) && el.dataset.action) {
        focused.current = el;
        setPageState(activityId, 'focusedField', el.dataset.action);
      }
    },
    onBlurCapture: (e: React.FocusEvent<HTMLDivElement>) => {
      if (focused.current !== e.target) return;
      focused.current = null;
      clearPageState(activityId, 'focusedField');
    },
  };
}
