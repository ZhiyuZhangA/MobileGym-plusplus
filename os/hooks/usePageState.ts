import { useEffect, useState, type Dispatch, type SetStateAction } from 'react';
import { useLocation } from 'react-router-dom';
import { useActivityContext } from '../ActivityContext';
import { clearPageState, getRestoredPageState, setPageState } from '../backendPage';

/**
 * 和 useState 一样,但值会记进后端(这个页面的 state 里):用于页面上还没提交的内容,
 * 如表单里填的字、选中的选项。手机从后端恢复到这个页面时,取记录的值。
 * name 在同一个页面里不能重复;值必须能转成 JSON。
 */
export function usePageState<T>(name: string, initial: T | (() => T)): [T, Dispatch<SetStateAction<T>>] {
  const { activityId } = useActivityContext();
  const location = useLocation();
  const route = location.pathname + location.search;
  const [value, setValue] = useState<T>(() => {
    const saved = getRestoredPageState(activityId, route, name);
    if (saved !== undefined) return saved as T;
    return initial instanceof Function ? initial() : initial;
  });

  // 页面先在别的路径上打开、再走到记录的路径时(如收银台先打开、再弹出密码框),到了才取记录的值。
  // 同时直接记进页面的 state:路径和内容在同一刻到位,不会先把默认值报给后端
  useEffect(() => {
    const saved = getRestoredPageState(activityId, route, name);
    if (saved === undefined) return;
    setValue(saved as T);
    setPageState(activityId, name, saved);
  }, [activityId, route, name]);

  useEffect(() => {
    setPageState(activityId, name, value);
  }, [activityId, name, value]);
  useEffect(() => () => clearPageState(activityId, name), [activityId, name]);

  return [value, setValue];
}
