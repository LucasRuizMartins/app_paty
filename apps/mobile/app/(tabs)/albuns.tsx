import React from 'react';
import { View } from 'react-native';
import { SeletorAlunoHeader } from '@/components/SeletorAlunoHeader';
import { AlbunsScreenContent } from '@/components/AlbunsScreenContent';

export default function ResponsavelAlbunsScreen() {
  return (
    <View style={{ flex: 1 }}>
      <SeletorAlunoHeader />
      <AlbunsScreenContent modoAdmin={false} />
    </View>
  );
}
