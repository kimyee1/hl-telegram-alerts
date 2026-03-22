const TelegramBot = require("node-telegram-bot-api");
const fetch = require("node-fetch");

// ─── CONFIG ──────────────────────────────────────────────
const TELEGRAM_TOKEN = process.env.TELEGRAM_TOKEN;
const CHANNEL_ID     = process.env.CHANNEL_ID;      // e.g. @mychannelname
const THRESHOLD_APR  = parseFloat(process.env.THRESHOLD_APR || "50");
const CHECK_INTERVAL = parseInt(process.env.CHECK_INTERVAL  || "60000"); // ms
// ─────────────────────────────────────────────────────────

if (!TELEGRAM_TOKEN || !CHANNEL_ID) {
  console.error("❌  Missing TELEGRAM_TOKEN or CHANNEL_ID env vars");
  process.exit(1);
}

const bot       = new TelegramBot(TELEGRAM_TOKEN);
const alerted   = new Map(); // coin -> last alerted direction
const snooze    = new Map(); // coin -> timestamp, so we don't spam

const fmt       = (n, d = 4) => (n * 100).toFixed(d) + "%";
const fmtApr    = (n)        => (n * 100 * 24 * 365).toFixed(1) + "%";
const sleep     = (ms)       => new Promise(r => setTimeout(r, ms));

async function fetchRates() {
  const res  = await fetch("https://api.hyperliquid.xyz/info", {
    method:  "POST",
    headers: { "Content-Type": "application/json" },
    body:    JSON.stringify({ type: "metaAndAssetCtxs" }),
  });
  const [meta, ctxs] = await res.json();
  return meta.universe.map((asset, i) => {
    const rate = parseFloat(ctxs[i].funding);
    return {
      name:      asset.name,
      rate,
      annualPct: Math.abs(rate) * 24 * 365 * 100,
      direction: rate > 0 ? "positive" : "negative",
    };
  });
}

function buildMessage(coin) {
  const apr       = coin.annualPct.toFixed(1);
  const rateHr    = fmt(coin.rate);
  const isPos     = coin.rate > 0;

  const emoji     = isPos ? "🟢" : "🔴";
  const who       = isPos ? "LONGS PAY SHORTS" : "SHORTS PAY LONGS";
  const action    = isPos
    ? "Short perp on Hyperliquid + Buy spot on Bybit"
    : "Long perp on Hyperliquid + Short spot on Bybit";
  const tip       = isPos
    ? "Too many longs — possible dump incoming or carry trade opportunity"
    : "Too many shorts — possible squeeze incoming or carry trade opportunity";

  return [
    `${emoji} *FUNDING ALERT — ${coin.name}*`,
    ``,
    `📊 Rate/hr:  \`${rateHr}\``,
    `📈 APR est:  \`${apr}%\``,
    `💸 Who pays: \`${who}\``,
    ``,
    `💡 *Carry trade:*`,
    `${action}`,
    ``,
    `⚠️ ${tip}`,
    ``,
    `_Rate threshold: ${THRESHOLD_APR}% APR_`,
    `_Data: api.hyperliquid.xyz_`,
  ].join("\n");
}

async function checkAndAlert() {
  try {
    const coins = await fetchRates();
    const now   = Date.now();

    for (const coin of coins) {
      const key        = coin.name + "_" + coin.direction;
      const lastAlert  = snooze.get(key) || 0;
      const hoursSince = (now - lastAlert) / 1000 / 60 / 60;

      // Trigger if above threshold AND not alerted in last 6 hours
      if (coin.annualPct >= THRESHOLD_APR && hoursSince >= 6) {
        console.log(`🚨 Alert: ${coin.name} at ${coin.annualPct.toFixed(1)}% APR`);
        const msg = buildMessage(coin);
        await bot.sendMessage(CHANNEL_ID, msg, { parse_mode: "Markdown" });
        snooze.set(key, now);
        await sleep(500); // avoid Telegram rate limits between messages
      }

      // Clear snooze if rate drops back below 80% of threshold
      if (coin.annualPct < THRESHOLD_APR * 0.8) {
        snooze.delete(coin.name + "_positive");
        snooze.delete(coin.name + "_negative");
      }
    }

    const triggered = coins.filter(c => c.annualPct >= THRESHOLD_APR).length;
    console.log(`[${new Date().toLocaleTimeString()}] Checked ${coins.length} coins — ${triggered} triggered`);

  } catch (err) {
    console.error("Fetch error:", err.message);
  }
}

// ─── STARTUP MESSAGE ─────────────────────────────────────
async function sendStartupMessage() {
  const msg = [
    `🤖 *Hyperliquid Funding Bot is LIVE*`,
    ``,
    `Monitoring *229+ perpetuals* every ${CHECK_INTERVAL / 1000}s`,
    `Alert threshold: *${THRESHOLD_APR}% APR*`,
    ``,
    `You'll be notified whenever a coin crosses the threshold.`,
    `_Positive rate = longs paying | Negative = shorts paying_`,
  ].join("\n");
  await bot.sendMessage(CHANNEL_ID, msg, { parse_mode: "Markdown" });
}

// ─── MAIN LOOP ────────────────────────────────────────────
(async () => {
  console.log("🤖 Hyperliquid Funding Alert Bot starting...");
  console.log(`   Channel:   ${CHANNEL_ID}`);
  console.log(`   Threshold: ${THRESHOLD_APR}% APR`);
  console.log(`   Interval:  ${CHECK_INTERVAL / 1000}s`);

  await sendStartupMessage();

  // Run immediately then on interval
  await checkAndAlert();
  setInterval(checkAndAlert, CHECK_INTERVAL);
})();
