# Dark Orbit Mobile

Dark Orbit is a private messenger for people in your inner circle. This iteration is wired to the local Spring Boot backend while still keeping chat/group message history on the mobile device.

## Run

Start the backend:

```powershell
cd D:\workspace\darkorbit\darkorbit-backend
java -jar darkorbit-app\target\darkorbit-app-0.1.0-SNAPSHOT.jar
```

Start Expo:

```powershell
cd D:\workspace\darkorbit\darkorbit-mobile
npm.cmd install
npx.cmd expo start --host lan --port 8081
```

Open in Expo Go:

```text
exp://192.168.88.10:8081
```

The app calls:

```text
http://192.168.88.10:8080/api
```

Override when your LAN IP changes:

```powershell
$env:EXPO_PUBLIC_API_BASE_URL="http://YOUR_LAN_IP:8080/api"
npx.cmd expo start --host lan --port 8081 -c
```

## Current App Structure

- Splash screen with private-inner-circle positioning.
- Tabs: `Chats`, `Groups`, `Vault`, `Profile`.
- Settings screen from the top-right gear.
- No Rooms tab.
- No Updates, Status, or Story surface.
- Chats are unlocked through profile search and connection requests.
- Groups can be created only from accepted connections.
- Vault can create backend-synced metadata with client-encrypted placeholder payloads.
- Profile supports display name, Orbit ID, aliases, bio, and profile pictures.
- Privacy settings include disguise app, stealth notifications, and Percent Calc cover.

## Testing Two Users

The local backend uses `X-User-Id` as dev identity. The app lets you switch it from Settings:

1. Open Settings.
2. In API mode, set Dev user ID to `me`.
3. Update the profile and note the Orbit ID.
4. Change Dev user ID to `friend`.
5. Update that profile and search for the first user's Orbit ID.
6. Send a request.
7. Switch back to `me`.
8. Accept the request from the Chats pull-down tray.
9. Open Chats and send messages.

Direct and group messages are relayed through the backend, but durable message history remains local to the device.

## Realtime And Push

Foreground message receiving uses WebSocket user queues:

```text
/user/queue/chats
```

The previous inbox polling fallback is disabled by default. Enable only for debugging:

```powershell
$env:EXPO_PUBLIC_ENABLE_INBOX_POLLING="true"
npx.cmd expo start --host lan --port 8081 -c
```

Push token registration is wired through `expo-notifications` and `/api/devices`. Remote push notifications require a development build for reliable testing, especially on Android Expo Go with SDK 54.
