import React from 'react';
import { SideDrawerLayout, type DrawerMenuItem } from '@/components/SideDrawerLayout';
import { useApp } from '@/contexts/AppContext';

export default function TabsLayout() {
  const { pendenciasBadgeCount, avisosNaoLidosCount } = useApp();

  const items: DrawerMenuItem[] = [
    {
      href: '/(tabs)',
      label: 'Início',
      headerTitle: 'Início',
      icon: 'home-outline',
      iconActive: 'home',
    },
    {
      href: '/(tabs)/financeiro',
      label: 'Financeiro e Pix',
      headerTitle: 'Financeiro',
      icon: 'wallet-outline',
      iconActive: 'wallet',
      badgeCount: pendenciasBadgeCount,
    },
    {
      href: '/(tabs)/agenda',
      label: 'Agenda e Ensaios',
      headerTitle: 'Agenda',
      icon: 'calendar-outline',
      iconActive: 'calendar',
    },
    {
      href: '/(tabs)/rifas',
      label: 'Minhas Rifas',
      headerTitle: 'Rifas',
      icon: 'ticket-outline',
      iconActive: 'ticket',
    },
    {
      href: '/(tabs)/chat',
      label: 'Chats (Turmas e Pais)',
      headerTitle: 'Chats',
      icon: 'chatbubbles-outline',
      iconActive: 'chatbubbles',
      badgeCount: 3,
    },
    {
      href: '/(tabs)/albuns',
      label: 'Álbuns de Fotos',
      headerTitle: 'Álbuns de Fotos',
      icon: 'images-outline',
      iconActive: 'images',
    },
    {
      href: '/(tabs)/comunidade',
      label: 'Mural de Avisos',
      headerTitle: 'Mural de Avisos',
      icon: 'notifications-outline',
      iconActive: 'notifications',
      badgeCount: avisosNaoLidosCount,
    },
    {
      href: '/(tabs)/perfil',
      label: 'Medidas e Perfil',
      headerTitle: 'Perfil e Medidas',
      icon: 'person-outline',
      iconActive: 'person',
    },
  ];

  return <SideDrawerLayout items={items} perfilLabel="Responsável" />;
}
