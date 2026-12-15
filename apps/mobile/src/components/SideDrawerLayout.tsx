import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { Slot, usePathname, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { extrairIniciais } from '@ballet/shared';
import { useApp } from '@/contexts/AppContext';
import { isSupabaseConfigured } from '@/lib/supabase';
import { CARD_SHADOW, COLORS } from '@/theme/colors';

export interface DrawerMenuItem {
  href: string;
  label: string;
  headerTitle: string;
  icon: React.ComponentProps<typeof Ionicons>['name'];
  iconActive: React.ComponentProps<typeof Ionicons>['name'];
  badgeCount?: number;
}

interface SideDrawerLayoutProps {
  items: DrawerMenuItem[];
  perfilLabel: string;
}

export function SideDrawerLayout({ items, perfilLabel }: SideDrawerLayoutProps) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const drawerWidth = Math.min(width * 0.8, 300);
  const pathname = usePathname();
  const router = useRouter();
  const { usuario, alternarPerfilPreview, sair } = useApp();

  const [aberto, setAberto] = useState(false);
  const slideAnim = useRef(new Animated.Value(-drawerWidth)).current;
  const fadeAnim = useRef(new Animated.Value(0)).current;

  const itemAtual =
    items.find((item) => {
      const strippedHref =
        item.href
          .replace(/^\/\([^)]+\)/, '')
          .replace(/\/index$/, '') || '/';
      const cleanPath = pathname === '' ? '/' : pathname;
      return cleanPath === strippedHref || cleanPath === item.href;
    }) ?? items[0];

  const totalBadges = items.reduce((acc, item) => acc + (item.badgeCount ?? 0), 0);

  useEffect(() => {
    if (aberto) {
      Animated.parallel([
        Animated.timing(slideAnim, {
          toValue: 0,
          duration: 220,
          useNativeDriver: true,
        }),
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 220,
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [aberto, slideAnim, fadeAnim]);

  function fecharDrawer(callback?: () => void) {
    Animated.parallel([
      Animated.timing(slideAnim, {
        toValue: -drawerWidth,
        duration: 180,
        useNativeDriver: true,
      }),
      Animated.timing(fadeAnim, {
        toValue: 0,
        duration: 180,
        useNativeDriver: true,
      }),
    ]).start(() => {
      setAberto(false);
      callback?.();
    });
  }

  function navegar(href: string) {
    fecharDrawer(() => {
      router.replace(href as never);
    });
  }

  const isAdmin = usuario?.perfil === 'admin';

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      {/* Top Bar com botao flutuante recolhivel no canto superior esquerdo */}
      <View style={styles.topBar}>
        <TouchableOpacity
          activeOpacity={0.85}
          onPress={() => setAberto(true)}
          accessibilityLabel="Abrir menu de navegação"
          style={styles.floatingMenuBtn}
        >
          <Ionicons name="menu" size={22} color="#FFFFFF" />
          {totalBadges > 0 && <View style={styles.menuBtnDot} />}
        </TouchableOpacity>

        <View style={styles.headerCenter}>
          <Text style={styles.headerTitle} numberOfLines={1}>
            {itemAtual?.headerTitle ?? 'Escola de Ballet'}
          </Text>
          <Text style={styles.headerSub} numberOfLines={1}>
            {perfilLabel}
          </Text>
        </View>
      </View>

      {/* Conteudo da tela ativa */}
      <View style={styles.body}>
        <Slot />
      </View>

      {/* Janela de navegacao lateral recolhivel ocupando a esquerda da tela */}
      <Modal
        visible={aberto}
        transparent
        animationType="none"
        onRequestClose={() => fecharDrawer()}
      >
        <View style={styles.modalRoot}>
          <Animated.View style={[styles.backdrop, { opacity: fadeAnim }]}>
            <Pressable style={StyleSheet.absoluteFill} onPress={() => fecharDrawer()} />
          </Animated.View>

          <Animated.View
            style={[
              styles.drawerPanel,
              {
                width: drawerWidth,
                paddingTop: Math.max(insets.top, 16),
                paddingBottom: Math.max(insets.bottom, 16),
                transform: [{ translateX: slideAnim }],
              },
            ]}
          >
            {/* Cabecalho do Drawer */}
            <View style={styles.drawerHeader}>
              <View style={styles.drawerHeaderTop}>
                <View style={styles.avatar}>
                  <Text style={styles.avatarText}>
                    {extrairIniciais(usuario?.nome_completo, 'EB')}
                  </Text>
                </View>
                <TouchableOpacity
                  onPress={() => fecharDrawer()}
                  style={styles.closeBtn}
                  accessibilityLabel="Fechar menu"
                >
                  <Ionicons name="close" size={20} color="#FFFFFF" />
                </TouchableOpacity>
              </View>

              <Text style={styles.userName} numberOfLines={1}>
                {usuario?.nome_completo ?? 'Escola de Ballet'}
              </Text>
              <View style={styles.rolePill}>
                <Ionicons
                  name={isAdmin ? 'shield-checkmark' : 'heart'}
                  size={12}
                  color="#FFE4E6"
                />
                <Text style={styles.rolePillText}>{perfilLabel}</Text>
              </View>
            </View>

            {/* Lista de itens de navegacao */}
            <ScrollView
              style={styles.drawerScroll}
              contentContainerStyle={styles.drawerList}
              showsVerticalScrollIndicator={false}
            >
              <Text style={styles.sectionLabel}>NAVEGAÇÃO</Text>
              {items.map((item) => {
                const ativo = item.href === itemAtual?.href;
                return (
                  <TouchableOpacity
                    key={item.href}
                    activeOpacity={0.8}
                    onPress={() => navegar(item.href)}
                    style={[styles.navItem, ativo && styles.navItemActive]}
                  >
                    {ativo && <View style={styles.activeIndicator} />}
                    <Ionicons
                      name={ativo ? item.iconActive : item.icon}
                      size={20}
                      color={ativo ? COLORS.primary : COLORS.textSecondary}
                    />
                    <Text style={[styles.navText, ativo && styles.navTextActive]}>
                      {item.label}
                    </Text>
                    {Boolean(item.badgeCount && item.badgeCount > 0) && (
                      <View style={styles.badge}>
                        <Text style={styles.badgeText}>{item.badgeCount}</Text>
                      </View>
                    )}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            {/* Rodape do Drawer */}
            <View style={styles.drawerFooter}>
              {!isSupabaseConfigured && (
                <View style={styles.switchGroup}>
                  <Text style={styles.switchGroupLabel}>Alternar Pré-visualização:</Text>
                  <View style={styles.switchRow}>
                    {(
                      [
                        { id: 'admin', label: 'Admin' },
                        { id: 'aluno_responsavel', label: 'Responsável' },
                        { id: 'aluna', label: 'Aluna' },
                      ] as const
                    ).map((op) => {
                      const ativo = usuario?.perfil === op.id;
                      return (
                        <TouchableOpacity
                          key={op.id}
                          style={[styles.switchPill, ativo && styles.switchPillActive]}
                          onPress={() => fecharDrawer(() => alternarPerfilPreview(op.id))}
                        >
                          <Text
                            style={[styles.switchPillText, ativo && styles.switchPillTextActive]}
                          >
                            {op.label}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>
              )}

              <TouchableOpacity
                style={styles.logoutBtn}
                onPress={() => fecharDrawer(() => void sair())}
              >
                <Ionicons name="log-out-outline" size={18} color={COLORS.textSecondary} />
                <Text style={styles.logoutText}>Sair da conta</Text>
              </TouchableOpacity>
            </View>
          </Animated.View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    paddingHorizontal: 14,
    paddingVertical: 10,
    zIndex: 20,
  },
  floatingMenuBtn: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    shadowColor: COLORS.primaryDark,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 6,
    elevation: 4,
  },
  menuBtnDot: {
    position: 'absolute',
    top: -2,
    right: -2,
    width: 11,
    height: 11,
    borderRadius: 6,
    backgroundColor: '#F59E0B',
    borderWidth: 2,
    borderColor: COLORS.surface,
  },
  headerCenter: {
    flex: 1,
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  headerSub: {
    fontSize: 11.5,
    color: COLORS.textMuted,
    fontWeight: '600',
  },
  body: {
    flex: 1,
  },
  modalRoot: {
    flex: 1,
    flexDirection: 'row',
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(28, 25, 23, 0.48)',
  },
  drawerPanel: {
    height: '100%',
    backgroundColor: COLORS.surface,
    justifyContent: 'space-between',
    shadowColor: '#000',
    shadowOffset: { width: 4, height: 0 },
    shadowOpacity: 0.18,
    shadowRadius: 12,
    elevation: 10,
  },
  drawerHeader: {
    backgroundColor: COLORS.primary,
    marginHorizontal: 12,
    borderRadius: 18,
    padding: 16,
    gap: 6,
    ...CARD_SHADOW,
  },
  drawerHeaderTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.2)',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  userName: {
    fontSize: 16,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  rolePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  rolePillText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#FFE4E6',
  },
  drawerScroll: {
    flex: 1,
    marginTop: 14,
  },
  drawerList: {
    paddingHorizontal: 12,
    gap: 4,
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.8,
    color: COLORS.textMuted,
    paddingHorizontal: 12,
    marginBottom: 6,
  },
  navItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 12,
    position: 'relative',
  },
  navItemActive: {
    backgroundColor: COLORS.primarySoft,
  },
  activeIndicator: {
    position: 'absolute',
    left: 0,
    top: 8,
    bottom: 8,
    width: 3.5,
    borderRadius: 4,
    backgroundColor: COLORS.primary,
  },
  navText: {
    flex: 1,
    fontSize: 14.5,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  navTextActive: {
    color: COLORS.primary,
    fontWeight: '700',
  },
  badge: {
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  badgeText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
  },
  drawerFooter: {
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingHorizontal: 14,
    paddingTop: 12,
    gap: 8,
  },
  switchGroup: { gap: 6 },
  switchGroupLabel: { fontSize: 11, fontWeight: '700', color: COLORS.textMuted },
  switchRow: { flexDirection: 'row', gap: 6 },
  switchPill: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: COLORS.primarySoft,
    borderWidth: 1,
    borderColor: COLORS.primaryBorder,
  },
  switchPillActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  switchPillText: { fontSize: 11.5, fontWeight: '700', color: COLORS.primary },
  switchPillTextActive: { color: '#FFFFFF' },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingVertical: 10,
  },
  logoutText: {
    fontSize: 13.5,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
});
