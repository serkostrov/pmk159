/**
 * multer отдаёт имя загруженного файла в latin1: «Сертификат.pdf» превращается в «Ð¡ÐµÑ…».
 * Возвращаем UTF-8; если имя уже было не-UTF-8, оставляем как есть.
 */
export function decodeUploadName(name: string): string {
  const decoded = Buffer.from(name, 'latin1').toString('utf8');
  return decoded.includes('�') ? name : decoded;
}
