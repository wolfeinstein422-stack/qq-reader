// Text size, font and line spacing: on the Settings page, and in the Aa panel
// that opens over a chapter or thread (the text behind it changes straight away).
import { useEffect } from 'preact/hooks';
import { closeOnBack } from '../backButton';
import { FONTS, MAX_SIZE, MIN_SIZE, SPACINGS, setSettings, useSettings } from '../settings';

export function TextControls() {
  const s = useSettings();
  return (
    <div class="text-controls">
      <div class="set-row">
        <span class="set-label" id="set-size">Text size</span>
        <div class="stepper" role="group" aria-labelledby="set-size">
          <button type="button" class="btn step-btn" aria-label="Smaller text" disabled={s.size <= MIN_SIZE} onClick={() => setSettings({ size: s.size - 1 })}>
            −
          </button>
          <span class="step-value" aria-live="polite">{s.size}</span>
          <button type="button" class="btn step-btn" aria-label="Bigger text" disabled={s.size >= MAX_SIZE} onClick={() => setSettings({ size: s.size + 1 })}>
            +
          </button>
        </div>
      </div>
      <div class="set-row">
        <span class="set-label" id="set-font">Font</span>
        <div class="seg" role="radiogroup" aria-labelledby="set-font">
          {FONTS.map((f) => (
            <button
              key={f.id}
              type="button"
              role="radio"
              aria-checked={s.font === f.id}
              class={s.font === f.id ? 'seg-btn on' : 'seg-btn'}
              style={{ fontFamily: f.css }}
              onClick={() => setSettings({ font: f.id })}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>
      <div class="set-row">
        <span class="set-label" id="set-spacing">Spacing</span>
        <div class="seg" role="radiogroup" aria-labelledby="set-spacing">
          {SPACINGS.map((x) => (
            <button
              key={x.id}
              type="button"
              role="radio"
              aria-checked={s.spacing === x.id}
              class={s.spacing === x.id ? 'seg-btn on' : 'seg-btn'}
              onClick={() => setSettings({ spacing: x.id })}
            >
              {x.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

/** The Aa panel. No dark cover behind it, so the text can be seen changing. */
export function TextSheet({ onClose }: { onClose: () => void }) {
  useEffect(() => closeOnBack(onClose), []);
  return (
    // Touches on the panel stay on the panel: they aren't the owner moving the page (no pull to refresh,
    // and the reader keeps putting the same line back at the top).
    <div class="sheet-layer" onTouchStart={(e) => e.stopPropagation()}>
      <div class="sheet-backdrop clear" onClick={onClose} />
      <div class="sheet text-sheet" role="dialog" aria-modal="true" aria-label="Text settings">
        <TextControls />
        <div class="sheet-buttons">
          <button type="button" class="btn" onClick={onClose}>Done</button>
        </div>
      </div>
    </div>
  );
}

/** The Aa button for page headers. */
export function TextButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" class="icon-btn aa-btn" aria-label="Text settings" onClick={onClick}>
      <span aria-hidden="true">Aa</span>
    </button>
  );
}
