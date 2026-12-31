import './testEnv.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { shuffleArray, shuffleQuestionOptions, shuffleQuizQuestions } from '../src/utils/shuffle.js';

const question = (patch = {}) => ({ text: 'q', options: ['Bien', 'b', 'c', 'd'], correctIndex: 0, ...patch });

test('shuffleArray conserva los elementos y no toca el original', () => {
  const original = [1, 2, 3, 4, 5];
  assert.deepEqual(shuffleArray(original).sort(), original);
  assert.deepEqual(original, [1, 2, 3, 4, 5]);
  assert.deepEqual(shuffleArray([]), []);
});

test('la respuesta correcta sigue siendo la misma tras barajar', () => {
  for (let i = 0; i < 100; i += 1) {
    const q = shuffleQuestionOptions(question());
    assert.equal(q.options[q.correctIndex], 'Bien');
  }
});

test('con opciones repetidas se conserva una correcta', () => {
  for (let i = 0; i < 50; i += 1) {
    const q = shuffleQuestionOptions(question({ options: ['x', 'x', 'y', 'z'], correctIndex: 1 }));
    assert.equal(q.options[q.correctIndex], 'x');
  }
});

test('no se mueven opciones que dependen de su posición', () => {
  const cases = [
    { options: ['a', 'b', 'c', 'Todas las anteriores'], correctIndex: 3 },
    { options: ['uno', 'dos', 'A y B', 'cuatro'], correctIndex: 2 },
    { options: ['uno', 'dos', 'tres', 'Ninguna es correcta'], correctIndex: 3 },
    { explanation: 'La opción B confunde los términos.' },
  ];
  for (const patch of cases) {
    const q = question(patch);
    for (let i = 0; i < 30; i += 1) assert.deepEqual(shuffleQuizQuestions([q])[0].options, q.options);
  }
});
