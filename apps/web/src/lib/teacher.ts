// SPDX-License-Identifier: GPL-3.0-or-later
// Dữ liệu dùng chung cho các màn nghiệp vụ: danh mục chương trình, nhãn, đọc file.
import { useQuery } from '@tanstack/react-query';
import type { CatalogDto, LessonDto, UnitDto } from '@teacher/shared';
import { api } from './api.ts';

export const useCatalog = () => useQuery({ queryKey: ['catalog'], queryFn: () => api.get<CatalogDto>('/catalog'), staleTime: 60_000 });

export function subjectName(cat: CatalogDto | undefined, id: string | null | undefined): string {
  return cat?.subjects.find((s) => s.id === id)?.name ?? '';
}

/** Các lớp có chương trình của một môn (không có thì 1–12). */
export function gradesOf(cat: CatalogDto | undefined, subjectId: string): number[] {
  const g = [...new Set((cat?.units ?? []).filter((u) => u.subjectId === subjectId).map((u) => u.grade))].sort((a, b) => a - b);
  return g.length ? g : [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
}
export function unitsOf(cat: CatalogDto | undefined, subjectId: string, grade: number): UnitDto[] {
  return (cat?.units ?? []).filter((u) => u.subjectId === subjectId && u.grade === grade);
}
export function lessonsOf(cat: CatalogDto | undefined, unitId: string): LessonDto[] {
  return (cat?.lessons ?? []).filter((l) => l.unitId === unitId);
}
export function lessonInfo(cat: CatalogDto | undefined, lessonId: string | null | undefined): { lesson: LessonDto; unit: UnitDto } | null {
  const lesson = cat?.lessons.find((l) => l.id === lessonId);
  const unit = lesson && cat?.units.find((u) => u.id === lesson.unitId);
  return lesson && unit ? { lesson, unit } : null;
}

/** Đọc file thành base64 (không có tiền tố data:). */
export function fileToBase64(f: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).replace(/^data:[^,]*,/, ''));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(f);
  });
}

export const fmtSize = (n: number) => (n < 1024 ? `${n} B` : n < 1024 * 1024 ? `${(n / 1024).toFixed(0)} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);
export const fmtPts = (n: number) => String(Math.round(n * 100) / 100).replace('.', ',');

/** Mở trang in (A4) trong thẻ mới. */
export const openPrint = (path: string) => window.open(path, '_blank', 'noopener');
