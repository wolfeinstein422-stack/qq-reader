// Settings page (side bar → Settings).
import { APP_VERSION } from '../version';
import { TopBar } from '../components/TopBar';
import { TextControls } from '../components/TextSettings';
import { ACCENTS, MARGINS, SPOILER_MODES, setSettings, useSettings } from '../settings';
import { checkNow, HOURS, setCheckSettings, useCheckResults, useCheckSettings } from '../checks/store';
import { nativeChecks } from '../checks/native';
import { savedLabel } from '../ui/format';
import { useEffect, useState } from 'preact/hooks';
import { BackupCard } from '../components/BackupCard';
import { phone } from '../phone';
import { showNote } from '../auth';
import { addHidden, removeHidden, useHidden, type Hidden } from '../hidden';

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

function ChecksCard() {
  const c = useCheckSettings();
  const r = useCheckResults();
  const [busy, setBusy] = useState(false);
  const phone = nativeChecks().native;
  return (
    <div class="set-card">
      <Switch
        label="Check in the background"
        hint={`Looks for new chapters in your Library${c.watched ? ' and new posts in watched threads' : ''} about every ${c.hours} hours, even when the app is closed`}
        on={c.on}
        onChange={(on) => setCheckSettings({ on })}
      />
      {c.on && (
        <>
          <div class="set-row set-row-gap">
            <span class="set-label" id="set-hours">Every</span>
            <div class="seg" role="radiogroup" aria-labelledby="set-hours">
              {HOURS.map((h) => (
                <button key={h} type="button" role="radio" aria-checked={c.hours === h} class={c.hours === h ? 'seg-btn on' : 'seg-btn'} onClick={() => setCheckSettings({ hours: h })}>
                  {h} h
                </button>
              ))}
            </div>
          </div>
          <Switch label="Wi-Fi only" hint="Off: also on mobile data (a few small pages each time)" on={c.wifiOnly} onChange={(wifiOnly) => setCheckSettings({ wifiOnly })} />
          <Switch label="Watched threads too" hint="New posts in threads you watch on QQ (needs you logged in)" on={c.watched} onChange={(watched) => setCheckSettings({ watched })} />
          <Switch label="Group alerts into one" hint="One notification for everything found; off: one per story or thread" on={c.group} onChange={(group) => setCheckSettings({ group })} />
          <p class="set-hint">Turn alerts off for single stories with the bell on their Library card. Android may run checks later than asked to save battery, and not while the battery is low.</p>
        </>
      )}
      <div class="set-row set-row-gap check-now-row">
        <button
          type="button"
          class="btn small"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            await checkNow().catch(() => undefined);
            setBusy(false);
          }}
        >
          {busy ? 'Checking…' : 'Check now'}
        </button>
        <span class="set-hint" role="status">
          {!phone
            ? 'Checks run in the phone app only.'
            : r.lastRun
              ? `Last check ${savedLabel(r.lastRun * 1000)}${r.problem ? ` · ${r.problem}` : ''}`
              : 'No check yet.'}
        </span>
      </div>
    </div>
  );
}

function LockCard() {
  const [on, setOn] = useState(false);
  const p = phone();
  useEffect(() => void p.lockOn().then(setOn).catch(() => undefined), []);
  const change = async (to: boolean) => {
    try {
      if (await p.setLock(to)) setOn(to);
    } catch {
      showNote('Set a screen lock on your phone first (fingerprint, face, PIN or pattern)', 4000);
    }
  };
  return (
    <div class="set-card">
      <Switch
        label="Lock the app"
        hint={p.native ? "Asks for your phone's own fingerprint, face or PIN when you open it, or come back after a minute away" : 'Works in the phone app only.'}
        on={on}
        onChange={(to) => void (p.native && change(to))}
      />
    </div>
  );
}

function HiddenNames({ kind, label, what }: { kind: keyof Hidden; label: string; what: string }) {
  const list = useHidden()[kind];
  const [adding, setAdding] = useState(false);
  const [text, setText] = useState('');
  const add = () => {
    for (const x of text.split(',')) if (x.trim()) addHidden(kind, x);
    setText('');
    setAdding(false);
  };
  return (
    <div class="hidden-names">
      <span class="set-label">{label}</span>
      <div class="chips">
        {list.map((x) => (
          <button key={x} type="button" class="chip" aria-label={`Stop hiding ${x}`} onClick={() => removeHidden(kind, x)}>{x} ✕</button>
        ))}
        {!adding && <button type="button" class="chip" aria-label={`Add ${what} to hide`} onClick={() => setAdding(true)}>+ Add</button>}
      </div>
      {adding && (
        <form class="library-find" onSubmit={(e) => { e.preventDefault(); add(); }}>
          <input type="text" class="findbar-input" autocomplete="off" autocapitalize="off" maxLength={300} aria-label={`${what} to hide`} placeholder={`${what[0]!.toUpperCase()}${what.slice(1)} name`} value={text} ref={(el) => el?.focus()} onInput={(e) => setText(e.currentTarget.value)} />
          <button type="submit" class="btn small">Hide</button>
        </form>
      )}
    </div>
  );
}

