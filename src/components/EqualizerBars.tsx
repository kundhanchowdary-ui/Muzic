export function EqualizerBars({ paused = false }: { paused?: boolean }) {
  return (
    <span className="mz-eq-bars" data-paused={paused ? 'true' : 'false'} aria-hidden="true">
      <span />
      <span />
      <span />
    </span>
  );
}
