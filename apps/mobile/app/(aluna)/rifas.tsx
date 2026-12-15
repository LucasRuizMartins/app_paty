import React from 'react';
import { View } from 'react-native';
import { PreviewRoleSwitch } from '@/components/PreviewRoleSwitch';
import { RifasAlunaContent } from '@/components/RifasAlunaContent';

export default function AlunaRifasScreen() {
  return (
    <View style={{ flex: 1 }}>
      <PreviewRoleSwitch />
      <RifasAlunaContent />
    </View>
  );
}
