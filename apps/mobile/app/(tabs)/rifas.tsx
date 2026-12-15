import React from 'react';
import { View } from 'react-native';
import { SeletorAlunoHeader } from '@/components/SeletorAlunoHeader';
import { RifasAlunaContent } from '@/components/RifasAlunaContent';

export default function ResponsavelRifasScreen() {
  return (
    <View style={{ flex: 1 }}>
      <SeletorAlunoHeader />
      <RifasAlunaContent />
    </View>
  );
}
