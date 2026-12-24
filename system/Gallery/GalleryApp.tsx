/**
 * Gallery App
 * 
 * A modern photo gallery app inspired by iOS Photos / Google Photos.
 * Features:
 * - Timeline view with date grouping
 * - Albums view with beautiful grid
 * - Favorites collection
 * - Photo viewer with swipe navigation and zoom
 * - Multi-select mode for batch operations
 */
import React, { useCallback, useState, useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import { MemoryRouter, Routes, Route, useParams, useSearchParams, useLocation, useNavigate, UNSAFE_NavigationContext } from 'react-router-dom';
import { AppNavigatorRegistry } from '../../os/AppNavigatorRegistry';
import {
  IcNavBack, IcNavForward, IcClose,
  IcMoreHoriz,
  IcSearch,
  IcShare, IcDelete, IcEdit,
  IcHeart, IcImage, IcVideo, IcCheck,
  IcAddPhoto,
  IcRefresh,
  IcInfo, IcRename
} from './res/icons';
import * as MediaService from '../../os/MediaService';
import * as FileSystem from '../../os/FileSystemService';
import { Toast } from '../../os/components/Toast';
import { MediaItem, Album, FSNode } from '../../os/types';
import { useActivityContext } from '../../os/ActivityContext';
import { useAppNavigationHandler } from '../../os/hooks/useAppNavigationHandler';
import { dimensToCssVars, themeToCssVars } from '../../os/utils/themeToCssVars';
import { applySkinToThemeColors } from '../../os/SkinService';
import { useDarkMode } from '../../os/hooks/useDarkMode';
import { manifest } from './manifest';
import { colors, colorsDark } from './res/colors';
import { colorStates, colorStatesDark } from './res/colors.states';
import { dimens } from './res/dimens';
import { anim } from './res/anim';
import { strings } from './res/strings';
import { stringsEn } from './res/strings.en';
import { useAppStrings } from '@/os/useAppStrings';
import ContentResolver from '../../os/ContentResolver';
import * as TimeService from '@/os/TimeService';
import { useGalleryGestures } from './hooks/useGalleryGestures';
import { usePageState } from '@/os/hooks/usePageState';
import { useSnapshotFocus } from '@/os/hooks/useSnapshotFocus';
import type { DescribePage } from '@/os/backendPage';
import { ensureMediaProviderRegistered, useMediaProviderStore } from '../../os/providers/MediaProvider';

// ============================================================================
// Favorites Storage (backed by MediaProvider)
// ============================================================================

function buildFavoritePaths(): string[] {
  try {
    ensureMediaProviderRegistered();
    return ContentResolver.query<{ path?: string }>('content://media/favorites').items
      .map((item) => String(item.path || '').trim())
      .filter(Boolean);
  } catch {
    return [];
  }
}

// ============================================================================
// Date Label Helpers
// ============================================================================
function startOfDay(ts: number): number {
  const d = TimeService.fromTimestamp(ts);
  return TimeService.fromLocalParts(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

function formatDateLabel(
  ts: number,
  dateToday: string,
  dateYesterday: string,
  monthSuffix: string,
  daySuffix: string,
  yearSuffix: string,
): string {
  const now = TimeService.now();
  const todayStart = startOfDay(now);
  const yesterdayStart = todayStart - 24 * 60 * 60 * 1000;
  const dayStart = startOfDay(ts);

  if (dayStart === todayStart) return dateToday;
  if (dayStart === yesterdayStart) return dateYesterday;

  const d = TimeService.fromTimestamp(ts);
  const thisYear = TimeService.fromTimestamp(now).getFullYear();
  const month = d.getMonth() + 1;
  const date = d.getDate();
  return d.getFullYear() === thisYear ? `${month}${monthSuffix}${date}${daySuffix}` : `${d.getFullYear()}${yearSuffix}${month}${monthSuffix}${date}${daySuffix}`;
}

function getDateRangeLabel(
  items: MediaItem[],
  dateToday: string,
  dateYesterday: string,
  monthSuffix: string,
  daySuffix: string,
  yearSuffix: string,
  rangeSeparator: string,
): string {
  if (!items.length) return '';
  const timestamps = items.map(i => i.createdAt).filter(t => Number.isFinite(t));
  if (timestamps.length === 0) return '';
  const newest = Math.max(...timestamps);
  const oldest = Math.min(...timestamps);
  return `${formatDateLabel(newest, dateToday, dateYesterday, monthSuffix, daySuffix, yearSuffix)}${rangeSeparator}${formatDateLabel(oldest, dateToday, dateYesterday, monthSuffix, daySuffix, yearSuffix)}`;
}

// ============================================================================
// Shared Top Bar (tabs share layout; blur on scroll)
// ============================================================================
const GalleryTopBar: React.FC<{
  scrollTop: number;
  rightSlots: React.ReactNode[];
}> = ({ scrollTop, rightSlots }) => {
  const blurProgress = Math.max(0, Math.min(1, (scrollTop - 12) / 36));
  const isBlurred = blurProgress > 0;

  return (
    <div
      className={`fixed top-0 left-0 right-0 z-40 pt-10 px-5 transition-colors duration-200 ${
        isBlurred ? 'backdrop-blur-xl' : ''
      }`}
      style={{
        backgroundColor: `rgba(255, 255, 255, ${0.92 * blurProgress})`,
        borderBottom: `1px solid rgba(226, 232, 240, ${0.65 * blurProgress})`, // slate-200
      }}
    >
      <div className="h-(--app-topbar-height) flex items-center justify-between">
        {/* Left side is intentionally empty (shared top bar across tabs) */}
        <div className="w-10 h-10" />

        {/* Right aligned icon slots (positions aligned across tabs) */}
        <div className="flex items-center gap-2">
          {rightSlots.map((node, idx) => (
            <div

              key={idx}
              className="w-10 h-10 flex items-center justify-center"
            >
              {node ?? <div className="w-6 h-6 opacity-0" />}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// Confirm Dialog Component
// ============================================================================
const ConfirmDialog: React.FC<{
  open: boolean;
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}> = ({ open, title, message, confirmText, cancelText, danger, onConfirm, onCancel }) => {
  const s = useAppStrings(strings, stringsEn);
  const effectiveConfirmText = confirmText ?? s.dialog_confirm;
  const effectiveCancelText = cancelText ?? s.dialog_cancel;
  if (!open) return null;

  return (
    <div
      role="dialog" aria-label={title}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50"
      onClick={onCancel}
    >
      <div
        className="bg-app-surface rounded-2xl w-(--app-dialog-width) overflow-hidden shadow-2xl animate-scale-in"
        onClick={e => e.stopPropagation()}
      >
        <div className="pt-6 pb-4 px-5 text-center">
          <h3 className="text-[17px] font-semibold text-slate-900 mb-2">{title}</h3>
          <p className="text-[14px] text-slate-500 leading-relaxed">{message}</p>
        </div>
        <div className="flex border-t border-slate-200">
          <button
            onClick={onCancel}
            className="flex-1 py-3.5 text-[16px] font-medium text-blue-500 active:bg-slate-50 border-r border-slate-200"
          >
            {effectiveCancelText}
          </button>
          <button
            onClick={onConfirm}
            className={`flex-1 py-3.5 text-[16px] font-semibold active:bg-slate-50 ${
              danger ? 'text-red-500' : 'text-blue-500'
            }`}
          >
            {effectiveConfirmText}
          </button>
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// Async Image Component - handles IndexedDB files
// ============================================================================
const AsyncImage: React.FC<{
  path: string;
  fallbackUri?: string;
  className?: string;
  alt?: string;
  onClick?: () => void;
}> = ({ path, fallbackUri, className, alt, onClick }) => {
  const [src, setSrc] = useState<string | null>(fallbackUri || null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  
  useEffect(() => {
    let mounted = true;
    
    const loadImage = async () => {
      // First try sync version
      const syncUri = FileSystem.getFileUri(path);
      if (syncUri) {
        if (mounted) {
          setSrc(syncUri);
          setLoading(false);
        }
        return;
      }
      
      // Fall back to async version
      const asyncUri = await FileSystem.getFileUriAsync(path);
      if (mounted) {
        setSrc(asyncUri || fallbackUri || null);
        setLoading(false);
      }
    };
    
    loadImage();
    
    return () => { mounted = false; };
  }, [path, fallbackUri]);
  
  if (loading || !src) {
    return (
      <div className={`${className} bg-gradient-to-br from-slate-100 to-slate-200 flex items-center justify-center`}>
        <div className="w-6 h-6 rounded-full border-2 border-slate-300 border-t-slate-500 animate-spin" />
      </div>
    );
  }
  
  if (error) {
    return (
      <div className={`${className} bg-gradient-to-br from-slate-100 to-slate-200 flex items-center justify-center`}>
        <IcImage size={24} className="text-slate-400" />
      </div>
    );
  }
  
  return (
    <img
      src={src}
      className={className}
      alt={alt}
      loading="lazy"
      draggable={false}
      onClick={onClick}
      onError={() => setError(true)}
    />
  );
};

// ============================================================================
// Navigation Handler
// ============================================================================
const describeGallery: DescribePage = (route, state) => {
  const [path, search] = route.split('?');
  const params = new URLSearchParams(search);
  const photo = path.startsWith('/photo/') ? decodeURIComponent(path.slice(7)) : state.intentPhoto;
  return {
    navigation: { page: path === '/' ? (params.get('tab') ?? 'photos') : path.split('/')[1],
      panel: params.get('modal') ?? params.get('mode'),
      selection: { query: params.get('q'), album: params.get('album') ?? path.split('/album/')[1] ?? null,
        from: params.get('from'), selected: [...(state.selected as string[] ?? [])].sort() } },
    object: photo ? { type: 'FilePath', identity: { path: photo } } : undefined,
  };
};

const GalleryNavigationHandler: React.FC<React.PropsWithChildren> = ({ children }) => {
  const focus = useSnapshotFocus();
  const { back } = useGalleryGestures();
  const navigate = useNavigate();
  const { activityId } = useActivityContext();
  const { navigator } = React.useContext(UNSAFE_NavigationContext);

  const handleBack = useCallback((): boolean => {
    const index = (navigator as any).index || 0;
    if (index > 0) {
      back();
      return true;
    }
    return false;
  }, [back, navigator]);

  useEffect(() => {
    const navFn = (path: string, opts?: { replace?: boolean }) => {
      navigate(path, { replace: opts?.replace ?? true });
    };
    AppNavigatorRegistry.registerActivity(activityId, { navigate: navFn, back: handleBack }, 'gallery');
    return () => {
      AppNavigatorRegistry.unregisterActivity(activityId);
    };
  }, [activityId, handleBack, navigate]);

  useAppNavigationHandler('gallery', { onBack: handleBack, describePage: describeGallery });
  return <div className="h-full" {...focus}>{children}</div>;
};

// ============================================================================
// Floating Tab Pill
// ============================================================================
type HomeTab = 'photos' | 'albums';

const FloatingTabPill: React.FC<{ activeTab: HomeTab; onTabChange: (tab: HomeTab) => void }> = ({
  activeTab,
  onTabChange
}) => {
  const s = useAppStrings(strings, stringsEn);
  const tabs: { id: HomeTab; label: string; icon: React.ReactNode }[] = [
    { id: 'photos', label: s.tab_photos, icon: <IcImage size={22} strokeWidth={dimens.icStrokeWidth} /> },
    { id: 'albums', label: s.tab_albums, icon: <IcAddPhoto size={22} strokeWidth={dimens.icStrokeWidth} /> },
  ];

  return (
    <div className="fixed left-1/2 -translate-x-1/2 bottom-(--app-tab-pill-bottom) z-40">
      <div className="bg-white/92 backdrop-blur-xl rounded-full shadow-lg border border-slate-200/70 px-2 py-1 flex items-center gap-1">
        {tabs.map(tab => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              aria-label={tab.label}
              onClick={() => onTabChange(tab.id)}
              className={`w-14 h-11 rounded-full flex items-center justify-center transition-colors ${
                isActive
                  ? 'text-slate-900 bg-slate-100/80'
                  : 'text-slate-400 active:bg-slate-100/60'
              }`}
            >
              {tab.icon}
            </button>
          );
        })}
      </div>
    </div>
  );
};

// ============================================================================
// Photo Grid Item
// ============================================================================
const PhotoGridItem: React.FC<{
  item: MediaItem;
  onClick: () => void;
  isSelected?: boolean;
  isSelectMode?: boolean;
  onSelect?: () => void;
  onLongPress?: () => void;
  favorite: boolean;
}> = ({ item, onClick, isSelected, isSelectMode, onSelect, onLongPress, favorite }) => {
  const longPressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isLongPress = useRef(false);

  const clearTimer = () => {
    if (longPressTimer.current) {
      clearTimeout(longPressTimer.current);
      longPressTimer.current = null;
    }
  };
  
  useEffect(() => clearTimer, []);
  const handlePointerDown = () => {
    if (isSelectMode) return;
    isLongPress.current = false;
    clearTimer();
    longPressTimer.current = setTimeout(() => {
      isLongPress.current = true;
      onLongPress?.();
    }, 500);
  };
  
  const handlePointerUp = () => {
    clearTimer();
  };
  
  const handleClick = () => {
    if (isLongPress.current) {
      isLongPress.current = false;
      return;
    }
    if (isSelectMode) {
      onSelect?.();
    } else {
      onClick();
    }
  };
  
  return (
    <div 
      role={isSelectMode ? 'checkbox' : 'button'} aria-checked={isSelectMode ? !!isSelected : undefined}
      aria-label={item.name} data-path={item.path}
      className="relative aspect-square overflow-hidden group"
      onClick={handleClick}
      onContextMenu={(e) => e.preventDefault()}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onPointerLeave={handlePointerUp}
    >
      <AsyncImage
        path={item.path}
        fallbackUri={item.thumbnailUri || item.uri}
        className="w-full h-full object-cover transition-transform duration-200 group-active:scale-95"
        alt={item.name}
      />
      
      {/* Video indicator */}
      {item.type === 'video' && (
        <div className="absolute bottom-1 left-1 flex items-center gap-1 bg-black/60 rounded-full px-1.5 py-0.5">
          <IcVideo size={10} className="text-white" />
          {item.duration && (
            <span className="text-white text-[9px] font-medium">
              {Math.floor(item.duration / 60)}:{String(item.duration % 60).padStart(2, '0')}
            </span>
          )}
        </div>
      )}
      
      {/* Favorite indicator */}
      {favorite && !isSelectMode && (
        <div className="absolute top-1 right-1">
          <IcHeart size={14} className="text-red-500 fill-red-500 drop-shadow-lg" />
        </div>
      )}
      
      {/* Selection indicator */}
      {isSelectMode && (
        <div className={`absolute top-1.5 right-1.5 w-5 h-5 rounded-full border-2 flex items-center justify-center transition-all ${
          isSelected 
            ? 'bg-blue-500 border-blue-500' 
            : 'border-white bg-black/20'
        }`}>
          {isSelected && <IcCheck size={12} className="text-white" strokeWidth={3} />}
        </div>
      )}
      
      {/* Selection overlay */}
      {isSelectMode && isSelected && (
        <div className="absolute inset-0 bg-blue-500/20" />
      )}
    </div>
  );
};

// ============================================================================
// Photos Page
// ============================================================================
function useLibrary() {
  const revision = useSyncExternalStore(FileSystem.subscribeFiles, FileSystem.fileRevision);
  const [resolverRevision, refresh] = React.useReducer(x => x + 1, 0);
  useEffect(() => ContentResolver.registerContentObserver('content://media', refresh), []);
  return useMemo(() => {
    const items = MediaService.getMediaItems({ type: 'all' }).sort((a, b) => b.createdAt - a.createdAt);
    return { items, favorites: new Set(buildFavoritePaths()), albums: MediaService.getAlbums() };
  }, [revision, resolverRevision]);
}

function changeFavorites(paths: string[], favorite: boolean) {
  if (FileSystem.isManaged()) {
    FileSystem.markMediaFavorites(paths, favorite);
    ContentResolver.notifyChange('content://media/favorites');
  } else {
    const { favorites } = useMediaProviderStore.getState();
    const next = new Set(favorites);
    paths.forEach(path => favorite ? next.add(path) : next.delete(path));
    useMediaProviderStore.setState({ favorites: [...next] });
    ContentResolver.notifyChange('content://media/favorites');
  }
}

async function removePhotos(paths: string[]) {
  if (!FileSystem.isManaged()) changeFavorites(paths, false);
  await FileSystem.deleteMediaFiles(paths);
  ContentResolver.notifyChange('content://media');
}

function matchesPhoto(item: MediaItem, query: string, albums: Album[]) {
  const date = TimeService.fromTimestamp(item.createdAt);
  const y = date.getFullYear(), m = date.getMonth() + 1, d = date.getDate();
  const names = albums.filter(a => a.pathPattern && item.path.startsWith(a.pathPattern + '/')).map(a => a.name);
  const fields = [item.path, ...names, y + '-' + String(m).padStart(2,'0') + '-' + String(d).padStart(2,'0'),
    y + '年' + m + '月' + d + '日', formatDateLabel(item.createdAt, '今天', '昨天', '月', '日', '年')];
  const haystack = fields.join(' ').toLowerCase();
  return query.trim().toLowerCase().split(/\s+/).every(term => haystack.includes(term));
}

const PhotosPage: React.FC = () => {
  const { go, back, bindBack } = useGalleryGestures();
  const { pathname } = useLocation();
  const { albumId } = useParams();
  const [params, setParams] = useSearchParams();
  const s = useAppStrings(strings, stringsEn);
  const { items: all, favorites, albums } = useLibrary();
  const searching = pathname === '/search';
  const liked = pathname === '/favorites';
  const home = pathname === '/';
  const query = params.get('q') ?? '';
  const selectMode = params.get('mode') === 'select';
  const confirming = params.get('modal') === 'delete';
  const [selection, setSelection] = usePageState<string[]>('selected', []);
  const [scrollTop, setScrollTop] = useState(0);
  const [busy, setBusy] = useState(false);
  const items = useMemo(() => {
    if (liked) return all.filter(item => favorites.has(item.path));
    if (searching) return all.filter(item => matchesPhoto(item, query, albums));
    if (albumId) return albums.some(a => a.id === albumId) ? MediaService.getMediaItems({ albumId }).sort((a,b) => b.createdAt-a.createdAt) : [];
    return all;
  }, [all, favorites, liked, searching, query, albumId, albums]);
  const selected = useMemo(() => {
    const visible = new Set(items.map(i => i.path));
    return new Set(selection.filter(path => visible.has(path)));
  }, [items, selection]);
  useEffect(() => { if (!selectMode) setSelection([]); }, [selectMode, setSelection]);
  const allSelected = items.length > 0 && selected.size === items.length;
  const allLiked = selected.size > 0 && [...selected].every(path => favorites.has(path));
  const title = liked ? s.favorites_title : albumId ? albums.find(a => a.id === albumId)?.name ?? s.album_default_name : s.photos_title;
  const subtitle = getDateRangeLabel(items, s.date_today, s.date_yesterday, s.gallery_month_suffix, s.gallery_day_suffix, s.gallery_year_suffix, s.date_range_separator);
  const groups = useMemo(() => {
    const result = new Map<string, MediaItem[]>();
    for (const item of items) {
      const key = albumId ? formatDateLabel(item.createdAt, s.date_today, s.date_yesterday, s.gallery_month_suffix, s.gallery_day_suffix, s.gallery_year_suffix) : '';
      if (!result.has(key)) result.set(key, []);
      result.get(key)!.push(item);
    }
    return [...result];
  }, [items, albumId, s]);
  function begin(paths: string[] = []) {
    setSelection(paths);
    const next = new URLSearchParams(params);
    next.set('mode', 'select');
    setParams(next);
  }
  function toggle(path: string) {
    const next = new Set(selected);
    if (next.has(path)) next.delete(path);
    else next.add(path);
    setSelection([...next]);
  }
  function open(item: MediaItem) {
    const opts: Record<string, string> = { path: encodeURIComponent(item.path) };
    if (albumId) opts.album = albumId;
    if (liked) opts.from = 'favorites';
    if (searching) { opts.from = 'search'; opts.q = query; }
    go('photo.open', opts);
  }
  async function confirm() {
    if (busy || !selected.size) return;
    setBusy(true);
    try { await removePhotos([...selected]); back(2); }
    finally { setBusy(false); }
  }
  const icon = 'flex h-10 w-10 shrink-0 items-center justify-center active:opacity-60';
  const action = 'flex flex-col items-center gap-1 px-4 text-xs disabled:opacity-40';
  return <div className="relative flex h-full flex-col overflow-hidden bg-app-surface">
    {home && !selectMode ? <GalleryTopBar scrollTop={scrollTop} rightSlots={[
      <button className={icon} aria-label={s.search_label} onClick={() => go('search.open')}><IcSearch size={22} /></button>,
      <button className={icon} aria-label={s.favorites_title} onClick={() => go('favorites.open')}><IcHeart size={22} /></button>,
      <button className="whitespace-nowrap text-sm font-medium text-blue-600" disabled={!items.length}
        onClick={() => begin()}>{s.album_select}</button>
    ]} /> : <div className="flex shrink-0 items-center gap-2 border-b border-slate-100 px-3 pb-2 pt-10">
      {selectMode ? <>
        <button className={icon} onClick={() => back()} aria-label={s.dialog_cancel}><IcClose size={25} /></button>
        <strong className="flex-1">{selected.size ? s.select_prefix + selected.size + s.select_suffix : s.select_prompt}</strong>
        <button className="px-2 py-2 text-sm font-medium text-blue-600" onClick={() => setSelection(allSelected ? [] : items.map(i => i.path))}>
          {allSelected ? s.clear_selection : s.select_all}
        </button>
      </> : <>
        <button className={icon} aria-label={s.viewer_back} {...bindBack()}><IcNavBack size={26} /></button>
        {searching ? <input aria-label={s.search_label} placeholder={s.search_hint} data-action="gallery.search"
          className="min-w-0 flex-1 rounded-xl bg-slate-100 px-3 py-2 text-sm text-slate-900 outline-none" value={query}
          onChange={e => setParams(e.target.value ? { q: e.target.value } : {}, { replace: true })} /> :
          <div className="min-w-0 flex-1"><div className="truncate text-lg font-semibold">{title}</div>
            <div className="text-xs text-slate-500">{items.length}{s.photos_item_count_suffix}</div></div>}
        <button className="shrink-0 px-2 py-2 text-sm font-medium text-blue-600" disabled={!items.length}
          onClick={() => begin()}>{s.album_select}</button>
      </>}
    </div>}
    <div className="min-h-0 flex-1 overflow-y-auto pb-32 no-scrollbar" data-scroll-container="main"
      data-scroll-direction="vertical" onScroll={e => setScrollTop(e.currentTarget.scrollTop)}>
      {home && !selectMode && <div style={{ paddingTop: dimens.home_topbar_total_height }} className="px-5 pb-3">
        <h1 className="text-[34px] font-semibold">{title}</h1>
        <div className="mt-1 text-sm text-slate-500">{subtitle || items.length + s.photos_item_count_suffix}</div>
      </div>}
      {searching && <div className="px-4 py-3 text-sm text-slate-500">{items.length}{s.photos_item_count_suffix}</div>}
      {!items.length && <div className="flex h-full flex-col items-center justify-center gap-2 text-slate-400">
        {liked ? <IcHeart size={36} className="text-red-300" /> : <IcImage size={36} />}
        <strong>{liked ? s.favorites_empty_title : searching ? s.no_matches : s.photos_empty_title}</strong>
        {liked && <span className="text-sm">{s.favorites_empty_desc}</span>}
      </div>}
      {groups.map(([date, group]) => <div key={date}>
        {date && <div className="px-4 py-2 text-sm font-medium">{date}</div>}
        <div className={'grid gap-(--app-grid-gap) px-(--app-grid-padding) ' + (searching || liked ? 'grid-cols-3' : 'grid-cols-4')}>
          {group.map(item => <div key={item.path}>
            <PhotoGridItem item={item} onClick={() => open(item)} isSelectMode={selectMode} isSelected={selected.has(item.path)}
              onSelect={() => toggle(item.path)} onLongPress={() => { if (!selectMode) begin([item.path]); }}
              favorite={favorites.has(item.path)} />
            {searching && <div className="truncate px-1 py-1 text-xs text-slate-600">{item.name}</div>}
          </div>)}
        </div>
      </div>)}
    </div>
    {selectMode && <div className="absolute bottom-0 left-0 right-0 flex justify-around border-t border-slate-100 bg-app-surface pt-3 pb-6">
      <button disabled={!selected.size} className={action} onClick={() => { changeFavorites([...selected], !allLiked); back(); }}>
        <IcHeart size={22} />{allLiked ? s.unfavorite : s.action_favorite}</button>
      <button disabled={!selected.size} className={action} onClick={() => shareImagesAsIntent([...selected])} data-action="gallery.select.share">
        <IcShare size={22} />{s.action_share}</button>
      <button disabled={!selected.size} className={action + ' text-red-500'} onClick={() => {
        const next = new URLSearchParams(params); next.set('modal', 'delete'); setParams(next);
      }}><IcDelete size={22} />{s.action_delete}</button>
    </div>}
    <ConfirmDialog open={confirming} title={s.delete_photo_title}
      message={s.gallery_delete_batch_prefix + selected.size + s.gallery_delete_batch_suffix}
      confirmText={s.action_delete} danger onConfirm={confirm} onCancel={() => { if (!busy) back(); }} />
  </div>;
};

// ============================================================================
// Albums Page
// ============================================================================
const AlbumsPage: React.FC = () => {
  const { go } = useGalleryGestures();
  const s = useAppStrings(strings, stringsEn);
  const { albums } = useLibrary();
  const [scrollTop, setScrollTop] = useState(0);

  // Separate into main albums and app albums
  const systemAlbums = albums.filter(a => a.type === 'system');
  const appAlbums = albums.filter(a => a.type === 'app');
  
  return (
    <div className="h-full bg-app-bg flex flex-col">
      {/* Shared TopBar (icons row) */}
      <GalleryTopBar
        scrollTop={scrollTop}
        rightSlots={[
          <button type="button" className="w-10 h-10 flex items-center justify-center active:opacity-60" aria-label={s.search_label} onClick={() => go('search.open')}>
            <IcSearch size={22} className="text-slate-900" />
          </button>,
          <button type="button" className="flex h-10 w-10 items-center justify-center"
            aria-label={s.favorites_title} onClick={() => go('favorites.open')}>
            <IcHeart size={22} className="text-slate-900" />
          </button>
        ]}
      />

      {/* Content */}
      <div
        className="px-4 pb-32 flex-1 overflow-y-auto no-scrollbar"
        style={{ paddingTop: dimens.home_topbar_total_height }}
        data-scroll-container="main"
        data-scroll-direction="vertical"
        onScroll={(e) => setScrollTop((e.currentTarget as HTMLDivElement).scrollTop)}
      >
        {/* Albums grid */}
        <div className="bg-app-surface rounded-3xl shadow-sm border border-slate-100 overflow-hidden">
          <div className="px-4 pt-4 pb-2 flex items-center justify-between">
            <div className="text-[18px] font-semibold text-slate-900">{s.albums_title}</div>
            <IcNavForward size={18} className="text-slate-400" />
          </div>
          <div className="px-4 pb-4">
            <div className="grid grid-cols-2 gap-3">
              {systemAlbums.map(album => (
                <button
                  key={album.id}
                  onClick={() => go('album.open', { albumId: album.id })}
                  className="text-left active:scale-[0.98] transition-transform"
                >
                  <div className="aspect-square bg-slate-100 rounded-2xl overflow-hidden border border-slate-100">
                    {album.coverPath ? (
                      <AsyncImage
                        path={album.coverPath || ''}
                        fallbackUri={album.coverUri}
                        className="w-full h-full object-cover"
                        alt={album.name}
                      />
                    ) : (
                      <div className="w-full h-full bg-gradient-to-br from-slate-100 to-slate-200 flex items-center justify-center">
                        <IcImage size={28} className="text-slate-300" />
                      </div>
                    )}
                  </div>
                  <div className="mt-2 px-0.5">
                    <div className="text-[15px] font-medium text-slate-900 truncate">
                      {album.name}
                    </div>
                    <div className="text-[12px] text-slate-500">
                      {album.count}
                    </div>
                  </div>
                </button>
              ))}
            </div>

            {appAlbums.length > 0 && (
              <div className="mt-5">
                <div className="text-[13px] font-semibold text-slate-500 mb-3">{s.albums_app_albums}</div>
                <div className="grid grid-cols-2 gap-3">
                  {appAlbums.map(album => (
                    <button
                      key={album.id}
                      onClick={() => go('album.open', { albumId: album.id })}
                      className="text-left active:scale-[0.98] transition-transform"
                    >
                      <div className="aspect-square bg-slate-100 rounded-2xl overflow-hidden border border-slate-100">
                        {album.coverPath ? (
                          <AsyncImage
                            path={album.coverPath || ''}
                            fallbackUri={album.coverUri}
                            className="w-full h-full object-cover"
                            alt={album.name}
                          />
                        ) : (
                          <div className="w-full h-full bg-gradient-to-br from-slate-100 to-slate-200 flex items-center justify-center">
                            <IcImage size={28} className="text-slate-300" />
                          </div>
                        )}
                      </div>
                      <div className="mt-2 px-0.5">
                        <div className="text-[15px] font-medium text-slate-900 truncate">
                          {album.name}
                        </div>
                        <div className="text-[12px] text-slate-500">
                          {album.count}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

      </div>
    </div>
  );
};

// ============================================================================
// Intent-launched single-image helpers
// ============================================================================
function fsNodeToMediaItem(node: FSNode): MediaItem {
  return {
    id: node.id,
    type: node.mimeType?.startsWith('video/') ? 'video' : 'image',
    uri: FileSystem.getFileUri(node.path) || '',
    thumbnailUri: node.thumbnailUri,
    name: node.name,
    mimeType: node.mimeType || 'image/jpeg',
    size: node.size,
    width: node.width,
    height: node.height,
    duration: node.duration,
    createdAt: node.createdAt,
    path: node.path,
  };
}

function readIntentImagePath(activityId: string): string | null {
  const os = window.__OS__;
  const payload = os?.getIntentPayload?.(activityId);
  if (!payload || payload.action !== 'ACTION_VIEW') return null;
  if (payload.type && !payload.type.startsWith('image/')) return null;
  const data = payload.data || {};
  const stream = data.stream ?? data.path ?? data.uri;
  if (Array.isArray(stream)) {
    return typeof stream[0] === 'string' && stream[0].length > 0 ? stream[0] : null;
  }
  return typeof stream === 'string' && stream.length > 0 ? stream : null;
}

function listSiblingImages(targetPath: string): MediaItem[] {
  const lastSlash = targetPath.lastIndexOf('/');
  if (lastSlash <= 0) return [];
  const dir = targetPath.slice(0, lastSlash);
  const siblings = FileSystem.listDirectory(dir).filter(
    (n) => n.type === 'file' && (n.mimeType?.startsWith('image/') || n.mimeType?.startsWith('video/')),
  );
  // If the target itself isn't picked up (e.g. transient or unsupported mimeType), include it explicitly.
  if (!siblings.some((n) => n.path === targetPath)) {
    const target = FileSystem.getNode(targetPath);
    if (target && target.type === 'file') siblings.push(target);
  }
  return siblings
    .sort((a, b) => b.modifiedAt - a.modifiedAt)
    .map(fsNodeToMediaItem);
}

// ============================================================================
// Share helper — fires implicit ACTION_SEND image/*
// ============================================================================
function shareImagesAsIntent(paths: string[]): void {
  if (paths.length === 0) return;
  const os = window.__OS__;
  if (!os?.startActivity) return;
  // 真机：分享走 startActivity + FLAG_ACTIVITY_NEW_TASK；接收方（如微信）的 manifest
  // 自行决定 launchMode（singleTask 时会留在自己 Task）。Gallery 不期望返回结果。
  os.startActivity(
    {
      action: 'ACTION_SEND',
      type: 'image/*',
      data: {
        stream: paths.length === 1 ? paths[0] : paths,
        mimeType: 'image/jpeg',
      },
    },
    { newTask: true },
  );
}

// ============================================================================
// More Menu Popup (anchored above the bottom action bar)
// ============================================================================
type MoreMenuItem = {
  icon: React.ReactNode;
  label: string;
  onClick?: () => void;
  hasMore?: boolean;
};

const MorePopup: React.FC<{
  open: boolean;
  onClose: () => void;
  sections: MoreMenuItem[][];
}> = ({ open, onClose, sections }) => {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[100] flex items-end justify-end pb-[calc(var(--app-bottom-action-bar-height,80px)+8px)] pr-3 pointer-events-none">
      <div
        className="fixed inset-0 bg-black/30 pointer-events-auto"
        onClick={onClose}
      />
      <div className="relative bg-white rounded-[13px] w-[182px] overflow-hidden shadow-[0_6px_22px_rgba(0,0,0,0.18)] animate-in fade-in slide-in-from-bottom-4 duration-200 pointer-events-auto">
        {sections.map((section, sectionIdx) => (
          <React.Fragment key={sectionIdx}>
            {sectionIdx > 0 && <div className="mx-3 h-[0.5px] bg-slate-200" />}
            <div className="py-1">
              {section.map((opt, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={opt.onClick}
                  className="w-full px-3 py-1 flex items-center gap-2.5 active:bg-slate-100 transition-colors"
                >
                  <div className="w-7 h-7 flex items-center justify-center text-slate-700 shrink-0">
                    {opt.icon}
                  </div>
                  <div className="flex-1 text-left text-[15px] text-slate-900">{opt.label}</div>
                  {opt.hasMore && <IcNavForward size={18} className="text-slate-400" />}
                </button>
              ))}
            </div>
          </React.Fragment>
        ))}
      </div>
    </div>
  );
};

// ============================================================================
// Photo Details Dialog (拍摄时间 / 文件信息 / 文件路径)
// ============================================================================
const PhotoDetailsDialog: React.FC<{
  open: boolean;
  item: MediaItem | null;
}> = ({ open, item }) => {
  const s = useAppStrings(strings, stringsEn);
  const { bindBack } = useGalleryGestures();
  if (!open || !item) return null;

  const d = TimeService.fromTimestamp(item.createdAt);
  const dateStr = `${d.getFullYear()}${s.gallery_year_suffix}${d.getMonth() + 1}${s.gallery_month_suffix}${d.getDate()}${s.gallery_day_suffix}`;
  const timeStr = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  const weekdayLabels = [s.details_weekday_sun, s.details_weekday_mon, s.details_weekday_tue, s.details_weekday_wed, s.details_weekday_thu, s.details_weekday_fri, s.details_weekday_sat];
  const weekday = `${s.details_weekday_prefix}${weekdayLabels[d.getDay()]}`.trim();

  const sizeStr = (() => {
    const mb = item.size / (1024 * 1024);
    if (mb >= 1) return `${mb.toFixed(2)}MB`;
    const kb = item.size / 1024;
    return `${kb.toFixed(0)}KB`;
  })();
  const dimsStr = item.width && item.height ? `${item.width}x${item.height}px` : '';

  const visualPath = (() => {
    const raw = item.path;
    const stripped = raw.replace(/^\/sdcard\/?/, '').replace(/^\/storage\/emulated\/0\/?/, '');
    return `${s.details_internal_storage}/${stripped}`;
  })();

  return (
    <div className="absolute inset-0 z-[60] bg-app-surface flex flex-col" data-status-bar-foreground="dark">
      {/* Header */}
      <div className="pt-10 px-2 pb-2 relative flex items-center bg-app-surface">
        <button
          type="button"
          {...bindBack()}
          className="relative z-10 w-10 h-10 flex items-center justify-center active:opacity-60"
          aria-label={s.viewer_back}
        >
          <IcNavBack size={28} className="text-slate-900" />
        </button>
        <div className="absolute inset-x-0 text-center text-[18px] font-semibold text-slate-900 pointer-events-none">
          {s.details_title}
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto px-6 py-6 no-scrollbar">
        <div className="space-y-7 text-[15px]">
          <div className="flex items-start gap-3">
            <span className="text-slate-400 shrink-0 w-[80px] leading-relaxed">{s.details_capture_time}</span>
            <div className="text-blue-500 leading-relaxed">
              <div>{dateStr}</div>
              <div className="mt-1">{weekday}{weekday && <span>&nbsp;&nbsp;&nbsp;&nbsp;</span>}{timeStr}</div>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <span className="text-slate-400 shrink-0 w-[80px] leading-relaxed">{s.details_file_info}</span>
            <div className="text-blue-500 leading-relaxed flex-1 min-w-0">
              <div className="break-all">{item.name}</div>
              <div className="mt-1 text-slate-400">
                {sizeStr}{dimsStr ? <>&nbsp;&nbsp;&nbsp;&nbsp;{dimsStr}</> : null}
              </div>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <span className="text-slate-400 shrink-0 w-[80px] leading-relaxed">{s.details_file_path}</span>
            <div className="text-blue-500 leading-relaxed flex-1 min-w-0 break-all">
              {visualPath}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// Rename Dialog
// ============================================================================
const RenameDialog: React.FC<{
  open: boolean;
  onClose: () => void;
  defaultValue: string;
  onConfirm: (value: string) => void;
}> = ({ open, onClose, defaultValue, onConfirm }) => {
  const s = useAppStrings(strings, stringsEn);
  const [value, setValue] = usePageState('rename', defaultValue);

  if (!open) return null;

  const handleConfirm = () => {
    const trimmed = value.trim();
    if (!trimmed) return;
    onConfirm(trimmed);
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center px-6">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative bg-app-surface rounded-2xl w-full max-w-[320px] overflow-hidden shadow-2xl animate-scale-in">
        <div className="px-5 pt-5 pb-3">
          <h3 className="text-[17px] font-semibold text-slate-900 text-center mb-4">{s.rename_title}</h3>
          <input
            type="text"
            data-action="gallery.rename" value={value}
            onChange={e => setValue(e.target.value)}
            placeholder={s.rename_placeholder}
            className="w-full px-4 py-3 border border-slate-200 rounded-xl text-[15px] text-slate-900 focus:outline-none focus:border-blue-500"
            autoFocus
            onKeyDown={e => e.key === 'Enter' && handleConfirm()}
          />
        </div>
        <div className="flex border-t border-slate-200">
          <button
            onClick={onClose}
            className="flex-1 py-3.5 text-[16px] font-medium text-blue-500 active:bg-slate-50 border-r border-slate-200"
          >
            {s.dialog_cancel}
          </button>
          <button
            onClick={handleConfirm}
            disabled={!value.trim()}
            className="flex-1 py-3.5 text-[16px] font-semibold text-blue-500 active:bg-slate-50 disabled:opacity-50"
          >
            {s.dialog_confirm}
          </button>
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// Photo Viewer Page
// ============================================================================
const PhotoViewerPage: React.FC = () => {
  const { go, back, bindBack, navigateTo } = useGalleryGestures();
  const location = useLocation();
  const { path } = useParams<{ path: string }>();
  const { activityId } = useActivityContext();
  const s = useAppStrings(strings, stringsEn);
  const { items: library, favorites, albums } = useLibrary();
  const [showControls, setShowControls] = usePageState('controls', true);
  const [rotation, setRotation] = usePageState('rotation', 0);
  const [scale, setScale] = usePageState('zoom', 1);
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const [toast, setToast] = useState({ message: '', visible: false });
  const didSwipe = useRef(false);
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);

  // Intent-launched mode: route is /intent/view, no :path param; read from intent payload.
  const isIntentMode = location.pathname.startsWith('/intent/');
  const intentPath = useMemo(
    () => (isIntentMode ? readIntentImagePath(activityId) : null),
    [isIntentMode, activityId],
  );
  const [intentPhoto, setIntentPhoto] = usePageState('intentPhoto', intentPath);
  const decodedPath = isIntentMode ? intentPhoto ?? intentPath ?? '' : path ?? '';

  // Parse query params
  const searchParams = new URLSearchParams(location.search);
  const albumId = searchParams.get('album');
  const from = searchParams.get('from');
  const modal = searchParams.get('modal');
  const query = searchParams.get('q') ?? '';
  const item = library.find(i => i.path === decodedPath);
  const isFav = favorites.has(decodedPath);
  const allItems = useMemo(() => {
    if (isIntentMode) return decodedPath ? listSiblingImages(decodedPath) : [];
    if (from === 'favorites') return library.filter(i => favorites.has(i.path));
    if (from === 'search') return library.filter(i => matchesPhoto(i, query, albums));
    if (albumId) return MediaService.getMediaItems({ albumId }).sort((a,b) => b.createdAt-a.createdAt);
    return library;
  }, [isIntentMode, decodedPath, library, favorites, from, albumId, query, albums]);
  const currentIndex = allItems.findIndex(i => i.path === decodedPath);

  const showToast = (message: string) => {
    setToast({ message, visible: true });
    setTimeout(() => setToast({ message: '', visible: false }), 2000);
  };

  // useParams returns the URL-decoded :path segment; transitions expect the
  // encoded form (matching photo.open's `encodeURIComponent(item.path)` convention).
  const encodedPath = decodedPath ? encodeURIComponent(decodedPath) : '';
  const openMore = () => {
    if (isIntentMode) {
      go('photo.intent.modal.more.open');
      return;
    }
    if (!encodedPath) return;
    go('photo.modal.more.open', { path: encodedPath });
  };
  const openDetails = () => {
    if (isIntentMode) {
      go('photo.intent.modal.details.open');
      return;
    }
    if (!encodedPath) return;
    go('photo.modal.details.open', { path: encodedPath });
  };
  const openRename = () => {
    if (isIntentMode) {
      go('photo.intent.modal.rename.open');
      return;
    }
    if (!encodedPath) return;
    go('photo.modal.rename.open', { path: encodedPath });
  };
  const closeModal = () => back();

  const doRename = async (newName: string) => {
    if (!item) return;
    const trimmed = newName.trim();
    if (!trimmed || trimmed.includes('/') || trimmed.includes('\\') || trimmed === '.' || trimmed === '..') {
      showToast(s.rename_invalid_name);
      return;
    }
    if (trimmed === item.name) {
      closeModal();
      return;
    }
    const parentPath = item.path.substring(0, item.path.lastIndexOf('/'));
    const newPath = `${parentPath}/${trimmed}`;
    const result = await FileSystem.moveNode(item.path, newPath);
    if (!result) {
      showToast(s.rename_failed);
      return;
    }
    showToast(s.rename_success);
    back();
    if (isIntentMode) setIntentPhoto(newPath);
    else setTimeout(() => showPhoto(newPath), 0);
  };

  function showPhoto(next: string) {
    setRotation(0);
    setScale(1);
    setPosition({ x: 0, y: 0 });
    if (isIntentMode) return setIntentPhoto(next);
    const nextQuery = new URLSearchParams(location.search);
    nextQuery.delete('modal');
    navigateTo('/photo/' + encodeURIComponent(next) + (nextQuery.size ? '?' + nextQuery : ''), { replace: true });
  }

  const handleToggleFavorite = () => {
    if (item) changeFavorites([item.path], !isFav);
  };
  const handleDelete = () => {
    searchParams.set('modal', 'delete');
    navigateTo(location.pathname + '?' + searchParams);
  };
  const confirmDelete = async () => {
    if (!item) return;
    await removePhotos([item.path]);
    back(2);
  };

  const goToPhoto = (index: number) => {
    if (currentIndex >= 0 && allItems[index]) showPhoto(allItems[index].path);
  };

  const handleDoubleTap = (e: React.MouseEvent) => {
    if (scale > 1) {
      setScale(1);
      setPosition({ x: 0, y: 0 });
    } else {
      setScale(2);
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    didSwipe.current = false;
    if (scale > 1) return; // when zoomed, drag is reserved for pan (not handled here yet)
    swipeStartRef.current = { x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = swipeStartRef.current;
    swipeStartRef.current = null;
    if (!start) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy)) return;
    didSwipe.current = true;
    if (dx < 0) goToPhoto(currentIndex + 1);
    else goToPhoto(currentIndex - 1);
  };

  const handlePointerCancel = () => {
    swipeStartRef.current = null;
  };
  
  if (!item) {
    return (
      <div className="h-full bg-app-surface flex items-center justify-center">
        <button {...bindBack()} className="flex items-center gap-2"><IcNavBack size={24} />{s.viewer_back}</button>
      </div>
    );
  }
  
  const d = TimeService.fromTimestamp(item.createdAt);
  const dateTitle = `${d.getFullYear()}${s.gallery_year_suffix}${d.getMonth() + 1}${s.gallery_month_suffix}${d.getDate()}${s.gallery_day_suffix}`;
  const timeTitle = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

  return (
    <div className="h-full bg-app-surface flex flex-col relative">
      {/* Top bar */}
      <div
        className={`absolute top-0 left-0 right-0 pt-10 px-4 pb-3 flex items-start justify-between z-20 bg-white/92 backdrop-blur-xl transition-opacity duration-200 ${
          showControls ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        <button
          type="button"
          {...bindBack()}
          className="w-10 h-10 flex items-center justify-start -ml-2 active:opacity-60"
          aria-label={s.viewer_back}
        >
          <IcNavBack size={30} className="text-slate-900" />
        </button>

        <div className="flex-1 pl-1">
          <div className="text-[22px] font-semibold text-slate-900 leading-tight">{dateTitle}</div>
          <div className="text-[14px] text-slate-500 mt-0.5">{timeTitle}</div>
        </div>

        <button
          type="button"
          className="w-10 h-10 flex items-center justify-end -mr-2 active:opacity-60"
          onClick={() => setRotation(v => (v + 90) % 360)} aria-label={s.viewer_rotate}
        >
          <IcRefresh size={22} className="text-slate-900" />
        </button>
      </div>

      {/* Image */}
      <div
        className="flex-1 flex items-center justify-center overflow-hidden touch-none select-none"
        onClick={() => { if (!didSwipe.current) setShowControls(!showControls); }}
        onDoubleClick={handleDoubleTap}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
      >
        <div
          style={{ transform: `rotate(${rotation}deg) scale(${scale}) translate(${position.x}px, ${position.y}px)`, transition: 'transform var(--app-duration-short) var(--app-easing-standard)' }}
        >
          <AsyncImage
            path={item.path}
            fallbackUri={item.uri}
            className="max-w-full max-h-full object-contain"
            alt={item.name}
          />
        </div>
      </div>

      {/* Bottom actions */}
      <div
        className={`absolute bottom-0 left-0 right-0 pb-6 pt-3 px-6 bg-white/92 backdrop-blur-xl border-t border-slate-200/60 z-20 transition-opacity duration-200 ${
          showControls ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        <div className="flex items-end justify-between">
          <button
            type="button"
            onClick={() => { if (item) shareImagesAsIntent([item.path]); }}
            className="flex flex-col items-center gap-1 text-slate-800 active:opacity-60"
            data-action="gallery.viewer.share"
            data-action-type="open"
          >
            <IcShare size={22} />
            <span className="text-[11px] font-medium">{s.viewer_send}</span>
          </button>
          <button type="button" onClick={() => { openMore(); }} className="flex flex-col items-center gap-1 text-slate-800 active:opacity-60">
            <IcEdit size={22} />
            <span className="text-[11px] font-medium">{s.viewer_edit}</span>
          </button>
          <button
            type="button"
            aria-pressed={isFav} onClick={handleToggleFavorite}
            className={`flex flex-col items-center gap-1 active:opacity-60 ${
              isFav ? 'text-rose-500' : 'text-slate-800'
            }`}
          >
            <IcHeart size={22} className={isFav ? 'fill-rose-500' : ''} />
            <span className="text-[11px] font-medium">{isFav ? s.unfavorite : s.viewer_favorite}</span>
          </button>
          <button
            type="button"
            onClick={handleDelete}
            className="flex flex-col items-center gap-1 text-slate-800 active:text-red-500"
          >
            <IcDelete size={22} />
            <span className="text-[11px] font-medium">{s.viewer_delete}</span>
          </button>
          <button
            type="button"
            onClick={openMore}
            className="flex flex-col items-center gap-1 text-slate-800 active:opacity-60"
            aria-label={s.viewer_more}
          >
            <IcMoreHoriz size={22} />
            <span className="text-[11px] font-medium">{s.viewer_more}</span>
          </button>
        </div>
      </div>

      {/* Delete confirmation dialog */}
      <ConfirmDialog
        open={modal === 'delete'}
        title={s.delete_photo_title}
        message={s.delete_photo_confirm_single}
        confirmText={s.action_delete}
        cancelText={s.dialog_cancel}
        danger
        onConfirm={confirmDelete}
        onCancel={closeModal}
      />

      {/* More menu popup */}
      <MorePopup
        open={modal === 'more'}
        onClose={closeModal}
        sections={[[
          { icon: <IcInfo size={22} />, label: s.more_menu_details, onClick: openDetails },
          { icon: <IcRename size={22} />, label: s.more_menu_rename, onClick: openRename },
        ]]}
      />

      {/* Photo details fullscreen */}
      <PhotoDetailsDialog
        open={modal === 'details'}
        item={item}
      />

      {/* Rename dialog */}
      {modal === 'rename' && <RenameDialog
        open
        onClose={closeModal}
        defaultValue={item.name}
        onConfirm={doRename}
      />}

      <Toast message={toast.message} visible={toast.visible} />
    </div>
  );
};

// ============================================================================
// Main Home Page (with tabs)
// ============================================================================
const HomePage: React.FC = () => {
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'albums' ? 'albums' : 'photos';
  return (
    <div className="h-full relative">
      {tab === 'albums' ? <AlbumsPage /> : <PhotosPage />}
      {!params.has('mode') && <FloatingTabPill activeTab={tab} onTabChange={next =>
        setParams(next === 'albums' ? { tab: 'albums' } : {}, { replace: true })} />}
    </div>
  );
};

// ============================================================================
// Main App
// ============================================================================

export const GalleryApp: React.FC = () => {
  const { isDark } = useDarkMode();
  const themeColors = isDark
    ? { ...manifest.theme.colors, ...(manifest.theme.colorsDark ?? {}) }
    : manifest.theme.colors;
  const appColors = isDark ? { ...colors, ...colorsDark } : colors;
  const appColorStates = isDark ? { ...colorStates, ...colorStatesDark } : colorStates;
  const cssVars = {
    ...themeToCssVars(applySkinToThemeColors(themeColors)),
    ...dimensToCssVars(appColors, { prefix: '--app-c-' }),
    ...dimensToCssVars(appColorStates, { prefix: '--app-cs-' }),
    ...dimensToCssVars(dimens),
    ...dimensToCssVars(anim, { prefix: '--app-' }),
  };
  return (
    <div className="h-full w-full" style={cssVars as React.CSSProperties}>
    <MemoryRouter>
      <GalleryNavigationHandler>
      <style>{`
        @keyframes slide-up {
          from { transform: translateY(100%); }
          to { transform: translateY(0); }
        }
        .animate-slide-up {
          animation: slide-up 0.3s ease-out forwards;
        }
        @keyframes scale-in {
          from { transform: scale(0.9); opacity: 0; }
          to { transform: scale(1); opacity: 1; }
        }
        .animate-scale-in {
          animation: scale-in 0.2s ease-out forwards;
        }
        .no-scrollbar::-webkit-scrollbar {
          display: none;
        }
        .no-scrollbar {
          -ms-overflow-style: none;
          scrollbar-width: none;
        }
      `}</style>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/favorites" element={<PhotosPage />} />
        <Route path="/search" element={<PhotosPage />} />
        <Route path="/album/:albumId" element={<PhotosPage />} />
        <Route path="/intent/view" element={<PhotoViewerPage />} />
        <Route path="/photo/:path" element={<PhotoViewerPage />} />
      </Routes>
      </GalleryNavigationHandler>
    </MemoryRouter>
    </div>
  );
};

export default GalleryApp;