export function SettingsScreen() {
  const s = useSettings();
  return (
    <section class="page settings-page">
      <TopBar title="Settings" />
      <h2 class="set-heading">Look</h2>
      <div class="set-card">
        <span class="set-label" id="set-accent">Highlight colour</span>
        <div class="swatches" role="radiogroup" aria-labelledby="set-accent">
          {ACCENTS.map((x) => (
            <button key={x.id} type="button" role="radio" aria-checked={s.accent === x.id} aria-label={x.label} class="swatch" style={{ '--swatch': x.css }} onClick={() => setSettings({ accent: x.id })} />
          ))}
        </div>
        <div class="set-row set-row-gap">
          <span class="set-label" id="set-back">Background</span>
          <div class="seg" role="radiogroup" aria-labelledby="set-back">
            {[false, true].map((black) => (
              <button key={String(black)} type="button" role="radio" aria-checked={s.black === black} class={s.black === black ? 'seg-btn on' : 'seg-btn'} onClick={() => setSettings({ black })}>
                {black ? 'Pure black' : 'Dark grey'}
              </button>
            ))}
          </div>
        </div>
        <div class="set-row set-row-gap">
          <span class="set-label" id="set-margins">Side margins</span>
          <div class="seg" role="radiogroup" aria-labelledby="set-margins">
            {MARGINS.map((x) => (
              <button key={x.id} type="button" role="radio" aria-checked={s.margins === x.id} class={s.margins === x.id ? 'seg-btn on' : 'seg-btn'} onClick={() => setSettings({ margins: x.id })}>
                {x.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <h2 class="set-heading">Reading</h2>
      <div class="set-card">
        <TextControls />
        <p class="set-sample content">
          The quick brown fox jumps over the lazy dog. This is how chapters and posts will look.
        </p>
        <Switch
          label="Keep the screen on"
          hint="While a chapter or thread is open; the phone can still sleep after 10 minutes without a touch"
          on={s.keepAwake}
          onChange={(on) => setSettings({ keepAwake: on })}
        />
        <Switch
          label="Volume buttons turn the page"
          hint="Down for the next screen, up for the one before, only while reading"
          on={s.volumeKeys}
          onChange={(on) => setSettings({ volumeKeys: on })}
        />
        <div class="set-row set-row-gap">
          <span class="set-switch-text">
            <span class="set-switch-label">Home screen button</span>
            <span class="set-hint">Opens your last story where you stopped</span>
          </span>
          <button
            type="button"
            class="btn small"
            disabled={!phone().native}
            aria-label="Add the home screen button"
            onClick={async () => {
              const ok = await phone().addHomeButton().catch(() => false);
              showNote(ok ? 'If nothing appears, allow “Home screen shortcuts” for QQ Reader in your phone settings' : "Your phone's home screen can't add it", 5000);
            }}
          >
            Add it
          </button>
        </div>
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

      <h2 class="set-heading">Forum lists</h2>
      <div class="set-card">
        <HiddenNames kind="tags" label="Hide threads with these tags" what="tag" />
        <HiddenNames kind="authors" label="Hide threads by these authors" what="author" />
        <p class="set-hint">Only in this app's forum and tag lists. QQ isn't told.</p>
      </div>

      <h2 class="set-heading">New chapters and replies</h2>
      <ChecksCard />

      <h2 class="set-heading">Links</h2>
      <div class="set-card">
        <span class="set-switch-label">Open QQ links in this app</span>
        <p class="set-hint">Android needs you to allow this once: tap the button, then “Add link” (or “Supported links”) and tick the QQ addresses.</p>
        <div class="card-buttons">
          <button type="button" class="btn small" disabled={!phone().native} onClick={() => void phone().openLinkSettings().catch(() => undefined)}>Open the phone's settings</button>
        </div>
      </div>

      <h2 class="set-heading">Privacy</h2>
      <LockCard />

      <h2 class="set-heading">Menus</h2>
      <div class="set-card">
        <Switch
          label="Always show bottom menu"
          hint="Off: hidden while reading; tap the text to bring it and the top bar back"
          on={s.alwaysMenu}
          onChange={(on) => setSettings({ alwaysMenu: on })}
        />
      </div>

      <h2 class="set-heading">Backup</h2>
      <BackupCard />
      <p class="app-version">QQ Reader version {APP_VERSION}</p>
    </section>
  );
}
