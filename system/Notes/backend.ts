import { createAppDrafts } from '@/os/appDrafts';
import { writeBackend } from '@/os/backendClient';
import type { DescribePage } from '@/os/backendPage';
import { useNotesStore, type NotesState } from './state';

export const notesDrafts = createAppDrafts<NotesState>('notes', (scope, state) => writeBackend('notes/commit', { scope, state }));
export function readNotesState(): NotesState {
  const { notes, todos, folders, settings, selectedFolderId } = useNotesStore.getState();
  return { notes, todos, folders, settings, selectedFolderId };
}
export function applyNotesState(state: NotesState) { useNotesStore.setState(state); }
export const describeNotesPage: DescribePage = (route, state) => {
  const key = route.split('?')[0].split('/')[2];
  const panel = ['folderPickerOpen','menuOpen','reminderOpen','isAdding','selectionMode','dialog'].find(k => state[k]);
  return {
    navigation: { page: key ? 'NoteEditor' : route.slice(1) || 'Notes', panel },
    object: key ? { type: 'Note', identity: { id: key } } : undefined,
  };
};
