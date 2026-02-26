// app/index.tsx
import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ScrollView,
  Animated,
  Dimensions,
  Platform,
  Alert,
  ActivityIndicator,
  KeyboardAvoidingView,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { VPN_CONFIG, VpnStatus } from "../constants/vpnConfig";
import {
  connectVpn,
  disconnectVpn,
  formatBytes,
  formatUptime,
  VpnStats,
} from "../services/vpnService";
import {
  registerVpnBackgroundTask,
  unregisterVpnBackgroundTask,
  getBackgroundFetchStatus,
} from "../services/backgroundTask";

const { width } = Dimensions.get("window");

// ─────────────────────────────────────────────────────────────────────────────
// Color palette
// ─────────────────────────────────────────────────────────────────────────────
const C = {
  bg:          "#0A0B0F",
  surface:     "#13151C",
  surfaceHigh: "#1C1F2B",
  border:      "#252836",
  accent:      "#6C4FE8",
  accentGlow:  "rgba(108, 79, 232, 0.35)",
  accentDim:   "rgba(108, 79, 232, 0.15)",
  green:       "#22C55E",
  greenGlow:   "rgba(34, 197, 94, 0.3)",
  red:         "#EF4444",
  orange:      "#F97316",
  text:        "#E8EAF0",
  textMuted:   "#6B7280",
  textDim:     "#9CA3AF",
};

