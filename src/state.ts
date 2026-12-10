// Everything that changes during play lives here, so saving is one JSON blob.
const SAVE_KEY = 'adventure-test-save-v1';

export interface GameState {
  room: string;
  flags: Record<string, boolean>;
  inventory: string[];
}

const fresh = (): GameState => ({ room: 'study', flags: {}, inventory: [] });

function load(): GameState | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    return raw ? (JSON.parse(raw) as GameState) : null;
  } catch {
    return null;
  }
}

export const state: GameState = load() ?? fresh();
export const hadSave = load() !== null;

export function save(): void {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(state));
  } catch {
    /* private mode etc. — the game still works, it just won't remember */
  }
}

export function resetState(): void {
  Object.assign(state, fresh());
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch {
    /* ignore */
  }
}

export const flag = (name: string): boolean => !!state.flags[name];
export const setFlag = (name: string): void => {
  state.flags[name] = true;
};
export const clearFlag = (name: string): void => {
  delete state.flags[name];
};
export const has = (item: string): boolean => state.inventory.includes(item);
export const give = (item: string): void => {
  if (!has(item)) state.inventory.push(item);
};
export const remove = (item: string): void => {
  state.inventory = state.inventory.filter((i) => i !== item);
};
