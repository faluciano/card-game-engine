// ─── QR Display ────────────────────────────────────────────────────
// Shared QR code component used across host screens to display the
// server URL for phone connections, with the address printed underneath
// for phones that cannot scan. When the TV has no network address the QR
// would point at localhost, so a warning replaces it.

import React from "react";
import { StyleSheet, Text, View } from "react-native";
import QRCode from "react-native-qrcode-svg";
import { colors, describeJoinUrl } from "@card-engine/host-core";

// ─── Component ─────────────────────────────────────────────────────

export const QRDisplay = React.memo(function QRDisplay({
  url,
  size = 200,
}: {
  readonly url: string | null;
  readonly size?: number;
}): React.JSX.Element {
  const boxSize = size + 40; // padding around the QR code
  const view = describeJoinUrl(url);
  // Readable from the couch at the lobby's size, still legible in the
  // picker's corner badge.
  const labelSize = size >= 200 ? 22 : 14;

  if (view.kind !== "ready") {
    return (
      <View style={[styles.qrBox, { width: boxSize, height: boxSize }]}>
        <Text style={styles.qrText}>
          {view.kind === "starting" ? "Starting server…" : view.message}
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.column}>
      <View style={[styles.qrBox, { width: boxSize, height: boxSize }]}>
        <QRCode value={view.url} size={size} color="black" backgroundColor="white" />
      </View>
      <Text
        style={[styles.address, { fontSize: labelSize, maxWidth: Math.max(boxSize, 320) }]}
        accessibilityLabel={`Join address ${view.label}`}
      >
        {view.label}
      </Text>
    </View>
  );
});

// ─── Styles ────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  column: {
    alignItems: "center",
  },
  qrBox: {
    backgroundColor: colors.white,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    padding: 16,
  },
  qrText: {
    color: colors.border,
    fontSize: 16,
    textAlign: "center",
  },
  address: {
    marginTop: 12,
    color: colors.text,
    fontWeight: "600",
    textAlign: "center",
  },
});
