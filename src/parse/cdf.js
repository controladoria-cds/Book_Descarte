// Número do CDF (Certificado de Destinação Final) no texto do documento, ex.: "CDF nº 3575055/2026". '' se não achar.
export function acharCdf(texto) {
  const m = String(texto || '').match(/\bCDF[\s:.#-]{0,4}(?:N(?:[º°oe2.?*"']{1,3}|[UÚ]MERO)?[\s:.]{0,3})?(\d{4,10}\s?\/\s?20\d{2})/i);
  return m ? m[1].replace(/\s/g, '') : '';
}
