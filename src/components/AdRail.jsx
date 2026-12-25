import { useEffect } from 'react';
const PUBLISHER_ID = 'ca-pub-7138405615455763';
const AD_SLOT_ID = '7030210990';
export default function AdRail({ side = 'right' }) {
  useEffect(() => {
    // The left desktop rail is hidden on phones; don't request an invisible ad.
    if (side === 'left' && window.matchMedia('(max-width: 1050px)').matches) return;
    try { (window.adsbygoogle = window.adsbygoogle || []).push({}); }
    catch (error) { console.info('AdSense ad request is not ready yet.', error); }
  }, []);
  return (
    <aside className={`ad-rail ad-rail-${side}`} aria-label="Advertisement">
      <div className="ad-rail-inner">
        <div className="ad-rail-label">ADVERTISEMENT</div>
        <ins className="adsbygoogle" style={{ display: 'block', width: '100%', minHeight: 250 }}
          data-ad-client={PUBLISHER_ID} data-ad-slot={AD_SLOT_ID} data-ad-format="auto" data-full-width-responsive="true" />
        <small>Sponsored content helps support POLA TAU KAAT. Ads never cover the table.</small>
      </div>
    </aside>
  );
}
