import {SAVE_KEY} from './save';
// 처음 모드: until a sailor finishes the first island, screens show only what a first-time player
// needs (one big start button, fewer chips, a short result) and the rest opens later. A teacher
// can turn it off for the device in settings. Kept on the device, not in any sailor's record.
export const SIMPLE_KEY = SAVE_KEY + ':simple';
type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null;
export function simpleAllowed(storage: Store) {
  try {
    return storage?.getItem(SIMPLE_KEY) !== 'off';
  } catch {
    return true;
  }
}
export function setSimpleAllowed(storage: Store, on: boolean) {
  try {
    if (on) storage?.removeItem(SIMPLE_KEY);
    else storage?.setItem(SIMPLE_KEY, 'off');
  } catch {}
}
