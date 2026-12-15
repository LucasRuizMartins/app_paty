import React from 'react';
import { View } from 'react-native';
import { PreviewRoleSwitch } from '@/components/PreviewRoleSwitch';
import { ChatScreenContent } from '@/components/ChatScreenContent';

export default function AdminChatScreen() {
  return (
    <View style={{ flex: 1 }}>
      <PreviewRoleSwitch />
      <ChatScreenContent modoAdmin={true} />
    </View>
  );
}
