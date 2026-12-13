// Settings page (side bar → Settings).
import { TopBar } from '../components/TopBar';
import { TextControls } from '../components/TextSettings';

export function SettingsScreen() {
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
    </section>
  );
}
