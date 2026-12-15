import React from 'react';
import { View } from 'react-native';
import { PreviewRoleSwitch } from '@/components/PreviewRoleSwitch';
import { AlbunsScreenContent } from '@/components/AlbunsScreenContent';

export default function AdminAlbunsScreen() {
  return (
    <View style={{ flex: 1 }}>
      <PreviewRoleSwitch />
      <AlbunsScreenContent modoAdmin={true} />
    </View>
  );
}