// ─────────────────────────────────────────────────────────────────────────────
// StatusOrb component — the animated connection indicator
// ─────────────────────────────────────────────────────────────────────────────
function StatusOrb({ status }: { status: VpnStatus }) {
  const pulse = useRef(new Animated.Value(1)).current;
  const rotate = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (status === "connecting" || status === "disconnecting") {
      Animated.loop(
        Animated.timing(rotate, { toValue: 1, duration: 1200, useNativeDriver: true })
      ).start();
      Animated.loop(
        Animated.sequence([
          Animated.timing(pulse, { toValue: 1.15, duration: 600, useNativeDriver: true }),
          Animated.timing(pulse, { toValue: 0.9, duration: 600, useNativeDriver: true }),
        ])
      ).start();
    } else if (status === "connected") {
      rotate.stopAnimation();
      pulse.stopAnimation();
      Animated.loop(
        Animated.sequence([
          Animated.timing(pulse, { toValue: 1.08, duration: 2000, useNativeDriver: true }),
          Animated.timing(pulse, { toValue: 0.96, duration: 2000, useNativeDriver: true }),
        ])
      ).start();
    } else {
      rotate.stopAnimation();
      pulse.stopAnimation();
      pulse.setValue(1);
    }
  }, [status]);

  const spin = rotate.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] });

  const orbColor =
    status === "connected"   ? C.green  :
    status === "error"       ? C.red    :
    status === "connecting" || status === "disconnecting" ? C.orange :
    C.textMuted;

  const glowColor =
    status === "connected"   ? C.greenGlow :
    status === "connecting" || status === "disconnecting" ? "rgba(249,115,22,0.35)" :
    "rgba(107,114,128,0.2)";

  return (
    <View style={styles.orbContainer}>
      {/* Outer glow ring */}
      <Animated.View
        style={[
          styles.orbGlow,
          {
            backgroundColor: glowColor,
            transform: [{ scale: pulse }],
          },
        ]}
      />
      {/* Ring for connecting state */}
      {(status === "connecting" || status === "disconnecting") && (
        <Animated.View
          style={[
            styles.orbRing,
            { borderColor: orbColor, transform: [{ rotate: spin }] },
          ]}
        />
      )}
      {/* Core orb */}
      <Animated.View
        style={[
          styles.orb,
          {
            backgroundColor: orbColor,
            shadowColor: orbColor,
            transform: [{ scale: pulse }],
          },
        ]}
      />
    </View>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// StatCard component
// ─────────────────────────────────────────────────────────────────────────────
function StatCard({
  label,
  value,
  sub,
}: {
  label: string;
  value: string;
  sub?: string;
}) {
  return (
    <View style={styles.statCard}>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={styles.statValue}>{value}</Text>
      {sub ? <Text style={styles.statSub}>{sub}</Text> : null}
    </View>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// InfoRow component
// ─────────────────────────────────────────────────────────────────────────────
function InfoRow({ label, value, accent = false }: { label: string; value: string; accent?: boolean }) {
  return (
    <View style={styles.infoRow}>
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={[styles.infoValue, accent && { color: C.accent }]}>{value}</Text>
    </View>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Main Screen
// ─────────────────────────────────────────────────────────────────────────────
export default function VpnScreen() {
  const insets = useSafeAreaInsets();

  const [status, setStatus] = useState<VpnStatus>("disconnected");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [stats, setStats] = useState<VpnStats>({
    bytesIn: 0,
    bytesOut: 0,
    connectedAt: null,
    currentIp: "",
    server: VPN_CONFIG.serverName,
  });
  const [uptime, setUptime] = useState("00:00:00");
  const [bgStatus, setBgStatus] = useState("Checking...");
  const [bgRegistered, setBgRegistered] = useState(false);
  const [activePort, setActivePort] = useState(VPN_CONFIG.activePort);
  const [netshield, setNetshield] = useState<"none" | "f1" | "f2">("none");

  const uptimeRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const fadeIn = useRef(new Animated.Value(0)).current;

  // Animate screen in
  useEffect(() => {
    Animated.timing(fadeIn, { toValue: 1, duration: 600, useNativeDriver: true }).start();
    fetchBgStatus();
  }, []);

  // Uptime counter
  useEffect(() => {
    if (status === "connected") {
      uptimeRef.current = setInterval(() => {
        setUptime(formatUptime(stats.connectedAt));
      }, 1000);
    } else {
      if (uptimeRef.current) clearInterval(uptimeRef.current);
      setUptime("00:00:00");
    }
    return () => { if (uptimeRef.current) clearInterval(uptimeRef.current); };
  }, [status, stats.connectedAt]);

  const fetchBgStatus = async () => {
    const s = await getBackgroundFetchStatus();
    setBgStatus(s);
  };

  const handleToggleBackground = async () => {
    if (bgRegistered) {
      await unregisterVpnBackgroundTask();
      setBgRegistered(false);
    } else {
      await registerVpnBackgroundTask();
      setBgRegistered(true);
    }
    await fetchBgStatus();
  };

  const handleConnect = useCallback(async () => {
    if (!username.trim()) {
      Alert.alert("Missing Credentials", "Please enter your ProtonVPN OpenVPN username.");
      return;
    }
    if (!password.trim()) {
      Alert.alert("Missing Credentials", "Please enter your ProtonVPN OpenVPN password.");
      return;
    }

    await connectVpn(
      username.trim(),
      password,
      setStatus,
      setStats,
    );
  }, [username, password]);

  const handleDisconnect = useCallback(async () => {
    await disconnectVpn(setStatus);
  }, []);

  const isConnected      = status === "connected";
  const isBusy           = status === "connecting" || status === "disconnecting";

  const statusLabel =
    status === "connected"     ? "CONNECTED"     :
    status === "connecting"    ? "CONNECTING..."  :
    status === "disconnecting" ? "DISCONNECTING..." :
    status === "error"         ? "ERROR"          :
    "DISCONNECTED";

  const statusColor =
    status === "connected"   ? C.green  :
    status === "error"       ? C.red    :
    isBusy                   ? C.orange :
    C.textMuted;

  const usernameSuffix =
    netshield === "f1" ? "+b:0+f1" :
    netshield === "f2" ? "+b:0+f2" :
    "+b:0";

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: C.bg }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <Animated.View style={[{ flex: 1, opacity: fadeIn }]}>
        <ScrollView
          contentContainerStyle={[
            styles.scroll,
            { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 32 },
          ]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* ── Header ── */}
          <View style={styles.header}>
            <Text style={styles.appTitle}>ProtonVPN</Text>
            <Text style={styles.appSubtitle}>OpenVPN · NL-FREE#79</Text>
          </View>

          {/* ── Status Orb ── */}
          <View style={styles.orbSection}>
            <StatusOrb status={status} />
            <Text style={[styles.statusLabel, { color: statusColor }]}>
              {statusLabel}
            </Text>
            {isConnected && (
              <Text style={styles.uptimeText}>⏱ {uptime}</Text>
            )}
          </View>

          {/* ── Live Stats (only when connected) ── */}
          {isConnected && (
            <View style={styles.statsRow}>
              <StatCard label="↓ Download" value={formatBytes(stats.bytesIn)} sub="encrypted" />
              <StatCard label="↑ Upload"   value={formatBytes(stats.bytesOut)} sub="encrypted" />
              <StatCard label="Server"     value="NL" sub="Netherlands" />
            </View>
          )}

          {/* ── Server Info Card ── */}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Server Config</Text>
            <InfoRow label="Server"   value={VPN_CONFIG.serverName} accent />
            <InfoRow label="Entry IP" value={VPN_CONFIG.entryIp} />
            <InfoRow label="Protocol" value={`UDP (random port)`} />
            <InfoRow label="Cipher"   value="AES-256-GCM" />

            {/* Port selector */}
            <Text style={[styles.infoLabel, { marginTop: 12, marginBottom: 6 }]}>Port</Text>
            <View style={styles.chipRow}>
              {VPN_CONFIG.ports.map((p) => (
                <TouchableOpacity
                  key={p}
                  style={[styles.chip, activePort === p && styles.chipActive]}
                  onPress={() => setActivePort(p)}
                  disabled={isConnected || isBusy}
                >
                  <Text style={[styles.chipText, activePort === p && styles.chipTextActive]}>
                    {p}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          {/* ── NetShield Card ── */}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>NetShield (Paid Users)</Text>
            <Text style={styles.cardHint}>
              Appended to your OpenVPN username as a suffix.
            </Text>
            <View style={styles.chipRow}>
              {(["none", "f1", "f2"] as const).map((opt) => (
                <TouchableOpacity
                  key={opt}
                  style={[styles.chip, netshield === opt && styles.chipActive]}
                  onPress={() => setNetshield(opt)}
                  disabled={isConnected || isBusy}
                >
                  <Text style={[styles.chipText, netshield === opt && styles.chipTextActive]}>
                    {opt === "none" ? "Off" : opt === "f1" ? "Anti-Malware" : "Ad Block"}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <View style={[styles.codeBox, { marginTop: 10 }]}>
              <Text style={styles.codeLabel}>Username suffix</Text>
              <Text style={styles.codeValue}>{usernameSuffix}</Text>
            </View>
          </View>

          {/* ── Credentials Card ── */}
          {!isConnected && (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>OpenVPN Credentials</Text>
              <Text style={styles.cardHint}>
                Use your ProtonVPN OpenVPN username & password (not your account login).
                Find them at account.proton.me → Account → OpenVPN/IKEv2 username.
              </Text>

              <Text style={styles.inputLabel}>Username</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. gRF7mBSI4b6qelFJ"
                placeholderTextColor={C.textMuted}
                value={username}
                onChangeText={setUsername}
                autoCapitalize="none"
                autoCorrect={false}
                editable={!isBusy}
              />

              <Text style={styles.inputLabel}>Password</Text>
              <View style={styles.passwordRow}>
                <TextInput
                  style={[styles.input, { flex: 1, marginBottom: 0 }]}
                  placeholder="OpenVPN password"
                  placeholderTextColor={C.textMuted}
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                  autoCorrect={false}
                  editable={!isBusy}
                />
                <TouchableOpacity
                  style={styles.eyeBtn}
                  onPress={() => setShowPassword((v) => !v)}
                >
                  <Text style={styles.eyeText}>{showPassword ? "🙈" : "👁️"}</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}

          {/* ── Connect / Disconnect Button ── */}
          <TouchableOpacity
            style={[
              styles.connectBtn,
              isConnected && styles.connectBtnActive,
              isBusy && styles.connectBtnBusy,
            ]}
            onPress={isConnected ? handleDisconnect : handleConnect}
            disabled={isBusy}
            activeOpacity={0.8}
          >
            {isBusy ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.connectBtnText}>
                {isConnected ? "DISCONNECT" : "CONNECT"}
              </Text>
            )}
          </TouchableOpacity>

          {/* ── Background Task Card ── */}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>🔧 Background Permission</Text>
            <Text style={styles.cardHint}>
              A background task (expo-task-manager + expo-background-fetch) keeps
              the VPN tunnel alive after the app is minimized. On iOS, the OS
              enforces a minimum interval of ~15 min. On Android, use a Foreground
              Service for true persistent VPN.
            </Text>

            <InfoRow label="OS Support"  value={Platform.OS === "ios" ? "iOS" : "Android"} />
            <InfoRow label="Fetch Status" value={bgStatus} accent={bgStatus === "Available"} />
            <InfoRow label="Task Name"    value="VPN_HEARTBEAT_TASK" />
            <InfoRow label="Registered"  value={bgRegistered ? "Yes ✓" : "No"} accent={bgRegistered} />

            <TouchableOpacity
              style={[
                styles.bgBtn,
                bgRegistered && styles.bgBtnActive,
              ]}
              onPress={handleToggleBackground}
            >
              <Text style={styles.bgBtnText}>
                {bgRegistered ? "Unregister Background Task" : "Register Background Task"}
              </Text>
            </TouchableOpacity>

            <View style={styles.noteBox}>
              <Text style={styles.noteTitle}>How it works</Text>
              <Text style={styles.noteText}>
                1. <Text style={{ color: C.accent }}>TaskManager.defineTask()</Text> — defined at
                module top-level (required), outside any component.{"\n\n"}
                2. <Text style={{ color: C.accent }}>BackgroundFetch.registerTaskAsync()</Text> — registers
                the task with the OS. stopOnTerminate:false and startOnBoot:true keep it alive.{"\n\n"}
                3. The task fires periodically, checks the VPN tunnel, and sends a
                local notification if the connection dropped.{"\n\n"}
                4. For Android, a real VPN app uses{" "}
                <Text style={{ color: C.accent }}>VpnService</Text> (Android API) via a native Kotlin module
                wrapped with <Text style={{ color: C.accent }}>expo-modules-core</Text>.
                For iOS, <Text style={{ color: C.accent }}>NETunnelProviderManager</Text> in a
                Packet Tunnel Extension handles the tun interface.
              </Text>
            </View>
          </View>

          {/* ── Raw Config Preview ── */}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>📄 .ovpn Config (excerpt)</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.codeScroll}
            >
              <Text style={styles.configText}>{VPN_CONFIG.rawConfig}</Text>
            </ScrollView>
          </View>

        </ScrollView>
      </Animated.View>
    </KeyboardAvoidingView>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Styles
// ─────────────────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  scroll: {
    paddingHorizontal: 20,
  },

  // Header
  header: {
    alignItems: "center",
    marginBottom: 28,
  },
  appTitle: {
    fontSize: 28,
    fontWeight: "800",
    color: C.text,
    letterSpacing: 1,
  },
  appSubtitle: {
    fontSize: 13,
    color: C.textMuted,
    marginTop: 2,
    letterSpacing: 0.5,
  },

  // Orb
  orbSection: {
    alignItems: "center",
    marginBottom: 28,
  },
  orbContainer: {
    width: 110,
    height: 110,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
  },
  orbGlow: {
    position: "absolute",
    width: 100,
    height: 100,
    borderRadius: 50,
  },
  orbRing: {
    position: "absolute",
    width: 82,
    height: 82,
    borderRadius: 41,
    borderWidth: 2,
    borderStyle: "dashed",
  },
  orb: {
    width: 54,
    height: 54,
    borderRadius: 27,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.9,
    shadowRadius: 20,
    elevation: 12,
  },
  statusLabel: {
    fontSize: 15,
    fontWeight: "700",
    letterSpacing: 2,
  },
  uptimeText: {
    fontSize: 13,
    color: C.textDim,
    marginTop: 4,
    letterSpacing: 1,
  },

  // Stats row
  statsRow: {
    flexDirection: "row",
    gap: 10,
    marginBottom: 16,
  },
  statCard: {
    flex: 1,
    backgroundColor: C.surfaceHigh,
    borderRadius: 14,
    padding: 12,
    alignItems: "center",
    borderWidth: 1,
    borderColor: C.border,
  },
  statLabel: {
    fontSize: 10,
    color: C.textMuted,
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  statValue: {
    fontSize: 14,
    fontWeight: "700",
    color: C.text,
  },
  statSub: {
    fontSize: 9,
    color: C.textMuted,
    marginTop: 2,
  },

  // Card
  card: {
    backgroundColor: C.surface,
    borderRadius: 18,
    padding: 18,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: C.border,
  },
  cardTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: C.text,
    marginBottom: 10,
    letterSpacing: 0.5,
  },
  cardHint: {
    fontSize: 12,
    color: C.textMuted,
    lineHeight: 18,
    marginBottom: 10,
  },

  // InfoRow
  infoRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 7,
    borderBottomWidth: 1,
    borderBottomColor: C.border,
  },
  infoLabel: {
    fontSize: 12,
    color: C.textMuted,
  },
  infoValue: {
    fontSize: 12,
    color: C.textDim,
    fontWeight: "600",
    maxWidth: "60%",
    textAlign: "right",
  },

  // Chips
  chipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: C.surfaceHigh,
    borderWidth: 1,
    borderColor: C.border,
  },
  chipActive: {
    backgroundColor: C.accentDim,
    borderColor: C.accent,
  },
  chipText: {
    fontSize: 12,
    color: C.textMuted,
    fontWeight: "600",
  },
  chipTextActive: {
    color: C.accent,
  },

  // Code box
  codeBox: {
    backgroundColor: C.bg,
    borderRadius: 8,
    padding: 10,
    borderWidth: 1,
    borderColor: C.border,
  },
  codeLabel: {
    fontSize: 10,
    color: C.textMuted,
    marginBottom: 4,
  },
  codeValue: {
    fontSize: 13,
    color: C.accent,
    fontFamily: Platform.OS === "ios" ? "Courier New" : "monospace",
    letterSpacing: 0.5,
  },

  // Inputs
  inputLabel: {
    fontSize: 12,
    color: C.textMuted,
    marginBottom: 6,
    marginTop: 10,
  },
  input: {
    backgroundColor: C.surfaceHigh,
    borderRadius: 10,
    padding: 12,
    color: C.text,
    fontSize: 14,
    borderWidth: 1,
    borderColor: C.border,
    marginBottom: 4,
  },
  passwordRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  eyeBtn: {
    width: 44,
    height: 44,
    borderRadius: 10,
    backgroundColor: C.surfaceHigh,
    borderWidth: 1,
    borderColor: C.border,
    alignItems: "center",
    justifyContent: "center",
  },
  eyeText: {
    fontSize: 18,
  },

  // Connect button
  connectBtn: {
    backgroundColor: C.accent,
    borderRadius: 16,
    paddingVertical: 17,
    alignItems: "center",
    marginBottom: 14,
    shadowColor: C.accent,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 12,
    elevation: 8,
  },
  connectBtnActive: {
    backgroundColor: "#374151",
    shadowColor: "#374151",
  },
  connectBtnBusy: {
    opacity: 0.7,
  },
  connectBtnText: {
    color: "#fff",
    fontWeight: "800",
    fontSize: 15,
    letterSpacing: 2,
  },

  // Background task button
  bgBtn: {
    marginTop: 14,
    backgroundColor: C.surfaceHigh,
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: "center",
    borderWidth: 1,
    borderColor: C.border,
  },
  bgBtnActive: {
    backgroundColor: C.accentDim,
    borderColor: C.accent,
  },
  bgBtnText: {
    fontSize: 13,
    fontWeight: "700",
    color: C.text,
    letterSpacing: 0.5,
  },

  // Note box
  noteBox: {
    marginTop: 14,
    backgroundColor: C.bg,
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: C.border,
    borderLeftWidth: 3,
    borderLeftColor: C.accent,
  },
  noteTitle: {
    fontSize: 12,
    fontWeight: "700",
    color: C.accent,
    marginBottom: 8,
    letterSpacing: 0.5,
  },
  noteText: {
    fontSize: 12,
    color: C.textDim,
    lineHeight: 20,
  },

  // Config preview
  codeScroll: {
    backgroundColor: C.bg,
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: C.border,
    maxHeight: 180,
  },
  configText: {
    fontSize: 11,
    color: "#7DD3A8",
    fontFamily: Platform.OS === "ios" ? "Courier New" : "monospace",
    lineHeight: 18,
  },
});
