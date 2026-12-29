/**
 * Texto compacto das definições do lobby.
 * Serve o resumo visível ao anfitrião e a quem entra, sem repetir os quatro blocos antigos.
 */

/**
 * Monta uma linha com rondas, tema, dificuldade e perguntas do grupo.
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
  const rounds = `${totalRounds || 6} rondas`;
  const played = (playedThemes || []).includes(theme) ? ' (jogado)' : '';
  const themeText = `${themeLabel || 'Geral'}${played}`;
  const difficulty = difficultyLabel || 'Todas';
  const group = customQuestionsEnabled ? 'grupo ligado' : 'grupo desligado';
  return `${rounds} · ${themeText} · ${difficulty} · ${group}`;
}
