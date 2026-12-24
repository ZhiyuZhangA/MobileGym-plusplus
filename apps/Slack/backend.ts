import { useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useActivityId } from '@/os/ActivityContext';
import { createAppDrafts } from '@/os/appDrafts';
import { writeBackend } from '@/os/backendClient';
import { isRestoringPage, type DescribePage } from '@/os/backendPage';
import { USER_AVATARS } from './assets/avatars';
import { useSlackStore } from './state';
import type { FullState, Attachment, Conversation } from './types';

type SlackState = Omit<FullState, '_temp' | '_dataVersion'>;
export const slackDrafts = createAppDrafts<SlackState>('slack', (scope, state) =>
  writeBackend('slack/commit', { scope, state }));

export function readSlackState(): SlackState {
  const { users, sections, conversations, messages, mutedThreads, reminders, activity, searchHistory,
    status, settings, workspace, threadReadTs, savedBuckets } = useSlackStore.getState();
  return { users: users.map(({ avatarSrc, ...user }) => user), sections, conversations, messages,
    mutedThreads, reminders, activity, searchHistory, status, settings, workspace, threadReadTs, savedBuckets };
}

export function applySlackState(data: SlackState) {
  useSlackStore.setState({ ...data, users: data.users.map(u => ({ ...u, avatarSrc: USER_AVATARS[u.id] })) });
}

export const describeSlack: DescribePage = (route, state) => {
  const [path, search] = route.split('?');
  const params = new URLSearchParams(search);
  const [, area, id, sub, thread] = path.split('/');
  const conv = (area === 'channel' || area === 'dm') && id && !['create', 'new'].includes(id) ? id : undefined;
  const message = thread ?? params.get('edit') ?? params.get('msg') ?? (area === 'media' ? id : undefined);
  const target = message ?? conv ?? (area === 'profile' ? id : undefined);
  return {
    navigation: { page: [area || 'home', sub].filter(Boolean).join('/'),
      panel: params.get('sheet') ?? params.get('dialog') ?? params.get('modal') ?? params.get('menu'),
      selection: { folder: state.fileFolder ?? null, query: state.fileQuery ?? params.get('q') ?? null } },
    object: target ? { type: message ? 'SlackMessage' : conv ? 'SlackConversation' : 'SlackUser',
      identity: { id: target }, field: state.focusedField as string | undefined,
      parents: message && conv ? [{ type: 'SlackConversation', identity: { id: conv } }] : [] } : undefined,
  };
};

export function useComposerDraft(conv: Conversation | undefined, thread?: string) {
  const scope = thread ? ['threads', thread] : ['conversations', conv?.id ?? ''];
  const [text, setText] = slackDrafts.useDraftField(scope, 'text', thread ? '' : conv?.draft ?? '');
  const [attachment, setAttachment] = slackDrafts.useDraftField<Attachment | null>(
    scope, 'attachment', thread ? null : conv?.draftAttachment ?? null);
  const [params, setParams] = useSearchParams();
  const activity = useActivityId();
  const restoring = useRef(isRestoringPage(activity));
  const latest = useRef({ text, attachment });
  latest.current = { text, attachment };
  const convId = conv?.id;
  // Leaving a channel or DM saves an actual Slack draft. A snapshot re-mount is not a send.
  useEffect(() => {
    if (!convId || thread) return;
    let active = true;
    queueMicrotask(() => { active = false; });
    return () => {
      if (active) return; // React's initial StrictMode cleanup
      const s = useSlackStore.getState();
      const c = s.conversations.find(item => item.id === convId);
      const draft = latest.current;
      if (!c || (draft.text === c.draft && draft.attachment === (c.draftAttachment ?? null))) return;
      slackDrafts.commitDraft(['conversations', convId], () =>
        s.setDraft(convId, draft.text, draft.attachment));
    };
  }, [convId, thread]);
  function openFiles() {
    const query = new URLSearchParams(params);
    query.set('sheet', 'localFiles');
    setParams(query, { replace: params.get('sheet') === 'attach' });
  }
  return { text, setText, attachment, setAttachment, openFiles, restoring,
    commit: (save: () => void) => slackDrafts.commitDraft(scope, save) };
}
