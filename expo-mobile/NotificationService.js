let notificationsModule = null;
let initialized = false;
let disabledInExpoGo = false;

function isExpoGo() {
  try {
    // eslint-disable-next-line global-require
    const Constants = require("expo-constants").default;
    return Constants?.appOwnership === "expo";
  } catch (_e) {
    return false;
  }
}

function getNotificationsModule() {
  if (disabledInExpoGo) return null;
  if (notificationsModule) return notificationsModule;
  try {
    // Lazy require: paket yoksa uygulama çökmesin.
    // eslint-disable-next-line global-require, import/no-extraneous-dependencies
    notificationsModule = require("expo-notifications");
    return notificationsModule;
  } catch (_e) {
    return null;
  }
}

export async function initNotifications() {
  if (initialized) return true;
  if (isExpoGo()) {
    // Expo Go Android tarafinda push ozellikleri SDK53+ ile kisitli.
    disabledInExpoGo = true;
    return false;
  }
  const Notifications = getNotificationsModule();
  if (!Notifications) return false;
  try {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowAlert: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
      }),
    });
    await Notifications.requestPermissionsAsync();
    initialized = true;
    return true;
  } catch (_e) {
    return false;
  }
}

async function scheduleLocal(title, body, data = {}) {
  const Notifications = getNotificationsModule();
  if (!Notifications) return;
  const ok = await initNotifications();
  if (!ok) return;
  await Notifications.scheduleNotificationAsync({
    content: { title, body, data },
    trigger: null,
  });
}

export async function notifyPriceHike(fuelLabel = "Motorin") {
  await scheduleLocal(
    "🚨 Zam Kapida!",
    `Verilerimiz bu gece ${fuelLabel.toLowerCase()} icin zam ihtimalini yuksek gosteriyor. Deponuzu aksamdan doldurmanizi oneririz.`,
    { type: "price_hike", fuel: fuelLabel }
  );
}

export async function notifyDiscount() {
  await scheduleLocal(
    "📉 Indirim Bekleniyor!",
    "Akaryakit fiyatlarinda dusus sinyalleri var. Alim yapmak icin acele etmeyin, yarini bekleyin.",
    { type: "discount" }
  );
}

export async function notifyCheapStationAhead(priceText = "--") {
  await scheduleLocal(
    "⛽ Firsat Duragi!",
    `Yaklasik 2 km sonra rotanizdaki en ucuz istasyona ulasacaksiniz. Fiyat: ${priceText} TL.`,
    { type: "cheap_station_ahead", price: priceText }
  );
}
