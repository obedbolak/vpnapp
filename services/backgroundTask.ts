// services/backgroundTask.ts
// Demonstrates how expo-task-manager + expo-background-fetch work
// to keep a VPN heartbeat alive in the background.

import * as BackgroundFetch from "expo-background-fetch";
import * as TaskManager from "expo-task-manager";
import * as Notifications from "expo-notifications";
import { VPN_BACKGROUND_TASK } from "../constants/vpnConfig";

// ─────────────────────────────────────────────────────────────────────────────
// 1. DEFINE the background task OUTSIDE of any component.
//    TaskManager requires tasks to be defined at the top level of your app
//    (not inside components or hooks).
// ─────────────────────────────────────────────────────────────────────────────
TaskManager.defineTask(VPN_BACKGROUND_TASK, async () => {
  try {
    console.log("[VPN Background Task] Heartbeat fired at", new Date().toISOString());

    // In a real VPN app, here you would:
    //  1. Check if the VPN tunnel is still alive (ping the server, check tun0 interface, etc.)
    //  2. Re-establish the OpenVPN connection if it dropped
    //  3. Update connection stats (bytes in/out, uptime)
    //  4. Send a local notification if the VPN drops unexpectedly

    const isVpnAlive = await simulateVpnHeartbeat();

    if (!isVpnAlive) {
      await Notifications.scheduleNotificationAsync({
        content: {
          title: "⚠️ VPN Tunnel Dropped",
          body: "ProtonVPN connection to NL-FREE#79 was lost. Tap to reconnect.",
          data: { action: "reconnect" },
        },
        trigger: null, // fire immediately
      });
    } else {
      console.log("[VPN Background Task] Tunnel is alive ✓");
    }

    return BackgroundFetch.BackgroundFetchResult.NewData;
  } catch (error) {
    console.error("[VPN Background Task] Error:", error);
    return BackgroundFetch.BackgroundFetchResult.Failed;
  }
});

// Fake heartbeat — replace with real VPN connectivity check
async function simulateVpnHeartbeat(): Promise<boolean> {
  return new Promise((resolve) => setTimeout(() => resolve(true), 300));
}

// ─────────────────────────────────────────────────────────────────────────────
// 2. REGISTER the background fetch task
//    minimumInterval is in seconds. iOS enforces a minimum of ~15 minutes.
//    Android can run more frequently when the app is in the background.
// ─────────────────────────────────────────────────────────────────────────────
export async function registerVpnBackgroundTask(): Promise<void> {
  const status = await BackgroundFetch.getStatusAsync();

  if (status === BackgroundFetch.BackgroundFetchStatus.Restricted ||
      status === BackgroundFetch.BackgroundFetchStatus.Denied) {
    console.warn("[Background Task] Background fetch is restricted or denied by the OS.");
    return;
  }

  const isRegistered = await TaskManager.isTaskRegisteredAsync(VPN_BACKGROUND_TASK);
  if (isRegistered) {
    console.log("[Background Task] Task already registered.");
    return;
  }

  await BackgroundFetch.registerTaskAsync(VPN_BACKGROUND_TASK, {
    minimumInterval: 15 * 60, // 15 minutes (iOS minimum; Android can be lower)
    stopOnTerminate: false,   // keep running after the app is closed
    startOnBoot: true,        // restart after device reboot (Android)
  });

  console.log("[Background Task] VPN heartbeat task registered.");
}

// ─────────────────────────────────────────────────────────────────────────────
// 3. UNREGISTER the background task
// ─────────────────────────────────────────────────────────────────────────────
export async function unregisterVpnBackgroundTask(): Promise<void> {
  const isRegistered = await TaskManager.isTaskRegisteredAsync(VPN_BACKGROUND_TASK);
  if (isRegistered) {
    await BackgroundFetch.unregisterTaskAsync(VPN_BACKGROUND_TASK);
    console.log("[Background Task] VPN heartbeat task unregistered.");
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// 4. CHECK background fetch status
// ─────────────────────────────────────────────────────────────────────────────
export async function getBackgroundFetchStatus(): Promise<string> {
  const status = await BackgroundFetch.getStatusAsync();
  switch (status) {
    case BackgroundFetch.BackgroundFetchStatus.Available:
      return "Available";
    case BackgroundFetch.BackgroundFetchStatus.Denied:
      return "Denied";
    case BackgroundFetch.BackgroundFetchStatus.Restricted:
      return "Restricted";
    default:
      return "Unknown";
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// 5. NOTIFICATIONS SETUP
//    Required on iOS to receive local notifications from the background task.
// ─────────────────────────────────────────────────────────────────────────────
export async function setupNotifications(): Promise<boolean> {
  const { status: existingStatus } = await Notifications.getPermissionsAsync();
  let finalStatus = existingStatus;

  if (existingStatus !== "granted") {
    const { status } = await Notifications.requestPermissionsAsync();
    finalStatus = status;
  }

  if (finalStatus !== "granted") {
    console.warn("[Notifications] Permission not granted.");
    return false;
  }

  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowAlert: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  });

  return true;
}
