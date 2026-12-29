/**
 * Texto compacto das definições do lobby.
 * Serve o resumo visível ao anfitrião e a quem entra, sem repetir os quatro blocos antigos.
 */

/**
 * Monta o resumo: rondas e tema vêm sempre.
 * A dificuldade só aparece quando não é «Todas», com a palavra Dificuldade.
 * As perguntas do grupo só aparecem quando estão ligadas, escritas por extenso.
 * Se o tema atual já foi jogado nesta sala, acrescenta a marca «jogado».
 */
export function lobbySettingsSummary({
  totalRounds,
  themeLabel,
  theme,
  playedThemes,
  difficultyLabel,
  customQuestionsEnabled,
} = {}) {
  const parts = [`${totalRounds || 6} rondas`];
  const played = (playedThemes || []).includes(theme) ? ' (jogado)' : '';
  parts.push(`${themeLabel || 'Geral'}${played}`);
  const difficulty = difficultyLabel || 'Todas';
  if (difficulty !== 'Todas') {
    parts.push(`Dificuldade ${difficulty}`);
  }
  if (customQuestionsEnabled) {
    parts.push('Perguntas do grupo');
  }
  return parts.join(' · ');
}
