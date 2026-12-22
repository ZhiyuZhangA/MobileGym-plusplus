import { createAppDrafts } from '@/os/appDrafts';
import { writeBackend } from '@/os/backendClient';
import { useRedBookStore, type RedBookStoreState } from './state';

type State = Omit<RedBookStoreState, '_temp' | 'publishDraft'>;
const drafts = createAppDrafts<State>('redbook', (scope, state) => {
  writeBackend('redbook/commit', { scope, state });
});
export const { refreshDrafts, useDraftField, commitDraft } = drafts;

let lastPublish = '';
export function applyRedBookState(state: State) {
  const publishDraft = { text: '', title: '', templateId: 'basic', images: [], ...drafts.getDraft(['publish']) };
  lastPublish = JSON.stringify(publishDraft);
  useRedBookStore.setState({ ...state, publishDraft, _temp: { activeCategory: 'recommend', citySubTab: 'recommend' } });
}

export function readRedBookState(): State {
  const { user, users, notes, comments, chats, notifications, history, searchHistory, hotSearch,
    guessYouLike, settings, storage } = useRedBookStore.getState();
  return { user, users, notes, comments, chats, notifications, history, searchHistory, hotSearch,
    guessYouLike, settings, storage };
}

export function reportRedBookCommit() {
  const values = useRedBookStore.getState().publishDraft;
  const text = JSON.stringify(values);
  if (lastPublish !== text) {
    lastPublish = text;
    writeBackend('redbook/working', { scope: ['publish'], values });
  }
  return drafts.reportCommit(readRedBookState());
}
