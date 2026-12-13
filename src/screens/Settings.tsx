// Settings page (side bar → Settings).
import { TopBar } from '../components/TopBar';
import { TextControls } from '../components/TextSettings';
import { SPOILER_MODES, setSettings, useSettings } from '../settings';

function Switch({ label, hint, on, onChange }: { label: string; hint?: string; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} class="set-switch" onClick={() => onChange(!on)}>
      <span class="set-switch-text">
        <span class="set-switch-label">{label}</span>
        {hint && <span class="set-hint">{hint}</span>}
      </span>
      <span class={on ? 'toggle on' : 'toggle'} aria-hidden="true" />
    </button>
  );
}

export function SettingsScreen() {
  const s = useSettings();
  return (
    <section class="page settings-page">
      <TopBar title="Settings" />
      <h2 class="set-heading">Reading</h2>
      <div class="set-card">
        <TextControls />
        <p class="set-sample content">
          The quick brown fox jumps over the lazy dog. This is how chapters and posts will look.
        </p>
      </div>

      <h2 class="set-heading">Content</h2>
      <div class="set-card">
        <Switch
          label="Hide pictures"
          hint="Shows a “tap to show” line instead (saves data)"
          on={s.pictures === 'tap'}
          onChange={(on) => setSettings({ pictures: on ? 'tap' : 'show' })}
        />
        <div class="set-row set-row-gap">
          <span class="set-label" id="set-spoilers">Spoilers</span>
          <div class="seg" role="radiogroup" aria-labelledby="set-spoilers">
            {SPOILER_MODES.map((x) => (
              <button
                key={x.id}
                type="button"
                role="radio"
                aria-checked={s.spoilers === x.id}
                class={s.spoilers === x.id ? 'seg-btn on' : 'seg-btn'}
                onClick={() => setSettings({ spoilers: x.id })}
              >
                {x.label}
              </button>
            ))}
          </div>
        </div>
        <p class="set-hint">
          {s.spoilers === 'folded' ? 'Folded until you tap them, like on QQ.' : s.spoilers === 'open' ? 'Always shown open.' : 'Not shown at all.'}
        </p>
      </div>

      <h2 class="set-heading">Menus</h2>
      <div class="set-card">
        <Switch
          label="Always show bottom menu"
          hint="Off: hidden while reading; tap the text to bring it and the top bar back"
          on={s.alwaysMenu}
          onChange={(on) => setSettings({ alwaysMenu: on })}
        />
      </div>
    </section>
  );
}
