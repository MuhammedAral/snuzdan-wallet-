#!/bin/bash
TOKEN="8868440156:AAEohpOisHRj7pJ791XktAIN7fmasgHN7qI"
LOG_FILE="/var/www/html/storage/logs/tunnel.log"

# Clear old log file
> "$LOG_FILE"

echo "Starting Localtunnel inside Docker container..."
npx localtunnel --port 80 > "$LOG_FILE" 2>&1 &
TUNNEL_PID=$!

# Wait for log file to be created and url to appear
sleep 5
CURRENT_URL=""

while true; do
  if [ -f "$LOG_FILE" ]; then
    # Look for the URL pattern
    NEW_URL=$(grep -oE "https://[a-zA-Z0-9.-]+\.loca\.lt" "$LOG_FILE" | tail -n 1)
    if [ ! -z "$NEW_URL" ] && [ "$NEW_URL" != "$CURRENT_URL" ]; then
      CURRENT_URL="$NEW_URL"
      WEBHOOK_URL="${CURRENT_URL}/api/webhooks/telegram"
      echo "New URL detected: $CURRENT_URL"
      echo "Registering Telegram webhook: $WEBHOOK_URL"
      
      # Use curl to set the webhook
      RESPONSE=$(curl -s "https://api.telegram.org/bot${TOKEN}/setWebhook?url=${WEBHOOK_URL}")
      echo "Telegram response: $RESPONSE"
    fi
  fi
  
  # Check if localtunnel is still running
  if ! kill -0 $TUNNEL_PID > /dev/null 2>&1; then
    echo "Localtunnel process died. Restarting..."
    npx localtunnel --port 80 > "$LOG_FILE" 2>&1 &
    TUNNEL_PID=$!
    sleep 5
  fi
  
  sleep 5
done
