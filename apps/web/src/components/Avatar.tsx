// SPDX-License-Identifier: GPL-3.0-or-later
// Ảnh đại diện học sinh (BR-58): con vật emoji hoặc ảnh tải lên, thu nhỏ ngay trên trình duyệt trước khi lưu.
import { useRef } from 'react';
import { AVATAR_EMOJIS, AVATAR_PHOTO_MAX, avatarColor } from '@teacher/shared';
import { t } from '../lib/i18n.ts';
import { toast } from '../lib/store.ts';
import { cx } from './ui.tsx';

/** Hiện ảnh đại diện: ảnh tròn, hoặc con vật trên nền màu dịu. `size` tính bằng px. */
export function Avatar({ v, size = 32, className, ring }: { v: string; size?: number; className?: string; ring?: boolean }) {
  const style = { width: size, height: size, fontSize: size * 0.62 };
  if (v.startsWith('data:image/'))
    return <img src={v} alt="" draggable={false} className={cx('shrink-0 rounded-full object-cover', ring && 'ring-4 ring-white', className)} style={style} />;
  return (
    <span className={cx('inline-flex shrink-0 select-none items-center justify-center rounded-full leading-none', ring && 'ring-4 ring-white', className)} style={{ ...style, background: avatarColor(v) }}>
      {v}
    </span>
  );
}

/** Thu nhỏ ảnh về khung vuông `px` (cắt giữa), JPEG; trả về data URL. */
export async function shrinkPhoto(file: File, px = 160): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, fail) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = () => fail(new Error('bad image'));
      i.src = url;
    });
    const side = Math.min(img.naturalWidth, img.naturalHeight);
    const c = document.createElement('canvas');
    c.width = c.height = px;
    c.getContext('2d')!.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, px, px);
    for (const q of [0.85, 0.7, 0.55, 0.4]) {
      const out = c.toDataURL('image/jpeg', q);
      if (out.length <= AVATAR_PHOTO_MAX) return out;
    }
    throw new Error('too big');
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Chọn ảnh đại diện. value: '' = tự động (hiện `auto`), con vật, hoặc ảnh.
 */
export function AvatarPicker({ value, auto, onChange }: { value: string; auto: string; onChange: (v: string) => void }) {
  const file = useRef<HTMLInputElement>(null);
  const pick = async (f: File | undefined) => {
    if (!f) return;
    try {
      onChange(await shrinkPhoto(f));
    } catch {
      toast(t('Không đọc được ảnh này. Chọn ảnh JPG hoặc PNG khác.'), 'error');
    }
  };
  const cell = (v: string, label: string, child: React.ReactNode) => (
    <button
      key={label}
      type="button"
      title={label}
      onClick={() => onChange(v)}
      className={cx('flex items-center justify-center rounded-lg p-0.5', value === v ? 'ring-2 ring-brand-600' : 'hover:bg-slate-100')}
    >
      {child}
    </button>
  );
  return (
    <div>
      <div className="mb-2 flex items-center gap-3">
        <Avatar v={value || auto} size={56} />
        <div className="flex flex-wrap gap-2 text-sm">
          <button type="button" className="rounded-md border border-slate-300 px-2.5 py-1 hover:bg-slate-50" onClick={() => file.current?.click()}>
            {t('Tải ảnh lên')}
          </button>
          {value !== '' && (
            <button type="button" className="rounded-md border border-slate-300 px-2.5 py-1 hover:bg-slate-50" onClick={() => onChange('')}>
              {t('Dùng con vật tự động')}
            </button>
          )}
          <input ref={file} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => void pick(e.target.files?.[0]).finally(() => (e.target.value = ''))} />
        </div>
      </div>
      <div className="grid grid-cols-8 gap-1 sm:grid-cols-12">{AVATAR_EMOJIS.map((e) => cell(e, e, <Avatar v={e} size={30} />))}</div>
      <p className="mt-1 text-xs text-slate-500">{t('Ảnh được thu nhỏ còn 160×160 và chỉ lưu trong HOLO Teacher, không gửi cho AI. Chỉ dùng ảnh khi phụ huynh, nhà trường đồng ý.')}</p>
    </div>
  );
}
