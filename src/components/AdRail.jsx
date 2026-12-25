export default function AdRail({ side = 'right' }) {
  return (
    <aside className={`ad-rail ad-rail-${side}`} aria-label="Advertisement">
      <div className="ad-rail-inner">
        <div className="ad-rail-label">ADVERTISEMENT</div>
        <div className="ad-rail-art" aria-hidden="true">♠ ♥ ♣ ♦</div>
        <b>Advertisement space</b>
        <p>Sponsored content appears here</p>
        <small>Ads remain outside the game area. No pop-ups, overlays or interruptions during a match.</small>
      </div>
    </aside>
  );
}
