import { readFile } from "node:fs/promises";
import process from "node:process";
const DAY_MS = 864e5;
const pad = (value) => String(value).padStart(2, "0");
function toIsoDate(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
function toUtc(date) {
  const [year, month, day] = date.split("-").map(Number);
  return Date.UTC(year, month - 1, day);
}
function isIsoDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const time = toUtc(value);
  return !Number.isNaN(time) && new Date(time).toISOString().slice(0, 10) === value;
}
function daysBetween(from, to) {
  return Math.round((toUtc(to) - toUtc(from)) / DAY_MS);
}
const PLACES = ["fridge", "pantry"];
const PLACE_LABELS = {
  fridge: "Kühlschrank",
  pantry: "Vorratsschrank"
};
const STORAGE_LABELS = { ...PLACE_LABELS, freezer: "Gefrierfach" };
const UNITS = [
  "Stück",
  "Packung",
  "Becher",
  "Dose",
  "Flasche",
  "Glas",
  "g",
  "kg",
  "ml",
  "l"
];
const storageOf = ({ place, frozen }) => frozen ? "freezer" : place;
function shortDaysLabel(daysLeft) {
  if (daysLeft < 0) return "vorbei";
  if (daysLeft === 0) return "heute";
  return daysLeft === 1 ? "morgen" : `${daysLeft} Tage`;
}
const PLURALS = {
  Dose: "Dosen",
  Packung: "Packungen",
  Flasche: "Flaschen",
  Glas: "Gläser"
};
function formatAmount({ amount, unit, leftover }) {
  const number = amount.toLocaleString("de-DE", { maximumFractionDigits: 2 });
  if (leftover && unit === "Stück") return `${number} ${amount > 1 ? "Portionen" : "Portion"}`;
  return `${number} ${amount > 1 ? PLURALS[unit] ?? unit : unit}`;
}
function inStock(items) {
  return items.filter((item) => !item.outcome && !item.deleted).sort((a, b) => a.bestBefore.localeCompare(b.bestBefore) || a.name.localeCompare(b.name, "de"));
}
const NAMES_SHOWN = 5;
function listNames(names) {
  const rest = names.length - NAMES_SHOWN;
  const shown = names.slice(0, NAMES_SHOWN).join(", ");
  return rest > 0 ? `${shown} und ${rest} weitere` : shown;
}
function reminderFor(food, today, leadDays) {
  const stock = inStock(food).map((item) => ({
    item,
    days: daysBetween(today, item.bestBefore)
  }));
  const due = stock.filter(({ days }) => days >= 0 && days <= leadDays);
  if (!due.length) return null;
  const expired = stock.filter(({ days }) => days < 0).map(({ item }) => item.name);
  const lines = expired.length ? [`Schon abgelaufen: ${listNames(expired)}`] : [];
  if (due.length === 1) {
    const [{ item, days }] = due;
    const when = days > 1 ? `in ${days} Tagen` : shortDaysLabel(days);
    return {
      title: `${item.name} läuft ${when} ab`,
      body: [
        `${formatAmount(item)} im ${STORAGE_LABELS[storageOf(item)]}${item.opened ? ", geöffnet" : ""}`,
        ...lines
      ].join("\n")
    };
  }
  return {
    title: `${due.length} Lebensmittel laufen bald ab`,
    body: [
      listNames(due.map(({ item, days }) => `${item.name} (${shortDaysLabel(days)})`)),
      ...lines
    ].join("\n")
  };
}
const isText$1 = (value) => typeof value === "string";
const isOptional = (value, type) => value === void 0 || typeof value === type;
const isIngredient = (value) => isText$1(value.name) && isOptional(value.amount, "number") && isOptional(value.unit, "string");
const isDeletable = (value) => value.deleted === void 0 || value.deleted === true;
const isEarlier = (value) => isRow(value) && isIsoDate(value.bestBefore) && typeof value.estimated === "boolean" && PLACES.some((place) => place === value.place);
const isOpened = (value) => value === void 0 || isRow(value) && isIsoDate(value.on) && isEarlier(value.sealed);
const isFrozen = (value) => value === void 0 || isRow(value) && isIsoDate(value.on) && (value.before === void 0 || isEarlier(value.before) && isOpened(value.before.opened));
const isFlag = (value) => value === void 0 || value === true;
const isPrice = (value) => value === void 0 || isRow(value) && typeof value.each === "number" && UNITS.some((unit) => unit === value.unit);
const isScan = (value) => value === void 0 || isRow(value) && isText$1(value.barcode) && typeof value.amount === "number" && UNITS.some((unit) => unit === value.unit);
const CHECKS = {
  food: (row) => isText$1(row.name) && typeof row.amount === "number" && UNITS.some((unit) => unit === row.unit) && PLACES.some((place) => place === row.place) && isIsoDate(row.bestBefore) && typeof row.estimated === "boolean" && (row.outcome === void 0 || row.outcome === "used" || row.outcome === "wasted") && isOpened(row.opened) && isFrozen(row.frozen) && isFlag(row.thawed) && isFlag(row.leftover) && isPrice(row.price) && isScan(row.scan) && isDeletable(row),
  recipes: (row) => isText$1(row.name) && typeof row.minutes === "number" && typeof row.portions === "number" && isText$1(row.steps) && Array.isArray(row.ingredients) && row.ingredients.every((entry) => isRow(entry) && isIngredient(entry)) && isOptional(row.source, "string") && isDeletable(row),
  plan: (row) => isIsoDate(row.id) && (row.recipeId === null || isText$1(row.recipeId)) && (row.cooked === void 0 || row.cooked === true),
  shopping: (row) => isIngredient(row) && typeof row.checked === "boolean" && isOptional(row.source, "string") && (row.staple === void 0 || row.staple === true) && isDeletable(row)
};
function isRow(value) {
  return typeof value === "object" && value !== null;
}
function checkRows(table, data) {
  const isValid = (row) => isRow(row) && isText$1(row.id) && isText$1(row.updatedAt) && CHECKS[table](row);
  if (!Array.isArray(data) || !data.every(isValid)) throw new Error(`Unexpected data in ${table}`);
  return data;
}
function parseKitchen(data) {
  return {
    food: checkRows("food", data.food),
    recipes: checkRows("recipes", data.recipes),
    plan: checkRows("plan", data.plan),
    shopping: checkRows("shopping", data.shopping)
  };
}
class SyncError extends Error {
  constructor(problem) {
    super(problem);
    this.problem = problem;
  }
}
const FORMAT$1 = 1;
function parseFile(text) {
  try {
    const { format, ...tables } = JSON.parse(text);
    if (format !== FORMAT$1) throw new Error("Unknown format");
    return parseKitchen(tables);
  } catch {
    throw new SyncError("unreadable");
  }
}
const CURVE = { namedCurve: "P-256" };
const RECORD_SIZE = 4096;
const VALID_SECONDS = 12 * 60 * 60;
const TIMEOUT_MS = 2e4;
const CONTACT = "https://tgbox.github.io/StockPot/";
function toBase64Url(data) {
  const binary = String.fromCharCode(...new Uint8Array(data));
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function fromBase64Url(encoded) {
  const binary = atob(encoded.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}
const utf8 = (text) => Uint8Array.from(new TextEncoder().encode(text));
function join(...parts) {
  const all = new Uint8Array(parts.reduce((length, part) => length + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    all.set(part, offset);
    offset += part.length;
  }
  return all;
}
async function derive(input, salt, info, length) {
  const key = await crypto.subtle.importKey("raw", input, "HKDF", false, ["deriveBits"]);
  const params = { name: "HKDF", hash: "SHA-256", salt, info };
  return new Uint8Array(await crypto.subtle.deriveBits(params, key, length * 8));
}
const createSender = () => crypto.subtle.generateKey({ name: "ECDH", ...CURVE }, false, ["deriveBits"]);
async function encryptPush(text, { p256dh, auth }, sender, salt = crypto.getRandomValues(new Uint8Array(16))) {
  const { publicKey, privateKey } = await createSender();
  const receiver = fromBase64Url(p256dh);
  const receiverKey = await crypto.subtle.importKey(
    "raw",
    receiver,
    { name: "ECDH", ...CURVE },
    false,
    []
  );
  const senderPoint = new Uint8Array(await crypto.subtle.exportKey("raw", publicKey));
  const shared = new Uint8Array(
    await crypto.subtle.deriveBits({ name: "ECDH", public: receiverKey }, privateKey, 256)
  );
  const info = join(utf8("WebPush: info\0"), receiver, senderPoint);
  const secret = await derive(shared, fromBase64Url(auth), info, 32);
  const contentKey = await derive(secret, salt, utf8("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await derive(secret, salt, utf8("Content-Encoding: nonce\0"), 12);
  const key = await crypto.subtle.importKey("raw", contentKey, "AES-GCM", false, ["encrypt"]);
  const plain = join(utf8(text), Uint8Array.of(2));
  const cipher = await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, key, plain);
  const size = new Uint8Array(4);
  new DataView(size.buffer).setUint32(0, RECORD_SIZE);
  return join(salt, size, Uint8Array.of(senderPoint.length), senderPoint, new Uint8Array(cipher));
}
async function authorize(endpoint, keys, now = Date.now()) {
  const encode = (value) => toBase64Url(utf8(JSON.stringify(value)));
  const content = `${encode({ typ: "JWT", alg: "ES256" })}.${encode({
    aud: new URL(endpoint).origin,
    exp: Math.floor(now / 1e3) + VALID_SECONDS,
    sub: CONTACT
  })}`;
  const key = await crypto.subtle.importKey(
    "jwk",
    keys.privateKey,
    { name: "ECDSA", ...CURVE },
    false,
    ["sign"]
  );
  const signature = await crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" },
    key,
    utf8(content)
  );
  return `vapid t=${content}.${toBase64Url(signature)}, k=${keys.publicKey}`;
}
async function sendPush(target, keys, text) {
  const response = await fetch(target.endpoint, {
    method: "POST",
    signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: {
      Authorization: await authorize(target.endpoint, keys),
      "Content-Encoding": "aes128gcm",
      "Content-Type": "application/octet-stream",
      // A reminder that arrives after the day is over is of no use.
      TTL: String(VALID_SECONDS),
      // Otherwise a phone that lies still may hold it back for hours.
      Urgency: "high"
    },
    body: await encryptPush(text, target)
  });
  return response.status;
}
const REMINDER_FILE = "erinnerungen.json";
const FORMAT = 1;
const OTHER_CHANGE = "StockPot: Erinnerungen geändert";
const isText = (value) => typeof value === "string";
function parseReminders(text) {
  try {
    const { format, keys, leadDays, devices } = JSON.parse(text);
    const isValid = format === FORMAT && isText(keys.publicKey) && typeof keys.privateKey === "object" && typeof leadDays === "number" && devices.every(
      ({ endpoint, p256dh, auth }) => isText(endpoint) && endpoint.startsWith("https://") && isText(p256dh) && isText(auth)
    );
    if (!isValid) throw new Error("Unknown format");
    return { keys, leadDays, devices };
  } catch {
    throw new SyncError("unreadable");
  }
}
const CONFIRMATION = {
  title: "Erinnerungen sind an",
  body: "StockPot meldet sich morgens, wenn etwas bald abläuft."
};
async function readOptional(path) {
  try {
    return await readFile(path, "utf8");
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
}
async function isSilentChange() {
  const event = JSON.parse(await readFile(process.env.GITHUB_EVENT_PATH ?? "", "utf8"));
  return event.head_commit?.message.startsWith(OTHER_CHANGE) ?? false;
}
async function run() {
  const file = await readOptional(REMINDER_FILE);
  const reminders = file && parseReminders(file);
  if (!reminders || !reminders.devices.length) return console.log("Kein Gerät eingerichtet.");
  let { devices } = reminders;
  let message;
  if (process.env.GITHUB_EVENT_NAME === "push") {
    message = await isSilentChange() ? null : CONFIRMATION;
    devices = devices.slice(-1);
  } else {
    const kitchen = await readOptional("stockpot.json");
    const food = kitchen ? parseFile(kitchen).food : [];
    message = reminderFor(food, toIsoDate(/* @__PURE__ */ new Date()), reminders.leadDays);
  }
  if (!message) return console.log("Heute gibt es nichts zu melden.");
  const text = JSON.stringify(message);
  const results = await Promise.all(
    devices.map(
      (device) => sendPush(device, reminders.keys, text).catch((error) => String(error))
    )
  );
  results.forEach(
    (result, index) => console.log(`${new URL(devices[index].endpoint).host}: ${result}`)
  );
  const isSent = (result) => typeof result === "number" && result >= 200 && result < 300;
  if (!results.some(isSent)) throw new Error("Kein Gerät wurde erreicht.");
}
await run();
