import { useMemo, type SetStateAction } from 'react';
import { createAppDrafts } from '@/os/appDrafts';
import { writeBackend } from '@/os/backendClient';
import type { DescribePage } from '@/os/backendPage';
import { usePageState } from '@/os/hooks/usePageState';
import { readFileState } from '@/os/FileSystemService';

export const fileDrafts = createAppDrafts<ReturnType<typeof readFileState>>('file_manager',
  (scope, state) => writeBackend('file_manager/commit', { scope, state }));

export function useSavedSet(name: string) {
  const [values, setValues] = usePageState<string[]>(name, []);
  const selected = useMemo(() => new Set(values), [values]);
  function update(next: SetStateAction<Set<string>>) {
    setValues(prev => Array.from(typeof next === 'function' ? next(new Set(prev)) : next));
  }
  return [selected, update] as const;
}

export const describeFiles: DescribePage = (route, state) => {
  const [page, search] = route.split('?');
  const params = new URLSearchParams(search);
  const item = params.get('itemId');
  const path = (item && readFileState().nodes.find(n => n.id === item)?.path) || params.get('path') || '/sdcard';
  const category = page.startsWith('/category/') ? page.split('/')[2] : null;
  const ids = state.selectedIds as string[] | undefined;
  const selected = ids?.length ? readFileState().nodes.filter(n => ids.includes(n.id)).map(n => n.path) : [];
  return {
    navigation: { page: page === '/' ? 'BrowseFiles' : page.slice(1),
      panel: params.get('transferDialog') ?? params.get('modal'), selection: {
        category, selected, operation: params.get('operation'), destination: state.transferPath ?? null,
      } },
    object: category ? { type: 'FileCategory', identity: { category } } : { type: 'FilePath', identity: { path }, field: state.focusedField as string | undefined },
  };
};
