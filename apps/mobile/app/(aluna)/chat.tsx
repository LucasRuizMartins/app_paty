import React from 'react';
import { View } from 'react-native';
import { PreviewRoleSwitch } from '@/components/PreviewRoleSwitch';
import { ChatScreenContent } from '@/components/ChatScreenContent';

export default function AlunaChatScreen() {
  return (
    <View style={{ flex: 1 }}>
      <PreviewRoleSwitch />
      <ChatScreenContent modoAdmin={false} ocultarChatGeralPais={true} />
    </View>
  );
}
