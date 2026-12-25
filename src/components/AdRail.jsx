import { useEffect } from 'react';

const PUBLISHER_ID = 'ca-pub-7138405615455763';
const AD_SLOT_ID = '7030210990';

export default function AdRail() {
  useEffect(() => {
    // The AdSense library is loaded once from index.html.
    // Push an ad request when this shared rail mounts.
    try {
      (window.adsbygoogle = window.adsbygoogle || []).push({});
    } catch (error) {
      // Ad serving can be unavailable while Google reviews the site.
      console.info('AdSense ad request is not ready yet.', error);
    }
  }, []);

  return (
    <aside className="ad-rail" aria-label="Advertisement">
      <div className="ad-rail-inner">
        <div className="ad-rail-label">ADVERTISEMENT</div>
        <ins
          className="adsbygoogle"
          style={{ display: 'block', width: '100%', minHeight: 250 }}
          data-ad-client={PUBLISHER_ID}
          data-ad-slot={AD_SLOT_ID}
          data-ad-format="auto"
          data-full-width-responsive="true"
        />
        <small>Sponsored content helps support Call Break Nine.</small>
      </div>
    </aside>
  );
}
