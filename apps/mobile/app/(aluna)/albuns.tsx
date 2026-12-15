import React from 'react';
import { View } from 'react-native';
import { PreviewRoleSwitch } from '@/components/PreviewRoleSwitch';
import { AlbunsScreenContent } from '@/components/AlbunsScreenContent';

export default function AlunaAlbunsScreen() {
  return (
    <View style={{ flex: 1 }}>
      <PreviewRoleSwitch />
      <AlbunsScreenContent modoAdmin={false} />
    </View>
  );
}
