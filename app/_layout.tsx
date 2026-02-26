// app/_layout.tsx
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { setupNotifications } from "../services/backgroundTask";

export default function RootLayout() {
  useEffect(() => {
    setupNotifications();
  }, []);

  return (
    <>
      <StatusBar style="light" backgroundColor="#0A0B0F" />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: "#0A0B0F" },
          animation: "none",
        }}
      />
    </>
  );
}
