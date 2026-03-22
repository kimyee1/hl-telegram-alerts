# Hyperliquid Funding Rate Telegram Alerts

Monitors Hyperliquid perpetuals and posts alerts to a Telegram channel when funding rates cross a threshold.

## Setup

### 1. Create Telegram Bot
- Message @BotFather on Telegram
- Send /newbot and follow prompts
- Copy the token

### 2. Create Telegram Channel
- Create a public channel in Telegram
- Add your bot as Administrator
- Copy the channel username e.g. @myfundingalerts

### 3. Deploy on Railway
- Push this repo to GitHub
- Go to railway.app → New Project → Deploy from GitHub
- Add environment variables:
  - TELEGRAM_TOKEN
  - CHANNEL_ID
  - THRESHOLD_APR (default: 50)
  - CHECK_INTERVAL (default: 60000)

## Environment Variables
| Variable | Description | Default |
|---|---|---|
| TELEGRAM_TOKEN | Your bot token from BotFather | required |
| CHANNEL_ID | Your channel e.g. @mychannel | required |
| THRESHOLD_APR | Alert when APR exceeds this % | 50 |
| CHECK_INTERVAL | Check frequency in ms | 60000 |
