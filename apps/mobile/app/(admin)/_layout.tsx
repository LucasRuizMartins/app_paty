import React from 'react';
import { SideDrawerLayout, type DrawerMenuItem } from '@/components/SideDrawerLayout';
import { useApp } from '@/contexts/AppContext';

export default function AdminTabsLayout() {
  const { adminConciliacaoBadgeCount, solicitacoesRifaPendentesCount } = useApp();

  const items: DrawerMenuItem[] = [
    {
      href: '/(admin)',
      label: 'Gestão Financeira',
      headerTitle: 'Gestão Financeira',
      icon: 'stats-chart-outline',
      iconActive: 'stats-chart',
      badgeCount: adminConciliacaoBadgeCount,
    },
    {
      href: '/(admin)/alunos',
      label: 'Alunos e Medidas',
      headerTitle: 'Alunos e Medidas',
      icon: 'people-outline',
      iconActive: 'people',
    },
    {
      href: '/(admin)/convites',
      label: 'Convites WhatsApp',
      headerTitle: 'Convites WhatsApp',
      icon: 'person-add-outline',
      iconActive: 'person-add',
    },
    {
      href: '/(admin)/agenda',
      label: 'Turmas e Ensaios',
      headerTitle: 'Turmas e Ensaios',
      icon: 'calendar-outline',
      iconActive: 'calendar',
    },
    {
      href: '/(admin)/rifas',
      label: 'Rifas Sazonais',
      headerTitle: 'Rifas Sazonais',
      icon: 'ticket-outline',
      iconActive: 'ticket',
      badgeCount: solicitacoesRifaPendentesCount,
    },
    {
      href: '/(admin)/chat',
      label: 'Chats (Turmas e Pais)',
      headerTitle: 'Chats & Moderação',
      icon: 'chatbubbles-outline',
      iconActive: 'chatbubbles',
      badgeCount: 3,
    },
    {
      href: '/(admin)/albuns',
      label: 'Álbuns de Fotos',
      headerTitle: 'Álbuns de Fotos',
      icon: 'images-outline',
      iconActive: 'images',
    },
    {
      href: '/(admin)/comunicacao',
      label: 'Mural de Avisos',
      headerTitle: 'Mural de Avisos',
      icon: 'megaphone-outline',
      iconActive: 'megaphone',
    },
    {
      href: '/(admin)/mais',
      label: 'Configurações',
      headerTitle: 'Configurações',
      icon: 'settings-outline',
      iconActive: 'settings',
    },
  ];

  return <SideDrawerLayout items={items} perfilLabel="Administradora" />;
}
