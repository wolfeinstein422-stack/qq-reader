interface Props {
  title: string;
  message: string;
}

/** Placeholder page used until a section's real content is built. */
export function ComingSoon({ title, message }: Props) {
  return (
    <section class="page">
      <h1 class="page-title">{title}</h1>
      <div class="empty">
        <p class="empty-heading">Coming soon</p>
        <p class="empty-text">{message}</p>
      </div>
    </section>
  );
}
