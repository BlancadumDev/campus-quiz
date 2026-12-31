export function shuffleArray(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function shuffleQuestionOptions(q) {
  const tagged = q.options.map((text, idx) => ({ text, isCorrect: idx === q.correctIndex }));
  const shuffled = shuffleArray(tagged);
  const newCorrect = shuffled.findIndex((item) => item.isCorrect);
  return {
    ...q,
    options: shuffled.map((item) => item.text),
    correctIndex: newCorrect >= 0 ? newCorrect : 0,
  };
}

// Textos que dependen de la posición: «Todas las anteriores», «A y B», «la opción C»...
const POSITIONAL_TEXT =
  /\banterior(es)?\b|\bsiguientes?\b|\b(ambas|todas|ninguna)\b|\b[A-D] (y|o|e) [A-D]\b|\b(opci[oó]n|respuesta|letra) [a-d]\b/i;

/** Baraja el test para jugarlo de nuevo, sin modificar el original guardado. */
export function shuffleQuizQuestions(questions) {
  return shuffleArray(questions).map((q) =>
    [...q.options, q.explanation || ''].some((text) => POSITIONAL_TEXT.test(text))
      ? q
      : shuffleQuestionOptions(q)
  );
}
