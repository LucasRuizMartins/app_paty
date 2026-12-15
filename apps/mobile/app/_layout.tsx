import React, { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Slot, useRouter, useSegments } from 'expo-router';
import { AppProvider, useApp } from '@/contexts/AppContext';
import { COLORS } from '@/theme/colors';

function NavigationGate() {
  const { loading, usuario, precisaOnboardingTermos } = useApp();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;

    const rotaAtual = segments[0];

    if (!usuario) {
      if (rotaAtual !== 'login' && rotaAtual !== 'convite') router.replace('/login');
      return;
    }

    if (usuario.perfil === 'admin') {
      if (rotaAtual !== '(admin)') router.replace('/(admin)');
      return;
    }

    if (usuario.perfil === 'aluna') {
      if (rotaAtual !== '(aluna)') router.replace('/(aluna)');
      return;
    }

    if (precisaOnboardingTermos) {
      if (rotaAtual !== 'onboarding-termos') router.replace('/onboarding-termos');
      return;
    }

    if (rotaAtual !== '(tabs)') {
      router.replace('/(tabs)');
    }
  }, [loading, usuario, precisaOnboardingTermos, segments, router]);

  if (loading) {
    return (
      <View
        style={{
          flex: 1,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: COLORS.surface,
        }}
      >
        <ActivityIndicator size="large" color={COLORS.primary} />
      </View>
    );
  }

  return <Slot />;
}

export default function RootLayout() {
  return (
    <AppProvider>
      <NavigationGate />
    </AppProvider>
  );
}
