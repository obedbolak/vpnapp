# ProtonVPN React Native (Expo) — Learning App

A single-screen React Native app demonstrating how to:
- Parse and use a ProtonVPN `.ovpn` config
- Request and use **background permissions** via `expo-background-fetch` + `expo-task-manager`
- Simulate the OpenVPN connection lifecycle
- Show live VPN stats and uptime

---

## 📁 Project Structure

```
proton-vpn-app/
├── app/
│   ├── _layout.tsx          # Expo Router root layout
│   └── index.tsx            # ← THE single VPN screen
├── constants/
│   └── vpnConfig.ts         # ProtonVPN server config & types
├── services/
│   ├── backgroundTask.ts    # expo-task-manager + expo-background-fetch
│   └── vpnService.ts        # VPN connect/disconnect simulation
├── app.json                 # Expo config with permissions
└── package.json
```

---

## 🚀 Getting Started

```bash
cd proton-vpn-app
npm install
npx expo start
```

Scan the QR code with **Expo Go** (Android) or the **Camera app** (iOS).

> ⚠️ Background fetch and VPN native APIs require a **custom dev build** (not Expo Go) for full functionality.
> Run: `npx expo run:android` or `npx expo run:ios`

---

## 🔑 Key Concepts

### 1. Background Fetch (expo-background-fetch + expo-task-manager)

```ts
// STEP 1 — Define task at module top-level (OUTSIDE any component)
TaskManager.defineTask("VPN_HEARTBEAT_TASK", async () => {
  // check if VPN tunnel is alive, reconnect if needed
  return BackgroundFetch.BackgroundFetchResult.NewData;
});

// STEP 2 — Register the task
await BackgroundFetch.registerTaskAsync("VPN_HEARTBEAT_TASK", {
  minimumInterval: 15 * 60,  // 15 min (iOS minimum)
  stopOnTerminate: false,     // keep alive after app close
  startOnBoot: true,          // restart after reboot (Android)
});
```

### 2. Android Permissions (app.json)

For a real VPN app on Android you need:
- `FOREGROUND_SERVICE` — keeps the VPN process alive
- `FOREGROUND_SERVICE_DATA_SYNC` — Android 14+ requirement
- `RECEIVE_BOOT_COMPLETED` — restart after reboot
- `INTERNET`, `ACCESS_NETWORK_STATE`, `CHANGE_NETWORK_STATE`

### 3. iOS Permissions (app.json → infoPlist)

```json
"UIBackgroundModes": ["fetch", "processing", "network-authentication"],
"NEVPNUsageDescription": "...",
```

For a real OpenVPN tunnel on iOS you also need:
- `NETunnelProviderManager` (NetworkExtension framework)
- A Packet Tunnel Extension target in Xcode
- Apple Developer entitlement: `com.apple.developer.networking.vpn.api`

### 4. Real VPN Implementation (beyond simulation)

**Android:**
- Create a Kotlin native module using `expo-modules-core`
- Use `VpnService.Builder` (Android API) to create a `tun` interface
- Route all device traffic through the interface
- Start as a **Foreground Service** (required by Android for persistent VPN)

**iOS:**
- Create a `Network Extension` target in Xcode
- Implement `NETunnelProviderManager`
- Handle the `.ovpn` config inside the `PacketTunnelProvider`
- Or use the [OpenVPN3 iOS library](https://github.com/OpenVPN/ovpn3-ios)

### 5. ProtonVPN Username Suffixes

| Feature | Username suffix |
|---|---|
| Plain connection | `+b:0` |
| Anti-malware | `+b:0+f1` |
| Ad blocking | `+b:0+f2` |
| Moderate NAT | `+b:0+nr` |
| Ad block + NAT | `+b:0+f2+nr` |

---

## 📦 Dependencies

| Package | Purpose |
|---|---|
| `expo-background-fetch` | Periodic background task execution |
| `expo-task-manager` | Define & manage named background tasks |
| `expo-notifications` | Alert user when VPN drops in background |
| `expo-network` | Check network connectivity |
| `expo-device` | Detect physical device vs simulator |

---

## ⚠️ Notes

- The connection in this app is **simulated** — no real OpenVPN tunnel is created
- Background fetch on iOS fires roughly every 15 minutes and is throttled by iOS ML
- For production VPN, you need a **native module** — pure JS cannot create a tun interface
- The CA certificate and TLS key in the config are from ProtonVPN's **public free tier**
