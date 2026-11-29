import { useFavourites, toggleFavourite } from '../favourites';

/** ☆/★ button: adds a forum to the side bar's favourites. */
export function Star({ id, title }: { id: string; title: string }) {
  const on = useFavourites().some((f) => f.id === id);
  return (
    <button
      type="button"
      class={on ? 'icon-btn star-btn on' : 'icon-btn star-btn'}
      aria-pressed={on}
      aria-label={on ? `Remove ${title} from favourites` : `Add ${title} to favourites`}
      onClick={(e) => {
        e.stopPropagation();
        e.preventDefault();
        toggleFavourite({ id, title });
      }}
    >
      {on ? '★' : '☆'}
    </button>
  );
}
