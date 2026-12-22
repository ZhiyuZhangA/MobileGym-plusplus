import { createAppDrafts } from '@/os/appDrafts';
import { writeBackend } from '@/os/backendClient';
import type { readTaobaoState } from './backend';

const drafts = createAppDrafts<ReturnType<typeof readTaobaoState>>('taobao', (saving, state) => {
  if (saving[0] === 'addresses') {
    const id = saving[1];
    const address = id === 'new' ? state.addresses.at(-1) : state.addresses.find(a => a.id === id);
    if (!address) throw new Error('Missing address after save');
    writeBackend('taobao/addresses/' + encodeURIComponent(id), address);
  } else {
    writeBackend('taobao/commit', { scope: saving, state });
  }
});

export const { useDraftField, commitDraft, refreshDrafts: refreshTaobaoDrafts, reportCommit: reportTaobaoCommit } = drafts;
