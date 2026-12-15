import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useApp, type PerfilPreview } from '@/contexts/AppContext';
import { isSupabaseConfigured } from '@/lib/supabase';
import { COLORS } from '@/theme/colors';

const OPCOES: Array<{ id: PerfilPreview; label: string }> = [
  { id: 'admin', label: 'Admin' },
  { id: 'aluno_responsavel', label: 'Responsável' },
  { id: 'aluna', label: 'Aluna' },
];

/**
 * Barra discreta exibida apenas no Modo de Pre-visualizacao Local (sem Supabase)
 * para alternar instantaneamente entre Administradora, Responsavel e Aluna.
 */
export function PreviewRoleSwitch() {
  const { usuario, alternarPerfilPreview } = useApp();

  if (isSupabaseConfigured || !usuario) return null;

  return (
    <View style={styles.bar}>
      <Text style={styles.label}>Visão:</Text>
      <View style={styles.toggle}>
        {OPCOES.map((op) => {
          const ativo = usuario.perfil === op.id;
          return (
            <TouchableOpacity
              key={op.id}
              onPress={() => alternarPerfilPreview(op.id)}
              style={[styles.btn, ativo && styles.btnActive]}
            >
              <Text style={[styles.btnText, ativo && styles.btnTextActive]}>{op.label}</Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    backgroundColor: COLORS.primarySoft,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.primaryBorder,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  label: {
    fontSize: 11.5,
    fontWeight: '700',
    color: COLORS.primaryDark,
  },
  toggle: {
    flexDirection: 'row',
    backgroundColor: COLORS.surface,
    borderRadius: 999,
    padding: 2,
    borderWidth: 1,
    borderColor: COLORS.primaryBorder,
  },
  btn: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  btnActive: {
    backgroundColor: COLORS.primary,
  },
  btnText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  btnTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
});
