// SPDX-License-Identifier: GPL-3.0-or-later
// Chọn môn → lớp → chương → bài theo danh mục chương trình.
import { t } from '../lib/i18n.ts';
import { gradesOf, lessonsOf, unitsOf, useCatalog } from '../lib/teacher.ts';
import { Field, Select, cx } from './ui.tsx';

export interface Placement {
  subjectId: string;
  grade: number;
  unitId: string | null;
  lessonId: string | null;
}

export function LessonPicker({
  value,
  onChange,
  showUnit = true,
  showLesson = true,
  allowAll = false,
  className,
}: {
  value: Placement;
  onChange: (v: Placement) => void;
  showUnit?: boolean;
  showLesson?: boolean;
  /** Cho phép để trống môn (lọc danh sách) */
  allowAll?: boolean;
  className?: string;
}) {
  const cat = useCatalog().data;
  const units = unitsOf(cat, value.subjectId, value.grade);
  const lessons = value.unitId ? lessonsOf(cat, value.unitId) : [];
  return (
    <div className={cx('grid gap-3 sm:grid-cols-2 lg:grid-cols-4', className)}>
      <Field label={t('Môn')}>
        <Select
          value={value.subjectId}
          onChange={(e) => {
            const subjectId = e.target.value;
            const g = gradesOf(cat, subjectId);
            onChange({ subjectId, grade: g.includes(value.grade) ? value.grade : (g[0] ?? 1), unitId: null, lessonId: null });
          }}
        >
          {allowAll && <option value="">{t('Tất cả môn')}</option>}
          {!allowAll && !value.subjectId && <option value="">{t('— Chọn môn —')}</option>}
          {cat?.subjects.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </Select>
      </Field>
      <Field label={t('Lớp')}>
        <Select value={value.grade} onChange={(e) => onChange({ ...value, grade: Number(e.target.value), unitId: null, lessonId: null })}>
          {(value.subjectId ? gradesOf(cat, value.subjectId) : [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]).map((g) => (
            <option key={g} value={g}>
              {t('Lớp {n}', { n: g })}
            </option>
          ))}
        </Select>
      </Field>
      {showUnit && (
        <Field label={t('Chương / chủ đề')}>
          <Select value={value.unitId ?? ''} onChange={(e) => onChange({ ...value, unitId: e.target.value || null, lessonId: null })} disabled={!value.subjectId}>
            <option value="">{t('— Tất cả —')}</option>
            {units.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
              </option>
            ))}
          </Select>
        </Field>
      )}
      {showUnit && showLesson && (
        <Field label={t('Bài học')}>
          <Select value={value.lessonId ?? ''} onChange={(e) => onChange({ ...value, lessonId: e.target.value || null })} disabled={!value.unitId}>
            <option value="">{t('— Tất cả —')}</option>
            {lessons.map((l) => (
              <option key={l.id} value={l.id}>
                {l.title}
              </option>
            ))}
          </Select>
        </Field>
      )}
    </div>
  );
}
