import React from 'react';
import { StyleSheet, Text, TouchableOpacity } from 'react-native';
import { COLORS } from '@/theme/colors';

export function SubTabBtn({
  label,
  ativo,
  destaque,
  onPress,
}: {
  label: string;
  ativo: boolean;
  destaque?: boolean;
  onPress: () => void;
}) {
  return (
    <TouchableOpacity
      onPress={onPress}
      style={[
        styles.btn,
        ativo && styles.btnAtivo,
        !ativo && destaque && styles.btnDestaque,
      ]}
    >
      <Text
        style={[
          styles.text,
          ativo && styles.textAtivo,
          !ativo && destaque && styles.textDestaque,
        ]}
      >
        {label}
      </Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  btn: {
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 7,
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  btnAtivo: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  btnDestaque: { backgroundColor: COLORS.accentWarmBg, borderColor: COLORS.accentWarmBorder },
  text: { fontSize: 12.5, fontWeight: '600', color: COLORS.textSecondary },
  textAtivo: { color: '#FFFFFF', fontWeight: '700' },
  textDestaque: { color: COLORS.accentWarmText, fontWeight: '700' },
});
