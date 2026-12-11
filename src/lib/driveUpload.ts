export interface HomeworkAttachment {
  id: string;
  name: string;
  size: number;
  mime_type: string;
  url: string;
  download_url: string;
  uploaded_at: string;
}

const DRIVE_SCRIPT_URL =
  'https://script.google.com/macros/s/AKfycbz7cNSrN1fME-jht5pHV1MXED-sgFd6WrUCUU1e0zGtdLc8msX_JxhaFuOieEd36tV7yw/exec';
const UPLOAD_SECRET = 'edu_diary_hw_2026_secret_94k2';
export const MAX_UPLOAD_BYTES = 12 * 1024 * 1024; // 12 МБ

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} Б`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} КБ`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} МБ`;
}

/** Сжимает крупные фото (JPEG/PNG/WebP > 400 КБ) перед отправкой на Google Диск */
async function compressImageIfNeeded(file: File): Promise<File> {
  const compressible = ['image/jpeg', 'image/png', 'image/webp'];
  if (!compressible.includes(file.type) || file.size <= 400 * 1024) {
    return file;
  }

  try {
    const objectUrl = URL.createObjectURL(file);
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = reject;
      el.src = objectUrl;
    });
    URL.revokeObjectURL(objectUrl);

    const MAX_DIM = 1600;
    let { width, height } = img;
    if (width > MAX_DIM || height > MAX_DIM) {
      const ratio = Math.min(MAX_DIM / width, MAX_DIM / height);
      width = Math.round(width * ratio);
      height = Math.round(height * ratio);
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;
    ctx.drawImage(img, 0, 0, width, height);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', 0.82)
    );
    if (!blob || blob.size >= file.size) return file;

    const baseName = file.name.replace(/\.[^.]+$/, '');
    return new File([blob], `${baseName}.jpg`, { type: 'image/jpeg' });
  } catch {
    return file;
  }
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const res = String(reader.result || '');
      const commaIdx = res.indexOf(',');
      resolve(commaIdx >= 0 ? res.slice(commaIdx + 1) : res);
    };
    reader.onerror = () => reject(new Error('Не удалось прочитать файл'));
    reader.readAsDataURL(file);
  });
}

export async function uploadHomeworkFile(file: File): Promise<HomeworkAttachment> {
  const readyFile = await compressImageIfNeeded(file);
  if (readyFile.size > MAX_UPLOAD_BYTES) {
    throw new Error(`Файл слишком большой (максимум ${formatFileSize(MAX_UPLOAD_BYTES)})`);
  }

  const base64 = await fileToBase64(readyFile);

  const response = await fetch(DRIVE_SCRIPT_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8',
    },
    body: JSON.stringify({
      action: 'upload',
      secret: UPLOAD_SECRET,
      name: readyFile.name,
      mimeType: readyFile.type || 'application/octet-stream',
      base64,
    }),
  });

  if (!response.ok) {
    throw new Error(`Ошибка сервера загрузки (${response.status})`);
  }

  const data = await response.json();
  if (!data?.ok || !data?.file) {
    throw new Error(data?.error || 'Не удалось загрузить файл на Google Диск');
  }

  return data.file as HomeworkAttachment;
}

export async function deleteHomeworkFile(fileId: string): Promise<void> {
  const response = await fetch(DRIVE_SCRIPT_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8',
    },
    body: JSON.stringify({
      action: 'delete',
      secret: UPLOAD_SECRET,
      fileId,
    }),
  });

  if (!response.ok) {
    throw new Error(`Ошибка удаления файла (${response.status})`);
  }

  const data = await response.json();
  if (!data?.ok) {
    throw new Error(data?.error || 'Не удалось удалить файл с Google Диска');
  }
}
