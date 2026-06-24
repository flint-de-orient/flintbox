# FlintBox Operations Runbook

## VPS Access
- Host: 72.61.250.91 (Hostinger KVM 4, Ubuntu)
- SSH: ssh root@72.61.250.91

## Deploy Backend
ssh root@72.61.250.91
cd /var/www/flintbox/backend
git pull
pm2 restart flintbox-backend
pm2 logs flintbox-backend --lines 50

## Deploy Frontend
ssh root@72.61.250.91
cd /var/www/flintbox/message-unity
git pull
npm run build

Apache serves from dist/ — no restart needed.

## Check Service Status
pm2 list
docker ps
systemctl status mongod
systemctl status apache2

## MongoDB Access
mongosh "mongodb://easymakan:<password>@127.0.0.1:27017/flintbox?authSource=admin"
Password stored securely — NEVER commit.

## Backup (manual)
cd /root
mongodump --uri="mongodb://easymakan:<password>@127.0.0.1:27017/flintbox?authSource=admin" --out=mongo-backup-$(date +%Y-%m-%d)

## Common Issues

### WhatsApp #131009 body length cannot exceed 1024
Cause: AI reply >1024 chars sent with interactive cta_url button.
Fix: In n8n Build AI Reply code node, check replyText.length and if > 1024, drop button and send as plain text.

### n8n can't connect to MongoDB (ECONNREFUSED 172.19.0.1:27017)
Cause: mongod only listening on 127.0.0.1.
Fix:
sudo sed -i 's/^  bindIp:.*/  bindIp: 127.0.0.1,172.19.0.1/' /etc/mongod.conf
sudo systemctl restart mongod

### Frontend changes not visible after deploy
Cause: browser cache or build didn't run.
Fix: Hard refresh Ctrl+Shift+R. Confirm npm run build finished without errors.

### WhatsApp message field references show empty in inbox log
Cause: Build Log Entry node uses $json.X after a Send node (which returns API response, not parser output).
Fix: Use $('Code in JavaScript').first().json.X to reference parser node directly.
