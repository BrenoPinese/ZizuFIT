/* ZizuFIT · backup na nuvem (v28, 10/12/2026)
   Vercel Function: /api/backup  →  Upstash Redis (variáveis KV_REST_API_URL / KV_REST_API_TOKEN,
   criadas pela integração "zizufit-backup" no Vercel).
   Tudo por POST { acao, codigo, ... } — o código nunca vai na URL.
   Chaves: zf:<hash do código>          = último backup { dados, z, n, salvoEm }
           zf:<hash>:meta               = { n, salvoEm, recebido }
           zf:<hash>:dia:<aaaa-mm-dd>   = último backup daquele dia (expira em 35 dias)
   Proteção: recusa (409) um envio com bem menos séries que a nuvem, a não ser que venha forcar:true. */
import { createHash } from "node:crypto";

const DIAS_COPIA = 35;
const MAX_DADOS = 3_000_000;

async function redis(comandos) {
  const r = await fetch(`${process.env.KV_REST_API_URL}/pipeline`, {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.KV_REST_API_TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify(comandos),
  });
  if (!r.ok) throw new Error(`redis ${r.status}`);
  const saida = await r.json();
  return saida.map((x) => { if (x.error) throw new Error(x.error); return x.result; });
}

const chaveDe = (codigo) => "zf:" + createHash("sha256").update("zizufit|" + codigo).digest("hex").slice(0, 40);
const DIA = /^\d{4}-\d{2}-\d{2}$/;

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ erro: "metodo" });
  if (!process.env.KV_REST_API_URL || !process.env.KV_REST_API_TOKEN) return res.status(500).json({ erro: "sem-banco" });

  let b = req.body;
  if (typeof b === "string") { try { b = JSON.parse(b); } catch { b = null; } }
  if (!b || typeof b !== "object") return res.status(400).json({ erro: "corpo" });
  const codigo = String(b.codigo || "").trim().toLowerCase();
  if (!/^zizu-[a-z0-9]{4}-[a-z0-9]{4}-[a-z0-9]{4}$/.test(codigo)) return res.status(400).json({ erro: "codigo" });
  const k = chaveDe(codigo);

  try {
    if (b.acao === "meta") {
      const [m] = await redis([["GET", `${k}:meta`]]);
      return res.status(200).json({ meta: m ? JSON.parse(m) : null });
    }

    if (b.acao === "ler") {
      if (b.dia && !DIA.test(b.dia)) return res.status(400).json({ erro: "dia" });
      const [d] = await redis([["GET", b.dia ? `${k}:dia:${b.dia}` : k]]);
      if (!d) return res.status(404).json({ erro: "vazio" });
      return res.status(200).json(JSON.parse(d));
    }

    if (b.acao === "dias") {
      const [chaves] = await redis([["KEYS", `${k}:dia:*`]]);
      const dias = (chaves || []).map((x) => x.slice(-10)).filter((x) => DIA.test(x)).sort().reverse();
      return res.status(200).json({ dias });
    }

    if (b.acao === "salvar") {
      if (typeof b.dados !== "string" || !b.dados || b.dados.length > MAX_DADOS) return res.status(400).json({ erro: "dados" });
      const n = Math.max(0, Math.floor(Number(b.n) || 0));
      const salvoEm = Number(b.salvoEm) || Date.now();
      const dia = DIA.test(b.dia || "") ? b.dia : new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);

      const [m] = await redis([["GET", `${k}:meta`]]);
      const meta = m ? JSON.parse(m) : null;
      /* aparelho vazio ou backup velho não apaga a nuvem boa */
      if (meta && !b.forcar && n < meta.n * 0.8 && meta.n - n > 10) {
        return res.status(409).json({ erro: "menor", meta });
      }
      const registro = JSON.stringify({ dados: b.dados, z: !!b.z, n, salvoEm });
      const novoMeta = { n, salvoEm, recebido: Date.now() };
      await redis([
        ["SET", k, registro],
        ["SET", `${k}:meta`, JSON.stringify(novoMeta)],
        ["SET", `${k}:dia:${dia}`, registro, "EX", String(DIAS_COPIA * 86400)],
      ]);
      return res.status(200).json({ ok: true, meta: novoMeta });
    }

    return res.status(400).json({ erro: "acao" });
  } catch (e) {
    return res.status(502).json({ erro: "nuvem", detalhe: String(e?.message || e).slice(0, 120) });
  }
}
