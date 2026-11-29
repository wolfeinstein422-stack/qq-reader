import { TopBar } from './TopBar';

interface Props {
  title: string;
  message: string;
}

/** Placeholder page used until a section's real content is built. */
export function ComingSoon({ title, message }: Props) {
  return (
    <section class="page">
      <TopBar title={title} />
      <div class="empty">
        <p class="empty-heading">Coming soon</p>
        <p class="empty-text">{message}</p>
      </div>
    </section>
  );
}
