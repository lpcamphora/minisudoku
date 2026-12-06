// Anúncios premiados (Google AdMob).
// - No Expo Go o módulo nativo não existe: ADS_AVAILABLE fica false e o App usa o anúncio simulado.
// - Em um "development build" ou na versão publicada, usa o AdMob de verdade.
let mod = null;
try {
  mod = require("react-native-google-mobile-ads");
} catch (e) {
  mod = null;
}

export const ADS_AVAILABLE = !!(mod && mod.RewardedAd && mod.TestIds);

// Cole aqui o ID do SEU bloco de anúncios premiados (criado no painel do AdMob).
// Enquanto estiver vazio, ou em modo de desenvolvimento, é usado o ID de TESTE do Google.
// Nunca clique em anúncios reais do seu próprio app: isso pode suspender a conta.
const PROD_REWARDED_ID = "";

function unitId() {
  if (__DEV__ || !PROD_REWARDED_ID) return mod.TestIds.REWARDED;
  return PROD_REWARDED_ID;
}

export async function initAds() {
  if (!ADS_AVAILABLE) return;
  try {
    const mobileAds = mod.default;
    await mobileAds().initialize();
  } catch (e) {}
}

// Retorna: 'earned' (assistiu e ganhou), 'dismissed' (fechou antes), 'error' (sem anúncio)
export function showRewardedAd() {
  return new Promise((resolve) => {
    if (!ADS_AVAILABLE) return resolve("error");
    const { RewardedAd, RewardedAdEventType, AdEventType } = mod;
    let earned = false;
    let done = false;
    const subs = [];
    const finish = (result) => {
      if (done) return;
      done = true;
      clearTimeout(loadTimeout);
      subs.forEach((unsub) => {
        try {
          unsub();
        } catch (e) {}
      });
      resolve(result);
    };
    const loadTimeout = setTimeout(() => finish("error"), 15000);
    try {
      const ad = RewardedAd.createForAdRequest(unitId());
      subs.push(
        ad.addAdEventListener(RewardedAdEventType.LOADED, () => {
          clearTimeout(loadTimeout);
          ad.show();
        }),
      );
      subs.push(
        ad.addAdEventListener(
          RewardedAdEventType.EARNED_REWARD,
          () => (earned = true),
        ),
      );
      subs.push(
        ad.addAdEventListener(AdEventType.CLOSED, () =>
          finish(earned ? "earned" : "dismissed"),
        ),
      );
      subs.push(
        ad.addAdEventListener(AdEventType.ERROR, () => finish("error")),
      );
      ad.load();
    } catch (e) {
      finish("error");
    }
  });
}
