// services/vpnService.ts
// Simulates the OpenVPN connection lifecycle.
// In a real app you would use a native module (e.g., react-native-openvpn or
// a custom Expo native module) that calls the OpenVPN3 or OpenVPN2 library.

import { VPN_CONFIG, VpnStatus } from "../constants/vpnConfig";

export interface VpnStats {
  bytesIn: number;
  bytesOut: number;
  connectedAt: Date | null;
  currentIp: string;
  server: string;
}

// ─────────────────────────────────────────────────────────────────────────────
// In a production app this is where you would:
//
//  Android:
//    - Use VpnService.Builder (Android API) via a Kotlin native module
//    - Create a tun interface and route traffic through it
//    - Start a Foreground Service so Android doesn't kill the VPN process
//    - Use expo-modules-core to expose this to JS
//
//  iOS:
//    - Use NetworkExtension framework (NEVPNManager or NETunnelProviderManager)
//    - Create a Packet Tunnel Provider extension
//    - NETunnelProviderManager requires an Apple Developer entitlement:
//        com.apple.developer.networking.vpn.api
//    - Handle the .ovpn config in the tunnel extension
//
//  Both platforms:
//    - Parse the .ovpn config (remote IPs, ports, cipher, CA cert, TLS key)
//    - Perform the TLS handshake with remote-cert-tls server validation
//    - Set up the tun interface for AES-256-GCM encrypted traffic
// ─────────────────────────────────────────────────────────────────────────────

let _connected = false;
let _stats: VpnStats = {
  bytesIn: 0,
  bytesOut: 0,
  connectedAt: null,
  currentIp: "",
  server: VPN_CONFIG.serverName,
};
let _statsInterval: ReturnType<typeof setInterval> | null = null;

export async function connectVpn(
  username: string,
  password: string,
  onStatusChange: (status: VpnStatus) => void,
  onStatsUpdate: (stats: VpnStats) => void
): Promise<void> {
  try {
    onStatusChange("connecting");

    // Simulate OpenVPN handshake steps
    await delay(600);
    console.log(`[VPN] Resolving remote: ${VPN_CONFIG.entryIp}:${VPN_CONFIG.activePort}`);

    await delay(800);
    console.log("[VPN] TLS handshake with remote-cert-tls server...");

    await delay(700);
    console.log(`[VPN] Authenticating user: ${username} (password hidden)`);
    // Here you'd send the username+suffix e.g. "gRF7mBSI4b6qelFJ+b:0"

    await delay(500);
    console.log("[VPN] Configuring tun interface (AES-256-GCM)...");

    await delay(400);
    _connected = true;
    _stats = {
      bytesIn: 0,
      bytesOut: 0,
      connectedAt: new Date(),
      currentIp: VPN_CONFIG.entryIp,
      server: VPN_CONFIG.serverName,
    };

    onStatusChange("connected");
    onStatsUpdate({ ..._stats });

    // Simulate live stats updating
    _statsInterval = setInterval(() => {
      if (!_connected) return;
      _stats.bytesIn += Math.floor(Math.random() * 12000 + 2000);
      _stats.bytesOut += Math.floor(Math.random() * 4000 + 500);
      onStatsUpdate({ ..._stats });
    }, 1500);

  } catch (error) {
    console.error("[VPN] Connection error:", error);
    onStatusChange("error");
  }
}

export async function disconnectVpn(
  onStatusChange: (status: VpnStatus) => void
): Promise<void> {
  onStatusChange("disconnecting");

  if (_statsInterval) {
    clearInterval(_statsInterval);
    _statsInterval = null;
  }

  await delay(900);
  _connected = false;
  _stats = { ..._stats, connectedAt: null, currentIp: "", bytesIn: 0, bytesOut: 0 };
  onStatusChange("disconnected");
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatUptime(connectedAt: Date | null): string {
  if (!connectedAt) return "00:00:00";
  const diff = Math.floor((Date.now() - connectedAt.getTime()) / 1000);
  const h = Math.floor(diff / 3600).toString().padStart(2, "0");
  const m = Math.floor((diff % 3600) / 60).toString().padStart(2, "0");
  const s = (diff % 60).toString().padStart(2, "0");
  return `${h}:${m}:${s}`;
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
