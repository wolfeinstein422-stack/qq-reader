import { initials, nameHue } from '../ui/format';

/** Coloured circle with a member's initials (no profile picture, to save QQ requests). */
export function Initials({ name }: { name: string }) {
  return (
    <span class="initials" aria-hidden="true" style={{ backgroundColor: `hsl(${nameHue(name)} 32% 30%)` }}>
      {initials(name)}
    </span>
  );
}
