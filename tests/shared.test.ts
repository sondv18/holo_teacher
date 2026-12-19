// SPDX-License-Identifier: GPL-3.0-or-later
// Hàm thuần dùng chung: đọc câu hỏi dạng văn bản, sinh mã đề (không cần máy chủ).
import { describe, expect, it } from 'vitest';
import { buildVariants, letterOf, parseQuestionsText, pickQuestions, rng, variantQuestions, type MatrixRow, type PoolQuestion } from '@teacher/shared';

describe('BR-21 đọc câu hỏi dạng văn bản', () => {
  it('nhãn dạng trong ngoặc chọn rõ dạng câu (tự luận có hướng dẫn chấm)', () => {
    const r = parseQuestionsText(`Câu 1 (M3, 1đ, TL): Mỗi hộp có 3 cái bánh. 7 hộp có bao nhiêu cái bánh?
Đáp án: 3 × 7 = 21 (cái bánh)
Câu 2 (M2): 3 × 9 = ...
Đáp án: 27
Câu 3 (ĐIỀN): 4 × 5 = ...
Đáp án: 20`);
    expect(r.errors).toEqual([]);
    expect(r.questions.map((q) => [q.type, q.level, q.points, q.answer])).toEqual([
      ['essay', 3, 1, '3 × 7 = 21 (cái bánh)'],
      ['fill', 2, null, '27'],
      ['fill', null, null, '20'],
    ]);
  });
});

describe('BR-24..BR-28 sinh mã đề', () => {
  const pool: PoolQuestion[] = Array.from({ length: 12 }, (_, i) => ({
    id: `q${i}`,
    subjectId: 's',
    grade: 3,
    unitId: 'u',
    lessonId: 'l',
    level: 1,
    type: i < 8 ? 'mcq' : 'essay',
    stem: `Câu gốc ${i}`,
    options: i < 8 ? ['đúng', 'sai 1', 'sai 2', 'sai 3'] : [],
    answer: i < 8 ? 'A' : 'Gợi ý',
    explanation: '',
    points: 1,
  })) as PoolQuestion[];
  const matrix: MatrixRow[] = [
    { lessonId: 'l', unitId: null, level: 1, type: 'essay', count: 2, points: 2 },
    { lessonId: 'l', unitId: null, level: 1, type: 'mcq', count: 6, points: 1 },
  ];

  it('mỗi mã đề: trắc nghiệm trước tự luận, đáp án theo đúng lựa chọn đã đảo', () => {
    const rand = rng(7);
    const { items, shortages } = pickQuestions(matrix, pool, 's', 3, rand);
    expect(shortages).toEqual([]);
    expect(new Set(items.map((x) => x.questionId)).size).toBe(8);
    const variants = buildVariants(items, 4, { shuffleQuestions: true, shuffleOptions: true }, rand);
    expect(variants.map((v) => v.code)).toEqual(['101', '102', '103', '104']);
    for (const v of variants) {
      const qs = variantQuestions(items, v);
      expect(qs.map((q) => q.part)).toEqual([1, 1, 1, 1, 1, 1, 2, 2]);
      for (const q of qs.filter((x) => x.type === 'mcq')) expect(q.options[q.answer.charCodeAt(0) - 65]).toBe('đúng');
    }
    // Với 4 mã đề và 6 câu, đáp án đúng không thể luôn ở cùng một vị trí
    const letters = new Set(variants.flatMap((v) => variantQuestions(items, v).filter((q) => q.type === 'mcq').map((q) => q.answer)));
    expect(letters.size).toBeGreaterThan(1);
    expect([...letters].every((l) => ['A', 'B', 'C', 'D'].includes(l))).toBe(true);
    expect(letterOf(3)).toBe('D');
  });

  it('BR-25 thiếu câu thì không sinh đề dở dang', () => {
    const { shortages } = pickQuestions([{ ...matrix[0]!, count: 5 }], pool, 's', 3, rng(1));
    expect(shortages).toEqual([{ rowIndex: 0, need: 5, have: 4 }]);
  });
});
