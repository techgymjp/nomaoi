// Google AdMob 広告（Android アプリのときだけ動く。Web 版では何もしない）
// 参考：techgymjp/jet-fighter の js/ads.js
import { Sound } from './sound.js';

// AdMob では Android と iOS を別のアプリとして登録するので、広告ユニットも OS ごとに分ける。
// 本番の ID が空の種類は、本番ビルドでは出さない（ID がそろう前でもビルドできるように）
const UNITS = {
  android: {
    // Google 公式のテスト用広告ユニット
    test: {
      interstitial: 'ca-app-pub-3940256099942544/1033173712',
      rewarded: 'ca-app-pub-3940256099942544/5224354917',
      banner: 'ca-app-pub-3940256099942544/9214589741',
    },
    production: { interstitial: 'ca-app-pub-6411535997477460/6048641127', rewarded: 'ca-app-pub-6411535997477460/9273056910', banner: 'ca-app-pub-6411535997477460/8802283626' },
  },
  ios: {
    test: {
      interstitial: 'ca-app-pub-3940256099942544/4411468910',
      rewarded: 'ca-app-pub-3940256099942544/1712485313',
      banner: 'ca-app-pub-3940256099942544/2435281174',
    },
    production: { interstitial: '', rewarded: '', banner: '' },
  },
};
const RETRY_MS = 20000;      // 読み込みに失敗したら少し待って再挑戦する
const cap = window.Capacitor;
const native = !!(cap && cap.isNativePlatform && cap.isNativePlatform());
const AdMob = native && cap.Plugins ? cap.Plugins.AdMob || null : null;
const platform = native && cap.getPlatform() === 'ios' ? 'ios' : 'android';
const testing = window.AD_MODE !== 'production';
const ids = UNITS[platform][testing ? 'test' : 'production'];

let ready = false;           // 広告をリクエストしてよい状態（初期化と同意確認が済んだ）
let showing = false;
let privacyRequired = false; // 「広告の設定」を利用者が開けるようにする必要があるか（EU など）
const waiters = {};          // 表示中の広告が閉じたときに呼ぶ処理

const slots = {
  inter: { id: ids.interstitial, loaded: false, pending: null, load: () => AdMob.prepareInterstitial({ adId: ids.interstitial, isTesting: testing }) },
  reward: { id: ids.rewarded, loaded: false, pending: null, load: () => AdMob.prepareRewardVideoAd({ adId: ids.rewarded, isTesting: testing }) },
};

// 読み込みを始め、読み込めたら true で resolve する Promise を返す（読み込み中なら同じ Promise）
function prepare(kind) {
  const s = slots[kind];
  if (!ready || !s.id) return Promise.resolve(false);
  if (s.loaded) return Promise.resolve(true);
  if (!s.pending) {
    s.pending = s.load()
      .then(() => { s.loaded = true; return true; })
      .catch(() => { setTimeout(() => prepare(kind), RETRY_MS); return false; })
      .finally(() => { s.pending = null; });
  }
  return s.pending;
}
// 読み込み済みでなければ、最大 timeout ミリ秒だけ読み込みを待つ
function ensureLoaded(kind, timeout) {
  if (slots[kind].loaded) return Promise.resolve(true);
  return Promise.race([prepare(kind), new Promise(r => setTimeout(() => r(false), timeout))]);
}
function finish(kind, result) {
  showing = false;
  Sound.resume();
  const w = waiters[kind];
  waiters[kind] = null;
  if (w) w(result);
  updateBanner();
}

