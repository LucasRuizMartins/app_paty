import React from 'react';
import { View } from 'react-native';
import { SeletorAlunoHeader } from '@/components/SeletorAlunoHeader';
import { ChatScreenContent } from '@/components/ChatScreenContent';

export default function ResponsavelChatScreen() {
  return (
    <View style={{ flex: 1 }}>
      <SeletorAlunoHeader />
      <ChatScreenContent modoAdmin={false} />
    </View>
  );
}
