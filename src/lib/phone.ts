export function normalizePhone(raw: string): string {
  // mínimo viable:
  // - deja solo dígitos
  // - si empieza con 00 -> +
  // - si no empieza con +, lo dejamos como dígitos (vos decidís regla país después)
  const trimmed = (raw ?? "").trim();

  // ejemplo: "54911..." o "+54 9 11 ..." o "0054..."
  let s = trimmed.replace(/[^\d+]/g, "");

  if (s.startsWith("00")) s = "+" + s.slice(2);

  // si te llega "54911..." sin +, lo dejamos así por ahora (o podés forzar +)
  // recomendación: FORZAR + si sabés que todo es AR:
  // if (!s.startsWith("+")) s = "+" + s;

  return s;
}
