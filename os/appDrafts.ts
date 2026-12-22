import { useEffect, useRef } from 'react';
import { AppLifecycle } from '@/os/AppLifecycle';
import { callBackend, writeBackend } from '@/os/backendClient';
import { useActivityId } from '@/os/ActivityContext';
import { TaskManager } from '@/os/TaskManager';
import { getActiveTopActivityId } from '@/os/taskUtils';
import { usePageState } from '@/os/hooks/usePageState';

type Field = { path: string[]; value: unknown };
type Scope = readonly string[];

export function createAppDrafts<State>(appId: string, submit: (scope: Scope, state: State) => void) {
  const drafts = new Map<string, Record<string, unknown>>();
  const editors = new Map<string, number>();
  let enabled = false;

  async function refreshDrafts() {
    let fields: Field[];
    try {
      fields = await callBackend('GET', appId + '/working');
    } catch (error) {
      // A phone running against an older server still uses its original store sync.
      if (error instanceof Error && error.message.endsWith('/' + appId + '/working: 404')) return;
      throw error;
    }
    drafts.clear();
    for (const field of fields) {
      const path = field.path.slice(2);
      const name = path.pop()!;
      const key = JSON.stringify(path);
      drafts.set(key, { ...drafts.get(key), [name]: field.value });
    }
    enabled = true;
  }

  AppLifecycle.subscribe(appId, event => {
    if (!enabled || event !== 'destroy') return;
    drafts.clear();
    writeBackend(appId + '/working/clear', []);
  });

  // Each editor selects its own business fields. A temporary unmount on Home or
  // app switching must not discard them. StrictMode can also re-mount immediately.
  function useDraftField<T>(scope: Scope, name: string, initial: T) {
    const activity = useActivityId();
    const key = JSON.stringify(scope);
    const cached = drafts.get(key);
    const [value, setValue] = usePageState<T>(name, () =>
      cached && Object.hasOwn(cached, name) ? cached[name] as T : initial);
    const last = useRef(JSON.stringify(cached && Object.hasOwn(cached, name) ? cached[name] : initial));

    useEffect(() => {
      if (!enabled) return;
      const text = JSON.stringify(value);
      if (last.current === text) return;
      last.current = text;
      drafts.set(key, { ...drafts.get(key), [name]: value });
      writeBackend(appId + '/working', { scope: JSON.parse(key), values: { [name]: value } });
    }, [key, name, value]);

    useEffect(() => {
      if (!enabled) return;
      editors.set(key, (editors.get(key) ?? 0) + 1);
      return () => {
        const remaining = (editors.get(key) ?? 1) - 1;
        if (remaining) editors.set(key, remaining);
        else editors.delete(key);
        queueMicrotask(() => {
          if (editors.has(key) || getActiveTopActivityId(TaskManager.getState()) !== activity) return;
          if (drafts.delete(key)) writeBackend(appId + '/working/clear', JSON.parse(key));
        });
      };
    }, [key, activity]);
    return [value, setValue] as const;
  }

  // Zustand calls its subscriber synchronously. Associate that write with the
  // editor being submitted, so the server clears it only after a valid commit.
  let saving: Scope | undefined;
  function commitDraft(scope: Scope, save: () => void) {
    if (!enabled) return save();
    saving = scope;
    try {
      save();
    } finally {
      saving = undefined;
    }
  }

  function reportCommit(state: State) {
    if (!saving) return false;
    submit(saving, state);
    drafts.delete(JSON.stringify(saving));
    return true;
  }

  return { refreshDrafts, useDraftField, commitDraft, reportCommit,
    getDraft: (scope: Scope) => drafts.get(JSON.stringify(scope)) };
}
