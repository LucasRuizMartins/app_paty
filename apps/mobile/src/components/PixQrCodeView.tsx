import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import QRCode from 'qrcode';
import { COLORS } from '@/theme/colors';

/**
 * Renderiza um QR Code Pix real e escaneavel em matriz pura React Native
 * (compativel com Android, iOS e Web sem dependencias nativas extras).
 */
export function PixQrCodeView({
  payload,
  size = 184,
}: {
  payload: string;
  size?: number;
}) {
  const matriz = useMemo(() => {
    try {
      const qr = QRCode.create(payload, { errorCorrectionLevel: 'M' });
      const dim = qr.modules.size;
      const rows: boolean[][] = [];
      for (let r = 0; r < dim; r++) {
        const row: boolean[] = [];
        for (let c = 0; c < dim; c++) {
          row.push(Boolean(qr.modules.get(r, c)));
        }
        rows.push(row);
      }
      return rows;
    } catch {
      return null;
    }
  }, [payload]);

  if (!matriz) {
    return (
      <View style={[styles.fallback, { width: size, height: size }]}>
        <Text style={styles.fallbackText}>QR Code indisponível</Text>
      </View>
    );
  }

  const quietZone = 8;
  const innerSize = size - quietZone * 2;
  const cellSize = innerSize / matriz.length;

  return (
    <View
      style={[
        styles.wrapper,
        {
          width: size,
          height: size,
          padding: quietZone,
        },
      ]}
    >
      <View style={{ width: innerSize, height: innerSize }}>
        {matriz.map((row, rIdx) => (
          <View key={rIdx} style={{ flexDirection: 'row', height: cellSize }}>
            {row.map((dark, cIdx) => (
              <View
                key={cIdx}
                style={{
                  width: cellSize,
                  height: cellSize,
                  backgroundColor: dark ? '#111827' : '#FFFFFF',
                }}
              />
            ))}
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fallback: {
    backgroundColor: COLORS.background,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fallbackText: {
    fontSize: 12,
    color: COLORS.textMuted,
  },
});