async function init() {
  try {
    await AdMob.initialize({ initializeForTesting: testing });
  } catch (e) {
    return;
  }
  // EU・英国などで必要な広告の同意確認（必要な地域でだけフォームが出る）。
  // 確認自体が失敗した場合は、同意不要の地域とみなして続ける（ここで止まると広告が一切出なくなる）
  try {
    let consent = await AdMob.requestConsentInfo();
    if (consent.status === 'REQUIRED' && consent.isConsentFormAvailable) consent = await AdMob.showConsentForm();
    ready = consent.canRequestAds !== false;
    privacyRequired = consent.privacyOptionsRequirementStatus === 'REQUIRED';
  } catch (e) {
    ready = true;
  }
  // iOS では、広告用の ID を使ってよいかを確認する（断られても広告は出せる）
  if (platform === 'ios') {
    try {
      const { status } = await AdMob.trackingAuthorizationStatus();
      if (status === 'notDetermined') await AdMob.requestTrackingAuthorization();
    } catch (e) { /* 続ける */ }
  }
  // バナーの高さぶん、画面の下に余白を取る（CSS の --banner-h）
  AdMob.addListener('bannerAdSizeChanged', info => { bannerHeight = (info && info.height) || 0; applyBannerSpace(); });
  AdMob.addListener('bannerAdFailedToLoad', () => { bannerHeight = 0; applyBannerSpace(); });
  let rewarded = false;
  AdMob.addListener('interstitialAdDismissed', () => finish('inter'));
  AdMob.addListener('interstitialAdFailedToShow', () => finish('inter'));
  AdMob.addListener('onRewardedVideoAdShowed', () => { rewarded = false; });
  AdMob.addListener('onRewardedVideoAdReward', () => { rewarded = true; });
  AdMob.addListener('onRewardedVideoAdDismissed', () => finish('reward', rewarded));
  AdMob.addListener('onRewardedVideoAdFailedToShow', () => finish('reward', false));
  prepare('inter');
  prepare('reward');
  updateBanner();
}

// ---- バナー（タイトル・遊び方・ポーズ・結果の画面だけ。プレイ中は操作ボタンと重なるので出さない）
let bannerWanted = false;
let bannerCreated = false;
let bannerVisible = false;
let bannerHeight = 0;
function applyBannerSpace() {
  document.documentElement.style.setProperty('--banner-h', (bannerVisible ? bannerHeight : 0) + 'px');
}
function updateBanner() {
  if (!AdMob || !ready || !ids.banner) return;
  const want = bannerWanted && !showing;
  if (want === bannerVisible) return;
  bannerVisible = want;
  applyBannerSpace();
  if (want && !bannerCreated) {
    bannerCreated = true;
    AdMob.showBanner({ adId: ids.banner, adSize: 'ADAPTIVE_BANNER', position: 'BOTTOM_CENTER', margin: 0, isTesting: testing })
      .catch(() => { bannerCreated = false; bannerVisible = false; applyBannerSpace(); });
  } else if (want) {
    AdMob.resumeBanner().catch(() => {});
  } else if (bannerCreated) {
    AdMob.hideBanner().catch(() => {});
  }
}

// 全画面広告を表示し、閉じられたら resolve する（読み込めていないときは出さずにすぐ resolve）
function showInterstitial() {
  if (!AdMob || !ready || !slots.inter.loaded || showing) return Promise.resolve();
  showing = true; slots.inter.loaded = false;
  updateBanner();
  Sound.suspend();
  return new Promise(resolve => {
    waiters.inter = () => { prepare('inter'); resolve(); };
    AdMob.showInterstitial().catch(() => finish('inter'));
  });
}

// リワード広告。結果は 'rewarded'（最後まで見た）/ 'skipped'（途中で閉じた）/ 'unavailable'（読み込めなかった）
async function showRewarded() {
  if (!AdMob || showing) return 'unavailable';
  await initDone;
  if (!ready || !(await ensureLoaded('reward', 8000))) return 'unavailable';
  showing = true; slots.reward.loaded = false;
  updateBanner();
  Sound.suspend();
  return new Promise(resolve => {
    waiters.reward = ok => { prepare('reward'); resolve(ok ? 'rewarded' : 'skipped'); };
    AdMob.showRewardVideoAd().catch(() => finish('reward', false));
  });
}

// 同意した内容をあとから変更するための Google のフォームを開く
function showPrivacyOptions() {
  if (!AdMob) return Promise.resolve();
  return AdMob.showPrivacyOptionsForm().catch(() => {});
}

const initDone = AdMob ? init() : Promise.resolve();

export const Ads = {
  get available() { return !!AdMob; },
  get rewardAvailable() { return !!AdMob && !!ids.rewarded; },
  get showing() { return showing; },
  get privacyOptionsRequired() { return privacyRequired; },
  initDone,
  showInterstitial,
  showRewarded,
  showPrivacyOptions,
  setBanner(on) { bannerWanted = on; updateBanner(); },
};
