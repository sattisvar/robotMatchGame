// Thin wrapper around the hosting portal's SDK (CrazyGames v3). Everything is a no-op on a plain web host.
const sdk = () => (typeof window !== 'undefined' && window.CrazyGames && window.CrazyGames.SDK) || null;
let ready = false;
const call = (ns, fn, ...a) => { try { if (ready) return sdk()[ns][fn](...a); } catch (e) { console.warn('portal sdk', fn, e); } };

export const platform = {
  get active() { return ready; },
  async init() {
    try { if (sdk()) { await sdk().init(); ready = true; call('game', 'loadingStart'); } } catch (e) { console.warn('portal sdk init failed', e); }
  },
  loadingStop: () => call('game', 'loadingStop'),
  gameplayStart: () => call('game', 'gameplayStart'),
  gameplayStop: () => call('game', 'gameplayStop'),
  happytime: () => call('game', 'happytime'),
  // progress is saved through the portal (cloud save) when available, else localStorage
  load(key) { try { return (ready && sdk().data ? sdk().data : localStorage).getItem(key); } catch { return null; } },
  store(key, value) { try { (ready && sdk().data ? sdk().data : localStorage).setItem(key, value); } catch { /* ignore */ } },
  // a rewarded ad the player chose to watch; resolves true only if it was watched to the end
  rewarded() {
    return new Promise((done) => {
      if (!ready) return done(false);
      const t = setTimeout(() => done(false), 90000);
      const end = (ok) => () => { clearTimeout(t); done(ok); };
      try { sdk().ad.requestAd('rewarded', { adStarted() {}, adFinished: end(true), adError: end(false) }); } catch { end(false)(); }
    });
  },
  // resolves when the ad break is over (immediately when there is no portal)
  adBreak() {
    return new Promise((done) => {
      if (!ready) return done();
      const t = setTimeout(done, 60000);
      const end = () => { clearTimeout(t); done(); };
      try { sdk().ad.requestAd('midgame', { adStarted() {}, adFinished: end, adError: end }); } catch { end(); }
    });
  },
};
