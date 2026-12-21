// Teste em Node do parse de texto do checklist + contagem de fotos únicas (sem decodificar bitmap).
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import fs from 'node:fs';
const data = new Uint8Array(fs.readFileSync(process.argv[2]));
const pdf = await pdfjs.getDocument({ data, verbosity: 0 }).promise;
const lines = []; const refs = new Set(); let n = 0;
for (let i = 1; i <= pdf.numPages; i++) {
  const page = await pdf.getPage(i);
  const tc = await page.getTextContent();
  let lastY = null;
  for (const it of tc.items) { if (!it.str.trim()) continue; const y = it.transform[5]; const left = it.transform[4] < 230; const last = lines[lines.length - 1]; if (last && last.left === left && Math.abs(y - lastY) < 2) last.text += ` ${it.str.trim()}`; else lines.push({ left, text: it.str.trim() }); lastY = y; }
  const ops = await page.getOperatorList();
  for (let k = 0; k < ops.fnArray.length; k++) if (ops.fnArray[k] === pdfjs.OPS.paintImageXObject) { const nm = ops.argsArray[k][0]; const o = page.objs.has(nm) ? page.objs.get(nm) : null; if (o) { if (o.width >= 400) { refs.add(`${o.width}x${o.height}:${o.ref}`); n++; } } }
}
const ps = []; let cur = null;
for (const l of lines) { const m = l.left && l.text.match(/^(\d+)\.\s+(.*)$/); if (m) { cur = { n: m[1], t: m[2], r: [] }; ps.push(cur); } else if (cur && !l.left && !/^\d+\s*\/\s*\d+$/.test(l.text)) cur.r.push(l.text); }
console.log(ps.map((p) => `${p.n}. ${p.t} => ${JSON.stringify(p.r)}`).join('\n'));
console.log('painted', n, 'unicas', refs.size, [...refs].slice(0, 3));
