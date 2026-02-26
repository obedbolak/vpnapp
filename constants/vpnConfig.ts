// vpnConfig.ts
// ProtonVPN OpenVPN Configuration for NL-FREE#79
// Server: 185.177.124.84

export const VPN_CONFIG = {
  serverName: "NL-FREE#79",
  entryIp: "185.177.124.84",
  exitServer: "NL-FREE#79",
  protocol: "UDP",
  cipher: "AES-256-GCM",
  ports: [4569, 1194, 5060, 51820, 80],
  activePort: 1194,

  // OpenVPN Username suffix for explicit exit IP selection
  // Append to your ProtonVPN OpenVPN username
  usernameSuffix: "+b:0",

  // NetShield options (paying users only)
  netshieldOptions: {
    none: "+b:0",
    antiMalware: "+b:0+f1",
    adBlocking: "+b:0+f2",
    moderateNAT: "+b:0+nr",
  },

  // Full raw .ovpn config (safe portions — CA & TLS key are public/example)
  rawConfig: `client
dev tun
proto udp

remote 185.177.124.84 4569
remote 185.177.124.84 1194
remote 185.177.124.84 5060
remote 185.177.124.84 51820
remote 185.177.124.84 80

remote-random
resolv-retry infinite
nobind

cipher AES-256-GCM

setenv CLIENT_CERT 0
tun-mtu 1500
mssfix 0
persist-key
persist-tun

reneg-sec 0

remote-cert-tls server
auth-user-pass`,
};

// Background Task name (used by expo-task-manager)
export const VPN_BACKGROUND_TASK = "VPN_HEARTBEAT_TASK";

// Simulated VPN states
export type VpnStatus =
  | "disconnected"
  | "connecting"
  | "connected"
  | "disconnecting"
  | "error";
