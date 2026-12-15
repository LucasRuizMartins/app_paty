import React from 'react';
import { SideDrawerLayout, type DrawerMenuItem } from '@/components/SideDrawerLayout';
import { useApp } from '@/contexts/AppContext';

export default function AlunaLayout() {
  const { alunoSelecionado, bilhetesRifa, avisosNaoLidosCount } = useApp();

  const faltamRifa = alunoSelecionado
    ? bilhetesRifa.filter(
        (b) => b.alunoId === alunoSelecionado.id && b.status === 'disponivel'
      ).length
    : 0;

  // Menu exclusivo da Aluna: sem nenhuma tela de pagamento ou financeiro
  const items: DrawerMenuItem[] = [
    {
      href: '/(aluna)',
      label: 'Início',
      headerTitle: 'Meu Espaço',
      icon: 'home-outline',
      iconActive: 'home',
    },
    {
      href: '/(aluna)/agenda',
      label: 'Agenda e Ensaios',
      headerTitle: 'Minha Agenda',
      icon: 'calendar-outline',
      iconActive: 'calendar',
    },
    {
      href: '/(aluna)/rifas',
      label: 'Minhas Rifas',
      headerTitle: 'Minhas Rifas',
      icon: 'ticket-outline',
      iconActive: 'ticket',
      badgeCount: faltamRifa,
    },
    {
      href: '/(aluna)/chat',
      label: 'Chat da Turma',
      headerTitle: 'Chat da Turma',
      icon: 'chatbubbles-outline',
      iconActive: 'chatbubbles',
    },
    {
      href: '/(aluna)/albuns',
      label: 'Álbuns de Fotos',
      headerTitle: 'Álbuns de Fotos',
      icon: 'images-outline',
      iconActive: 'images',
    },
    {
      href: '/(aluna)/avisos',
      label: 'Mural de Avisos',
      headerTitle: 'Mural de Avisos',
      icon: 'notifications-outline',
      iconActive: 'notifications',
      badgeCount: avisosNaoLidosCount,
    },
    {
      href: '/(aluna)/perfil',
      label: 'Minhas Medidas e Perfil',
      headerTitle: 'Meu Perfil',
      icon: 'person-outline',
      iconActive: 'person',
    },
  ];

  return <SideDrawerLayout items={items} perfilLabel="Aluna" />;
}
