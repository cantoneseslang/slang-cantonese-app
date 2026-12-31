// 物だけの「ください」が、途中で切れて「呢個唔該」「畀嗰個我」「我會攞」になる。
// 「てください」「でください」は動詞の依頼なので触らない。文が二節あるときも触らない。
// 物だけの依頼は「我要」＋その物。唔該は付けない。

const OBJECT_REQUEST = /^(.*?)(を)?(ください|下さい|ちょうだい)$/;

export function isPlainObjectRequest(text: string): boolean {
  const trimmed = text.trim().replace(/[。！？!?]+$/g, '');
  if (/[、，,]|ので|から|けど|けれど|たら|れば|ても|でも/.test(trimmed)) return false;
  if (/(て|で)(ください|下さい|ちょうだい)/.test(trimmed)) return false;
  const match = trimmed.match(OBJECT_REQUEST);
  return Boolean(match && match[1].trim());
}

export function repairObjectRequest(japanese: string, cantonese: string): string {
  if (!isPlainObjectRequest(japanese)) return cantonese;
  let s = cantonese.trim().replace(/[。！？!?]+$/g, '');
  s = s.replace(/唔該[，,、\s]*/g, '');
  s = s.replace(/[，,、\s]*唔該/g, '');
  s = s.replace(/將(.+?)畀我/g, '我要$1');
  s = s.replace(/請?畀我(.+)/g, '我要$1');
  s = s.replace(/請?畀(.+?)我/g, '我要$1');
  s = s.replace(/我?[會会]攞/g, '我要');
  s = s.replace(/我想要/g, '我要');
  s = s.replace(/[，,、\s]+/g, '');
  s = s.replace(/^我我要/, '我要');
  if (!s) return cantonese.trim();
  if (!s.includes('要')) s = `我要${s}`;
  else if (s.startsWith('要')) s = `我${s}`;
  s = s.replace(/^我我要/, '我要');
  return s;
}
