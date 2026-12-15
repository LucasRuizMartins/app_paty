import React, { useState } from 'react';
import { Image, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { extrairIniciais } from '@ballet/shared';
import { useApp } from '@/contexts/AppContext';
import { PreviewRoleSwitch } from '@/components/PreviewRoleSwitch';
import { CARD_SHADOW, COLORS } from '@/theme/colors';

function AvatarAluna({
  nome,
  fotoUrl,
  ativo,
}: {
  nome: string;
  fotoUrl?: string | null;
  ativo: boolean;
}) {
  const [erroImagem, setErroImagem] = useState(false);

  return (
    <View style={[styles.avatarRing, ativo && styles.avatarRingAtivo]}>
      <View style={[styles.avatarInner, ativo && styles.avatarInnerAtivo]}>
        {fotoUrl && !erroImagem ? (
          <Image
            source={{ uri: fotoUrl }}
            style={styles.avatarFoto}
            onError={() => setErroImagem(true)}
          />
        ) : (
          <Text style={[styles.avatarIniciais, ativo && styles.avatarIniciaisAtivo]}>
            {extrairIniciais(nome)}
          </Text>
        )}
      </View>

      {ativo && (
        <View style={styles.checkBadge}>
          <Ionicons name="checkmark" size={11} color="#FFFFFF" />
        </View>
      )}
    </View>
  );
}

/**
 * Seletor horizontal estilo Story/Cards com avatar circular, foto (fallback para iniciais),
 * nome em destaque, turma/nivel e indicador ativo em bordo.
 */
export function SeletorAlunoHeader() {
  const { alunos, alunoSelecionado, setAlunoSelecionadoId } = useApp();

  if (alunos.length <= 1) return <PreviewRoleSwitch />;

  return (
    <View>
      <PreviewRoleSwitch />
      <View style={styles.wrapper}>
      <Text style={styles.sectionLabel}>PERFIL DA ALUNA</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.lista}
      >
        {alunos.map((aluno) => {
          const ativo = aluno.id === alunoSelecionado?.id;
          return (
            <TouchableOpacity
              key={aluno.id}
              activeOpacity={0.85}
              onPress={() => setAlunoSelecionadoId(aluno.id)}
              style={[styles.cardAluna, ativo && styles.cardAlunaAtivo]}
            >
              <AvatarAluna nome={aluno.nome_completo} fotoUrl={aluno.foto_url} ativo={ativo} />
              <View style={styles.infoCol}>
                <Text
                  style={[styles.nomeAluna, ativo && styles.nomeAlunaAtivo]}
                  numberOfLines={1}
                >
                  {aluno.nome_completo}
                </Text>
                <Text
                  style={[styles.turmaAluna, ativo && styles.turmaAlunaAtivo]}
                  numberOfLines={1}
                >
                  {aluno.turma_principal ?? 'Turma regular'}
                </Text>
              </View>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    paddingTop: 12,
    paddingBottom: 14,
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.8,
    color: COLORS.textMuted,
    paddingHorizontal: 18,
    marginBottom: 10,
  },
  lista: {
    paddingHorizontal: 18,
    gap: 12,
  },
  cardAluna: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.background,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    borderRadius: 16,
    paddingVertical: 10,
    paddingHorizontal: 12,
    minWidth: 174,
    maxWidth: 230,
    gap: 10,
  },
  cardAlunaAtivo: {
    backgroundColor: COLORS.primarySoft,
    borderColor: COLORS.primary,
    ...CARD_SHADOW,
  },
  avatarRing: {
    width: 46,
    height: 46,
    borderRadius: 23,
    padding: 2,
    borderWidth: 1.5,
    borderColor: '#D6D3D1',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  avatarRingAtivo: {
    borderColor: COLORS.primary,
    borderWidth: 2,
  },
  avatarInner: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#E7E5E4',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarInnerAtivo: {
    backgroundColor: COLORS.primary,
  },
  avatarFoto: {
    width: '100%',
    height: '100%',
  },
  avatarIniciais: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  avatarIniciaisAtivo: {
    color: '#FFFFFF',
  },
  checkBadge: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: COLORS.primary,
    borderWidth: 2,
    borderColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoCol: {
    flex: 1,
  },
  nomeAluna: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  nomeAlunaAtivo: {
    color: COLORS.primaryDark,
  },
  turmaAluna: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  turmaAlunaAtivo: {
    color: COLORS.primary,
    fontWeight: '600',
  },
});
