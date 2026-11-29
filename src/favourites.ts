// Favourite forums (starred), kept on the phone only.
import { useEffect, useState } from 'preact/hooks';

export interface Favourite {
  id: string;
  title: string;
}

const KEY = 'qq.favouriteForums';
const listeners = new Set<(f: Favourite[]) => void>();

function read(): Favourite[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((x) => x && typeof x.id === 'string' && typeof x.title === 'string').slice(0, 100) : [];
  } catch {
    return [];
  }
}

function write(list: Favourite[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    /* storage full or blocked: keep going without saving */
  }
  for (const l of listeners) l(list);
}

export function getFavourites(): Favourite[] {
  return read();
}

export function isFavourite(id: string): boolean {
  return read().some((f) => f.id === id);
}

export function toggleFavourite(f: Favourite): boolean {
  const list = read();
  const on = !list.some((x) => x.id === f.id);
  write(on ? [...list, { id: f.id, title: f.title }] : list.filter((x) => x.id !== f.id));
  return on;
}

export function useFavourites(): Favourite[] {
  const [list, set] = useState(read);
  useEffect(() => {
    listeners.add(set);
    set(read()); // catch a change made before this screen started listening
    return () => void listeners.delete(set);
  }, []);
  return list;
}
