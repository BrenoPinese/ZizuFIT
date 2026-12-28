import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";
import {
  LineChart, Line, BarChart, Bar, Cell, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from "recharts";
import {
  Dumbbell, History, CalendarDays, Play, Check, Plus, Minus,
  ChevronLeft, ChevronRight, Timer, Sun, Moon, X, Flag, Video, Flame, Info,
  Trash2, ArrowRight, ArrowLeftRight, MoreVertical, Download, Upload, Pencil, Activity,
  Scale, BookOpen, Bike, ChevronDown, MoreHorizontal, SkipForward, Pause, FlaskConical, Search,
  Cloud, CloudOff, Copy, PersonStanding,
} from "lucide-react";

/* ---------------------------------------------------------------- tokens
   Paleta tirada do padrão IWF de anilhas: azul 20kg, vermelho 25kg,
   amarelo 15kg, verde 10kg. Azul é a cor de ação, verde é progresso/ok,
   vermelho só em PR/alerta. Números em mono — isto é um diário de cargas. */

const PLATE_COLORS = {
  25: "#D42D2D", 20: "#1E5BC6", 15: "#E8B417", 10: "#2E9E5B",
  5: "#D8DBE0", 2.5: "#2B2F36", 2: "#5A616C", 1.25: "#8A929E", 1: "#8A929E",
};
/* anilhas da academia do Breno (sobe de 1 kg em 1 kg por lado) */
const ANILHAS = [20, 10, 5, 2.5, 2, 1];

/* --------------------------------------------------- saltos de carga
   Cada tipo de equipamento sobe de um jeito:
   - placa:  polia e máquinas de pilha → +1 placa. O peso real da placa é
             desconhecido; registramos 5 kg por placa (o que importa é a
             progressão ser sempre medida igual).
   - halter: próximo halter que existe na academia (leves de 1 em 1 kg até
             10; pesados de 12 a 30 kg, de 2 em 2).
   - anilha: barra, barra W, Smith, leg press → +1 kg por lado.
   - livre/corpo: +1 kg. */
const PLACA_KG = 5;
const HALTERES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 14, 16, 18, 20, 22, 24, 26, 28, 30];

/* v15 — visual novo: fundo neutro, UMA cor de destaque (escolhida em
   Mais → Aparência), verde só para "feito", Inter em tudo com números
   tabulares (alinham na coluna). O tema segue o do celular por padrão. */
/* v27 (10/12/2026): visual novo, escuro por padrão. Preto quase puro,
   superfícies em degraus de cinza, UM destaque volt (verde-limão) para o que
   é ação/agora, âmbar só para "atenção", vermelho só para erro. Títulos e
   números grandes em Barlow Condensed (cara de esporte); o resto em Inter.
   Contraste: `muted` sobre `surface` ≥ 6:1 (WCAG AA folgado). */
const THEMES = {
  light: {
    bg: "#F3F3F1", surface: "#FFFFFF", surface2: "#ECECE8", raised: "#FFFFFF", line: "#E0E0DB",
    ink: "#0E0F10", muted: "#5E6168", accent: "#4D7C0F", accentInk: "#FFFFFF",
    pr: "#C62828", ok: "#3F7D0A", warn: "#A86400", grid: "#E4E4DF", biset: "#6D4BD6",
    sombra: "0 1px 2px rgba(16,18,24,.05), 0 10px 28px -14px rgba(16,18,24,.14)",
  },
  dark: {
    bg: "#09090A", surface: "#141416", surface2: "#1F2023", raised: "#1A1B1E", line: "#2B2C31",
    ink: "#F5F5F4", muted: "#A1A3AB", accent: "#C8F031", accentInk: "#11160A",
    pr: "#FF5C5C", ok: "#C8F031", warn: "#FBBF24", grid: "#232428", biset: "#B49CFF",
    sombra: "none",
  },
};

/* Cores de destaque. O que a pesquisa sustenta (efeito pequeno e de curto
   prazo): vermelho aumenta a ativação e, em alguns estudos, a força/
   velocidade em esforços curtos (Elliot & Aarts 2011; Payen et al. 2011;
   Hill & Barton 2005 no esporte de combate). Laranja pega parte dessa
   energia sem cara de "erro". Volt (verde-limão) é a cor que o olho mais
   enxerga — destaque máximo na tela escura. Azul acalma (era a cor antiga). */
const CORES_DESTAQUE = {
  laranja: { nome: "Laranja", porque: "energia, sem cara de erro",
    dark: { accent: "#FF6A1A", accentInk: "#170A02" }, light: { accent: "#EA580C", accentInk: "#FFFFFF" } },
  vermelho: { nome: "Vermelho", porque: "mais ativação e força",
    dark: { accent: "#FF4545", accentInk: "#1A0404" }, light: { accent: "#DC2626", accentInk: "#FFFFFF" } },
  volt: { nome: "Volt", porque: "o que mais salta aos olhos",
    dark: { accent: "#C8F031", accentInk: "#11160A" }, light: { accent: "#4D7C0F", accentInk: "#FFFFFF" } },
  azul: { nome: "Azul", porque: "calma e foco (a cor antiga)",
    dark: { accent: "#4C86F5", accentInk: "#0B0D10" }, light: { accent: "#1E5BC6", accentInk: "#FFFFFF" } },
};
const VERSAO_APP = 34;

const SANS = '"Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
const DISPLAY = '"Barlow Condensed", "Inter", -apple-system, sans-serif'; /* títulos e números grandes */
/* Link do Enzo (v27): ?exercicios abre só o acervo de exercícios, sem treino
   nem dados. Tudo do Breno fica no celular dele; o do Enzo começa vazio. */
const MODO_AMIGO = (() => { try { return /[?&]exercicios\b/.test(window.location.search) || window.location.hash === "#exercicios"; } catch { return false; } })();
const MONO = SANS; /* números: Inter com algarismos tabulares (ver useFonte) */
/* Perfis (v31, 16/12/2026): o mesmo app serve o Breno e o irmão, Benício.
   O perfil vem SÓ do endereço: zizu-fit.vercel.app/ = Breno (nada mudou:
   mesmas chaves, mesmo programa) · zizu-fit.vercel.app/benicio = Benício
   (página benicio.html, que marca window.ZIZU_PERFIL). Cada perfil tem o
   próprio programa e grava em chaves próprias; um backup de um perfil é
   recusado no outro. Não existe botão de trocar de perfil no app. */
const PERFIL = (() => {
  try { return window.ZIZU_PERFIL === "benicio" || /^\/benicio(\.html)?\/?$/.test(window.location.pathname) ? "benicio" : "breno"; }
  catch { return "breno"; }
})();
const BENICIO = PERFIL === "benicio";
/* chave do localStorage do perfil: a do Breno fica exatamente como era */
const chavePerfil = (k) => (BENICIO ? `benicio:${k}` : k);
const perfilDoBackup = (b) => (b?.perfil === "benicio" ? "benicio" : "breno"); /* backup sem perfil = do Breno (todos os antigos) */
/* o que aparece em cada perfil (Benício: só musculação, sem aeróbico, sem
   rotina Acorda, sem creatina, sem o link do Enzo, sem o Guia do Breno) */
const RECURSOS = BENICIO
  ? { creatina: false, aerobico: false, acorda: false, enzo: false, guia: false }
  : { creatina: true, aerobico: true, acorda: true, enzo: true, guia: true };
const NOME_PERFIL = BENICIO ? "Benício" : "Zizu";
const META_PADRAO = BENICIO ? 3 : 5; /* dias que fecham a semana (Benício: os 3 essenciais) */
/* Modo TESTE (v25, ele pediu 06/12/2026): o app inteiro funciona igual, mas
   lê e grava em outra chave. Ao entrar, copia os dados reais de agora; ao
   sair, volta para os dados reais intactos. Troca de modo = recarregar. */
const CHAVE_REAL = chavePerfil("treino:v2");
const CHAVE_TESTE = chavePerfil("treino:teste");
const CHAVE_MODO = chavePerfil("zizufit:modo");
const MODO_TESTE = (() => { try { return window.localStorage?.getItem(CHAVE_MODO) === "teste"; } catch { return false; } })();
const STORE_KEY = MODO_TESTE ? CHAVE_TESTE : CHAVE_REAL;
const COR_TESTE = "#9333EA";

async function trocarModoTeste(entrar) {
  try {
    if (entrar) {
      let real = window.localStorage?.getItem(CHAVE_REAL) || null;
      try {
        const r = await window.storage?.get?.(CHAVE_REAL);
        if (r?.value && (!real || (JSON.parse(r.value).salvoEm || 0) > (JSON.parse(real).salvoEm || 0))) real = r.value;
      } catch { /* sem window.storage */ }
      if (real) window.localStorage.setItem(CHAVE_TESTE, real); else window.localStorage.removeItem(CHAVE_TESTE);
      try { await window.storage?.delete?.(CHAVE_TESTE); } catch { /* ignore */ }
      window.localStorage.setItem(CHAVE_MODO, "teste");
    } else {
      window.localStorage.removeItem(CHAVE_MODO);
    }
  } catch { /* ignore */ }
  window.location.reload();
}

/* --------------------------------------------------- persistência robusta
   O app já perdeu dados por depender só de window.storage, que em alguns
   ambientes não persiste entre recarregamentos. Agora grava em
   window.storage E em localStorage, e na leitura usa o que estiver mais
   recente (campo salvoEm). Só re-semeia se AMBOS estiverem vazios. */

async function lerBruto() {
  const achados = [];
  try {
    const r = await window.storage?.get?.(STORE_KEY);
    if (r?.value) achados.push(JSON.parse(r.value));
  } catch { /* sem window.storage */ }
  try {
    const raw = window.localStorage?.getItem(STORE_KEY);
    if (raw) achados.push(JSON.parse(raw));
  } catch { /* sem localStorage */ }
  if (!achados.length) return null;
  achados.sort((a, b) => (b?.salvoEm || 0) - (a?.salvoEm || 0));
  return achados[0];
}

async function gravarBruto(obj) {
  const payload = JSON.stringify({ ...obj, salvoEm: Date.now() });
  let ok = false;
  try { await window.storage?.set?.(STORE_KEY, payload); ok = true; } catch { /* ignore */ }
  try { window.localStorage?.setItem(STORE_KEY, payload); ok = true; } catch { /* ignore */ }
  return ok;
}

/* --------------------------------------------------- backup na nuvem (v28)
   10/12/2026: ele perdeu o histórico do celular ao apagar o ícone do app
   (o iPhone apaga os dados junto). Agora tudo vai sozinho para um banco
   (Upstash Redis, via /api/backup no Vercel). Cada aparelho guarda um
   código pessoal; sem ele ninguém lê nem apaga. O servidor recusa um envio
   com bem menos séries que a cópia da nuvem e guarda uma cópia por dia. */
const CHAVE_NUVEM = chavePerfil("zizufit:nuvem");
const NUVEM_ATIVA = !MODO_TESTE && !MODO_AMIGO;
const ALFABETO_CODIGO = "23456789abcdefghjkmnpqrstuvwxyz"; /* sem 0/o, 1/l/i */

function lerCodigo() { try { return window.localStorage?.getItem(CHAVE_NUVEM) || ""; } catch { return ""; } }
function gravarCodigo(cod) { try { window.localStorage?.setItem(CHAVE_NUVEM, cod); } catch { /* ignore */ } }
function novoCodigo() {
  const r = new Uint8Array(12);
  window.crypto.getRandomValues(r);
  let s = "";
  r.forEach((b, i) => { s += ALFABETO_CODIGO[b % ALFABETO_CODIGO.length]; if (i === 3 || i === 7) s += "-"; });
  return `zizu-${s}`;
}
/* aceita o código digitado de qualquer jeito: maiúsculas, espaços, sem traços, sem "zizu" */
function normalizarCodigo(txt) {
  let s = String(txt || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  if (s.startsWith("zizu")) s = s.slice(4);
  if (s.length !== 12) return null;
  if ([...s].some((ch) => !ALFABETO_CODIGO.includes(ch))) return null;
  return `zizu-${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8)}`;
}

async function comprimir(txt) {
  if (typeof CompressionStream === "undefined") return { dados: txt, z: false };
  const fluxo = new Blob([txt]).stream().pipeThrough(new CompressionStream("gzip"));
  const buf = new Uint8Array(await new Response(fluxo).arrayBuffer());
  let bin = "";
  for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
  return { dados: btoa(bin), z: true };
}
async function descomprimir(dados, z) {
  if (!z) return dados;
  const bin = atob(dados);
  const u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  const fluxo = new Blob([u]).stream().pipeThrough(new DecompressionStream("gzip"));
  return await new Response(fluxo).text();
}
async function chamarNuvem(acao, codigo, extra = {}, keepalive = false) {
  const corpo = JSON.stringify({ acao, codigo, ...extra });
  const r = await fetch("/api/backup", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: corpo,
    keepalive: keepalive && corpo.length < 60000,
  });
  const j = await r.json().catch(() => ({}));
  return { status: r.status, ...j };
}
/* traz da nuvem e devolve o objeto de backup (mesmo formato do arquivo exportado) */
async function baixarDaNuvem(codigo, dia) {
  const r = await chamarNuvem("ler", codigo, dia ? { dia } : {});
  if (r.status === 404) throw new Error("vazio");
  if (r.status !== 200 || typeof r.dados !== "string") throw new Error(r.erro || `erro ${r.status}`);
  return JSON.parse(await descomprimir(r.dados, r.z));
}
function horaBR(ms) { return new Date(ms).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }); }

/* --------------------------------------------------- programa do Breno
   v14 (07/12/2026) — férias, estética em 1º lugar, pensando no campeonato
   de handebol (19–26/03/2027). Exercícios escolhidos pelo que a pesquisa
   mostra de melhor (posição alongada, máquinas estáveis nos principais,
   unilaterais para a dorsal ESQUERDA menor). 5 treinos de seg a sex, cada
   músculo 2×/semana (Schoenfeld et al., 2016):
   - A Seg · Inferior A (quadríceps)            — perna descansada do fim de semana
   - B Ter · Superior A (peito + costas pesado)
   - C Qua · Inferior B (posterior + glúteo)
   - D Qui · Superior B (dorsal unilateral + peito) — sem braço (sexta é braço)
   - E Sex · Ombros + Braços (pump) + Copenhagen · tiros na bike
   Bloco 1 até 03/01 (reps sobrando por semana 3 → 2 → 1–2 → 0–1 nos
   isolados; o deload de 28/12 saiu, ver SEMANAS_BRENO); Bloco 2 em 04/01;
   temporada 01/02;
   campeonato 19–26/03. Sem elevação pélvica (ele não quer): no lugar,
   Hiperextensão 45° com foco em glúteo.
   Campos novos da v26 (só os que precisam):
   - `alerta`: faixa amarela sempre visível embaixo do nome (barra fixa,
     unilaterais).
   - `ladoExtra: "esquerdo"`: a última série é só do lado esquerdo (dorsal
     menor). `series` já conta essa série.
   - `tempo: { seg, lados }`: exercício por tempo — ganha cronômetro com bip;
     as "reps" são os segundos.
   `alt` = 2 trocas sugeridas (aparecem no ⇄ do treino).
   Cargas de polia/máquina em kg (5 kg por placa). "Carga = um lado" = peso
   de UM lado. `obs` = só a dica necessária, curta. */

/* v16 (27/12/2026) = mesmos treinos da v15; saiu o marco do deload de 28/12 (virou semana cheia) */
const INICIO_PROGRAMA = BENICIO ? "2026-12-16" : "2026-12-07"; /* "última vez" de cada treino só conta a partir daqui (as letras A–E mudaram de significado na v14) */
/* v15 (21/12/2026) = v14 com 3 trocas fixas (ele pediu/decidi com os registros): Elevação Lateral com Halteres no B; Mesa Flexora no lugar do Nórdico e Panturrilha no Smith no C */
const PROGRAMA_VERSAO = BENICIO ? 1 : 16; /* cada perfil tem a sua numeração (Benício: 1 = 16/12/2026) */ /* v14 (07/12) = exercícios novos, A–E na ordem da semana (perna na segunda, sexta de ombro + braço), alerta/lado extra/cronômetro por exercício; v13 (01/12) = programa de férias; v8–v12 = programas de novembro */

const STATUS = {
  subir: { label: "pode subir", cor: "ok" },
  manter: { label: "manter", cor: "warn" },
  atencao: { label: "atenção", cor: "pr" },
  novo: { label: "não testado", cor: "muted" },
};

const ALERTA_ESQUERDO = "Comece pelo ESQUERDO · o direito faz as mesmas reps, nunca mais · a última série é SÓ do esquerdo.";
const AVISO_BLOCO = "Bloco 1: siga as reps sobrando da semana. Descida em 2–3 s. Exercício novo: 1ª série de teste.";

const TREINOS_BRENO = [
  {
    id: "A", nome: "Inferior A · Quadríceps", dia: "Segunda", duracao: "~60 min + 15 bike", aquecimento: "infA",
    aviso: AVISO_BLOCO,
    exercicios: [
      { nome: "Agachamento no Hack", equip: "anilha", series: 3, reps: "6-10", descanso: 150, alvo: 0, status: "novo", obs: "Carga = um lado. Desce até a coxa passar da paralela, em 2–3 s.", alt: [["Agachamento no Pêndulo", "anilha"], ["Agachamento no Smith", "anilha"]] },
      { nome: "Leg Press 45°", equip: "anilha", series: 3, reps: "10-12", descanso: 120, alvo: 70, status: "manter", obs: "Joelho a ~90°, quadril sem sair do banco.", alt: [["Leg Press Horizontal", "anilha"], ["Agachamento no Smith", "anilha"]] },
      { nome: "Afundo Reverso no Smith", equip: "anilha", series: 3, reps: "8-10 cada perna", descanso: 90, alvo: 10, status: "manter", obs: "Carga = um lado. Joelho de trás quase no chão.", alt: [["Afundo com Halteres", "halter"], ["Passada com Halteres", "halter"]] },
      { nome: "Cadeira Extensora", equip: "placa", series: 3, reps: "12-15", descanso: 75, alvo: 0, status: "manter", obs: "Pausa de 1 s em cima, desce em 2–3 s.", alt: [["Agachamento Sissy", "corpo"], ["Leg Press Unilateral", "anilha"]] },
      { nome: "Cadeira Flexora (Sentado)", equip: "placa", series: 3, reps: "10-12", descanso: 75, alvo: 70, status: "manter", biset: 1, obs: "Descida em 2–3 s.", alt: [["Mesa Flexora", "placa"], ["Flexora Unilateral em Pé", "placa"]] },
      { nome: "Panturrilha Sentado", equip: "placa", series: 4, reps: "12-15", descanso: 75, alvo: 40, status: "manter", biset: 1, obs: "Pausa de 1 s embaixo, sobe tudo.", alt: [["Panturrilha no Leg Press", "anilha"], ["Panturrilha em Pé (máquina)", "placa"]] },
      { nome: "Abdominal na Polia (ajoelhado)", equip: "placa", series: 3, reps: "10-15", descanso: 60, alvo: 30, status: "manter", obs: "Enrole o tronco, quadril parado.", alt: [["Abdominal Supra com Anilha", "livre"], ["Abdominal na Máquina", "placa"]] },
    ],
  },
  {
    id: "B", nome: "Superior A · Peito + Costas (pesado)", dia: "Terça", duracao: "~65 min + 30 bike", aquecimento: "supA",
    aviso: AVISO_BLOCO,
    exercicios: [
      { nome: "Supino Reto com Barra", equip: "anilha", series: 3, reps: "6-8", descanso: 150, alvo: 30, status: "manter", obs: "Escápulas presas, desce em 2–3 s até o peito.", alt: [["Supino Reto no Smith", "anilha"], ["Supino Reto com Halteres", "halter"]] },
      { nome: "Barra Fixa", equip: "corpo", series: 3, reps: "6-10", descanso: 120, alvo: 0, status: "novo", alerta: "1ª série SEM ajuda, parando com 1–2 reps sobrando. Nas outras, use só a ajuda da máquina que deixe fazer de 6 a 10.", obs: "Pegada pronada um pouco mais aberta que o ombro, sem balanço. Desce até esticar o braço.", alt: [["Puxada Articulada", "anilha"], ["Puxada Frontal na Polia", "placa"]] },
      { nome: "Supino Inclinado com Halteres", equip: "halter", series: 3, reps: "8-10", descanso: 120, alvo: 20, status: "manter", obs: "Banco a 30° (2º furo). Desce até alongar o peito.", alt: [["Supino Inclinado no Smith", "anilha"], ["Crossover de Baixo para Cima", "placa"]] },
      { nome: "Remada Cavalinho", equip: "anilha", series: 3, reps: "8-10", descanso: 120, alvo: 40, status: "manter", obs: "Pegada neutra. Cotovelos para trás, sem embalo do tronco.", alt: [["Remada Baixa no Cabo", "placa"], ["Remada Curvada c/ Halteres", "halter"]] },
      { nome: "Elevação Lateral com Halteres", equip: "halter", series: 3, reps: "12-15", descanso: 90, alvo: 10, status: "manter", biset: 1, obs: "Sobe até a linha do ombro, desce em 2 s.", alt: [["Elevação Lateral na Máquina", "placa"], ["Elevação Lateral no Cabo", "placa"]] },
      { nome: "Tríceps Francês na Polia (corda)", equip: "placa", series: 3, reps: "10-12", descanso: 90, alvo: 25, status: "manter", biset: 1, obs: "Braços acima da cabeça, alonga bem embaixo.", alt: [["Tríceps Francês com Halter", "halter"], ["Tríceps Testa na Polia", "placa"]] },
      { nome: "Rosca na Polia Baixa", equip: "placa", series: 3, reps: "10-12", descanso: 90, alvo: 30, status: "manter", obs: "Cotovelo parado ao lado do corpo.", alt: [["Rosca Direta (Barra W)", "anilha"], ["Rosca Alternada com Halteres", "halter"]] },
    ],
  },
  {
    id: "C", nome: "Inferior B · Posterior + Glúteo", dia: "Quarta", duracao: "~60 min + 15 bike", aquecimento: "infB",
    aviso: AVISO_BLOCO,
    exercicios: [
      { nome: "Stiff com Barra", equip: "anilha", series: 3, reps: "6-10", descanso: 150, alvo: 20, status: "novo", obs: "Quadril para trás, costas neutras, barra rente às pernas.", alt: [["Stiff no Smith", "anilha"], ["Stiff com Halteres", "halter"]] },
      { nome: "Mesa Flexora", equip: "placa", series: 3, reps: "8-12", descanso: 90, alvo: 40, status: "manter", obs: "Quadril colado no banco. Sobe forte e desce em 3 s.", alt: [["Cadeira Flexora (Sentado)", "placa"], ["Flexora Unilateral em Pé", "placa"]] },
      { nome: "Hiperextensão 45° (glúteo)", equip: "corpo", series: 3, reps: "10-15", descanso: 90, alvo: 0, status: "novo", obs: "Pés virados para fora, costas de cima arredondadas. Sobe empurrando o quadril no apoio, sem arquear a lombar no topo.", alt: [["Glúteo no Cabo (coice)", "placa"], ["Glúteo na Máquina (coice)", "placa"]] },
      { nome: "Leg Press 45° (pés altos)", equip: "anilha", series: 3, reps: "10-12", descanso: 120, alvo: 60, status: "manter", obs: "Pés altos e afastados: mais glúteo e posterior.", alt: [["Agachamento Sumô com Halter", "halter"], ["Afundo Reverso no Smith", "anilha"]] },
      { nome: "Cadeira Adutora", equip: "placa", series: 3, reps: "12-15", descanso: 75, alvo: 0, status: "manter", biset: 1, alt: [["Adução no Cabo", "placa"], ["Copenhagen (adutor)", "corpo"]] },
      { nome: "Cadeira Abdutora", equip: "placa", series: 3, reps: "15-20", descanso: 75, alvo: 0, status: "manter", biset: 1, alt: [["Abdução no Cabo", "placa"], ["Caminhada Lateral com Elástico", "corpo"]] },
      { nome: "Panturrilha no Smith", equip: "anilha", series: 4, reps: "10-15", descanso: 75, alvo: 50, status: "manter", biset: 2, obs: "Carga = um lado. Ponta do pé num degrau, pausa de 2 s embaixo, alongando.", alt: [["Panturrilha em Pé (máquina)", "placa"], ["Panturrilha no Leg Press", "anilha"]] },
      { nome: "Elevação de Pernas na Paralela", equip: "corpo", series: 3, reps: "10-15", descanso: 75, alvo: 0, status: "novo", biset: 2, obs: "Apoiado nos antebraços, sobe os joelhos enrolando o quadril, sem embalo.", alt: [["Abdominal Infra (elevação de pernas)", "corpo"], ["Abdominal Infra Suspenso", "corpo"]] },
    ],
  },
  {
    id: "D", nome: "Superior B · Dorsal + Peito", dia: "Quinta", duracao: "~60 min + 30 bike", aquecimento: "supB",
    aviso: "Dorsal ESQUERDA menor: nos unilaterais comece pelo esquerdo, o direito faz as mesmas reps e a última série é só do esquerdo.",
    exercicios: [
      { nome: "Puxada Unilateral no Cabo", equip: "placa", series: 4, reps: "10-12 cada lado", descanso: 90, alvo: 25, status: "manter", ladoExtra: "esquerdo", alerta: ALERTA_ESQUERDO, obs: "Cotovelo até o bolso, pausa de 1 s embaixo, alonga em cima.", alt: [["Puxada Articulada (unilateral)", "anilha"], ["Puxada Frontal na Polia", "placa"]] },
      { nome: "Supino Inclinado Articulado", equip: "anilha", series: 3, reps: "8-10", descanso: 120, alvo: 25, status: "manter", obs: "Carga = um lado. Desce até alongar o peito.", alt: [["Supino Inclinado com Halteres", "halter"], ["Supino Inclinado no Smith", "anilha"]] },
      { nome: "Remada Unilateral com Halter (serrote)", equip: "halter", series: 4, reps: "10-12 cada lado", descanso: 90, alvo: 22, status: "manter", ladoExtra: "esquerdo", alerta: ALERTA_ESQUERDO, obs: "Cotovelo em direção ao quadril, alonga embaixo.", alt: [["Remada Unilateral no Cabo", "placa"], ["Remada Unilateral na Máquina", "anilha"]] },
      { nome: "Voador (Peck Deck)", equip: "placa", series: 3, reps: "12-15", descanso: 75, alvo: 45, status: "manter", obs: "Abre até alongar, pausa de 1 s fechado.", alt: [["Crossover na Polia", "placa"], ["Crucifixo com Halteres", "halter"]] },
      { nome: "Pullover na Polia", equip: "placa", series: 3, reps: "12-15", descanso: 75, alvo: 0, status: "novo", obs: "Braços quase retos, puxa a barra até a coxa sentindo a dorsal e volta alongando.", alt: [["Pullover com Halter", "halter"], ["Puxada Frontal na Polia", "placa"]] },
      { nome: "Elevação Lateral com Halteres", equip: "halter", series: 3, reps: "15-20", descanso: 60, alvo: 10, status: "manter", obs: "Sobe até a linha do ombro, sem embalo.", alt: [["Elevação Lateral na Máquina", "placa"], ["Elevação Lateral no Cabo", "placa"]] },
    ],
  },
  {
    id: "E", nome: "Ombros + Braços (pump)", dia: "Sexta", duracao: "~55 min + 22 bike (tiros)", aquecimento: "ombros",
    aviso: "Dia de pump: bi-sets nos pequenos. Depois, tiros na bike (a perna treinou quarta).",
    exercicios: [
      { nome: "Desenvolvimento na Máquina", equip: "placa", series: 3, reps: "8-10", descanso: 120, alvo: 0, status: "novo", obs: "Cotovelos um pouco à frente do corpo, desce até a altura do queixo.", alt: [["Desenvolvimento com Halteres", "halter"], ["Desenvolvimento no Smith", "anilha"]] },
      { nome: "Elevação Lateral no Cabo", equip: "placa", series: 4, reps: "12-15", descanso: 90, alvo: 10, status: "manter", biset: 1, obs: "Unilateral, cabo passando pela frente do corpo.", alt: [["Elevação Lateral na Máquina", "placa"], ["Elevação Lateral com Halteres", "halter"]] },
      { nome: "Crucifixo Invertido no Peck Deck", equip: "placa", series: 3, reps: "15-20", descanso: 90, alvo: 30, status: "manter", biset: 1, obs: "De frente para o aparelho, braços quase estendidos.", alt: [["Crucifixo Invertido no Cabo", "placa"], ["Crucifixo Invertido com Halteres", "halter"]] },
      { nome: "Rosca Scott", equip: "placa", series: 3, reps: "10-12", descanso: 90, alvo: 25, status: "manter", biset: 2, obs: "Desça até quase estender o cotovelo.", alt: [["Rosca Scott com Barra W", "anilha"], ["Rosca na Polia Baixa", "placa"]] },
      { nome: "Tríceps Testa na Polia", equip: "placa", series: 3, reps: "10-12", descanso: 90, alvo: 30, status: "manter", biset: 2, obs: "Cotovelo parado.", alt: [["Tríceps Testa com Barra W", "anilha"], ["Tríceps Francês na Polia (corda)", "placa"]] },
      { nome: "Rosca Inclinada com Halteres", equip: "halter", series: 3, reps: "10-12", descanso: 75, alvo: 10, status: "manter", biset: 3, obs: "Banco a ~45°, braço para trás: alonga o bíceps.", alt: [["Rosca Bayesian no Cabo", "placa"], ["Rosca Martelo", "halter"]] },
      { nome: "Tríceps Corda na Polia", equip: "placa", series: 3, reps: "12-15", descanso: 75, alvo: 30, status: "manter", biset: 3, obs: "Abra a corda no fim.", alt: [["Tríceps Barra Reta na Polia", "placa"], ["Mergulho no Banco", "corpo"]] },
      { nome: "Rotação Externa na Polia", equip: "placa", series: 3, reps: "12-15", descanso: 45, alvo: 5, status: "manter", biset: 4, obs: "Reps para cada braço. Cotovelo colado, leve.", alt: [["Rotação Externa com Elástico", "corpo"], ["Rotação Externa com Halter (deitado)", "halter"]] },
      { nome: "Face Pull na Polia (corda)", equip: "placa", series: 3, reps: "15", descanso: 45, alvo: 15, status: "manter", biset: 4, obs: "Corda até a testa, cotovelos altos.", alt: [["Crucifixo Invertido no Cabo", "placa"], ["Crucifixo Invertido com Halteres", "halter"]] },
      { nome: "Copenhagen (adutor)", equip: "corpo", series: 2, reps: "20-30 s cada lado", descanso: 45, alvo: 0, status: "novo", tempo: { seg: 20, lados: 2 }, obs: "PÉ no banco. Quadril alto, corpo reto da cabeça ao pé.", alt: [["Cadeira Adutora", "placa"], ["Adução no Cabo", "placa"]] },
    ],
  },
  {
    id: "G", extra: true, opcional: true, nome: "Opcional · Core (em casa)", dia: "Domingo", duracao: "~10 min",
    aviso: "Opcional: só se tiver vontade. O cronômetro conta o tempo para você.",
    exercicios: [
      { nome: "Abdominal Prancha", equip: "corpo", series: 3, reps: "30-60 s", descanso: 45, alvo: 0, status: "manter", tempo: { seg: 40, lados: 1 }, obs: "Cotovelos embaixo dos ombros, glúteo apertado, sem deixar o quadril cair." },
      { nome: "Prancha Lateral", equip: "corpo", series: 2, reps: "30-45 s cada lado", descanso: 45, alvo: 0, status: "manter", tempo: { seg: 30, lados: 2 }, obs: "Cotovelo embaixo do ombro, quadril alto." },
    ],
  },
];

/* --------------------------------------------------- programa do Benício
   v1 (16/12/2026). 16 anos, 1,75 m, 75 kg, 2 anos de academia (3×/semana),
   objetivo estético (shape), sem aeróbico e sem outro esporte, até ~1h por
   treino, academia MG3. LOMBAR: não tolera agachamento com barra pesada →
   nada de carga pesada em cima da coluna nem dobrando o tronco com peso
   (sem agachamento livre, terra, stiff, remada curvada, desenvolvimento em
   pé); perna em máquina com as costas apoiadas, core que segura a lombar
   (prancha). Fotos de 16/12: costas e ombros estreitos para o quadril,
   peitoral de cima pouco desenvolvido, cabeça e ombros para a frente e
   lombar bem curvada → prioridade em dorsal, deltoide lateral, peito de
   cima e braços; face pull / crucifixo invertido para a postura.
   3 essenciais (A Seg, B Qua, C Sex) dão o corpo todo mesmo se ele só for
   3×; os 2 extras (D Ter, E Qui) somam ombro, braço, costas e peito.
   Semana 1 = teste de carga (alvo 0): ele acha o peso e o app progride
   (progressão dupla: fechou o topo das reps em todas as séries → sobe). */
const AVISO_BENICIO = "Termine cada série com 1–2 reps sobrando. Fechou o máximo de reps em todas as séries → sobe a carga (o app avisa). Doeu a lombar → pare e troque (⇄).";
const AVISO_TESTE_BENICIO = "Semana de TESTE: em cada exercício ache um peso que dê as reps pedidas com 2–3 sobrando. Anote o peso que usou — é a base das próximas semanas.";
const TREINOS_BENICIO = [
  {
    id: "A", nome: "Superior A · Peito + Costas", dia: "Segunda", duracao: "~60 min", aquecimento: "bSup",
    aviso: AVISO_BENICIO,
    exercicios: [
      { nome: "Supino Inclinado Articulado", equip: "anilha", series: 3, reps: "8-10", descanso: 120, alvo: 0, status: "novo", obs: "Carga = um lado. Pés no chão e lombar encostada no banco. Desce até alongar o peito.", alt: [["Supino Inclinado com Halteres", "halter"], ["Supino Inclinado no Smith", "anilha"]] },
      { nome: "Puxada Frontal na Polia", equip: "placa", series: 3, reps: "8-10", descanso: 120, alvo: 0, status: "novo", obs: "Pegada um pouco mais aberta que o ombro. Puxa até o queixo com o peito para cima, sem jogar o tronco para trás.", alt: [["Puxada Articulada", "anilha"], ["Puxada com Triângulo", "placa"]] },
      { nome: "Supino Reto com Barra", equip: "anilha", series: 3, reps: "6-10", descanso: 150, alvo: 0, status: "novo", obs: "Carga = um lado. Escápulas presas, pés no chão, quadril sem sair do banco. Desce até encostar no peito.", alt: [["Supino Reto no Smith", "anilha"], ["Supino na Máquina (sentado)", "placa"]] },
      { nome: "Remada Baixa no Cabo", equip: "placa", series: 3, reps: "10-12", descanso: 90, alvo: 0, status: "novo", obs: "Tronco parado e reto: só braços e costas trabalham. Cotovelos para trás, aperta as escápulas.", alt: [["Remada Articulada", "anilha"], ["Remada Unilateral com Halter (serrote)", "halter"]] },
      { nome: "Elevação Lateral com Halteres", equip: "halter", series: 3, reps: "12-15", descanso: 75, alvo: 0, status: "novo", biset: 1, obs: "Sobe até a linha do ombro, sem embalo. Desce em 2 s.", alt: [["Elevação Lateral na Máquina", "placa"], ["Elevação Lateral no Cabo", "placa"]] },
      { nome: "Rosca Alternada com Halteres", equip: "halter", series: 3, reps: "10-12", descanso: 75, alvo: 0, status: "novo", biset: 1, obs: "Cotovelo parado ao lado do corpo, sem balançar o tronco.", alt: [["Rosca na Polia Baixa", "placa"], ["Rosca Direta (Barra W)", "anilha"]] },
    ],
  },
  {
    id: "B", nome: "Pernas · Máquinas + Abdômen", dia: "Quarta", duracao: "~60 min", aquecimento: "bInf",
    aviso: "Lombar protegida: nada de barra nas costas, perna toda em máquina ou com halter. " + AVISO_BENICIO,
    exercicios: [
      { nome: "Leg Press 45°", equip: "anilha", series: 4, reps: "10-12", descanso: 150, alvo: 0, status: "novo", obs: "Carga = um lado. Desce só até onde o quadril NÃO desgruda do banco (a lombar não pode enrolar).", alt: [["Leg Press Horizontal", "anilha"], ["Agachamento no Hack", "anilha"]] },
      { nome: "Leg Press Unilateral", equip: "anilha", series: 3, reps: "10-12 cada perna", descanso: 90, alvo: 0, status: "novo", obs: "Carga = um lado da máquina. Uma perna por vez, pé no meio da plataforma; quadril e lombar colados no banco.", alt: [["Agachamento no Hack", "anilha"], ["Afundo com Halteres", "halter"]] },
      { nome: "Cadeira Extensora", equip: "placa", series: 3, reps: "12-15", descanso: 75, alvo: 0, status: "novo", obs: "Pausa de 1 s em cima, desce em 2–3 s.", alt: [["Leg Press Unilateral", "anilha"], ["Agachamento Sissy", "corpo"]] },
      { nome: "Cadeira Flexora (Sentado)", equip: "placa", series: 3, reps: "10-12", descanso: 75, alvo: 0, status: "novo", obs: "Descida em 2–3 s.", alt: [["Mesa Flexora", "placa"], ["Flexora Unilateral em Pé", "placa"]] },
      { nome: "Panturrilha Sentado", equip: "placa", series: 4, reps: "12-15", descanso: 60, alvo: 0, status: "novo", biset: 1, obs: "Pausa de 1 s embaixo, sobe tudo.", alt: [["Panturrilha no Leg Press", "anilha"], ["Panturrilha em Pé (máquina)", "placa"]] },
      { nome: "Abdominal Prancha", equip: "corpo", series: 3, reps: "30-45 s", descanso: 60, alvo: 0, status: "novo", biset: 1, tempo: { seg: 30, lados: 1 }, obs: "Cotovelos embaixo dos ombros, bumbum contraído, umbigo para dentro: a lombar não pode afundar.", alt: [["Pallof Press", "placa"], ["Dead Bug", "corpo"]] },
    ],
  },
  {
    id: "C", nome: "Corpo todo", dia: "Sexta", duracao: "~60 min", aquecimento: "bFull",
    aviso: AVISO_BENICIO,
    exercicios: [
      { nome: "Leg Press Horizontal", equip: "anilha", series: 3, reps: "10-12", descanso: 120, alvo: 0, status: "novo", obs: "Carga = um lado. Quadril e lombar colados no banco o tempo todo.", alt: [["Leg Press 45°", "anilha"], ["Agachamento no Hack", "anilha"]] },
      { nome: "Supino Inclinado com Halteres", equip: "halter", series: 3, reps: "8-10", descanso: 120, alvo: 0, status: "novo", obs: "Banco a 30° (2º furo). Desce até alongar o peito.", alt: [["Supino Inclinado Articulado", "anilha"], ["Crossover de Baixo para Cima", "placa"]] },
      { nome: "Remada Unilateral com Halter (serrote)", equip: "halter", series: 3, reps: "10-12 cada lado", descanso: 90, alvo: 0, status: "novo", obs: "Mão e joelho no banco, costas retas. Cotovelo em direção ao quadril.", alt: [["Remada Unilateral no Cabo", "placa"], ["Remada Unilateral na Máquina", "anilha"]] },
      { nome: "Mesa Flexora", equip: "placa", series: 3, reps: "10-12", descanso: 75, alvo: 0, status: "novo", obs: "Quadril colado no banco o tempo todo (sem arquear a lombar).", alt: [["Cadeira Flexora (Sentado)", "placa"], ["Flexora Unilateral em Pé", "placa"]] },
      { nome: "Elevação Lateral no Cabo", equip: "placa", series: 3, reps: "12-15", descanso: 75, alvo: 0, status: "novo", biset: 1, obs: "Um braço por vez, cabo passando pela frente do corpo. Reps para cada braço.", alt: [["Elevação Lateral na Máquina", "placa"], ["Elevação Lateral com Halteres", "halter"]] },
      { nome: "Tríceps Francês na Polia (corda)", equip: "placa", series: 3, reps: "10-12", descanso: 75, alvo: 0, status: "novo", biset: 1, obs: "Braços acima da cabeça, alonga bem embaixo. Abdômen firme, sem arquear as costas.", alt: [["Tríceps Corda na Polia", "placa"], ["Tríceps Testa na Polia", "placa"]] },
    ],
  },
  {
    id: "D", extra: true, nome: "Ombros + Braços · Extra", dia: "Terça", duracao: "~50 min", aquecimento: "bOmb",
    aviso: "Extra: se faltou um essencial (A, B ou C) na semana, faça o essencial no lugar. " + AVISO_BENICIO,
    exercicios: [
      { nome: "Desenvolvimento na Máquina", equip: "placa", series: 3, reps: "8-10", descanso: 120, alvo: 0, status: "novo", obs: "Sentado, costas apoiadas. Desce até a altura do queixo.", alt: [["Desenvolvimento com Halteres", "halter"], ["Desenvolvimento no Smith", "anilha"]] },
      { nome: "Elevação Lateral na Máquina", equip: "placa", series: 4, reps: "12-15", descanso: 75, alvo: 0, status: "novo", biset: 1, obs: "Sobe até a linha do ombro, desce em 2 s.", alt: [["Elevação Lateral com Halteres", "halter"], ["Elevação Lateral no Cabo", "placa"]] },
      { nome: "Crucifixo Invertido no Peck Deck", equip: "placa", series: 3, reps: "15-20", descanso: 75, alvo: 0, status: "novo", biset: 1, obs: "De frente para o aparelho, braços quase estendidos. Abre até a linha do corpo.", alt: [["Crucifixo Invertido no Cabo", "placa"], ["Crucifixo Invertido com Halteres", "halter"]] },
      { nome: "Rosca Scott", equip: "placa", series: 3, reps: "10-12", descanso: 75, alvo: 0, status: "novo", biset: 2, obs: "Desce até quase esticar o cotovelo.", alt: [["Rosca Scott com Barra W", "anilha"], ["Rosca Concentrada", "halter"]] },
      { nome: "Tríceps Testa na Polia", equip: "placa", series: 3, reps: "10-12", descanso: 75, alvo: 0, status: "novo", biset: 2, obs: "Cotovelo parado.", alt: [["Tríceps Testa com Barra W", "anilha"], ["Tríceps Francês com Halter", "halter"]] },
      { nome: "Rosca Martelo", equip: "halter", series: 3, reps: "10-12", descanso: 60, alvo: 0, status: "novo", biset: 3, obs: "Pegada neutra (polegar para cima), cotovelo parado.", alt: [["Rosca Martelo na Polia (corda)", "placa"], ["Rosca Inclinada com Halteres", "halter"]] },
      { nome: "Tríceps Corda na Polia", equip: "placa", series: 3, reps: "12-15", descanso: 60, alvo: 0, status: "novo", biset: 3, obs: "Abra a corda no fim.", alt: [["Tríceps Barra Reta na Polia", "placa"], ["Tríceps Unilateral na Polia", "placa"]] },
      { nome: "Face Pull na Polia (corda)", equip: "placa", series: 3, reps: "15", descanso: 45, alvo: 0, status: "novo", obs: "Corda até a testa, cotovelos altos. Puxa o ombro para trás (postura).", alt: [["Crucifixo Invertido no Cabo", "placa"], ["Rotação Externa na Polia", "placa"]] },
    ],
  },
  {
    id: "E", extra: true, nome: "Costas + Peito · Extra · com abdômen", dia: "Quinta", duracao: "~50 min", aquecimento: "bSup",
    aviso: "Extra: se faltou um essencial (A, B ou C) na semana, faça o essencial no lugar. " + AVISO_BENICIO,
    exercicios: [
      { nome: "Puxada Articulada", equip: "anilha", series: 3, reps: "8-10", descanso: 120, alvo: 0, status: "novo", obs: "Carga = um lado. Puxa os cotovelos para baixo e para trás, alonga bem em cima.", alt: [["Puxada Frontal na Polia", "placa"], ["Barra Fixa", "corpo"]] },
      { nome: "Voador (Peck Deck)", equip: "placa", series: 3, reps: "12-15", descanso: 75, alvo: 0, status: "novo", obs: "Abre até alongar o peito, pausa de 1 s fechado.", alt: [["Crossover na Polia", "placa"], ["Crucifixo com Halteres", "halter"]] },
      { nome: "Pullover na Polia", equip: "placa", series: 3, reps: "12-15", descanso: 75, alvo: 0, status: "novo", obs: "Braços quase retos, puxa a barra até a coxa sentindo a dorsal e volta alongando.", alt: [["Pullover com Halter", "halter"], ["Puxada com Triângulo", "placa"]] },
      { nome: "Crossover de Baixo para Cima", equip: "placa", series: 3, reps: "12-15", descanso: 75, alvo: 0, status: "novo", obs: "Polias embaixo, as mãos sobem até a altura do queixo: peito de cima.", alt: [["Supino Inclinado com Halteres", "halter"], ["Crucifixo Inclinado com Halteres", "halter"]] },
      { nome: "Elevação Lateral com Halteres", equip: "halter", series: 3, reps: "15-20", descanso: 60, alvo: 0, status: "novo", biset: 1, obs: "Sobe até a linha do ombro, sem embalo.", alt: [["Elevação Lateral na Máquina", "placa"], ["Elevação Lateral no Cabo", "placa"]] },
      { nome: "Abdominal na Polia (ajoelhado)", equip: "placa", series: 3, reps: "12-15", descanso: 60, alvo: 0, status: "novo", biset: 1, obs: "Enrola o tronco (costela em direção ao quadril), quadril parado.", alt: [["Abdominal na Máquina", "placa"], ["Abdominal Supra com Anilha", "livre"]] },
    ],
  },
];
/* semana 1 começa na quarta (16/12) com perna (ele pediu): B · A · C Qua–Sex, extras no fim de semana. Búlgaro trocado pelo Leg Press Unilateral no mesmo dia (ele pediu). */
const SEMANAS_BENICIO = [
  {
    inicio: "2026-12-14", fim: "2026-12-20", meta: 3,
    treinos: { 3: "B", 4: "A", 5: "C", 6: "D", 0: "E" },
    nota: "Semana 1 começa na quarta, com perna: Qua B · Qui A · Sex C. Sábado D e domingo E são extras.",
    avisos: { A: AVISO_TESTE_BENICIO, B: AVISO_TESTE_BENICIO, C: AVISO_TESTE_BENICIO, D: AVISO_TESTE_BENICIO, E: AVISO_TESTE_BENICIO },
  },
];
const MARCOS_BENICIO = [
  { data: "2026-12-16", tipo: "ciclo", nota: "Início no ZizuFIT · programa 1: 3 essenciais (Seg A · Qua B · Sex C) + 2 extras (Ter D · Qui E). Semana 1 = teste de carga." },
  { data: "2027-01-13", tipo: "revisao", nota: "Revisão de 4 semanas com o Breno: o que foi bem, o que trocar. Tirar as fotos de novo, iguais às de 16/12 (mesmo lugar e luz)." },
];
const TREINOS_PADRAO = BENICIO ? TREINOS_BENICIO : TREINOS_BRENO;

/* ------------------------------------------- fotos e vídeos (v26)
   Fotos: free-exercise-db (github.com/yuhonas/free-exercise-db, domínio
   público), 2 fotos por exercício (começo e fim) que alternam como uma
   animação. O app guarda só o nome; a foto (~40 KB) baixa quando ele abre o
   painel e o celular guarda em cache. Onde o banco não tem o movimento, um
   vídeo escolhido do YouTube (embed liberado, sem cookies), que só carrega
   no play. `f` = pasta no banco · `v` = id do vídeo. */
const URL_FOTO = (id, n) => `https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises/${id}/${n}.jpg`;
const MIDIA = {
  "Agachamento no Hack": { f: "Hack_Squat" },
  "Agachamento no Smith": { f: "Smith_Machine_Squat" },
  "Leg Press 45°": { f: "Leg_Press" },
  "Leg Press 45° (pés altos)": { f: "Leg_Press" },
  "Afundo Reverso no Smith": { f: "Dumbbell_Rear_Lunge" },
  "Afundo com Halteres": { f: "Dumbbell_Lunges" },
  "Cadeira Extensora": { f: "Leg_Extensions" },
  "Cadeira Flexora (Sentado)": { f: "Seated_Leg_Curl" },
  "Panturrilha Sentado": { f: "Seated_Calf_Raise" },
  "Panturrilha no Leg Press": { f: "Calf_Press_On_The_Leg_Press_Machine" },
  "Abdominal na Polia (ajoelhado)": { f: "Cable_Crunch" },
  "Abdominal Supra com Anilha": { f: "Crunches" },
  "Supino Reto com Barra": { f: "Barbell_Bench_Press_-_Medium_Grip" },
  "Supino Reto no Smith": { f: "Smith_Machine_Bench_Press" },
  "Barra Fixa": { f: "Pullups" },
  "Puxada Articulada": { f: "Leverage_High_Row" },
  "Puxada Frontal na Polia": { f: "Wide-Grip_Lat_Pulldown" },
  "Supino Inclinado com Halteres": { f: "Incline_Dumbbell_Press" },
  "Supino Inclinado no Smith": { f: "Smith_Machine_Incline_Bench_Press" },
  "Remada Cavalinho": { f: "T-Bar_Row_with_Handle" },
  "Remada Baixa no Cabo": { f: "Seated_Cable_Rows" },
  "Elevação Lateral na Máquina": { f: "Side_Lateral_Raise" },
  "Elevação Lateral com Halteres": { f: "Side_Lateral_Raise" },
  "Elevação Lateral no Cabo": { f: "Cable_Seated_Lateral_Raise" },
  "Tríceps Francês na Polia (corda)": { f: "Cable_Rope_Overhead_Triceps_Extension" },
  "Rosca na Polia Baixa": { f: "Standing_Biceps_Cable_Curl" },
  "Stiff com Barra": { f: "Romanian_Deadlift" },
  "Stiff no Smith": { f: "Smith_Machine_Stiff-Legged_Deadlift" },
  "Nórdico Assistido": { f: "Natural_Glute_Ham_Raise" },
  "Hiperextensão 45° (glúteo)": { f: "Hyperextensions_Back_Extensions" },
  "Glúteo no Cabo (coice)": { f: "Glute_Kickback" },
  "Cadeira Adutora": { f: "Thigh_Adductor" },
  "Adução no Cabo": { f: "Cable_Hip_Adduction" },
  "Cadeira Abdutora": { f: "Thigh_Abductor" },
  "Panturrilha em Pé (máquina)": { f: "Standing_Calf_Raises" },
  "Panturrilha no Smith": { f: "Smith_Machine_Calf_Raise" },
  "Elevação de Pernas na Paralela": { f: "Knee_Hip_Raise_On_Parallel_Bars" },
  "Puxada Unilateral no Cabo": { f: "One_Arm_Lat_Pulldown" },
  "Supino Inclinado Articulado": { f: "Leverage_Incline_Chest_Press" },
  "Remada Unilateral com Halter (serrote)": { f: "One-Arm_Dumbbell_Row" },
  "Voador (Peck Deck)": { f: "Butterfly" },
  "Crossover na Polia": { f: "Cable_Crossover" },
  "Crucifixo com Halteres": { f: "Dumbbell_Flyes" },
  "Pullover na Polia": { f: "Straight-Arm_Pulldown" },
  "Desenvolvimento na Máquina": { f: "Machine_Shoulder_Military_Press" },
  "Desenvolvimento com Halteres": { f: "Dumbbell_Shoulder_Press" },
  "Crucifixo Invertido no Peck Deck": { f: "Reverse_Machine_Flyes" },
  "Crucifixo Invertido no Cabo": { f: "Cable_Rear_Delt_Fly" },
  "Rosca Scott": { f: "Machine_Preacher_Curls" },
  "Tríceps Testa na Polia": { f: "Cable_Lying_Triceps_Extension" },
  "Rosca Inclinada com Halteres": { f: "Incline_Dumbbell_Curl" },
  "Rosca Martelo": { f: "Hammer_Curls" },
  "Tríceps Corda na Polia": { f: "Triceps_Pushdown_-_Rope_Attachment" },
  "Rotação Externa na Polia": { f: "External_Rotation_with_Cable" },
  "Rotação Externa com Elástico": { f: "External_Rotation_with_Band" },
  "Face Pull na Polia (corda)": { f: "Face_Pull" },
  "Copenhagen (adutor)": { v: "Rwap0_j5i5A" },
  "Abdominal Prancha": { f: "Plank" },
  "Prancha Lateral": { f: "Side_Bridge" },
};

/* ------------------------------------------ rotina matinal "Acorda" (v26)
   Todo dia ao acordar, em casa, ~12 min. Mobilidade do que o handebol e a
   musculação encurtam (quadril, adutor, tornozelo, ombro de quem arremessa)
   + equilíbrio. Nada de flexão de coluna carregada logo ao acordar: o disco
   está mais hidratado de manhã (Snook et al., 1998). Alongamento mantém
   amplitude (~5 min/semana por músculo; Thomas et al., 2018); prevenção de
   lesão vem mais de força e equilíbrio (Lauersen et al., 2014).
   `etapas` = [rótulo, segundos] que o modo guiado conta com bip.
   `minima` = entra na versão de dia corrido. Ombro direito 2× (rotação
   interna menor no braço de arremesso; McClure et al., 2007). */
const ROTINA_MATINAL = [
  { id: "gato", nome: "Gato-camelo", dose: "8 lentas", m: { f: "Cat_Stretch" },
    como: "De quatro apoios. Arredonda as costas empurrando o chão, depois afunda a coluna olhando à frente. Sem forçar.",
    etapas: [["8 repetições lentas", 40]] },
  { id: "maior", nome: "Maior alongamento do mundo", dose: "4 por lado", minima: true, m: { f: "Worlds_Greatest_Stretch" },
    como: "Passo grande à frente, mãos no chão por dentro do pé da frente. Cotovelo de dentro desce até o pé, depois gira o tronco e aponta o braço para o teto, olhando a mão.",
    etapas: [["Perna esquerda à frente · 4", 30], ["Perna direita à frente · 4", 30]] },
  { id: "9090", nome: "90/90 de quadril", dose: "6 trocas + 20 s cada lado", m: { v: "m51AZSXMvEA" },
    como: "Sentado, as duas pernas dobradas a 90° (uma na frente, outra ao lado). Gira os joelhos para o outro lado sem tirar os pés do chão, tronco alto. No fim, inclina o tronco reto sobre a canela da frente e segura.",
    etapas: [["6 trocas de lado", 30], ["Segura · lado 1", 20], ["Segura · lado 2", 20]] },
  { id: "flexor", nome: "Flexor do quadril no sofá", dose: "45 s por lado", minima: true, m: { f: "Kneeling_Hip_Flexor" },
    como: "Joelho de trás no chão (almofada) colado no sofá, peito do pé apoiado no sofá, pé da frente no chão. Aperta o glúteo de trás e sobe o tronco, sem arquear a lombar.",
    etapas: [["Joelho esquerdo no chão", 45], ["Joelho direito no chão", 45]] },
  { id: "sapo", nome: "Sapo (adutor)", dose: "10 balanços + 20 s", m: { v: "kyrqj7bi5Bc" },
    como: "De quatro, joelhos bem abertos, antebraços no chão. Balança o quadril para trás e para a frente, depois segura atrás.",
    etapas: [["10 balanços", 25], ["Segura atrás", 20]] },
  { id: "posterior", nome: "Posterior em pé", dose: "30 s por lado", m: { v: "qQ26F282VRo" },
    como: "Calcanhar num degrau, perna esticada, ponta do pé para cima. Costas retas, leva o quadril para trás até puxar atrás da coxa.",
    etapas: [["Perna esquerda", 30], ["Perna direita", 30]] },
  { id: "tornozelo", nome: "Tornozelo na parede", dose: "10 por lado", minima: true, m: { v: "YCKhLjR6ZPw" },
    como: "Em afundo, pé a ~10 cm da parede. Leva o joelho até tocar a parede sem tirar o calcanhar do chão. Ficou fácil, afasta o pé.",
    etapas: [["Pé esquerdo · 10", 30], ["Pé direito · 10", 30]] },
  { id: "ombro", nome: "Ombro cruzado", dose: "30 s por lado, 2× no direito", minima: true, m: { f: "Shoulder_Stretch" },
    como: "Braço reto na altura do ombro cruza o peito, a outra mão puxa pelo cotovelo. Ombro baixo, longe da orelha.",
    etapas: [["Ombro direito", 30], ["Ombro esquerdo", 30], ["Ombro direito de novo", 30]] },
  { id: "peitoral", nome: "Peitoral na porta", dose: "30 s por lado", minima: true, m: { v: "O8rJw_TmC1Y" },
    como: "Antebraço apoiado no batente, cotovelo na altura do ombro. Dá um passo à frente e gira o tronco para o lado oposto até alongar o peito. Ombro longe da orelha.",
    etapas: [["Braço esquerdo", 30], ["Braço direito", 30]] },
  { id: "parede", nome: "Deslizamento na parede", dose: "10 lentas", m: { v: "i_0zLUcE-zk" },
    como: "Costas, cabeça e glúteo na parede, braços em “W” encostados. Sobe até o “Y” sem desencostar e sem arquear a lombar.",
    etapas: [["10 repetições lentas", 40]] },
  { id: "equilibrio", nome: "Equilíbrio em 1 pé", dose: "30 s por perna", minima: true,
    como: "Descalço, joelho levemente dobrado. Fácil? Olhos fechados. Dá para fazer escovando os dentes.",
    etapas: [["Perna esquerda", 30], ["Perna direita", 30]] },
];
const PREP_MATINAL = 6, TROCA_MATINAL = 4;
/* etapas do modo guiado: prepara → faz (→ troca → faz) por item */
function etapasMatinal(itens) {
  const xs = [];
  itens.forEach((it, k) => {
    xs.push({ tipo: "prep", seg: k ? PREP_MATINAL : PREP_MATINAL + 2, item: it.id, rotulo: "Prepare" });
    it.etapas.forEach(([rotulo, seg], j) => {
      if (j) xs.push({ tipo: "troca", seg: TROCA_MATINAL, item: it.id, rotulo: "Troque" });
      xs.push({ tipo: "faz", seg, item: it.id, rotulo });
    });
  });
  return xs;
}
const minutosMatinal = (itens) => Math.round(etapasMatinal(itens).reduce((n, e) => n + e.seg, 0) / 60);

/* par do bi-set (ou null) */
const parceiroBiset = (treino, ex) =>
  (ex?.biset ? treino.exercicios.find((e) => e.biset === ex.biset && e.nome !== ex.nome) : null) || null;

/* Exercícios que mudaram de nome — o histórico é renomeado na migração */
const RENOMEAR_EXERCICIOS = BENICIO ? {} : {
  "Supino Reto na Máquina (Hack)": "Supino Reto com Barra",
};
/* Renomeia só as séries desses dias: em 18/11 e 24/11 ele fez o Afundo
   Reverso no Smith (carga por lado) lançando no card do Búlgaro. */
const RENOMEAR_POR_DATA = BENICIO ? [] : [
  { de: "Agachamento Búlgaro", para: "Afundo Reverso no Smith", datas: ["2026-11-18", "2026-11-24"] },
];

/* Histórico importado do chat. Formato: [data, treino, exercício, [[reps, carga], ...]] */
const HISTORICO_IMPORTADO = BENICIO ? [] : [
  ["2026-07-27", "A", "Puxada Frontal na Polia", [[10, 45], [10, 45], [9, 45], [8, 45]]],
  ["2026-07-27", "A", "Remada Curvada c/ Halteres", [[10, 20], [10, 20], [9, 20]]],
  ["2026-07-27", "A", "Remada Baixa no Cabo", [[12, 45], [12, 45], [10, 45]]],
  ["2026-07-27", "A", "Rosca Direta (Barra W)", [[10, 8], [9, 8], [8, 8]]],
  ["2026-07-27", "A", "Rosca Martelo", [[12, 8], [10, 8], [8, 8]]],
  ["2026-07-27", "A", "Abdominal Prancha", [[45, 0], [45, 0], [45, 0]]],

  ["2026-07-28", "B", "Supino Reto com Barra", [[8, 25], [8, 25], [8, 25], [6, 25]]],
  ["2026-07-28", "B", "Supino Inclinado com Halteres", [[10, 18], [10, 18], [10, 18]]],
  ["2026-07-28", "B", "Crossover na Polia", [[15, 10], [15, 10], [15, 10]]],
  ["2026-07-28", "B", "Desenvolvimento com Halteres", [[10, 14], [10, 14], [8, 14]]],
  ["2026-07-28", "B", "Tríceps Testa na Polia", [[12, 25], [12, 25], [12, 25]]],
  ["2026-07-28", "B", "Tríceps Corda na Polia", [[15, 20], [14, 20], [13, 20]]],

  ["2026-08-03", "A", "Puxada Frontal na Polia", [[10, 50], [10, 50], [9, 50], [8, 50]]],
  ["2026-08-03", "A", "Remada Curvada c/ Halteres", [[10, 20], [10, 20], [10, 20]]],
  ["2026-08-03", "A", "Remada Baixa no Cabo", [[12, 45], [12, 45], [11, 45]]],
  ["2026-08-03", "A", "Rosca Direta (Barra W)", [[12, 7], [11, 7], [10, 7]]],
  ["2026-08-03", "A", "Rosca Martelo", [[12, 6], [12, 6], [11, 6]]],
  ["2026-08-03", "A", "Abdominal Prancha", [[50, 0], [50, 0], [50, 0]]],

  ["2026-08-05", "C", "Elevação Lateral com Halteres", [[12, 9], [12, 9], [12, 9], [10, 9]]],
  ["2026-08-05", "C", "Crucifixo Invertido com Halteres", [[15, 5], [14, 5], [13, 5], [12, 5]]],
  ["2026-08-05", "C", "Encolhimento de Ombros", [[12, 24], [12, 24], [12, 24], [12, 24]]],

  ["2026-08-11", "B", "Supino Reto com Barra", [[8, 25], [8, 25], [8, 25], [6, 25]]],
  ["2026-08-11", "B", "Supino Inclinado com Halteres", [[10, 18], [10, 18], [10, 18]]],
  ["2026-08-11", "B", "Crossover na Polia", [[15, 10], [15, 10], [15, 10]]],
  ["2026-08-11", "B", "Desenvolvimento com Halteres", [[10, 14], [10, 14], [8, 14]]],
  ["2026-08-11", "B", "Tríceps Testa na Polia", [[12, 25], [12, 25], [12, 25]]],
  ["2026-08-11", "B", "Tríceps Corda na Polia", [[15, 20], [14, 20], [13, 20]]],

  ["2026-08-17", "A", "Puxada Frontal na Polia", [[10, 55], [10, 55], [8, 55], [7, 55]]],
  ["2026-08-17", "A", "Remada Curvada c/ Halteres", [[10, 20], [10, 20], [10, 20]]],
  ["2026-08-17", "A", "Remada Baixa no Cabo", [[12, 45], [12, 45], [12, 45]]],
  ["2026-08-17", "A", "Rosca Direta (Barra W)", [[12, 5], [12, 5], [12, 5]]],
  ["2026-08-17", "A", "Rosca Martelo", [[12, 6], [12, 6], [12, 6]]],
  ["2026-08-17", "A", "Abdominal Prancha", [[50, 0], [50, 0], [50, 0]]],
];

const MARCOS_IMPORTADOS = BENICIO ? [] : [
  { data: "2026-07-27", tipo: "ciclo", nota: "Início do acompanhamento — split ABCDE ajustado ao handebol" },
  { data: "2026-08-17", tipo: "pr", nota: "Puxada Frontal 55 kg (11 anilhas)" },
  { data: "2026-09-08", tipo: "ciclo", nota: "Novo ciclo — divisão Superior/Inferior baseada em evidência (frequência 2x/semana por grupo muscular)" },
];

/* fotos do corpo a cada 4 semanas, sempre domingo de manhã (mesmo dia da cintura) */
const PROTOCOLO_FOTOS = "De manhã, em jejum, depois do banheiro. Mesmo lugar e mesma luz, celular em pé na altura do umbigo a 2–2,5 m, timer de 10 s, sem camisa, relaxado: frente, frente abrindo a dorsal, lado direito, costas, costas abrindo a dorsal. Salvar em ZIZUFIT › fotos-corpo › pasta da data.";
/* marcos do programa atual — entram na migração (substituem marcos de revisão antigos) */
const MARCOS_PROGRAMA = BENICIO ? MARCOS_BENICIO : [
  { data: "2026-10-26", tipo: "ciclo", nota: "Programa v5 — hipertrofia e força. Seg e qua essenciais (corpo todo); ter, qui e sex complementam." },
  { data: "2026-11-09", tipo: "ciclo", nota: "Programa v6 — recomposição. Seg/qua/sex corpo todo (~55 min) + 20–25 min de aeróbico zona 2; fim de semana: aeróbico longo e reposição. Prevenção para a quadra: saltos, nórdico, Copenhagen." },
  { data: "2026-11-10", tipo: "ciclo", nota: "Academia de segunda a sexta: A, B e C (seg/qua/sex) essenciais; D e E (ter/qui) extras; sábado e domingo opcionais. Bi-sets com um descanso por rodada; bike depois de todo treino." },
  { data: "2026-11-14", tipo: "revisao", nota: "Reformular o programa inteiro com o Claude (não está do jeito que o Breno quer) — exportar backup antes." },
  { data: "2026-11-28", tipo: "revisao", nota: "Férias da faculdade (sem handebol até o ano que vem) — exportar backup e pedir ao Claude o plano de férias." },
  { data: "2026-12-01", tipo: "ciclo", nota: "Férias · Bloco 1 (hipertrofia, estética): 5 treinos — Sup A · Inf A · Ombros + Braços · Sup B · Inf B. Cada músculo 2×/semana, bike zona 2 depois de todo treino e tiros na quarta. RIR 3 → 0–1 em 4 semanas." },
  { data: "2026-12-07", tipo: "ciclo", nota: "Programa v14: exercícios novos, perna na segunda, sexta de ombro + braço, +1 série só do lado esquerdo na dorsal, rotina Acorda toda manhã. Fotos base do corpo tiradas hoje." },
  { data: "2026-12-21", tipo: "ciclo", nota: "Programa v15: Mesa Flexora no lugar do Nórdico, Panturrilha no Smith, Elevação Lateral com Halteres no Superior A. Barra fixa com a ajuda da máquina registrada." },
  { data: "2027-01-03", tipo: "fotos", nota: `Fotos do corpo #2 (4 semanas). ${PROTOCOLO_FOTOS}` },
  { data: "2027-01-04", tipo: "revisao", nota: "Montar o Bloco 2 com o Claude (hipertrofia pesada + saltos, esteira na quinta, tiros de handebol) — exportar backup e mandar as fotos de 03/01 antes." },
  { data: "2027-01-31", tipo: "fotos", nota: `Fotos do corpo #3 (fim do Bloco 2). ${PROTOCOLO_FOTOS}` },
  { data: "2027-02-01", tipo: "revisao", nota: "Volta das aulas e do handebol: treino de temporada (4×/semana) — refazer com o Claude." },
  { data: "2027-02-28", tipo: "fotos", nota: `Fotos do corpo #4 (antes do polimento). ${PROTOCOLO_FOTOS}` },
  { data: "2027-03-09", tipo: "deload", nota: "Polimento para o campeonato: séries −40–50%, carga mantida." },
  { data: "2027-03-19", tipo: "ciclo", nota: "Campeonato de handebol (19–26/03)." },
];
const MARCOS_REMOVIDOS = BENICIO ? [] : ["2026-10-27", "2026-10-19", "2026-12-07", "2026-12-14", "2026-12-28", "2026-12-29"];

/* semana de retorno depois de 3 semanas sem academia (só handebol) */
const RETORNO = {
  inicio: "2026-10-26", fim: "2026-11-01", fator: 0.9,
  txt: "Semana de retorno: use ~90% da última carga (já vem preenchido) e termine as séries com 2–3 reps sobrando. Se sair fácil, suba no treino seguinte.",
};

/* handebol numa semana normal (dias no formato getDay: 0 = domingo) */
/* férias: sem handebol até fevereiro (antes: terça e quinta, 22h) */
const HANDEBOL_PADRAO = { dias: [], hora: "" };

/* Semanas com agenda diferente da normal. `handebol` troca dias/horário da
   quadra; `treinos` diz qual treino cai em cada dia (treino que não aparece
   fica de fora da semana); `reserva` é o plano B: nesse dia, se o treino
   indicado ainda não foi feito na semana, ele passa na frente; `avisos`
   troca o aviso do treino só nessa semana; `trocas` muda nome/duração/
   exercícios de um treino só nessa semana (não é salvo no programa);
   `cardio` troca o cardio de um dia (null = sem cardio); `meta` = dias de
   academia que valem na semana (padrão 5). */
/* protocolo dos tiros na bike (o cronômetro monta as etapas pelo campo `tiros`) */
const NOTA_TIROS = "tiros: 5 leve + 6×(20 s forte + 100 s leve) + 5 leve";
const NOTA_TIROS_8 = "tiros: 5 leve + 8×(20 s forte + 100 s leve) + 5 leve";
/* muda campos de exercícios pelo nome, só na semana: { "Mesa Flexora": { series: 2, reps: "8" } } */
const ajustarTreino = (id, mudancas) => ({
  exercicios: TREINOS_BRENO.find((t) => t.id === id).exercicios
    .map((e) => (mudancas[e.nome] ? { ...e, ...mudancas[e.nome] } : e)),
});
/* pega um exercício de outro treino para usar só na semana */
const exercicioDe = (id, nome, mudancas = {}) => ({
  ...TREINOS_BRENO.find((t) => t.id === id).exercicios.find((e) => e.nome === nome), ...mudancas,
});
/* deload: metade das séries (arredonda para cima), mesma carga; o lado extra continua */
const metadeDasSeries = (id, mudancas = {}) => ({
  exercicios: TREINOS_BRENO.find((t) => t.id === id).exercicios.map((e) => {
    const base = e.ladoExtra ? e.series - 1 : e.series;
    return { ...e, series: Math.ceil(base / 2) + (e.ladoExtra ? 1 : 0), ...(mudancas[e.nome] || {}) };
  }),
});
const COPENHAGEN_JOELHO = { alerta: "Nesta semana: JOELHO no banco (versão mais fácil).", obs: "Quadril alto, corpo reto da cabeça ao joelho." };
const SEMANAS_BRENO = [
  {
    inicio: "2026-12-28", fim: "2027-01-03",
    /* 27/12: era deload; virou semana cheia. Na semana 4 ele fez D, A e E
       (seg–qua) e parou no dia 23; no Bloco 1 fez 14 dos 20 treinos, as cargas
       subindo e ele diz que está descansado: não há fadiga para tirar (e 1
       semana parado não melhora hipertrofia e custa força: Coleman et al.,
       2024, PeerJ 12:e16777). Academia de segunda a quinta (sexta é 01/01).
       Ordem: primeiro o que está há mais tempo parado (B 17/12, C 18/12), e
       superior/inferior alternados = 48 h entre treinos parecidos. A na quinta:
       se a academia fechar cedo no dia 31, é o que menos falta faz (o C já tem
       leg press) e volta na segunda 04/01. O E (feito 23/12) sai; ombro
       posterior e braço dele entram no D. Tiros na segunda: perna descansada. */
    treinos: { 1: "B", 2: "C", 3: "D", 4: "A" },
    meta: 4,
    cardio: {
      1: { tipo: "bike", min: 22, tiros: 6, nota: NOTA_TIROS },
      2: { tipo: "bike", min: 15, nota: "leve · perna hoje" },
      3: { tipo: "bike", min: 30 },
      4: { tipo: "bike", min: 15, nota: "leve · perna hoje" },
      5: null,
    },
    nota: "4 treinos cheios, sem deload: Seg Superior A · Ter Inferior B · Qua Superior B + braço · Qui Inferior A. Compostos com 1–2 reps sobrando, isolados 0–1. Quinta é 31/12: confira o horário da academia.",
    avisos: {
      B: "11 dias sem este treino: compostos com 1–2 reps sobrando, isolados 0–1. Depois, 6 tiros na bike.",
      C: "11 dias sem este treino: 2 reps sobrando no Stiff, 1–2 no resto.",
      D: "Compostos com 1–2 reps sobrando, isolados 0–1. Comece pelo ESQUERDO. No fim, ombro posterior e braço (não tem treino na sexta).",
      A: "Compostos com 1–2 reps sobrando, isolados 0–1. Dia 31: confira o horário. Se não der, pule: ele volta na segunda.",
    },
    trocas: {
      B: ajustarTreino("B", { "Elevação Lateral com Halteres": { series: 4 } }),
      C: ajustarTreino("C", { "Leg Press 45° (pés altos)": { alerta: "Em 18/12 a carga ainda estava leve. Se sobrarem mais de 3 reps com 44, vá a 50 ou mais na 2ª série." } }),
      D: {
        nome: "Superior B · Dorsal + Peito + Braço", duracao: "~70 min + 30 bike",
        exercicios: [
          ...ajustarTreino("D", {
            "Pullover na Polia": { series: 2 },
            "Elevação Lateral com Halteres": { series: 4, descanso: 90, biset: 1 },
          }).exercicios,
          exercicioDe("E", "Crucifixo Invertido no Peck Deck", { biset: 1 }),
          exercicioDe("E", "Rosca Inclinada com Halteres", { series: 2, biset: 2 }),
          exercicioDe("E", "Tríceps Corda na Polia", { series: 2, biset: 2 }),
        ],
      },
    },
  },
  {
    inicio: "2026-12-21", fim: "2026-12-27",
    /* semana 4 do Bloco 1. 21/12: na semana 3 ele fez A, B e C (qua–sex) e
       faltaram D e E; treina de segunda a sexta. Ordem: primeiro o que está há
       mais tempo parado (D 10/12, E 03/12), pernas separadas por 48 h, e o B
       (o mais recente, 17/12) na sexta, que é Natal — se a academia fechar, é o
       que menos faz falta. Tiros na sexta, longe das pernas pesadas. Copenhagen
       começa pelo joelho: ele ainda não fez nenhum. */
    treinos: { 1: "D", 2: "A", 3: "E", 4: "C", 5: "B" },
    meta: 5,
    cardio: {
      1: { tipo: "bike", min: 30 },
      2: { tipo: "bike", min: 15, nota: "leve · perna hoje" },
      3: { tipo: "bike", min: 30 },
      4: { tipo: "bike", min: 15, nota: "leve · perna hoje" },
      5: { tipo: "bike", min: 26, tiros: 8, nota: NOTA_TIROS_8 },
    },
    nota: "Semana 4: Seg Superior B · Ter Inferior A · Qua Ombros + Braços · Qui Inferior B · Sex Superior A. Compostos com 1 rep sobrando, isolados 0–1. Sexta é Natal: se a academia fechar, faça no sábado ou pule — não é dívida.",
    avisos: {
      D: "Compostos com 1 rep sobrando, isolados 0–1. +1 série na Elevação Lateral. Comece pelo ESQUERDO.",
      A: "Compostos com 1 rep sobrando, isolados 0–1.",
      E: "1–2 reps sobrando: faz tempo que este treino não aparece. Copenhagen com o JOELHO no banco.",
      C: "Compostos com 1 rep sobrando, isolados 0–1. Véspera de Natal: confira o horário da academia.",
      B: "Compostos com 1 rep sobrando, isolados 0–1. +1 série na Elevação Lateral. Depois, 8 tiros.",
    },
    trocas: {
      B: ajustarTreino("B", { "Elevação Lateral com Halteres": { series: 4 } }),
      D: ajustarTreino("D", { "Elevação Lateral com Halteres": { series: 4 } }),
      E: ajustarTreino("E", { "Copenhagen (adutor)": { ...COPENHAGEN_JOELHO, reps: "15-20 s cada lado", tempo: { seg: 20, lados: 2 } } }),
    },
  },
  {
    inicio: "2026-12-14", fim: "2026-12-20",
    /* semana 3 do Bloco 1. 15/12: ele não treinou seg/ter (viagem 11–14/12,
       achou que ia na terça) e escolheu quarta a domingo: a ordem normal
       desliza 2 dias (A qua … E dom), o sábado e o domingo contam na meta.
       Sup B → Ombros+Braços em dias seguidos já é assim no programa normal. */
    treinos: { 3: "A", 4: "B", 5: "C", 6: "D", 0: "E" },
    meta: 5,
    cardio: {
      1: null,
      2: null,
      3: { tipo: "bike", min: 15, nota: "leve · perna hoje" },
      4: { tipo: "bike", min: 30 },
      5: { tipo: "bike", min: 15, nota: "leve · perna hoje" },
      6: { tipo: "bike", min: 30 },
      0: { tipo: "bike", min: 22, tiros: 6, nota: NOTA_TIROS },
    },
    nota: "Semana 3 de quarta a domingo: Qua Inferior A · Qui Superior A · Sex Inferior B · Sáb Superior B · Dom Ombros + Braços. 1–2 reps sobrando. +1 série na Elevação Lateral (qui e sáb). Nórdico 2×5.",
    avisos: {
      A: "Semana 3: 1–2 reps sobrando. Primeiro treino depois de 5 dias parado: aqueça bem.",
      B: "Semana 3: 1–2 reps sobrando. +1 série na Elevação Lateral. Barra fixa: repita o teste.",
      C: "Semana 3: 1–2 reps sobrando. Nórdico 2×5.",
      D: "Semana 3: 1–2 reps sobrando. +1 série na Elevação Lateral. Comece pelo ESQUERDO.",
      E: "Semana 3: 1–2 reps sobrando. Copenhagen ainda com o JOELHO no banco. Depois, tiros na bike.",
    },
    trocas: {
      B: ajustarTreino("B", { "Elevação Lateral com Halteres": { series: 4 } }),
      D: ajustarTreino("D", { "Elevação Lateral com Halteres": { series: 4 } }),
      E: ajustarTreino("E", { "Copenhagen (adutor)": { ...COPENHAGEN_JOELHO, reps: "20-25 s cada lado", tempo: { seg: 20, lados: 2 } } }),
    },
  },
  {
    inicio: "2026-12-07", fim: "2026-12-13",
    /* 07/12: programa v14 começa já na semana 2 do Bloco 1 (RIR 2). Ele
       perdeu o Inf B no sábado (05/12): a semana começa por ele (posterior é
       o que está há mais tempo sem treino) e o Inf A vai para quarta. O
       programa novo já tem mais séries que o antigo — cobre o "+1 série"
       que estava planejado. */
    treinos: { 1: "C", 2: "B", 3: "A", 4: "D", 5: "E", 0: "G" },
    meta: 5,
    nota: "Semana 2: 2 reps sobrando. Seg Inferior B (o que faltou) · Ter Superior A · Qua Inferior A · Qui Superior B · Sex Ombros + Braços.",
    avisos: {
      C: "Semana 2: 2 reps sobrando. Nórdico 2×4, bem devagar. Exercício novo: ache a carga na 1ª série.",
      B: "Semana 2: 2 reps sobrando. Barra fixa = teste (aviso no exercício).",
      A: "Semana 2: 2 reps sobrando. Hack é novo: ache a carga na 1ª série. Segunda teve perna: aqueça bem.",
      D: "Semana 2: 2 reps sobrando. Unilaterais: comece pelo ESQUERDO.",
      E: "Semana 2: 2 reps sobrando. Copenhagen com o JOELHO no banco. Depois, tiros na bike.",
    },
    trocas: {
      E: ajustarTreino("E", { "Copenhagen (adutor)": { ...COPENHAGEN_JOELHO, reps: "15-20 s cada lado", tempo: { seg: 15, lados: 2 } } }),
    },
  },
  {
    inicio: "2026-11-30", fim: "2026-12-06",
    /* 01/12: 1ª semana das férias começou na terça — os 5 treinos vão de
       terça a sábado (o sábado vale na meta). RIR 3: ele vem de ~2 treinos
       por semana em novembro. */
    treinos: { 2: "A", 3: "B", 4: "C", 5: "D", 6: "E", 0: "G" },
    meta: 5,
    cardio: {
      1: null,
      2: { tipo: "bike", min: 20 },
      3: { tipo: "bike", min: 20 },
      4: { tipo: "bike", min: 25, tiros: 6, nota: NOTA_TIROS },
      5: { tipo: "bike", min: 20 },
      6: { tipo: "bike", min: 25 },
    },
    nota: "Semana 1 das férias (começou na terça): Ter Sup A · Qua Inf A · Qui Ombros + Braços · Sex Sup B · Sáb Inf B. Pare com 3 reps sobrando em todas as séries.",
    avisos: {
      A: "Semana 1: 3 reps sobrando em todas as séries — você vem de ~2 treinos por semana. Aparelho novo: série de teste e anote a carga.",
      B: "Semana 1: 3 reps sobrando em todas as séries. Extensora é nova: ache a carga na 1ª série.",
      C: "Semana 1: 3 reps sobrando. Depois, tiros na bike: 6×(20 s forte + 100 s leve).",
      D: "Semana 1: 3 reps sobrando. Unilaterais: comece pela dorsal menor e faça no outro lado as mesmas reps.",
      E: "Semana 1: 3 reps sobrando. Último treino da semana — domingo é descanso.",
    },
  },
  {
    inicio: "2026-11-23", fim: "2026-11-29",
    /* 24/11: semana de 3 treinos. Segunda ficou sem treino; ele fez o B na
       terça (o que tem menos perna, handebol à noite), A na quarta e C na
       sexta (perna pesada, recupera no fim de semana). D e E ficam de fora.
       Férias a partir de 29/11. */
    treinos: { 2: "B", 3: "A", 5: "C", 6: "F", 0: "G" },
    meta: 3,
    cardio: { 1: null, 4: null },
    nota: "Semana de 3 treinos: Ter B · Qua A · Sex C. Extras D e E fora. Fim de semana opcional — e dia 28 tem a revisão para as férias.",
    avisos: {
      B: "Handebol hoje à noite: no afundo pare com 2 reps sobrando. Superior pode ir a 1 rep da falha.",
      A: "Amanhã tem handebol: na perna, pare com 2 reps sobrando. Superior pode ir a 1 rep da falha.",
      C: "Último treino da semana: perna pode ir a 1–2 reps da falha, recupera no fim de semana.",
    },
  },
  {
    inicio: "2026-11-16", fim: "2026-11-22",
    /* 16/11: academia só seg–qui (sexta 20/11 é feriado), formatura na quinta
       à noite, handebol só na terça às 20h30 (quinta não tem). Os 3 essenciais
       ficam inteiros: A seg, B qua e C na quinta, que vira o "dia de sexta"
       (perna mais pesada, recupera no feriado + fim de semana). Terça = D
       com o peito/ombro posterior do E, que sai da semana. Nórdico ainda fora
       (ele não sabe fazer): Flexora com descida lenta no lugar. */
    handebol: { dias: [2], hora: "20h30" },
    treinos: { 1: "A", 2: "D", 3: "B", 4: "C", 6: "F", 0: "G" },
    meta: 4,
    cardio: {
      2: { tipo: "bike", min: 15, nota: "bem leve · handebol 20h30" },
      4: { tipo: "bike", min: 20, nota: "sem handebol · se o tempo apertar, corte a bike" },
      5: null,
    },
    nota: "Semana de 4 dias (sexta é feriado): Seg A · Ter D+ sem perna, handebol 20h30 · Qua B · Qui C, a perna pesada, antes da formatura. Fim de semana opcional.",
    avisos: {
      A: "Amanhã tem handebol às 20h30: na perna, pare com 2 reps sobrando. Superior pode ir a 1 rep da falha.",
      D: "Handebol às 20h30: nada de perna, 2–3 reps sobrando e nada de falha na pegada. Termine até umas 18h.",
      B: "Sem handebol amanhã, mas amanhã é o C (perna pesada): no búlgaro deixe 2 reps sobrando. Superior pode ir a 1 rep da falha.",
      C: "Último treino da semana: perna pode ir a 1–2 reps da falha, a dor cai no feriado. Formatura à noite: se apertar, corte a bike, não o treino.",
      F: "Opcional: só se tiver vontade. Quinta teve perna pesada, então aqui é leve, 2–3 reps sobrando.",
    },
    trocas: {
      D: {
        nome: "Extra D+ · Braço + Ombro + Peito", duracao: "~40 min + 15 bike",
        exercicios: [
          { nome: "Rotação Externa na Polia", equip: "placa", series: 2, reps: "12-15", descanso: 45, alvo: 5, status: "novo", biset: 1, obs: "Reps para cada braço. Cotovelo colado, bem leve." },
          { nome: "Face Pull na Polia (corda)", equip: "placa", series: 2, reps: "12-15", descanso: 45, alvo: 15, status: "novo", biset: 1, obs: "Corda até a testa, cotovelos altos." },
          { nome: "Voador (Peck Deck)", equip: "placa", series: 3, reps: "12-15", descanso: 60, alvo: 30, status: "novo", biset: 2, obs: "2–3 reps sobrando: amanhã tem supino inclinado." },
          { nome: "Crucifixo Invertido no Peck Deck", equip: "placa", series: 3, reps: "15-20", descanso: 60, alvo: 20, status: "novo", biset: 2, obs: "De frente para o aparelho." },
          { nome: "Rosca Direta (Barra W)", equip: "anilha", series: 3, reps: "10-12", descanso: 60, alvo: 9, status: "manter", biset: 3, obs: "Sem falha: a mão precisa estar boa na quadra." },
          { nome: "Tríceps Corda na Polia", equip: "placa", series: 3, reps: "12-15", descanso: 60, alvo: 25, status: "manter", biset: 3, obs: "Abra a corda no fim." },
          { nome: "Abdominal na Polia (ajoelhado)", equip: "placa", series: 3, reps: "12-15", descanso: 45, alvo: 30, status: "novo", biset: 4, obs: "Enrole o tronco, quadril parado." },
          { nome: "Prancha Lateral", equip: "corpo", series: 2, reps: "30-45 s cada lado", descanso: 45, alvo: 0, status: "novo", biset: 4 },
        ],
      },
      C: {
        duracao: "~50 min + 20 bike",
        exercicios: [
          { nome: "Leg Press 45°", equip: "anilha", series: 3, reps: "8-12", descanso: 150, alvo: 70, status: "manter", obs: "Joelho a ~90°, quadril sem sair do banco." },
          { nome: "Stiff com Halteres", equip: "halter", series: 3, reps: "8-10", descanso: 120, alvo: 24, status: "manter", obs: "Costas neutras. Feche 3×10 e vá para 26." },
          { nome: "Remada Curvada c/ Halteres", equip: "halter", series: 3, reps: "8-10", descanso: 90, alvo: 22, status: "manter", biset: 1, obs: "Peito apoiado no banco inclinado." },
          { nome: "Crossover na Polia", equip: "placa", series: 3, reps: "10-15", descanso: 90, alvo: 15, status: "manter", biset: 1, obs: "Fique em 15 até fechar 3×15." },
          { nome: "Cadeira Flexora (Sentado)", equip: "placa", series: 3, reps: "8-10", descanso: 90, alvo: 30, status: "novo", obs: "Descida em 3–4 s. Está no lugar do Nórdico." },
          { nome: "Copenhagen (adutor)", equip: "corpo", series: 2, reps: "20-30 s cada lado", descanso: 45, alvo: 0, status: "novo", obs: "Joelho no banco = mais fácil; pé = mais difícil." },
          { nome: "Rosca Martelo", equip: "halter", series: 3, reps: "10-12", descanso: 60, alvo: 12, status: "manter", biset: 2 },
          { nome: "Elevação Lateral no Cabo", equip: "placa", series: 3, reps: "12-15", descanso: 60, alvo: 10, status: "manter", biset: 2, obs: "Cabo passando pela frente do corpo." },
        ],
      },
    },
  },
  {
    inicio: "2026-11-09", fim: "2026-11-15",
    feitosFora: { A: "2026-11-09" }, /* o A de segunda foi feito no plano anterior: conta como feito mesmo sem registro no app */
    /* 12/11: ele fez A, B e C seg/ter/qua e pulou o Nórdico (não sabe fazer).
       Fechamento: Qui E (sem perna, handebol 22h) e Sex D com Elevação Lateral
       (ombro lateral estava em ~7,5 séries na semana) e Flexora com descida
       lenta no lugar do Nórdico (posterior tinha só 6 séries). */
    treinos: { 1: "A", 2: "B", 3: "C", 4: "E", 5: "D", 6: "F", 0: "G" },
    nota: "Semana diferente: A, B e C já foram (seg, ter, qua). Qui E · Sex D com Elevação Lateral e Flexora no lugar do Nórdico que ficou de fora. Sábado e domingo opcionais. No fim de semana a gente reformula o programa — exporte o backup antes.",
    avisos: {
      E: "Handebol às 22h: nada de perna. No Voador deixe 2–3 reps sobrando, o peito já treinou ter e qua. Ontem teve perna pesada: aqueça bem os sprints na quadra.",
      D: "Sexta sem handebol, fecha a semana. A Flexora repõe o Nórdico: desça em 3–4 s e deixe 2 reps sobrando. Coxa doendo ou “puxando” do jogo? Pule a Flexora.",
    },
    trocas: {
      D: {
        nome: "Extra D+ · Braço + Ombro + Posterior", duracao: "~40 min + 25–30 bike",
        exercicios: [
          { nome: "Rotação Externa na Polia", equip: "placa", series: 2, reps: "12-15", descanso: 45, alvo: 5, status: "novo", biset: 1, obs: "Reps para cada braço. Cotovelo colado, bem leve." },
          { nome: "Face Pull na Polia (corda)", equip: "placa", series: 2, reps: "12-15", descanso: 45, alvo: 15, status: "novo", biset: 1, obs: "Corda até a testa, cotovelos altos." },
          { nome: "Rosca Direta (Barra W)", equip: "anilha", series: 3, reps: "10-12", descanso: 60, alvo: 9, status: "manter", biset: 2 },
          { nome: "Tríceps Corda na Polia", equip: "placa", series: 3, reps: "12-15", descanso: 60, alvo: 25, status: "manter", biset: 2, obs: "Abra a corda no fim." },
          { nome: "Elevação Lateral com Halteres", equip: "halter", series: 3, reps: "12-15", descanso: 60, alvo: 10, status: "manter", biset: 3, obs: "Fique em 10 até fechar 3×15." },
          { nome: "Abdominal na Polia (ajoelhado)", equip: "placa", series: 3, reps: "12-15", descanso: 60, alvo: 30, status: "novo", biset: 3, obs: "Enrole o tronco, quadril parado." },
          { nome: "Cadeira Flexora (Sentado)", equip: "placa", series: 3, reps: "8-10", descanso: 90, alvo: 30, status: "novo", obs: "Descida em 3–4 s, 2 reps sobrando. Repõe o Nórdico." },
        ],
      },
    },
  },
  { inicio: "2026-10-19", fim: "2026-10-25", handebol: { dias: [], hora: "" } },
  {
    inicio: "2026-10-26", fim: "2026-11-01",
    handebol: { dias: [1, 4], hora: "19h" },
    treinos: { 1: "B", 2: "A", 3: "D", 5: "C" },
    reserva: { 3: "A", 4: "D" },
    nota: "Handebol na segunda e na quinta (19h–20h30). A perna saiu dos dias de quadra: B na segunda, A na terça, D na quarta, C na sexta. O E fica de fora nesta semana de retorno. Se terça não der, o A passa para a quarta e o D para a quinta, antes do handebol.",
    avisos: {
      B: "Handebol hoje às 19h: treino curto e sem perna. Termine até umas 16h e deixe 1–2 reps sobrando em cada série.",
      A: "Primeiro treino de perna depois de 3 semanas: ~90% da carga e 2–3 reps sobrando. Handebol só na quinta, a perna tem tempo de recuperar.",
      D: "Treino curto e sem perna. Se for hoje (quinta), handebol às 19h: evite falha nos exercícios de pegada para não chegar na quadra com a mão cansada.",
      C: "Dia mais longe do handebol nesta semana: é a perna mais pesada. Ainda é semana de retorno, então pare com 2 reps sobrando.",
    },
  },
];

const SEMANAS_ESPECIAIS = BENICIO ? SEMANAS_BENICIO : SEMANAS_BRENO;

const TIPOS_MARCO = [
  { id: "ciclo", label: "Novo ciclo", cor: "#1E5BC6" },
  { id: "deload", label: "Deload", cor: "#E8B417" },
  { id: "pr", label: "PR", cor: "#D42D2D" },
  { id: "revisao", label: "Revisão do treino", cor: "#8A63D2" },
  { id: "fotos", label: "Fotos do corpo", cor: "#0E9F9A" },
  { id: "creatina", label: "Creatina", cor: "#F08C2E" },
];

/* Aquecimento: geral curto (temperatura) + dinâmico + séries de aproximação.
   Alongamento estático longo (≥60 s por músculo) antes do treino tira um
   pouco de força (Behm et al., 2016), então fica de fora. O bloco de ombro
   segue a ideia do programa OSTRC, que reduziu problemas de ombro em
   jogadores de handebol (Andersson et al., 2017). */
const AQUECIMENTOS = {
  /* Benício (v31): sem bike obrigatória (ele não faz aeróbico) — só esquentar */
  bSup: {
    titulo: "Aquecimento · peito + costas", duracao: "~6 min",
    itens: [
      { nome: "Esquentar", detalhe: "3 min de bike ou esteira bem leve (ou 30 polichinelos)" },
      { nome: "Ombro", detalhe: "Rotação externa na polia bem leve, 1×15 por braço + face pull leve, 1×15" },
      { nome: "Aproximação", aprox: [[0, [[10, 0.5], [5, 0.75]]]] },
    ],
  },
  bInf: {
    titulo: "Aquecimento · pernas (cuidando da lombar)", duracao: "~7 min",
    itens: [
      { nome: "Esquentar", detalhe: "3 min de bike ou esteira bem leve (ou 30 polichinelos)" },
      { nome: "Lombar e quadril", detalhe: "Gato-camelo 8× devagar (de quatro: arredonda e depois afunda as costas) + 10 pontes de glúteo no chão" },
      { nome: "Perna", detalhe: "10 balanços de perna para a frente e 10 para o lado, por perna" },
      { nome: "Aproximação", aprox: [["Leg Press 45°", [[10, 0.5], [5, 0.75]]]] },
    ],
  },
  bFull: {
    titulo: "Aquecimento · corpo todo", duracao: "~7 min",
    itens: [
      { nome: "Esquentar", detalhe: "3 min de bike ou esteira bem leve (ou 30 polichinelos)" },
      { nome: "Lombar e quadril", detalhe: "Gato-camelo 8× devagar + 10 pontes de glúteo no chão" },
      { nome: "Ombro", detalhe: "Rotação externa na polia bem leve, 1×15 por braço" },
      { nome: "Aproximação", aprox: [["Leg Press Horizontal", [[10, 0.5]]], ["Supino Inclinado com Halteres", [[10, 0.5]]]] },
    ],
  },
  bOmb: {
    titulo: "Aquecimento · ombros", duracao: "~5 min",
    itens: [
      { nome: "Esquentar", detalhe: "3 min de bike ou esteira bem leve (ou 30 polichinelos)" },
      { nome: "Ombro", detalhe: "Rotação externa na polia bem leve, 1×15 por braço + face pull leve, 1×15" },
      { nome: "Aproximação", aprox: [["Desenvolvimento na Máquina", [[10, 0.5]]]] },
    ],
  },
  supA: {
    titulo: "Aquecimento · supino + barra fixa", duracao: "~10 min",
    itens: [
      { nome: "Bike leve", detalhe: "5 min em ritmo de conversa" },
      { nome: "Ombro", detalhe: "Rotação externa no cabo leve, 1×15 por braço + face pull leve, 1×10" },
      { nome: "Escápula", detalhe: "Pendurado na barra fixa: 5 vezes desce e sobe só os ombros, braço reto" },
      { nome: "Aproximação", aprox: [["Supino Reto com Barra", [[10, 0], [5, 0.75]]], ["Barra Fixa", [[3, 0.5]]]] },
    ],
  },
  infA: {
    titulo: "Aquecimento · hack + leg press", duracao: "~10 min",
    itens: [
      { nome: "Bike leve", detalhe: "5 min em ritmo de conversa" },
      { nome: "Quadril e tornozelo", detalhe: "10 agachamentos sem peso + 5 afundos com giro de tronco por perna + 10 balanços de perna (frente e lado)" },
      { nome: "Aproximação", aprox: [["Agachamento no Hack", [[8, 0], [5, 0.75], [2, 0.9]]], ["Leg Press 45°", [[8, 0.6]]]] },
    ],
  },
  ombros: {
    titulo: "Aquecimento · ombro + cotovelo", duracao: "~7 min",
    itens: [
      { nome: "Bike leve", detalhe: "4–5 min em ritmo de conversa" },
      { nome: "Ombro", detalhe: "Rotação externa no cabo leve, 1×15 por braço + crucifixo invertido bem leve, 1×15" },
      { nome: "Aproximação", aprox: [["Desenvolvimento na Máquina", [[10, 0.5], [5, 0.75]]]] },
    ],
  },
  supB: {
    titulo: "Aquecimento · dorsal + peito", duracao: "~8 min",
    itens: [
      { nome: "Bike leve", detalhe: "4–5 min em ritmo de conversa" },
      { nome: "Ombro e escápula", detalhe: "Rotação externa no cabo leve, 1×15 por braço + 10 pullovers bem leves no cabo" },
      { nome: "Aproximação", aprox: [["Puxada Unilateral no Cabo", [[10, 0.5]]], ["Supino Inclinado Articulado", [[10, 0.5]]]] },
    ],
  },
  infB: {
    titulo: "Aquecimento · posterior + glúteo", duracao: "~10 min",
    itens: [
      { nome: "Bike leve", detalhe: "5 min em ritmo de conversa" },
      { nome: "Posterior e quadril", detalhe: "10 balanços de perna para a frente + 8 “bom dia” sem peso (costas retas) + 10 pontes de glúteo" },
      { nome: "Adutor", detalhe: "5 afundos laterais por lado" },
      { nome: "Aproximação", aprox: [["Stiff com Barra", [[8, 0], [5, 0.75]]], ["Mesa Flexora", [[8, 0.5]]]] },
    ],
  },
  v6A: {
    titulo: "Aquecimento · agachamento + supino", duracao: "~10 min",
    itens: [
      { nome: "Bike leve", detalhe: "5 min em ritmo de conversa, só para esquentar" },
      { nome: "Quadril e tornozelo", detalhe: "10 agachamentos sem peso + 5 afundos com giro de tronco por perna + 10 balanços de perna (frente e lado)" },
      { nome: "Ombro", detalhe: "Rotação externa no cabo bem leve, 1×15 por braço, cotovelo colado + crucifixo invertido bem leve, 1×15" },
      { nome: "Aproximação", detalhe: "Smith: 1×8 leve, 1×5 com ~75% e 1×2 com ~90% da carga. Supino: 1×10 com ~50% e 1×5 com ~75%." },
    ],
  },
  v6B: {
    titulo: "Aquecimento · ombro + quadril unilateral", duracao: "~8 min",
    itens: [
      { nome: "Bike leve", detalhe: "5 min em ritmo de conversa" },
      { nome: "Ombro", detalhe: "Rotação externa no cabo leve, 1×15 por braço + “livro aberto” deitado de lado, 8 por lado" },
      { nome: "Quadril", detalhe: "10 balanços de perna para o lado + 5 afundos laterais por lado + 10 pontes de glúteo" },
      { nome: "Aproximação", detalhe: "Supino inclinado: 1×10 com ~50% da carga. Afundo: 1×6 por perna com o Smith vazio antes das séries." },
    ],
  },
  v6C: {
    titulo: "Aquecimento · posterior + leg press", duracao: "~10 min",
    itens: [
      { nome: "Bike leve", detalhe: "5 min em ritmo de conversa" },
      { nome: "Posterior e quadril", detalhe: "10 balanços de perna para a frente + 8 “bom dia” sem peso (quadril para trás, costas retas) + 10 pontes de glúteo" },
      { nome: "Adutor", detalhe: "5 afundos laterais por lado — prepara a virilha para o Copenhagen" },
      { nome: "Ombro", detalhe: "Rotação externa no cabo leve, 1×15 por braço" },
      { nome: "Aproximação", detalhe: "Leg press: 1×10 com ~50%, 1×5 com ~75% e 1×3 com ~90%. Stiff: 1×8 com halter leve." },
    ],
  },
  extraF: {
    titulo: "Aquecimento · glúteo + panturrilha", duracao: "~6 min",
    itens: [
      { nome: "Bike leve", detalhe: "4–5 min em ritmo de conversa" },
      { nome: "Quadril", detalhe: "10 pontes de glúteo sem peso + 10 balanços de perna por lado" },
      { nome: "Aproximação", detalhe: "Elevação pélvica: 1×10 só com a barra" },
    ],
  },
  full: {
    titulo: "Aquecimento · corpo todo", duracao: "~8 min",
    itens: [
      { nome: "Bike leve", detalhe: "5 min em ritmo de conversa, só para esquentar" },
      { nome: "Quadril", detalhe: "10 agachamentos sem peso + 5 afundos com giro de tronco por perna" },
      { nome: "Ombro", detalhe: "Rotação externa no cabo bem leve, 1×15 por braço, cotovelo colado no corpo" },
      { nome: "Aproximação", detalhe: "No 1º exercício de perna e no 1º de peito: 1×10 com ~50% da carga + 1×5 com ~75%. Depois começam as séries que valem." },
    ],
  },
  superior: {
    titulo: "Aquecimento · superior", duracao: "~7 min",
    itens: [
      { nome: "Bike leve", detalhe: "4–5 min em ritmo de conversa" },
      { nome: "Ombro", detalhe: "Rotação externa no cabo leve, 1×15 por braço" },
      { nome: "Escápula", detalhe: "Crucifixo invertido bem leve ou face pull, 1×15" },
      { nome: "Torácica", detalhe: "“Livro aberto” deitado de lado, 8 por lado" },
      { nome: "Aproximação", detalhe: "1×10 com ~50% da carga no 1º exercício" },
    ],
  },
  inferior: {
    titulo: "Aquecimento · inferior", duracao: "~8 min",
    itens: [
      { nome: "Bike leve", detalhe: "5 min em ritmo de conversa" },
      { nome: "Balanço de perna", detalhe: "10 para a frente e 10 para o lado, por perna" },
      { nome: "Quadril", detalhe: "10 agachamentos sem peso + 10 pontes de glúteo" },
      { nome: "Aproximação", detalhe: "No leg press: 1×10 com ~50% + 1×5 com ~75% + 1×3 com ~90%" },
    ],
  },
};

/* Cardio: UMA opção fixa por dia, sempre depois da musculação (Eddens et
   al., 2018), em zona 2. v23: cronômetro da bike por etapas (TelaBike);
   o "Fiz" continua para quando ele não usa o cronômetro. Ele gosta de cardio depois
   do treino, prefere bike e não quer elíptico (10/11/2026). Bike também
   atrapalha menos o ganho de força e massa que corrida (Wilson et al.,
   2012). Em dia de handebol (22h) a bike é curta e leve, para não chegar
   cansado na quadra (Schumann et al., 2022). Fim de semana: opcional. */
const TIPO_CARDIO = { bike: "Bike", esteira: "Esteira", eliptico: "Elíptico", caminhada: "Caminhada rápida" };
const CARDIO_POR_DIA = BENICIO ? {} : {
  1: { tipo: "bike", min: 15, nota: "leve · perna hoje" },
  2: { tipo: "bike", min: 30 },
  3: { tipo: "bike", min: 15, nota: "leve · perna hoje" },
  4: { tipo: "bike", min: 30 },
  5: { tipo: "bike", min: 22, tiros: 6, nota: NOTA_TIROS },
  6: { tipo: "bike", min: 40, opcional: true },
  0: { tipo: "caminhada", min: 40, opcional: true },
};

const dowDe = (iso) => new Date(`${iso}T12:00:00`).getDay();
const semanaEspecial = (iso = hoje()) => SEMANAS_ESPECIAIS.find((s) => iso >= s.inicio && iso <= s.fim) || null;
const handebolDaSemana = (iso = hoje()) => semanaEspecial(iso)?.handebol || HANDEBOL_PADRAO;
const ehDiaDeHandebol = (iso = hoje()) => handebolDaSemana(iso).dias.includes(dowDe(iso));

/* "terça e quinta, 22h" */
function textoHandebol(h = handebolDaSemana()) {
  if (!h.dias.length) return "sem handebol esta semana";
  const nomes = h.dias.map((d) => NOME_DIA[d].toLowerCase());
  return `${nomes.length > 1 ? `${nomes.slice(0, -1).join(", ")} e ${nomes[nomes.length - 1]}` : nomes[0]}, ${h.hora}`;
}

function cardioDoDia(iso = hoje()) {
  const dow = dowDe(iso);
  const daSemana = semanaEspecial(iso)?.cardio;
  return (daSemana && dow in daSemana ? daSemana[dow] : CARDIO_POR_DIA[dow]) || null;
}

/* ----------------------------------------------- cronômetro da bike (v23)
   Intensidade por esforço percebido (ele escolheu, 03/12/2026): zona 2 ≈
   4–5/10, ainda fala frases inteiras (Seiler, 2010; Foster et al., 2001 —
   RPE da sessão). Tiros curtos de 20 s "tudo" com 100 s solto (formato
   sprint-interval; Gillen et al., 2016). Avisos só por bip: no iPhone o app
   da web não vibra. */
const ETAPAS_BIKE = {
  /* rpm = cadência-alvo (a perna do ciclista gira nela) · vel = velocidade do cenário */
  aquec: { nome: "Aquecimento", leve: true, rpe: 3, esforco: "3", rpm: 80, vel: 95, sente: "leve, soltando a perna" },
  z2: { nome: "Zona 2", rpe: 5, esforco: "4–5", rpm: 85, vel: 130, sente: "dá para falar frases inteiras" },
  tiro: { nome: "Tiro", forte: true, rpe: 9, esforco: "9", rpm: 110, vel: 340, sente: "tudo o que tiver" },
  recup: { nome: "Recupera", leve: true, rpe: 3, esforco: "2–3", rpm: 70, vel: 75, sente: "pedala solto, respira" },
  calma: { nome: "Volta à calma", leve: true, rpe: 3, esforco: "3", rpm: 70, vel: 70, sente: "baixa a carga" },
  continuo: { nome: "Caminhada", rpe: 5, esforco: "4–5", rpm: 58, vel: 60, sente: "passo rápido" },
};
const CAMPOS_BIKE = [
  ["km", "Distância", "km"], ["kcal", "Calorias", "kcal"], ["nivel", "Nível médio", "nível"], ["rpm", "Cadência média", "rpm"],
];

/* modo: z2 (aquece 3 + zona 2 + 2 de volta à calma) · tiros · continuo (caminhada) */
function etapasBike(modo, { min = 20, tiros = 6 } = {}) {
  if (modo === "tiros") {
    const xs = [{ tipo: "aquec", seg: 300 }];
    for (let i = 0; i < tiros; i++) xs.push({ tipo: "tiro", seg: 20 }, { tipo: "recup", seg: 100 });
    return [...xs, { tipo: "calma", seg: 300 }];
  }
  if (modo === "continuo") return [{ tipo: "continuo", seg: min * 60 }];
  return [{ tipo: "aquec", seg: 180 }, { tipo: "z2", seg: Math.max(1, min - 5) * 60 }, { tipo: "calma", seg: 120 }];
}

function novaBike(rec) {
  const tipo = rec?.tipo || "bike";
  const modo = tipo !== "bike" ? "continuo" : rec?.tiros ? "tiros" : "z2";
  const min = rec?.min || 20, tiros = rec?.tiros || 6;
  return {
    id: uid(), data: hoje(), tipo, modo, min, tiros, etapas: etapasBike(modo, { min, tiros }),
    inicio: 0, pausadoEm: 0, pausaMs: 0, pulouMs: 0, fim: 0, cardioId: null, parcial: false, dados: {},
  };
}

/* onde a bike está agora — tudo derivado do relógio (sobrevive a tela
   apagada, troca de aba e recarregar) */
function estadoBike(b, agora = Date.now()) {
  const ref = b.fim || b.pausadoEm || agora;
  const realMs = b.inicio ? Math.max(0, ref - b.inicio - (b.pausaMs || 0)) : 0;
  const totalMs = b.etapas.reduce((n, e) => n + e.seg * 1000, 0);
  const dec = Math.min(totalMs, realMs + (b.pulouMs || 0));
  let acc = 0, idx = b.etapas.length - 1;
  for (let i = 0; i < b.etapas.length; i++) {
    if (dec < acc + b.etapas[i].seg * 1000) { idx = i; break; }
    acc += b.etapas[i].seg * 1000;
  }
  if (dec >= totalMs) acc = totalMs - b.etapas[idx].seg * 1000;
  const fimEtapa = acc + b.etapas[idx].seg * 1000;
  const nTiros = b.etapas.filter((e) => e.tipo === "tiro").length;
  const tiroN = b.etapas.slice(0, idx + 1).filter((e) => e.tipo === "tiro").length;
  return {
    realMs, decMs: dec, totalMs, idx, etapa: b.etapas[idx], proxima: b.etapas[idx + 1] || null,
    restanteEtapaMs: Math.max(0, fimEtapa - dec), acabou: dec >= totalMs, nTiros, tiroN,
  };
}

const minutosBike = (ms) => Math.round(ms / 60000);

/* treino de hoje: pela agenda da semana especial (com o plano B) ou pelo dia fixo do treino */
function treinoDoDia(treinos, feitos, iso = hoje()) {
  const dow = dowDe(iso);
  const esp = semanaEspecial(iso);
  if (!esp?.treinos) return treinos.find((t) => DOW[t.dia] === dow) || null;
  const reserva = esp.reserva?.[dow];
  const id = reserva && !feitos.has(reserva) ? reserva : esp.treinos[dow];
  return treinos.find((t) => t.id === id) || null;
}

/* rótulo curto do dia do treino ("Seg"), ou "fora" se a semana especial deixou o treino de fora */
function diaDoTreino(t, iso = hoje()) {
  const esp = semanaEspecial(iso);
  if (!esp?.treinos) return t.dia.slice(0, 3);
  const dow = Object.keys(esp.treinos).find((d) => esp.treinos[d] === t.id);
  return dow === undefined ? "fora" : NOME_DIA[dow].slice(0, 3);
}

const avisoDoTreino = (t, iso = hoje()) => semanaEspecial(iso)?.avisos?.[t.id] ?? t.aviso;

/* aplica as `trocas` da semana especial por cima do programa salvo (só para mostrar/treinar) */
function treinosDaSemana(lista, iso = hoje()) {
  const trocas = semanaEspecial(iso)?.trocas;
  if (!trocas) return lista;
  return lista.map((t) => (trocas[t.id] ? { ...t, ...trocas[t.id] } : t));
}

/* v32 — trocar de exercício NÃO é copiar as reps. Cada troca tem a sua
   prescrição: 3×5 de Nórdico (excêntrico quase máximo com o peso do corpo)
   não equivale a 3×5 numa Mesa Flexora, que pede 8–12 com carga. O que se
   iguala é o esforço (reps sobrando) e o número de séries difíceis: entre ~5 e
   30 reps a hipertrofia é parecida se a série termina perto da falha
   (Schoenfeld et al., 2017). Sem entrada aqui = mesmo padrão de movimento e
   mesmo tipo de carga, então a faixa do original continua certa. */
const TROCA_PADRAO = {
  "Agachamento Sissy": { reps: "8-12", obs: "Peso do corpo. Joelho à frente, tronco e coxa alinhados." },
  "Leg Press Unilateral": { reps: "10-12 cada perna" },
  "Flexora Unilateral em Pé": { reps: "10-12 cada perna" },
  "Afundo com Halteres": { reps: "8-10 cada perna" },
  "Passada com Halteres": { reps: "10-12 cada perna" },
  "Afundo Reverso no Smith": { reps: "8-10 cada perna", obs: "Carga = um lado. Joelho de trás quase no chão." },
  "Agachamento Sumô com Halter": { reps: "10-12", obs: "Um halter só, segurado com as duas mãos." },
  "Panturrilha no Leg Press": { reps: "10-15" },
  "Panturrilha em Pé (máquina)": { reps: "10-15" },
  "Panturrilha no Smith": { reps: "10-15" },
  "Abdominal Supra com Anilha": { reps: "12-20" },
  "Supino Reto com Halteres": { reps: "8-10" },
  "Puxada Articulada": { reps: "8-10" },
  "Barra Fixa": { reps: "6-10" },
  "Crossover de Baixo para Cima": { reps: "12-15", descanso: 90 },
  "Remada Baixa no Cabo": { reps: "10-12" },
  "Stiff com Halteres": { reps: "8-12" },
  "Glúteo no Cabo (coice)": { reps: "12-15 cada perna" },
  "Glúteo na Máquina (coice)": { reps: "10-12 cada perna" },
  "Adução no Cabo": { reps: "12-15 cada perna" },
  "Abdução no Cabo": { reps: "12-15 cada perna" },
  "Caminhada Lateral com Elástico": { reps: "15-20 passos cada lado" },
  "Cadeira Adutora": { reps: "12-15" },
  "Copenhagen (adutor)": { reps: "15-20 s cada lado", series: 2, tempo: { seg: 15, lados: 2 }, obs: "JOELHO no banco. Quadril alto, corpo reto." },
  "Abdominal Infra (elevação de pernas)": { reps: "12-15" },
  "Abdominal Infra Suspenso": { reps: "8-12" },
  "Crucifixo com Halteres": { reps: "10-12" },
  "Crucifixo Inclinado com Halteres": { reps: "10-12" },
  "Pullover com Halter": { reps: "10-12" },
  "Elevação Lateral na Máquina": { reps: "12-15" },
  "Elevação Lateral no Cabo": { reps: "12-15 cada braço" },
  "Crucifixo Invertido no Cabo": { reps: "12-15 cada braço" },
  "Crucifixo Invertido com Halteres": { reps: "15-20" },
  "Rosca Bayesian no Cabo": { reps: "10-12 cada braço" },
  "Rosca Concentrada": { reps: "10-12 cada braço" },
  "Tríceps Barra Reta na Polia": { reps: "10-12" },
  "Tríceps Unilateral na Polia": { reps: "12-15 cada braço" },
  "Mergulho no Banco": { reps: "10-15" },
  "Rotação Externa na Polia": { reps: "12-15 cada braço" },
  "Rotação Externa com Elástico": { reps: "15-20 cada braço" },
  "Rotação Externa com Halter (deitado)": { reps: "12-15 cada braço" },
  "Pallof Press": { reps: "10-12 cada lado" },
  "Dead Bug": { reps: "8-10 cada lado" },
};
/* onde a mesma troca muda conforme o exercício que saiu */
const TROCA_PAR = {
  "Leg Press 45°>Agachamento no Smith": { reps: "8-10" },
  "Leg Press Unilateral>Agachamento no Hack": { reps: "8-12" },
  "Barra Fixa>Puxada Frontal na Polia": { reps: "8-10" },
  "Crossover de Baixo para Cima>Supino Inclinado com Halteres": { reps: "10-12" },
  "Copenhagen (adutor)>Cadeira Adutora": { reps: "12-15", series: 3 },
  "Copenhagen (adutor)>Adução no Cabo": { reps: "12-15 cada perna", series: 3 },
  "Elevação Lateral no Cabo>Elevação Lateral com Halteres": { reps: "12-15" },
};
function exercicioTrocado(e, { nome, equip, feitas = 0 }) {
  const p = { ...(TROCA_PADRAO[nome] || {}), ...(TROCA_PAR[`${e.nome}>${nome}`] || {}) };
  const perdeLado = e.ladoExtra && !/unilateral|serrote/i.test(nome);
  const base = p.series ?? (perdeLado ? e.series - 1 : e.series);
  return {
    ...e, nome, equip, alvo: 0, status: "novo", obs: p.obs || "", original: e.nome,
    reps: p.reps || (e.tempo ? "10-12" : /unilateral|serrote|afundo|passada|búlgaro/i.test(nome) ? e.reps : e.reps.replace(/ cada (lado|perna|braço)/, "")), descanso: p.descanso || e.descanso,
    alerta: undefined, tempo: p.tempo, /* aviso e cronômetro eram do exercício original */
    ladoExtra: perdeLado ? undefined : e.ladoExtra,
    /* séries que ele já fez no original contam: faltam só as outras */
    series: Math.max(1, base - feitas), jaFeitas: feitas,
  };
}

/* Carga de partida para um exercício sem histórico, a partir de um parecido
   que ele já faz. [A, B, f]: total de B ≈ f × total de A nas mesmas reps
   (total = barra + anilhas dos 2 lados, 2 halteres, ou o kg da pilha). Fatores
   conferidos com os registros dele onde ele fez os dois; o resto é regra
   prática. É ponto de partida para a 1ª série, não meta. */
const RELACAO_CARGA = [
  ["Supino Reto com Barra", "Supino Reto no Smith", 1], ["Supino Reto com Barra", "Supino Reto com Halteres", 0.6],
  ["Supino Inclinado com Halteres", "Supino Inclinado Articulado", 1.2], ["Supino Inclinado com Halteres", "Supino Inclinado no Smith", 1.3],
  ["Supino Inclinado Articulado", "Supino Inclinado no Smith", 1.1],
  ["Agachamento no Hack", "Agachamento no Smith", 0.85], ["Agachamento no Hack", "Agachamento no Pêndulo", 0.6],
  ["Leg Press 45°", "Leg Press Horizontal", 0.7], ["Leg Press 45°", "Leg Press 45° (pés altos)", 0.85], ["Leg Press 45°", "Leg Press Unilateral", 0.45],
  ["Leg Press 45°", "Agachamento no Hack", 0.6],
  ["Afundo Reverso no Smith", "Afundo com Halteres", 0.6], ["Afundo Reverso no Smith", "Passada com Halteres", 0.5],
  ["Stiff com Barra", "Stiff no Smith", 1], ["Stiff com Barra", "Stiff com Halteres", 0.6],
  ["Cadeira Flexora (Sentado)", "Mesa Flexora", 0.65], ["Cadeira Flexora (Sentado)", "Flexora Unilateral em Pé", 0.3], ["Mesa Flexora", "Flexora Unilateral em Pé", 0.45],
  ["Panturrilha no Smith", "Panturrilha no Leg Press", 1], ["Panturrilha no Smith", "Panturrilha em Pé (máquina)", 0.6], ["Panturrilha Sentado", "Panturrilha em Pé (máquina)", 1.3],
  ["Cadeira Adutora", "Adução no Cabo", 0.3], ["Cadeira Abdutora", "Abdução no Cabo", 0.2],
  ["Abdominal na Polia (ajoelhado)", "Abdominal Supra com Anilha", 0.25], ["Abdominal na Polia (ajoelhado)", "Abdominal na Máquina", 0.8],
  ["Remada Cavalinho", "Remada Baixa no Cabo", 0.6], ["Remada Cavalinho", "Remada Curvada c/ Halteres", 0.5],
  ["Puxada Articulada", "Puxada Frontal na Polia", 0.85], ["Puxada Unilateral no Cabo", "Puxada Frontal na Polia", 1.6],
  ["Puxada Unilateral no Cabo", "Puxada Articulada (unilateral)", 1.6], ["Puxada Frontal na Polia", "Puxada com Triângulo", 1],
  ["Remada Unilateral com Halter (serrote)", "Remada Unilateral no Cabo", 1], ["Remada Unilateral com Halter (serrote)", "Remada Unilateral na Máquina", 1.6],
  ["Voador (Peck Deck)", "Crossover na Polia", 0.32], ["Voador (Peck Deck)", "Crucifixo com Halteres", 0.45],
  ["Pullover na Polia", "Pullover com Halter", 0.7], ["Pullover na Polia", "Puxada Frontal na Polia", 1.6],
  ["Elevação Lateral com Halteres", "Elevação Lateral na Máquina", 0.5], ["Elevação Lateral com Halteres", "Elevação Lateral no Cabo", 0.4], ["Elevação Lateral no Cabo", "Elevação Lateral na Máquina", 1],
  ["Desenvolvimento com Halteres", "Desenvolvimento na Máquina", 1], ["Desenvolvimento com Halteres", "Desenvolvimento no Smith", 1.3], ["Desenvolvimento na Máquina", "Desenvolvimento no Smith", 1.2],
  ["Crucifixo Invertido no Peck Deck", "Crucifixo Invertido com Halteres", 0.4], ["Crucifixo Invertido no Peck Deck", "Crucifixo Invertido no Cabo", 0.2],
  ["Face Pull na Polia (corda)", "Crucifixo Invertido com Halteres", 0.8], ["Face Pull na Polia (corda)", "Crucifixo Invertido no Cabo", 0.35],
  ["Rosca na Polia Baixa", "Rosca Direta (Barra W)", 1], ["Rosca na Polia Baixa", "Rosca Alternada com Halteres", 0.8], ["Rosca na Polia Baixa", "Rosca Scott", 0.85],
  ["Rosca Scott", "Rosca Scott com Barra W", 1], ["Rosca Inclinada com Halteres", "Rosca Martelo", 1.2], ["Rosca Inclinada com Halteres", "Rosca Bayesian no Cabo", 0.5],
  ["Tríceps Testa na Polia", "Tríceps Francês na Polia (corda)", 1], ["Tríceps Testa na Polia", "Tríceps Testa com Barra W", 0.9], ["Tríceps Testa na Polia", "Tríceps Corda na Polia", 1],
  ["Tríceps Francês na Polia (corda)", "Tríceps Francês com Halter", 0.55], ["Tríceps Testa na Polia", "Tríceps Francês com Halter", 0.55],
  ["Tríceps Corda na Polia", "Tríceps Barra Reta na Polia", 1.1], ["Tríceps Corda na Polia", "Tríceps Unilateral na Polia", 0.4],
  ["Rotação Externa na Polia", "Rotação Externa com Halter (deitado)", 0.6],
];
const UM_HALTER = /serrote|Pullover com Halter|Francês com Halter|Sumô com Halter|deitado|Concentrada/;
/* a decisão que vale hoje: na semana de deload a carga não sobe */
function decisaoDeHoje(ex, series, treinoId) {
  const ant = sessaoDeReferencia(ex, series, treinoId);
  const d = decisaoCarga(ex, ant, ant ? null : estimaCarga(ex, series));
  return d?.tipo === "subir" && d.de && semanaEspecial()?.deload ? { ...d, tipo: "manter", carga: d.de, txt: `${textoCarga(ex, d.de)} · deload, hoje não sobe` } : d;
}
const totalDaCarga = (ex, kg) => {
  const v = Number(kg) || 0, tipo = tipoCarga(ex);
  if (tipo === "anilha") return (barraDe(ex) || 0) + 2 * v;
  if (tipo === "halter") return UM_HALTER.test(ex.nome) ? v : 2 * v;
  return v;
};
const cargaDoTotal = (ex, total) => {
  const tipo = tipoCarga(ex);
  if (tipo === "anilha") return Math.max(0, (total - (barraDe(ex) || 0)) / 2);
  if (tipo === "halter") return UM_HALTER.test(ex.nome) ? total : total / 2;
  return total;
};
/* para baixo, no que existe: halter da academia · pilha de 5 em 5 · 1 kg por lado */
function cargaParaBaixo(ex, kg) {
  const v = Math.max(0, Number(kg) || 0);
  if (tipoCarga(ex) === "halter") return HALTERES.filter((h) => h <= v + 1e-9).at(-1) || HALTERES[0];
  if (emPlacas(ex)) return Math.max(1, Math.floor(v / PLACA_KG + 1e-9)) * PLACA_KG;
  if (tipoCarga(ex) === "placa") return v < PLACA_KG ? Math.floor(v) : Math.floor(v / PLACA_KG + 1e-9) * PLACA_KG;
  return Math.floor(v + 1e-9);
}
/* mesma força, outra quantidade de reps (Epley: 1RM ≈ carga × (1 + reps/30)) */
const converteReps = (kg, de, para) => (kg * (1 + de / 30)) / (1 + para / 30);

/* última sessão do exercício. O mesmo exercício em dois treinos com faixas
   diferentes (Elevação Lateral: 12–15 no B, 15–20 no D) compara com o próprio
   treino, se ele foi feito há até 3 semanas. */
function sessaoAnterior(series, nome, treinoId) {
  const antigas = series.filter((s) => s.exercicio === nome && diaLocal(s.data) !== hoje());
  if (!antigas.length) return null;
  const limite = [INICIO_PROGRAMA, addDias(hoje(), -21)].sort().at(-1);
  const doTreino = antigas.filter((s) => s.treino === treinoId && diaLocal(s.data) >= limite);
  const base = doTreino.length ? doTreino : antigas;
  const d = base.map((s) => diaLocal(s.data)).sort().at(-1);
  const doDia = base.filter((s) => diaLocal(s.data) === d);
  return { data: d, repsArr: doDia.map((s) => s.reps), cargasArr: doDia.map((s) => Number(s.carga) || 0) };
}
/* v34: se no próprio treino nenhuma série chegou ao mínimo da faixa e há sessão
   mais nova do mesmo exercício em outro treino, vale a mais nova (Mesa Flexora:
   5×45 no C em 18/12, herança do Nórdico; 3×12 com 35 no A em 22/12). */
function sessaoDeReferencia(ex, series, treinoId) {
  const ant = sessaoAnterior(series, ex.nome, treinoId);
  const [lo] = parseFaixa(ex.reps);
  if (!ant || !lo || Math.max(...ant.repsArr) >= lo) return ant;
  const ultima = sessaoAnterior(series, ex.nome);
  return ultima && ultima.data > ant.data ? ultima : ant;
}
function estimaCarga(ex, series) {
  if (ex.tempo || tipoCarga(ex) === "corpo") return null;
  const [lo, hi] = parseFaixa(ex.reps);
  if (!hi) return null;
  const cand = RELACAO_CARGA.flatMap(([a, b, f]) => (b === ex.nome ? [[a, f]] : a === ex.nome ? [[b, 1 / f]] : []))
    .map(([nome, f]) => ({ nome, f, ant: sessaoAnterior(series, nome) }))
    .filter((x) => x.ant && Math.max(...x.ant.cargasArr) > 0)
    .sort((x, y) => (y.nome === ex.original) - (x.nome === ex.original) || y.ant.data.localeCompare(x.ant.data))[0];
  if (!cand) return null;
  const de = { nome: cand.nome, equip: EQUIP_DE[cand.nome] };
  const kg = Math.max(...cand.ant.cargasArr);
  const reps = Math.min(...cand.ant.repsArr.filter((_, i) => cand.ant.cargasArr[i] === kg));
  const total = converteReps(totalDaCarga(de, kg) * cand.f, reps, (lo + hi) / 2);
  const est = cargaParaBaixo(ex, cargaDoTotal(ex, total));
  return est > 0 ? { kg: est, de: cand.nome } : null;
}
/* equipamento de cada exercício do programa e das trocas (o histórico só guarda o nome) */
const EQUIP_DE = Object.fromEntries([...TREINOS_BRENO, ...TREINOS_BENICIO].flatMap((x) => x.exercicios)
  .flatMap((e) => [...(e.alt || []), [e.nome, e.equip]]));

/* v32: barra fixa na máquina de ajuda (gravitron). A ajuda é gravada como
   carga NEGATIVA: −25 = a máquina tirou 25 kg. Menos ajuda = mais força. */
const ehAssistida = (ex) => ex.nome === "Barra Fixa";
const AJUDA_KG = 5;
const fmtCarga = (kg) => (Number(kg) < 0 ? `ajuda ${fmtKg(-kg)}` : fmtKg(kg));

/* aquecimento: % da carga de hoje, arredondado para o par de cima (ele pediu).
   Na barra e no Smith a conta é sobre o total com a barra (20 kg); o número
   mostrado é o de um lado. */
const parAcima = (v) => 2 * Math.ceil(v / 2 - 1e-9);
function passosDeAproximacao(treino, series, [alvo, passos]) {
  const ex = typeof alvo === "number" ? treino.exercicios[alvo]
    : treino.exercicios.find((e) => e.nome === alvo || e.original === alvo);
  if (!ex) return null;
  const dec = decisaoDeHoje(ex, series, treino.id);
  const bar = tipoCarga(ex) === "anilha" ? barraDe(ex) : null;
  if (ehAssistida(ex)) {
    const ajuda = Math.max(...(dec?.cargas || [0]).map((k) => -k), 0);
    return { ex, hoje: null, passos: passos.map(([reps]) => ({ reps, txt: ajuda ? textoAjuda(ajuda) : "fáceis" })) };
  }
  const kg = dec?.carga || 0;
  const un = { anilha: " kg/lado", halter: " kg/halter" }[tipoCarga(ex)] || " kg";
  return {
    ex, hoje: !kg ? null : emPlacas(ex) ? textoCarga(ex, kg) : `${fmtKg(kg)}${un}`,
    passos: passos.map(([reps, pct]) => {
      if (!pct) return { reps, txt: bar ? "só a barra" : "sem anilha" };
      if (!kg) return { reps, txt: `leve, ~${Math.round(pct * 100)}%` };
      /* polia: placa inteira, para cima */
      if (emPlacas(ex)) return { reps, txt: textoCarga(ex, Math.min(kg, Math.ceil((kg * pct) / PLACA_KG - 1e-9) * PLACA_KG)), pct };
      const v = Math.min(kg, parAcima(Math.max(0, cargaDoTotal(ex, totalDaCarga(ex, kg) * pct))));
      return { reps, txt: v ? `${fmtKg(v)}${un}` : bar ? "só a barra" : "sem anilha", pct };
    }),
  };
}

/* troca feita na hora, só neste treino: `sessao.trocas` = { nomeOriginal: { nome, equip, feitas } } */
function aplicarTrocasSessao(lista, sessao) {
  const trocas = sessao?.trocas;
  if (!trocas || !Object.keys(trocas).length) return lista;
  return lista.map((t) => (t.id !== sessao.treino ? t : {
    ...t,
    exercicios: t.exercicios.map((e) => (trocas[e.nome] ? exercicioTrocado(e, trocas[e.nome]) : e)),
  }));
}

const OPCOES_EQUIP = [
  ["halter", "Halter"], ["placa", "Máquina / polia"], ["anilha", "Barra / Smith"], ["corpo", "Peso do corpo"], ["livre", "Outro"],
];

const naSemanaDeRetorno = (iso = hoje()) => iso >= RETORNO.inicio && iso <= RETORNO.fim;

/* ------------------------------------------------------------- utilidades */

const pad2 = (n) => String(n).padStart(2, "0");

/* Data local yyyy-mm-dd. Aceita Date, ISO completo ou já uma string
   yyyy-mm-dd. Corrige o bug de treino noturno (UTC-3) cair no dia seguinte. */
function diaLocal(d = new Date()) {
  if (typeof d === "string") {
    if (/^\d{4}-\d{2}-\d{2}$/.test(d)) return d;
    d = new Date(d);
  }
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

const hoje = () => diaLocal();
const uid = () => Math.random().toString(36).slice(2, 10);

function dataBR(iso) {
  if (!iso) return "—";
  const [a, m, d] = diaLocal(iso).split("-");
  return `${d}/${m}/${a}`;
}

function diasAtras(iso) {
  const dif = Math.floor((new Date(diaLocal()) - new Date(diaLocal(iso))) / 86400000);
  if (dif <= 0) return "hoje";
  if (dif === 1) return "ontem";
  return `há ${dif} dias`;
}

function mmss(s) {
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

function fmtDur(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), ss = s % 60;
  return h ? `${h}:${pad2(m)}:${pad2(ss)}` : `${m}:${pad2(ss)}`;
}

function chave(texto) {
  return texto.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

/* "Voador (Peck Deck)" → "Voador"; "Crucifixo Invertido na Polia" → "Crucifixo Invertido" */
const LIGACOES = new Set(["no", "na", "nos", "nas", "com", "c/", "de", "do", "da", "em"]);
const nomeCurto = (n, lista) => {
  const curto = (x) => {
    const p = (x.replace(/\s*\(.*?\)/g, "").trim() || x).split(" ");
    return p.slice(0, LIGACOES.has((p[1] || "").toLowerCase()) ? 3 : 2).join(" ");
  };
  /* v31: dois exercícios do mesmo treino com o mesmo nome curto ("Leg Press
     45°" e "Leg Press Unilateral") → mostra o nome sem o parêntese */
  if (lista && lista.some((x) => x.nome !== n && curto(x.nome) === curto(n))) return n.replace(/\s*\(.*?\)/g, "").trim() || n;
  return curto(n);
};

/* faixa de reps a partir do texto do programa: "8-10" -> [8,10];
   "12" -> [12,12]; "60s" / "10-12 cada perna" -> tenta o par, senão null */
function parseFaixa(reps) {
  const m = String(reps).match(/(\d+)\s*[-–]\s*(\d+)/);
  if (m) return [Number(m[1]), Number(m[2])];
  if (/s\b/i.test(String(reps))) return [null, null];
  const n = String(reps).match(/^(\d+)/);
  if (n) return [Number(n[1]), Number(n[1])];
  return [null, null];
}

/* peso da barra pra calculadora de anilhas — null = não mostra */
function barraDe(ex) {
  if (ex.barra != null) return ex.barra;
  const n = ex.nome.toLowerCase();
  if (n.includes("barra w")) return 10;
  if (n.includes("com barra") || n.includes("smith")) return 20;
  return null;
}
const porLado = (ex) => /por lado/i.test(ex.obs || "") || barraDe(ex) != null;

/* tipo de carga do exercício (campo `equip` manda; senão deduz pelo nome) */
function tipoCarga(ex) {
  if (ex.equip) return ex.equip;
  const n = ex.nome.toLowerCase();
  const o = (ex.obs || "").toLowerCase();
  if (/halter/.test(n) || /por halter/.test(o)) return "halter";
  if (/polia|cabo|crossover|cadeira|puxada|remada baixa|scott|peck|voador|flexora|extensora|adutora|abdutora|pallof|panturrilha sentado/.test(n)) return "placa";
  if (/por lado/.test(o) || barraDe(ex) != null || /barra|smith|leg press|supino|g[êe]meos|eleva[çc][ãa]o p[ée]lvica/.test(n)) return "anilha";
  if (!ex.alvo && /abdominal|prancha|flex[ãa]o|barra fixa|paralela/.test(n)) return "corpo";
  return "livre";
}

/* próxima carga possível para cima (dir = 1) ou para baixo (dir = -1) */
function proximaCarga(ex, kg, dir = 1) {
  const v = Number(kg) || 0;
  if (tipoCarga(ex) === "halter") {
    if (dir > 0) return HALTERES.find((h) => h > v + 1e-9) ?? v + 2;
    const menores = HALTERES.filter((h) => h < v - 1e-9);
    return menores.length ? menores[menores.length - 1] : 0;
  }
  /* v27: máquina = o kg que está marcado na pilha
     (cada academia tem uma pilha diferente). O −/+ pula 5 kg a partir do
     número que ele digitou, quebrado ou não. */
  if (emPlacas(ex)) return Math.max(0, (dir > 0 ? Math.floor(v / PLACA_KG + 1e-9) + 1 : Math.ceil(v / PLACA_KG - 1e-9) - 1) * PLACA_KG);
  if (tipoCarga(ex) === "placa") return Math.max(0, Number((v + dir * PLACA_KG).toFixed(2)));
  const p = 1;
  const prox = dir > 0 ? Math.floor(v / p + 1e-9) * p + p : Math.ceil(v / p - 1e-9) * p - p;
  return Math.max(0, Number(prox.toFixed(2)));
}

/* arredonda uma carga para o que existe no equipamento */
function arredondaCarga(ex, kg) {
  const v = Number(kg) || 0;
  if (tipoCarga(ex) === "halter") {
    return HALTERES.reduce((m, h) => (Math.abs(h - v) < Math.abs(m - v) ? h : m), HALTERES[0]);
  }
  if (emPlacas(ex)) return Math.max(PLACA_KG, Math.round(v / PLACA_KG) * PLACA_KG);
  if (tipoCarga(ex) === "placa") return Math.max(0, Math.round(v * 2) / 2);
  return Math.max(0, Math.round(v));
}

const fmtKg = (kg) => String(Number(Number(kg).toFixed(2))).replace(".", ",");
/* v33 (21/12/2026, ele pediu): na polia ele conta PLACAS; o peso é aproximado,
   5 kg por placa (na academia algumas são maiores). O que fica gravado continua
   sendo kg, então histórico, gráfico e progressão não mudam. Só no perfil do Breno. */
const emPlacas = (ex) => !BENICIO && tipoCarga(ex) === "placa" && /polia|cabo|crossover|puxada frontal|triângulo|pallof|peck deck/i.test(ex.nome); /* v34: peck deck entrou (a pilha não tem kg marcado, ele anotou em 21/12) */
const placasDe = (kg) => fmtKg(Math.round((Math.abs(Number(kg) || 0) / PLACA_KG) * 10) / 10);
const nPlacas = (kg) => `${placasDe(kg)} ${placasDe(kg) === "1" ? "placa" : "placas"}`;
/* "7 placas (≈35 kg)" na polia · "35 kg" no resto */
const textoCarga = (ex, kg) => (emPlacas(ex) ? `${nPlacas(kg)} (≈${fmtKg(kg)}\u00a0kg)` : `${fmtKg(kg)} kg`);
const textoSubida = (ex, de, para) => (emPlacas(ex) ? `${placasDe(de)} → ${textoCarga(ex, para)}` : `${fmtKg(de)} → ${fmtKg(para)} kg`);
const textoAjuda = (kg) => (BENICIO ? `${fmtKg(Math.abs(kg))} kg de ajuda` : `${nPlacas(kg)} de ajuda (≈${fmtKg(Math.abs(kg))}\u00a0kg)`);

/* texto do próximo salto, ex.: "+1 placa (55 kg)" */
function textoSalto(ex, kg) {
  const prox = proximaCarga(ex, kg, 1);
  switch (tipoCarga(ex)) {
    case "placa": return `+5 kg na polia (${fmtKg(prox)} kg)`;
    case "halter": return `halter de ${fmtKg(prox)} kg`;
    case "anilha": return `+1 kg por lado (${fmtKg(prox)} kg/lado)`;
    case "corpo": return "mais reps ou um pouco de carga";
    default: return `+1 kg (${fmtKg(prox)} kg)`;
  }
}

/* anilhas por lado pra um peso-alvo de um lado da barra */
function calcAnilhas(porLadoKg) {
  let r = Math.max(0, Number(porLadoKg) || 0);
  const list = [];
  for (const a of ANILHAS) {
    while (r >= a - 1e-9) { list.push(a); r = Math.round((r - a) * 1000) / 1000; }
  }
  return { list, resto: r };
}

function corAnilha(a, c) {
  const bg = PLATE_COLORS[a] || c.muted;
  const escura = a === 5 || a === 1.25;
  return { bg, fg: escura ? "#14161A" : "#FFFFFF" };
}

/* v27/v32: decisão de carga bem visível no topo da tabela. Progressão dupla:
   sobe quando fechou TODAS as séries no teto da faixa. v32: olha série por
   série — antes juntava a maior carga do dia com as reps de todas (35×4 e
   30×8/8 virava "manter 35"). Vale a carga mais alta que DEU a faixa. */
function decisaoCarga(ex, anterior, estimada = null) {
  if (ex.tempo) return null;
  const [lo, hi] = parseFaixa(ex.reps);
  if (!anterior?.repsArr?.length) {
    if (ehAssistida(ex)) return { tipo: "novo", carga: 0, txt: "1ª série sem ajuda da máquina" };
    if (Number(ex.alvo)) return { tipo: "novo", carga: Number(ex.alvo), txt: "ache a carga na 1ª série" };
    if (estimada) return { tipo: "novo", carga: estimada.kg, txt: `comece com ${textoCarga(ex, estimada.kg)} (estimado por ${estimada.de}) e ajuste` };
    return { tipo: "novo", carga: 0, txt: "comece leve e ache a carga na 1ª série" };
  }
  let sets = anterior.repsArr.map((r, i) => ({ r, k: Number(anterior.cargasArr[i]) || 0 }));
  if (ex.ladoExtra && sets.length >= ex.series) sets = sets.slice(0, -1);
  const plano = ex.series - (ex.ladoExtra ? 1 : 0);
  const maior = Math.max(...sets.map((s) => s.k));

  if (ehAssistida(ex)) {
    const ajuda = sets.filter((s) => s.k < 0);
    if (!ajuda.length) {
      return sets.length >= plano && sets.every((s) => s.r >= hi)
        ? { tipo: "subir", carga: 0, txt: `fechou ${hi} sem ajuda · faça mais reps` }
        : { tipo: "manter", carga: 0, txt: `sem ajuda · não deu ${lo}? use a ajuda da máquina` };
    }
    const antes = -ajuda.at(-1).k;
    const fechou = ajuda.every((s) => s.r >= hi);
    const nova = fechou ? Math.max(0, antes - AJUDA_KG) : antes;
    const abre = sets.some((s) => s.k === 0 && s.r >= lo);
    const cargas = Array.from({ length: ex.series }, (_, i) => (i === 0 && abre ? 0 : nova ? -nova : 0));
    return {
      tipo: fechou ? "subir" : "manter", carga: cargas[0], cargas,
      txt: `${abre ? "1ª sem ajuda · depois " : ""}${fechou ? (nova ? `baixe para ${textoAjuda(nova)}` : "tente todas sem ajuda") : `${textoAjuda(antes)} até fechar ${hi}`}`,
    };
  }

  if (!maior && tipoCarga(ex) !== "corpo") return { tipo: "novo", carga: 0, txt: "sem carga anotada · ache a carga na 1ª série" };
  if (!hi) return { tipo: "manter", carga: maior, txt: textoCarga(ex, maior) };
  const validas = sets.filter((s) => s.r >= lo);
  if (!validas.length) {
    const k = Math.min(...sets.map((s) => s.k));
    if (!k) return { tipo: "manter", carga: 0, txt: `peso do corpo · ganhe reps (mín. ${lo})` };
    const melhor = Math.max(...sets.map((s) => s.r));
    if (melhor <= lo - 2) {
      /* a carga era para outra quantidade de reps (ex.: Mesa Flexora feita com as 5 do Nórdico) */
      const kg = cargaParaBaixo(ex, cargaDoTotal(ex, converteReps(totalDaCarga(ex, k), melhor, (lo + hi) / 2)));
      if (kg > 0 && kg < k) return { tipo: "ajustar", carga: kg, txt: `${textoCarga(ex, k)} foi para ${melhor} reps → ${textoCarga(ex, kg)} para ${lo}–${hi}` };
    }
    return { tipo: "manter", carga: k, txt: `${textoCarga(ex, k)} · ganhe reps (mín. ${lo})` };
  }
  const w = Math.max(...validas.map((s) => s.k));
  const naW = sets.filter((s) => s.k === w);
  const iguais = sets.every((s) => s.k === w);
  const ultima = sets.at(-1).k === w;
  const caiu = sets.slice(sets.findIndex((s) => s.k === w)).some((s) => s.k < w); /* precisou baixar depois */
  const noTeto = sets.length >= plano && naW.every((s) => s.r >= hi) && !caiu && (iguais || naW.length >= 2 || ultima);
  if (noTeto) {
    if (tipoCarga(ex) === "corpo" && !w) return { tipo: "subir", carga: 0, txt: `fechou ${hi} · faça mais reps ou ponha carga` };
    let prox = proximaCarga(ex, w, 1);
    /* foi subindo e a mais pesada, só uma série, ainda fechou o teto: ainda está achando a carga (~+10%) */
    const achando = !iguais && naW.length === 1 && ultima && sets.every((s) => s.k <= w);
    if (achando && tipoCarga(ex) !== "halter") {
      const passo = tipoCarga(ex) === "placa" ? PLACA_KG : 1;
      prox = Math.max(prox, w + Math.round((w * 0.1) / passo) * passo);
    }
    const pesou = Math.min(...sets.filter((s) => s.k > w).map((s) => s.k));
    if (prox >= pesou) return { tipo: "manter", carga: w, txt: `${textoCarga(ex, w)} · ${emPlacas(ex) ? placasDe(pesou) : fmtKg(pesou)} ainda pesou: faça ${hi + 2} reps antes de subir` };
    return { tipo: "subir", carga: prox, de: w, txt: textoSubida(ex, w, prox) };
  }
  const falhou = naW.some((s) => s.r < lo);
  if (!w) return { tipo: "manter", carga: 0, txt: `peso do corpo · feche ${hi} em todas` };
  return {
    tipo: "manter", carga: w,
    txt: falhou ? `${textoCarga(ex, w)} · ganhe reps (mín. ${lo})` : `${textoCarga(ex, w)} · feche ${hi} em todas para subir`,
  };
}

/* carga de retorno: ~90% da última, arredondada pro que existe no equipamento */
function cargaRetorno(kg, ex) {
  return arredondaCarga(ex, (Number(kg) || 0) * RETORNO.fator);
}

/* Troca o programa salvo pelo atual quando a versão do programa mudou.
   Mantém séries, conclusões e pesos — só troca treinos e acerta marcos. */
function migrarPrograma(d) {
  if ((d.programaVersao || 0) >= PROGRAMA_VERSAO) return { ...d, migrou: false };
  const datasNovas = new Set(MARCOS_PROGRAMA.map((m) => m.data));
  const marcos = [
    ...(d.marcos || []).filter((m) => m.tipo === "creatina" || (!MARCOS_REMOVIDOS.includes(m.data) && !datasNovas.has(m.data))),
    ...MARCOS_PROGRAMA,
  ];
  const series = (d.series || []).map((s) => {
    const r = RENOMEAR_POR_DATA.find((x) => x.de === s.exercicio && x.datas.includes(diaLocal(s.data)));
    if (r) return { ...s, exercicio: r.para };
    /* v32: em 17/12 o "5" da barra fixa eram 5 placas de AJUDA (~25 kg), não peso extra */
    if (!BENICIO && s.exercicio === "Barra Fixa" && Number(s.carga) === 5 && diaLocal(s.data) === "2026-12-17") return { ...s, carga: -25 };
    return RENOMEAR_EXERCICIOS[s.exercicio] ? { ...s, exercicio: RENOMEAR_EXERCICIOS[s.exercicio] } : s;
  });
  return { ...d, treinos: TREINOS_PADRAO, series, marcos, programaVersao: PROGRAMA_VERSAO, migrou: true };
}

function inicioSemanaISO() {
  const d = new Date();
  const diaSemana = d.getDay();
  const offset = diaSemana === 0 ? 6 : diaSemana - 1;
  d.setDate(d.getDate() - offset);
  d.setHours(0, 0, 0, 0);
  return diaLocal(d);
}

const DOW = { "Domingo": 0, "Segunda": 1, "Terça": 2, "Quarta": 3, "Quinta": 4, "Sexta": 5, "Sábado": 6 };
const NOME_DIA = Object.keys(DOW);

function semear() {
  const linhas = [];
  HISTORICO_IMPORTADO.forEach(([data, treino, exercicio, sets]) => {
    sets.forEach(([reps, carga], i) => {
      linhas.push({
        id: `seed-${data}-${treino}-${chave(exercicio)}-${i + 1}`,
        data: `${data}T19:0${i}:00.000Z`, treino, exercicio,
        serie: i + 1, reps, carga, obs: "importado do histórico do chat",
        status: "✅ Completo", sincronizado: true,
      });
    });
  });
  return linhas;
}

/* injeta Inter uma vez + números tabulares e toque limpo no celular */
function useFonte() {
  useEffect(() => {
    if (document.getElementById("zizu-font")) return;
    const l = document.createElement("link");
    l.id = "zizu-font";
    l.rel = "stylesheet";
    l.href = "https://fonts.googleapis.com/css2?family=Barlow+Condensed:ital,wght@0,600;0,700;0,800;1,800&family=Inter:wght@400;500;600;700;800&display=swap";
    document.head.appendChild(l);
    const st = document.createElement("style");
    st.textContent = `body{font-feature-settings:"tnum" 1,"cv11" 1;-webkit-font-smoothing:antialiased;-moz-osx-font-smoothing:grayscale}
      button,input{-webkit-tap-highlight-color:transparent}
      button:focus-visible,input:focus-visible,a:focus-visible,[tabindex]:focus-visible{outline:2px solid #C8F031;outline-offset:2px}
      .sem-barra::-webkit-scrollbar{display:none}.sem-barra{scrollbar-width:none}
      .zf-display{font-family:${DISPLAY};font-feature-settings:"tnum" 1;letter-spacing:-0.01em}
      @keyframes zfEntraEsq{0%{transform:translateX(-140px);opacity:0}70%{opacity:1}100%{transform:translateX(0);opacity:1}}
      @keyframes zfEntraDir{0%{transform:translateX(140px);opacity:0}70%{opacity:1}100%{transform:translateX(0);opacity:1}}
      @keyframes zfSobe{0%{transform:translateY(14px);opacity:0}100%{transform:translateY(0);opacity:1}}
      @keyframes zfPulso{0%,100%{transform:scale(1)}50%{transform:scale(1.04)}}
      @keyframes zfLevanta{0%,100%{transform:translateY(0)}50%{transform:translateY(-10px)}}
      @keyframes zfSai{to{opacity:0;transform:scale(1.03)}}
      @keyframes zfFade{from{opacity:0}to{opacity:1}}
      @media (prefers-reduced-motion: reduce){*{animation-duration:.01ms!important;animation-delay:0ms!important;transition-duration:.01ms!important}}`;
    document.head.appendChild(st);
  }, []);
}

/* tema do celular (prefers-color-scheme), acompanhando quando ele muda */
function useSistemaEscuro() {
  const q = () => !window.matchMedia?.("(prefers-color-scheme: light)").matches;
  const [escuro, setEscuro] = useState(q);
  useEffect(() => {
    const m = window.matchMedia?.("(prefers-color-scheme: dark)");
    if (!m) return;
    const on = () => setEscuro(m.matches);
    m.addEventListener ? m.addEventListener("change", on) : m.addListener(on);
    return () => (m.removeEventListener ? m.removeEventListener("change", on) : m.removeListener(on));
  }, []);
  return escuro;
}

/* ---------------------------------------------------------------- app */

/* entrada: o link do Enzo (?exercicios) abre só o acervo; o resto é o app do Breno */
export default function App() {
  return MODO_AMIGO ? <AppAmigo /> : <AppTreino />;
}

function AppTreino() {
  useFonte();
  /* v27: escuro por padrão; claro só se ele escolher em Mais (tema antigo
     "seguir o celular" e a cor de destaque deixaram de existir) */
  const [modoTema, setModoTema] = useState("dark"); // dark | light
  const [aba, setAba] = useState("treinos");
  const [boasVindas, setBoasVindas] = useState(() => primeiraAberturaDoDia(chavePerfil("zizufit:boasvindas")));
  const [carregando, setCarregando] = useState(true);
  const [treinosSalvos, setTreinos] = useState(TREINOS_PADRAO);
  const treinos = useMemo(() => treinosDaSemana(treinosSalvos), [treinosSalvos]); /* com as trocas da semana; o salvo continua sendo o programa */
  const [series, setSeries] = useState([]);
  const [marcos, setMarcos] = useState([]);
  const [conclusoes, setConclusoes] = useState([]);
  const [pesos, setPesos] = useState([]);     // [{ id, data, kg, cintura? }]
  const [cardios, setCardios] = useState([]); // [{ id, data, tipo, minutos, modo?, km?, kcal?, nivel?, rpm? }]
  const [bike, setBike] = useState(null);     // cronômetro da bike (ver novaBike)
  const [matinal, setMatinal] = useState({}); // rotina Acorda: { "aaaa-mm-dd": [ids feitos] }
  const [creatina, setCreatina] = useState([]); // v30: dias em que tomou ["aaaa-mm-dd", ...]
  const [descanso, setDescanso] = useState(90);
  const [sessao, setSessao] = useState(null); // { treino, exercicio, inicio, aquecido?, trocas? }
  const treinosSessao = aplicarTrocasSessao(treinos, sessao); /* com a troca feita na hora */
  const [aviso, setAviso] = useState(null);
  const [treinoFinalizado, setTreinoFinalizado] = useState(null);
  const importInput = useRef(null);
  /* v28: nuvem */
  const [recuperar, setRecuperar] = useState(false);       // aparelho vazio → TelaRecuperar
  const [mostrarCodigo, setMostrarCodigo] = useState(false); // aviso único com o código
  const [nuvem, setNuvem] = useState({ estado: lerCodigo() ? "pendente" : "desligada" }); // ok|enviando|offline|erro|conflito
  const ultimoEnvioRef = useRef("");
  const backupRef = useRef(null);
  const envioTimerRef = useRef(null);
  const ultimoOkRef = useRef(0);
  const forcarRef = useRef(false); /* depois de trazer uma cópia antiga de propósito */

  const tema = modoTema === "light" ? "light" : "dark";
  const c = useMemo(() => ({ ...THEMES[tema], accentSoft: `${THEMES[tema].accent}24` }), [tema]);

  /* fundo da página + barra do navegador acompanham o tema */
  useEffect(() => {
    document.body.style.background = c.bg;
    document.documentElement.style.colorScheme = tema;
    let m = document.querySelector('meta[name="theme-color"]');
    if (!m) { m = document.createElement("meta"); m.name = "theme-color"; document.head.appendChild(m); }
    m.content = c.bg;
  }, [c.bg, tema]);

  const mostrarAviso = useCallback((txt, ms = 4000) => {
    setAviso(txt);
    if (ms) setTimeout(() => setAviso(null), ms);
  }, []);

  useEffect(() => {
    (async () => {
      const bruto = await lerBruto();
      const d = bruto ? migrarPrograma(bruto) : null;

      if (d) {
        setTreinos(d.treinos?.length ? d.treinos : TREINOS_PADRAO);
        setMarcos(d.marcos || []);
        setPesos(d.pesos || []);
        setCardios(d.cardios || []);
        setMatinal(d.matinal || {});
        setCreatina(d.creatina || []);
        if (d.migrou) mostrarAviso("Programa novo carregado — seu histórico foi mantido.", 6000);
        setDescanso(d.descanso ?? 90);
        /* v27: só vale a escolha feita a partir da v27 (temaV27) */
        if (d.temaV27 === "light") setModoTema("light");

        let seriesCarregadas = d.series || [];
        let conclusoesCarregadas = d.conclusoes || [];
        let sessaoCarregada = d.sessao || null;

        if (sessaoCarregada) {
          const emAndamento = seriesCarregadas.filter(
            (s) => s.treino === sessaoCarregada.treino && s.status === "⏳ Em andamento"
          );
          const ultimoDia = emAndamento.map((s) => diaLocal(s.data)).sort().at(-1);
          if (ultimoDia && ultimoDia < diaLocal()) {
            seriesCarregadas = seriesCarregadas.map((s) =>
              s.status === "⏳ Em andamento" ? { ...s, status: "✅ Completo" } : s
            );
            if (!conclusoesCarregadas.some((x) => x.data === ultimoDia && x.treino === sessaoCarregada.treino)) {
              conclusoesCarregadas = [
                ...conclusoesCarregadas,
                { id: uid(), data: ultimoDia, treino: sessaoCarregada.treino, parcial: true, autoFinalizado: true },
              ];
            }
            mostrarAviso(`Treino ${sessaoCarregada.treino} de ${dataBR(ultimoDia)} foi finalizado automaticamente — tinha ficado aberto.`, 6000);
            sessaoCarregada = null;
          } else if (!ultimoDia && sessaoCarregada.inicio && diaLocal(new Date(sessaoCarregada.inicio)) < diaLocal()) {
            /* v31: treino aberto em outro dia sem nenhuma série → só fecha (o
               relógio ficava contando "47:59" para sempre) */
            sessaoCarregada = null;
          }
        }

        setSeries(seriesCarregadas);
        setConclusoes(conclusoesCarregadas);
        setSessao(sessaoCarregada);
        if (sessaoCarregada) setAba("sessao");

        /* bike aberta: continua de onde estava (só no mesmo dia) */
        if (d.bike?.etapas && d.bike.inicio) { /* inicio 0 = tela de escolha da v23, que não existe mais */
          if (d.bike.data === diaLocal()) {
            setBike(d.bike);
            setAba("bike");
          } else if (d.bike.inicio && !d.bike.fim) {
            mostrarAviso("A bike de outro dia tinha ficado aberta e foi descartada.", 6000);
          }
        }

        if (d.fimEm) {
          if (d.pausadoEm) {
            setFimEm(d.fimEm); setPausadoEm(d.pausadoEm);
            setTotalDescanso(d.totalDescanso || (d.descanso ?? 90));
          } else if (d.fimEm > Date.now()) {
            setFimEm(d.fimEm);
            setTotalDescanso(d.totalDescanso || (d.descanso ?? 90));
          }
        }
        /* v28: app que já tinha dados e ainda não tem código → liga a nuvem */
        if (NUVEM_ATIVA && !lerCodigo()) { gravarCodigo(novoCodigo()); setMostrarCodigo(true); }
      } else if (NUVEM_ATIVA) {
        /* v28: aparelho vazio (app apagado / celular novo) → tela de recuperar
           em vez de começar do zero sem avisar */
        setRecuperar(true);
      } else {
        setSeries(semear());
        setMarcos([...MARCOS_IMPORTADOS, ...MARCOS_PROGRAMA]);
      }
      setCarregando(false);
    })();
  }, []); // eslint-disable-line

  /* timer de descanso — relógio de parede (timestamp alvo) */
  const [fimEm, setFimEm] = useState(0);
  const [pausadoEm, setPausadoEm] = useState(0);
  const [totalDescanso, setTotalDescanso] = useState(90);
  const [restante, setRestante] = useState(0);
  const [alarme, setAlarme] = useState(false);
  const alarmeRef = useRef(false);

  const dispararAlarme = useCallback(() => {
    if (alarmeRef.current) return;
    alarmeRef.current = true;
    setAlarme(true);
    try { navigator.vibrate?.([300, 120, 300, 120, 500]); } catch {}
    bip(3);
  }, []);

  const iniciarDescanso = useCallback((seg) => {
    alarmeRef.current = false;
    setAlarme(false);
    setTotalDescanso(seg);
    setPausadoEm(0);
    setFimEm(Date.now() + seg * 1000);
    setRestante(seg);
  }, []);

  const fecharDescanso = useCallback(() => {
    alarmeRef.current = false;
    setAlarme(false);
    setFimEm(0); setPausadoEm(0); setRestante(0);
  }, []);

  const alternarDescanso = useCallback(() => {
    setPausadoEm((p) => {
      if (p) { setFimEm((f) => f + (Date.now() - p)); return 0; }
      return Date.now();
    });
  }, []);

  const maisDescanso = useCallback((seg = 15) => {
    alarmeRef.current = false;
    setAlarme(false);
    setFimEm((f) => (f || Date.now()) + seg * 1000);
  }, []);

  useEffect(() => {
    if (!fimEm || pausadoEm) return;
    const upd = () => {
      const r = Math.max(0, Math.round((fimEm - Date.now()) / 1000));
      setRestante(r);
      if (r <= 0) dispararAlarme();
    };
    upd();
    const iv = setInterval(upd, 500);
    const onVis = () => { if (document.visibilityState === "visible") upd(); };
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("focus", onVis);
    return () => {
      clearInterval(iv);
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("focus", onVis);
    };
  }, [fimEm, pausadoEm, dispararAlarme]);

  /* ---------- bike com cronômetro (v23) ---------- */
  const bikeRodando = !!bike && !!bike.inicio && !bike.fim && !bike.pausadoEm;
  const bikeRef = useRef(bike);
  bikeRef.current = bike;
  const bipBikeRef = useRef({ idx: null, chave: null });

  /* o iPhone só toca som depois de um toque na tela — destrava a cada toque */
  useEffect(() => {
    const f = () => desbloquearAudio();
    document.addEventListener("touchend", f, true);
    document.addEventListener("click", f, true);
    return () => {
      document.removeEventListener("touchend", f, true);
      document.removeEventListener("click", f, true);
    };
  }, []);

  /* fim da bike (completa ou encerrada antes): registra o cardio com o tempo real */
  const concluirBike = useCallback((parcial) => {
    const b = bikeRef.current;
    if (!b || !b.inicio || b.fim) return;
    const fim = b.pausadoEm || Date.now();
    const minutos = minutosBike(estadoBike({ ...b, fim }).realMs);
    if (minutos < 1) {
      bikeRef.current = null;
      setBike(null);
      setAba((a) => (a === "bike" ? "treinos" : a));
      mostrarAviso("Bike descartada — menos de 1 minuto.");
      return;
    }
    const id = uid();
    const dados = {};
    CAMPOS_BIKE.forEach(([k]) => {
      const n = Number(String(b.dados?.[k] ?? "").replace(",", "."));
      if (n > 0) dados[k] = n;
    });
    setCardios((a) => [...a, { id, data: b.data, tipo: b.tipo, minutos, modo: b.modo, ...dados }]);
    const nova = { ...b, fim, cardioId: id, parcial };
    bikeRef.current = nova;
    setBike(nova);
    if (!parcial) {
      try { navigator.vibrate?.([300, 120, 300, 120, 500]); } catch {}
      bip(3);
      setAba("bike"); /* mostra o resumo, onde ele pode pôr os dados da bike */
    }
  }, [mostrarAviso]);

  /* bips: 3-2-1 no fim de cada etapa e um bip na troca (tiro = bip triplo agudo) */
  useEffect(() => {
    if (!bikeRodando) return;
    const upd = () => {
      const b = bikeRef.current;
      if (!b || !b.inicio || b.fim || b.pausadoEm) return;
      const e = estadoBike(b);
      if (e.acabou) { concluirBike(false); return; }
      const marca = bipBikeRef.current;
      if (marca.idx !== null && e.idx !== marca.idx) {
        bipEtapa(e.etapa.tipo === "tiro");
        try { navigator.vibrate?.(e.etapa.tipo === "tiro" ? [200, 80, 200, 80, 200] : [400]); } catch {}
      }
      marca.idx = e.idx;
      const s = Math.ceil(e.restanteEtapaMs / 1000);
      const chave = `${e.idx}:${s}`;
      if (s >= 1 && s <= 3 && e.etapa.seg > 5 && marca.chave !== chave) {
        marca.chave = chave;
        bipCurto();
      }
    };
    upd();
    const iv = setInterval(upd, 200);
    const onVis = () => { if (document.visibilityState === "visible") upd(); };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      clearInterval(iv);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [bikeRodando, concluirBike]);

  /* v24: sem escolher nada — "Começar" já sai pedalando o plano do dia
     (zona 2 ou tiros, conforme o dia). Se já tem bike rodando, só abre. */
  const abrirBike = useCallback(() => {
    const atual = bikeRef.current;
    if (!(atual && atual.inicio && !atual.fim && atual.data === hoje())) {
      desbloquearAudio();
      fecharDescanso();
      bipBikeRef.current = { idx: 0, chave: null };
      const nova = { ...novaBike(cardioDoDia()), inicio: Date.now() };
      bikeRef.current = nova;
      setBike(nova);
      bipEtapa(false);
    }
    setAba("bike");
  }, [fecharDescanso]);
  const alternarBike = useCallback(() => {
    setBike((b) => (!b ? b : b.pausadoEm
      ? { ...b, pausaMs: (b.pausaMs || 0) + Date.now() - b.pausadoEm, pausadoEm: 0 }
      : { ...b, pausadoEm: Date.now() }));
  }, []);
  const pularEtapaBike = useCallback(() => {
    setBike((b) => {
      if (!b) return b;
      const e = estadoBike(b);
      return e.acabou || !e.proxima ? b : { ...b, pulouMs: (b.pulouMs || 0) + e.restanteEtapaMs };
    });
  }, []);
  const maisMinutoBike = useCallback(() => {
    setBike((b) => {
      if (!b) return b;
      const { idx } = estadoBike(b);
      return { ...b, etapas: b.etapas.map((x, i) => (i === idx ? { ...x, seg: x.seg + 60 } : x)) };
    });
  }, []);
  const dadoBike = useCallback((k, v) => {
    setBike((b) => (b ? { ...b, dados: { ...b.dados, [k]: v } } : b));
    const id = bikeRef.current?.cardioId;
    if (!id) return;
    const n = Number(String(v).replace(",", "."));
    setCardios((a) => a.map((x) => {
      if (x.id !== id) return x;
      const y = { ...x };
      if (n > 0) y[k] = n; else delete y[k];
      return y;
    }));
  }, []);
  const fecharBike = useCallback(() => {
    bikeRef.current = null;
    setBike(null);
    setAba("treinos");
  }, []);

  /* mantém a tela acesa durante TODO o treino (e o descanso) */
  useEffect(() => {
    const ativo = !!sessao || (fimEm > 0 && !pausadoEm) || bikeRodando;
    if (!ativo || !("wakeLock" in navigator)) return;
    let lock = null;
    const pedir = () => navigator.wakeLock.request("screen").then((l) => { lock = l; }).catch(() => {});
    pedir();
    const onVis = () => { if (document.visibilityState === "visible") pedir(); };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      if (lock) lock.release().catch(() => {});
    };
  }, [sessao, fimEm, pausadoEm, bikeRodando]);

  const [semPersistencia, setSemPersistencia] = useState(false);
  const [ultimoSalvo, setUltimoSalvo] = useState(0);

  const salvar = useCallback(async () => {
    const ok = await gravarBruto({
      perfil: PERFIL, programaVersao: PROGRAMA_VERSAO,
      treinos: treinosSalvos, series, marcos, conclusoes, pesos, cardios, matinal, creatina, descanso, sessao, temaV27: modoTema,
      fimEm, pausadoEm, totalDescanso, bike,
    });
    setSemPersistencia(!ok);
    if (ok) setUltimoSalvo(Date.now());
  }, [treinosSalvos, series, marcos, conclusoes, pesos, cardios, matinal, creatina, descanso, sessao, modoTema, fimEm, pausadoEm, totalDescanso, bike]);

  /* o que vai para a nuvem = o mesmo conteúdo do arquivo de backup */
  backupRef.current = {
    v: 8, perfil: PERFIL, programaVersao: PROGRAMA_VERSAO,
    treinos: treinosSalvos, series, marcos, conclusoes, pesos, cardios, matinal, creatina, descanso, temaV27: modoTema,
  };

  const enviarNuvem = useCallback(async ({ forcar = false, keepalive = false } = {}) => {
    const codigo = lerCodigo();
    if (!NUVEM_ATIVA || !codigo || !backupRef.current) return;
    forcar = forcar || forcarRef.current;
    const obj = backupRef.current;
    const txt = JSON.stringify(obj);
    if (!forcar && txt === ultimoEnvioRef.current) {
      /* a nuvem já tem exatamente isto: apaga um aviso de erro antigo */
      setNuvem((n) => (n.estado === "ok" ? n : { estado: "ok", em: ultimoOkRef.current || Date.now() }));
      return;
    }
    clearTimeout(envioTimerRef.current);
    setNuvem((n) => ({ ...n, estado: "enviando" }));
    try {
      const { dados, z } = await comprimir(JSON.stringify({ ...obj, exportado: new Date().toISOString() }));
      const r = await chamarNuvem("salvar", codigo, { dados, z, n: obj.series.length, salvoEm: Date.now(), dia: hoje(), forcar }, keepalive);
      if (r.status === 200) { ultimoEnvioRef.current = txt; forcarRef.current = false; ultimoOkRef.current = Date.now(); setNuvem({ estado: "ok", em: ultimoOkRef.current }); }
      else if (r.status === 409) setNuvem({ estado: "conflito", meta: r.meta, local: obj.series.length });
      else setNuvem({ estado: "erro", erro: r.erro || `erro ${r.status}` });
    } catch {
      setNuvem((n) => ({ ...n, estado: "offline" }));
    }
  }, []);

  useEffect(() => { if (!carregando && !recuperar) salvar(); }, [series, marcos, conclusoes, pesos, cardios, matinal, creatina, descanso, sessao, modoTema, treinosSalvos, fimEm, pausadoEm, bike, carregando, recuperar]); // eslint-disable-line

  /* nuvem: manda uns segundos depois de cada mudança (várias séries seguidas
     viram um envio só), na hora ao fechar/trocar de app e quando a internet volta */
  useEffect(() => {
    if (!NUVEM_ATIVA || carregando || recuperar || !ultimoSalvo) return;
    clearTimeout(envioTimerRef.current);
    envioTimerRef.current = setTimeout(() => enviarNuvem(), 4000);
  }, [ultimoSalvo, carregando, recuperar, enviarNuvem]);
  useEffect(() => {
    if (!NUVEM_ATIVA) return;
    const aoSair = () => { if (document.visibilityState === "hidden") enviarNuvem({ keepalive: true }); };
    const aoVoltarNet = () => enviarNuvem();
    document.addEventListener("visibilitychange", aoSair);
    window.addEventListener("online", aoVoltarNet);
    return () => {
      document.removeEventListener("visibilitychange", aoSair);
      window.removeEventListener("online", aoVoltarNet);
    };
  }, [enviarNuvem]);

  /* rotina Acorda: marca/desmarca um item hoje (valor = true/false força) */
  const marcarMatinal = useCallback((id, valor) => {
    const dia = hoje();
    setMatinal((m) => {
      const feitos = m[dia] || [];
      const tem = feitos.includes(id);
      const quer = valor === undefined ? !tem : valor;
      if (quer === tem) return m;
      return { ...m, [dia]: quer ? [...feitos, id] : feitos.filter((x) => x !== id) };
    });
  }, []);

  /* v30 creatina: um toque no pote marca/desmarca o dia (hoje ou um dia que já passou) */
  const marcarCreatina = useCallback((dia = hoje()) => {
    if (dia > hoje()) return;
    setCreatina((lista) => (lista.includes(dia) ? lista.filter((x) => x !== dia) : [...lista, dia].sort()));
  }, []);

  /* o marco "Creatina" no calendário fica sempre no primeiro dia marcado */
  useEffect(() => {
    if (carregando) return;
    const ini = [...creatina].sort()[0] || null;
    setMarcos((ms) => {
      const atual = ms.filter((m) => m.tipo === "creatina");
      if (atual.length === (ini ? 1 : 0) && (atual[0]?.data || null) === ini) return ms;
      const resto = ms.filter((m) => m.tipo !== "creatina");
      return ini ? [...resto, { data: ini, tipo: "creatina", nota: NOTA_MARCO_CREATINA }] : resto;
    });
  }, [creatina, carregando]);

  /* aviso dentro do app: a partir das 18h, se a creatina de hoje não foi
     marcada, aparece uma vez por dia (fora do treino/bike/alongamento) */
  const creatinaHojeRef = useRef(false);
  creatinaHojeRef.current = creatina.includes(hoje());
  const emFocoRef = useRef(false);
  emFocoRef.current = aba === "sessao" || aba === "bike" || aba === "matinal";
  useEffect(() => {
    if (carregando || recuperar || MODO_AMIGO || !RECURSOS.creatina) return;
    const checar = () => {
      if (creatinaHojeRef.current || emFocoRef.current || document.visibilityState === "hidden") return;
      if (new Date().getHours() < HORA_AVISO_CREATINA) return;
      try {
        if (localStorage.getItem(CHAVE_AVISO_CREATINA) === hoje()) return;
        localStorage.setItem(CHAVE_AVISO_CREATINA, hoje());
      } catch { /* sem localStorage: avisa mesmo assim */ }
      mostrarAviso("💊 Ainda não marcou a creatina de hoje — toque no pote quando tomar.", 7000);
    };
    checar();
    const iv = setInterval(checar, 60000);
    document.addEventListener("visibilitychange", checar);
    return () => { clearInterval(iv); document.removeEventListener("visibilitychange", checar); };
  }, [carregando, recuperar, mostrarAviso]);

  /* toda troca de aba começa no topo */
  useEffect(() => { window.scrollTo(0, 0); }, [aba]);

  const registrarCardio = ({ tipo, minutos }) => {
    setCardios((a) => [...a, { id: uid(), data: hoje(), tipo, minutos }]);
    mostrarAviso(`Cardio registrado: ${(TIPO_CARDIO[tipo] || tipo).toLowerCase()}, ${minutos} min.`);
  };
  const removerCardio = (id) => setCardios((a) => a.filter((x) => x.id !== id));

  const seriesFeitas = useCallback(
    (exNome, exceto) => series.filter(
      (s) => s.exercicio === exNome && diaLocal(s.data) === hoje() && s.id !== exceto
    ).length,
    [series]
  );

  const registrarSerie = ({ exercicio, reps, carga, obs, descansoEx }) => {
    const nSerie = seriesFeitas(exercicio) + 1;
    const nova = {
      id: uid(), data: new Date().toISOString(), treino: sessao.treino,
      exercicio, serie: nSerie, reps, carga, obs: obs || "",
      status: "⏳ Em andamento", sincronizado: false,
    };
    setSeries((a) => [...a, nova]);

    const treino = treinosSessao.find((t) => t.id === sessao.treino);
    const ex = treino?.exercicios.find((e) => e.nome === exercicio);
    if (!treino || !ex) { iniciarDescanso(descansoEx || descanso); return; }
    const feitas = (nome) => seriesFeitas(nome) + (nome === exercicio ? 1 : 0);
    const pendentes = treino.exercicios.filter((e) => feitas(e.nome) < e.series);
    const par = parceiroBiset(treino, ex);

    // bi-set: o par ainda não fez esta rodada → vai direto, sem descanso
    // (rodada conta as séries feitas no exercício original antes de uma troca)
    if (par && feitas(par.nome) < par.series && feitas(par.nome) + (par.jaFeitas || 0) < nSerie + (ex.jaFeitas || 0)) {
      fecharDescanso();
      setSessao((s) => ({ ...s, exercicio: par.nome }));
      return;
    }
    // fechou a última série do treino: finaliza já contando a recém-registrada
    if (!pendentes.length) { concluirSessao({ extra: nova }); return; }

    iniciarDescanso(descansoEx || descanso);
    if (par) {
      // fim da rodada: volta para o 1º do par que ainda tem série
      const bloco = treino.exercicios.filter((e) => e.biset === ex.biset);
      const prox = bloco.find((e) => feitas(e.nome) < e.series);
      if (prox) { if (prox.nome !== exercicio) setSessao((s) => ({ ...s, exercicio: prox.nome })); return; }
      setSessao((s) => ({ ...s, exercicio: pendentes[0].nome }));
      mostrarAviso(`Bi-set concluído. Próximo: ${pendentes[0].nome}.`, 3500);
      return;
    }
    if (feitas(exercicio) >= ex.series) {
      setSessao((s) => ({ ...s, exercicio: pendentes[0].nome }));
      mostrarAviso(`${exercicio} concluído. Próximo: ${pendentes[0].nome}.`, 3500);
    }
  };

  /* troca o exercício só neste treino. v32: as séries que ele já fez ficam no
     exercício em que foram feitas (antes mudavam de nome e sujavam o histórico)
     e contam no total: o novo pede só as que faltam. nome = null desfaz. */
  const trocarExercicio = (original, nome, equip) => {
    setSessao((s) => {
      const trocas = { ...(s.trocas || {}) };
      if (nome) trocas[original] = { nome, equip, feitas: seriesFeitas(original) };
      else delete trocas[original];
      return { ...s, trocas, exercicio: nome || original };
    });
    mostrarAviso(nome ? `Hoje: ${nome} no lugar de ${original}.` : `Voltou para ${original}.`, 3000);
  };

  const removerSerie = (id) => setSeries((a) => a.filter((s) => s.id !== id));
  const editarSerie = (id, patch) => setSeries((a) => a.map((s) => (s.id === id ? { ...s, ...patch } : s)));

  const concluirSessao = ({ auto = false, parcial = false, extra = null } = {}) => {
    if (!sessao) return;
    const idTreino = sessao.treino;
    const dia = hoje();
    const doDia = [...series, ...(extra ? [extra] : [])]
      .filter((s) => s.treino === idTreino && diaLocal(s.data) === dia);
    const volume = doDia.reduce((n, s) => n + Math.max(0, Number(s.carga) || 0) * (Number(s.reps) || 0), 0);
    const duracao = sessao.inicio ? Date.now() - sessao.inicio : 0;
    setSeries((a) => a.map((s) => (s.status === "⏳ Em andamento" ? { ...s, status: "✅ Completo" } : s)));
    setConclusoes((cs) =>
      cs.some((x) => x.data === dia && x.treino === idTreino)
        ? cs
        : [...cs, { id: uid(), data: dia, treino: idTreino, parcial }]
    );
    setSessao(null);
    fecharDescanso();
    setAba("treinos");
    setTreinoFinalizado({ treino: idTreino, auto, parcial, volume, duracao, series: doDia.length });
  };

  const encerrarSessao = () => {
    if (!sessao) return;
    const treino = treinosSessao.find((t) => t.id === sessao.treino);
    const completo = !!treino?.exercicios.every((e) => seriesFeitas(e.nome) >= e.series);
    concluirSessao({ parcial: !completo });
  };

  const toggleHandebol = () => {
    const dia = hoje();
    setConclusoes((cs) => {
      const jaTem = cs.some((x) => x.data === dia && x.treino === "handebol");
      if (jaTem) return cs.filter((x) => !(x.data === dia && x.treino === "handebol"));
      return [...cs, { id: uid(), data: dia, treino: "handebol" }];
    });
  };

  const iniciarTreino = (t) => {
    setSessao({ treino: t.id, exercicio: t.exercicios[0].nome, inicio: Date.now() });
    setAba("sessao");
  };

  const ultimaVez = (idTreino) => {
    const ds = [
      ...series.filter((s) => s.treino === idTreino).map((s) => diaLocal(s.data)),
      ...conclusoes.filter((x) => x.treino === idTreino).map((x) => x.data),
    ].filter((d) => d >= INICIO_PROGRAMA); /* letras de programas antigos não contam */
    return ds.length ? ds.sort().at(-1) : null;
  };

  const progressoSemanal = useMemo(() => {
    const inicio = inicioSemanaISO();
    const dias = new Set([
      ...series.filter((s) => diaLocal(s.data) >= inicio).map((s) => diaLocal(s.data)),
      ...conclusoes.filter((x) => x.data >= inicio).map((x) => x.data),
      ...cardios.filter((x) => x.data >= inicio).map((x) => x.data),
    ]);
    const treinosFeitos = new Set(
      conclusoes.filter((x) => x.data >= inicio && treinos.some((t) => t.id === x.treino)).map((x) => x.treino)
    );
    /* treinos feitos fora do app nesta semana (semana especial) */
    Object.entries(semanaEspecial()?.feitosFora || {}).forEach(([id, data]) => {
      if (data >= inicio) { treinosFeitos.add(id); dias.add(data); }
    });
    const handebol = conclusoes.filter((x) => x.data >= inicio && x.treino === "handebol").length;
    const essenciais = treinos.filter((t) => !t.extra);
    const essenciaisFeitos = essenciais.filter((t) => treinosFeitos.has(t.id)).length;
    /* seg–sex contam; fim de semana só se a semana especial pôs um treino que não é opcional nesse dia */
    const esp = semanaEspecial();
    const contaNaMeta = (w) => (w >= 1 && w <= 5) || (esp?.treinos?.[w] && !treinos.find((t) => t.id === esp.treinos[w])?.opcional);
    const diasUteis = [...dias].filter((d) => contaNaMeta(dowDe(d))).length;
    return { feitos: diasUteis, meta: semanaEspecial()?.meta || META_PADRAO, dias, inicio, treinosFeitos, handebol, essenciaisFeitos, essenciaisMeta: essenciais.length };
  }, [series, conclusoes, cardios, treinos]);

  const exportarDados = () => {
    try {
      const payload = JSON.stringify({
        v: 8, perfil: PERFIL, programaVersao: PROGRAMA_VERSAO, exportado: new Date().toISOString(),
        treinos: treinosSalvos, series, marcos, conclusoes, pesos, cardios, matinal, creatina, descanso, temaV27: modoTema,
      }, null, 2);
      const blob = new Blob([payload], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `zizufit-${BENICIO ? "benicio-" : ""}${MODO_TESTE ? "TESTE" : "backup"}-${hoje()}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      mostrarAviso("Backup gerado. Guarde o arquivo em local seguro.");
    } catch {
      mostrarAviso("Não consegui gerar o arquivo aqui. Tente pelo navegador.");
    }
  };

  const importarDados = (file) => {
    if (!file) return;
    const fr = new FileReader();
    fr.onload = () => {
      try {
        const bruto = JSON.parse(String(fr.result));
        const d = aplicarBackup(bruto);
        sairDaRecuperacao();
        mostrarAviso(d.migrou
          ? "Backup importado e programa novo aplicado — histórico mantido."
          : "Backup importado.", 6000);
      } catch (e) {
        mostrarAviso(e?.message === "outro-perfil"
          ? (BENICIO ? "Esse backup é do Breno — não entra no app do Benício." : "Esse backup é do Benício — não entra no seu app.")
          : "Arquivo inválido — esperava um backup .json do ZizuFIT.", 6000);
      }
    };
    fr.readAsText(file);
  };

  /* coloca um backup (arquivo ou nuvem) no lugar dos dados deste aparelho */
  const aplicarBackup = (bruto) => {
    if (!bruto || (!bruto.series && !bruto.conclusoes)) throw new Error("formato");
    /* v31: backup de um perfil nunca entra no outro */
    if (perfilDoBackup(bruto) !== PERFIL) throw new Error("outro-perfil");
    const d = migrarPrograma(bruto);
    if (d.treinos?.length) setTreinos(d.treinos);
    if (d.series) setSeries(d.series);
    setMarcos(d.marcos || [...MARCOS_IMPORTADOS, ...MARCOS_PROGRAMA]);
    if (d.conclusoes) setConclusoes(d.conclusoes);
    if (d.pesos) setPesos(d.pesos);
    if (d.cardios) setCardios(d.cardios);
    if (d.matinal) setMatinal(d.matinal);
    if (d.creatina) setCreatina(d.creatina);
    if (d.descanso != null) setDescanso(d.descanso);
    if (d.temaV27) setModoTema(d.temaV27 === "light" ? "light" : "dark");
    return d;
  };

  /* saindo da tela de recuperar sem usar a nuvem (arquivo ou do zero):
     código novo, que aparece uma vez para ele anotar */
  const sairDaRecuperacao = () => {
    if (!recuperar) return;
    if (!lerCodigo()) { gravarCodigo(novoCodigo()); setMostrarCodigo(true); }
    setNuvem({ estado: "pendente" });
    setRecuperar(false);
  };

  const recuperarDaNuvem = async (codigo, dia) => {
    const bruto = await baixarDaNuvem(codigo, dia); /* lança erro se não achar */
    aplicarBackup(bruto);
    gravarCodigo(codigo);
    ultimoEnvioRef.current = "";
    forcarRef.current = !!dia;
    setNuvem({ estado: "pendente" });
    setRecuperar(false);
    mostrarAviso(dia ? `Cópia de ${dataBR(dia)} recuperada da nuvem.` : "Treinos recuperados da nuvem.", 6000);
  };

  const comecarDoZero = () => {
    setSeries(semear());
    setMarcos([...MARCOS_IMPORTADOS, ...MARCOS_PROGRAMA]);
    sairDaRecuperacao();
  };

  if (carregando) {
    return (
      <div className="flex items-center justify-center h-96"
        style={{ background: c.bg, color: c.muted, fontFamily: SANS }}>
        Carregando seus treinos…
      </div>
    );
  }

  if (recuperar) {
    return (
      <div style={{ background: c.bg, color: c.ink, fontFamily: SANS, minHeight: "100dvh" }}>
        <input ref={importInput} type="file" accept="application/json,.json" hidden
          onChange={(e) => { importarDados(e.target.files?.[0]); e.target.value = ""; }} />
        <TelaRecuperar c={c} recuperar={recuperarDaNuvem}
          importar={() => importInput.current?.click()} doZero={comecarDoZero} />
        {aviso && (
          <div className="fixed left-0 right-0 bottom-6 z-50 px-4 pointer-events-none" role="status" aria-live="polite">
            <div className="max-w-md mx-auto px-4 py-3 rounded-2xl text-sm font-semibold"
              style={{ background: c.surface2, color: c.ink, boxShadow: c.sombra }}>{aviso}</div>
          </div>
        )}
      </div>
    );
  }

  const emSessao = aba === "sessao" && !!sessao;
  const emBike = aba === "bike" && !!bike;
    const emFoco = emSessao || emBike;
  const bikeNaPilula = !!bike && !!bike.inicio && !bike.fim && !emFoco;
  /* v27: descanso sem o "+15 s" e sem texto embaixo */
  const timer = fimEm > 0 ? {
    restante, total: totalDescanso, pausado: !!pausadoEm, acabou: restante <= 0,
    alternar: alternarDescanso, fechar: fecharDescanso,
  } : null;
  const TITULOS = { matinal: "Alongamento", exercicios: "Exercícios", historico: "Histórico", corpo: "Corpo", mais: "Mais", marcos: "Marcos", guia: "Guia" };
  const VOLTA_MAIS = ["marcos", "guia", "historico"];
  const treinoHoje = treinoDoDia(treinos, progressoSemanal.treinosFeitos);

  return (
    <div style={{ background: c.bg, color: c.ink, fontFamily: SANS, minHeight: "100dvh" }}>
      <input ref={importInput} type="file" accept="application/json,.json" hidden
        onChange={(e) => { importarDados(e.target.files?.[0]); e.target.value = ""; }} />

      <div className={`max-w-md mx-auto ${emFoco ? "pb-64" : "pb-40"}`}>
        {!emFoco && (
          <Topo c={c} titulo={TITULOS[aba] || null}
            voltar={VOLTA_MAIS.includes(aba) ? () => setAba("mais") : null} />
        )}

        {semPersistencia && (
          <div className="mx-4 mb-3 px-3 py-2.5 rounded-xl text-sm font-medium" style={{ background: c.pr, color: "#fff" }} role="alert">
            Não estou conseguindo salvar neste dispositivo. Vá em Mais →{" "}
            <b>Exportar backup</b> agora e evite recarregar a página.
          </div>
        )}

        {aba === "treinos" && (
          <TelaHoje c={c} treinos={treinos} sessao={sessao}
            progresso={progressoSemanal} iniciar={iniciarTreino} continuar={() => setAba("sessao")}
            cardios={cardios} registrarCardio={registrarCardio} removerCardio={removerCardio}
            bike={bike} abrirBike={abrirBike} marcos={marcos}
            creatina={creatina} marcarCreatina={RECURSOS.creatina ? marcarCreatina : null} />
        )}

        {aba === "matinal" && (
          <TelaMatinal c={c} feitos={matinal[hoje()] || []} marcar={marcarMatinal}
            />
        )}

        {aba === "sessao" && (
          sessao
            ? <TelaSessao c={c} sessao={sessao} setSessao={setSessao} treinos={treinosSessao} trocar={trocarExercicio}
                series={series} registrar={registrarSerie} encerrar={encerrarSessao}
                removerSerie={removerSerie} editarSerie={editarSerie} onExportar={exportarDados}
                timer={timer} sair={() => setAba("treinos")} />
            : <Vazio c={c} texto="Nenhum treino em andamento." acao="Voltar para Hoje" onAcao={() => setAba("treinos")} />
        )}

        {aba === "bike" && (
          bike
            ? <TelaBike c={c} bike={bike} alternar={alternarBike}
                pular={pularEtapaBike} maisMinuto={maisMinutoBike} encerrar={() => concluirBike(true)}
                dado={dadoBike} fechar={fecharBike} sair={() => setAba(sessao ? "sessao" : "treinos")} />
            : <Vazio c={c} texto="Nenhuma bike em andamento." acao="Voltar para Hoje" onAcao={() => setAba("treinos")} />
        )}

        {aba === "exercicios" && <TelaExercicios c={c} series={series} />}
        {aba === "historico" && <TelaHistorico c={c} series={series} treinos={treinos} />}
        {aba === "corpo" && <TelaCorpo c={c} pesos={pesos} setPesos={setPesos} series={series} />}
        {aba === "mais" && (
          <TelaMais c={c} modoTema={modoTema} setModoTema={setModoTema}
            ultimoSalvo={ultimoSalvo}
            onExportar={exportarDados} onImportar={() => importInput.current?.click()} abrir={setAba}
            nuvem={nuvem} enviarNuvem={enviarNuvem} recuperarDaNuvem={recuperarDaNuvem}
            verCodigo={() => setMostrarCodigo(true)} />
        )}
        {aba === "marcos" && <TelaMarcos c={c} marcos={marcos} setMarcos={setMarcos} />}
        {aba === "guia" && <TelaGuia c={c} treinos={treinos} />}
      </div>

      {mostrarCodigo && <AvisoCodigo c={c} fechar={() => setMostrarCodigo(false)} />}

      {aviso && (
        <div className="fixed left-0 right-0 z-50 pointer-events-none" role="status" aria-live="polite"
          style={{ top: emFoco ? "calc(max(0.5rem, env(safe-area-inset-top)) + 3.6rem)" : "max(0.75rem, env(safe-area-inset-top))" }}>
          <div className="max-w-md mx-auto px-4">
            <div className="px-4 py-3 rounded-2xl text-sm font-semibold"
              style={{ background: c.raised, color: c.ink, border: `1px solid ${c.line}`, boxShadow: "0 12px 30px -10px rgba(0,0,0,.6)" }}>{aviso}</div>
          </div>
        </div>
      )}

      {sessao && !emFoco && (
        <PilulaSessao c={c} sessao={sessao} onClick={() => setAba("sessao")} />
      )}

      {bikeNaPilula && (
        <PilulaBike c={c} bike={bike} acima={!!sessao} onClick={() => setAba("bike")} />
      )}

      {timer && !emFoco && (
        <BarraTimer c={c} {...timer} comPilula={!!sessao} />
      )}

      {treinoFinalizado && (
        <FimTreino c={c} info={treinoFinalizado}
          cardio={() => { setTreinoFinalizado(null); abrirBike(); }}
          fechar={() => setTreinoFinalizado(null)} />
      )}

      {!emFoco && <Abas c={c} aba={aba} setAba={setAba} />}

      {boasVindas && (
        <BoasVindas c={c} fechar={() => setBoasVindas(false)}
          saudacao={`${saudacaoDaHora()}, ${NOME_PERFIL}`}
          frase={fraseDoDia(BENICIO ? FRASES_BENICIO : FRASES_ZIZU)}
          titulo={treinoHoje && !progressoSemanal.treinosFeitos.has(treinoHoje.id) ? "Bom treino!" : "Bom descanso!"}
          sub={treinoHoje && !progressoSemanal.treinosFeitos.has(treinoHoje.id) ? `Treino ${treinoHoje.id} · ${treinoHoje.nome}` : null} />
      )}

      {/* moldura roxa em todas as telas: deixa claro que nada aqui vale */}
      {MODO_TESTE && (
        <div className="fixed inset-0 pointer-events-none" style={{ zIndex: 70, boxShadow: `inset 0 0 0 3px ${COR_TESTE}` }} />
      )}
    </div>
  );
}

/* ---------------------------------------------------------------- topo */

const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

/* marca ZIZUFIT: condensada, itálica, "FIT" em volt */
function Marca({ c, tamanho = 30, sufixo = "FIT" }) {
  return (
    <span className="zf-display font-extrabold italic uppercase leading-none select-none" style={{ fontSize: tamanho, letterSpacing: "-0.01em" }}>
      ZIZU<span style={{ color: c.accent }}>{sufixo}</span>
    </span>
  );
}

/* v27: topo mais baixo (não fica colado no relógio do iPhone), marca
   grande e a data do lado. Nas outras abas, o título da aba embaixo. */
function Topo({ c, titulo, voltar, sufixo }) {
  const agora = new Date();
  const dataTxt = `${NOME_DIA[agora.getDay()].replace("-feira", "")}, ${agora.getDate()} ${MESES[agora.getMonth()]}`;
  return (
    <header className="px-4 pb-4" style={{ paddingTop: "calc(env(safe-area-inset-top) + 1.75rem)" }}>
      <div className="flex items-center justify-between gap-3 min-h-[36px]">
        {voltar ? (
          <button type="button" onClick={voltar} className="flex items-center gap-0.5 -ml-1.5 py-1.5 pr-2 text-[15px] font-semibold" style={{ color: c.accent }}>
            <ChevronLeft size={20} /> Mais
          </button>
        ) : <Marca c={c} sufixo={sufixo} />}
        <div className="flex items-center gap-2 shrink-0">
          {MODO_TESTE && (
            <span className="px-1.5 py-0.5 rounded-md text-[10px] font-extrabold tracking-wider" style={{ background: COR_TESTE, color: "#fff" }}>TESTE</span>
          )}
          {BENICIO && (
            <span className="px-1.5 py-0.5 rounded-md text-[10px] font-extrabold tracking-wider" style={{ background: c.surface2, color: c.accent }}>BENÍCIO</span>
          )}
          <span className="text-[13px] font-semibold capitalize" style={{ color: c.muted }}>{dataTxt}</span>
        </div>
      </div>
      {titulo && <h1 className="zf-display text-[40px] font-extrabold uppercase leading-none mt-5">{titulo}</h1>}
    </header>
  );
}

/* ---------------------------------------------------------- boas-vindas (v27)
   Só na primeira abertura do dia (guarda a data neste aparelho). Barra
   recebendo as anilhas dos dois lados → saudação → frase → BOM TREINO!
   Some sozinha em ~4 s; um toque pula. */
function primeiraAberturaDoDia(chaveLS) {
  try {
    const d = hoje();
    if (window.localStorage.getItem(chaveLS) === d) return false;
    window.localStorage.setItem(chaveLS, d);
    return true;
  } catch { return false; }
}
function saudacaoDaHora() {
  const h = new Date().getHours();
  return h < 5 ? "Boa madrugada" : h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite";
}
/* mesma frase o dia todo; muda a cada dia */
function fraseDoDia(lista, sal = 0) {
  const d = hoje();
  let h = sal;
  for (let i = 0; i < d.length; i++) h = (h * 31 + d.charCodeAt(i)) >>> 0;
  return lista[h % lista.length];
}
const FRASES_ZIZU = [
  "Prescrição do dia: 1 treino, via oral, sem genérico.",
  "Diagnóstico: déficit de pump. Conduta: treinar agora.",
  "Hipertrofia não é contagiosa. Tem que pegar no ferro.",
  "O espelho da academia sentiu sua falta.",
  "Hoje o supino não sabe o que está vindo.",
  "Shape não chega por Pix.",
  "As anilhas tão com medo. Com razão.",
  "Quem pula perna vira picolé de palito.",
  "Seu eu do futuro mandou um áudio: \"vai logo\".",
  "Hoje tem treino. Desculpa, sofá.",
  "Cansou? Finge que é a última série. Mentira, faz mais uma.",
  "A Masmorra pode até dormir. O bíceps, não.",
  "Zizu em campo: a barra que lute.",
  "A academia é paga. O shape também. Vai.",
  "Mais uma série e você vira estátua grega. Spoiler: faltam muitas.",
  "Carga sobe, dignidade fica.",
  "Ninguém se arrependeu de ter treinado. Da batata-doce, talvez.",
  "A gravidade acordou forte hoje. Mostra quem manda.",
  "Aperta o core e finge que sabe o que tá fazendo.",
  "Bom dia pra todo mundo, menos pra preguiça.",
  "Seu músculo mandou mensagem: \"me usa\".",
  "Bike depois do treino. Ninguém tá ouvindo você reclamar.",
  "Hoje o leg press vai sentir saudade de você.",
  "Celular entre as séries não conta como alongamento.",
  "Tá com preguiça? Normal. Vai mesmo assim.",
  "O pump passa. A foto no espelho fica.",
  "O internato ainda não chegou. O treino chegou.",
  "Anamnese rápida: dormiu? comeu? Então bora.",
  "Sinais vitais estáveis, shape em evolução.",
  "Repouso absoluto só pra quem tá internado. Não é o caso.",
];
const FRASES_BENICIO = [
  "Shape não vem por delivery. Bora buscar.",
  "O Zizu já treinou hoje. Vai deixar ele na frente?",
  "Férias da escola, não do treino.",
  "Ombro largo não nasce pronto. Se constrói série por série.",
  "Hoje sobe a carga ou sobem as reps. Uma das duas.",
  "Treino feito vale mais que treino perfeito.",
  "1 hora de treino, 23 de descanso. Negócio justo.",
  "Costas em V começam hoje.",
  "Quem anota a carga evolui. Quem chuta, estaciona.",
  "O app tá aberto. Metade do caminho já foi.",
  "Bíceps não cresce no sofá. Já testaram.",
  "Disciplina é ir até no dia que não tá a fim.",
];
const FRASES_ENZO = [
  "O Zizu tá vendo se você abriu o app. Abriu. Agora falta treinar.",
  "Barriguinha de chopp não é tanquinho de cerveja, campeão.",
  "Aqui tem 150 exercícios. Nenhum se chama \"levantamento de coxinha\".",
  "O Zizu mandou avisar: ele sabe quando você pula o treino.",
  "Seu tênis de corrida perguntou se vocês ainda são amigos.",
  "Hoje é dia de queimar aquele rodízio de domingo.",
  "Abdômen existe, Enzo. Tá aí embaixo, bem guardadinho.",
  "Cada agachamento é um pastel a menos na consciência.",
  "Gordinho, mas determinado. Bora mudar só a primeira parte.",
  "Abrir o app e voltar a dormir não conta. O Zizu tá de olho.",
  "Correr atrás do lanche não conta como cardio.",
  "Você não tá gordo. Tá num bulking que nunca acaba.",
  "Se pão de queijo fosse exercício, você já era atleta olímpico.",
  "O Zizu perguntou se o app tá servindo. Não me faz passar vergonha.",
  "A balança não é inimiga. Ela só é sincera demais.",
  "Treino de hoje: menos garfo, mais ferro.",
  "O Zizu disse que vai conferir o shape no fim do mês. Boa sorte.",
  "Pochete natural não é acessório de academia.",
  "Já pensou se você treinasse com a mesma vontade que pede delivery?",
  "Relatório do Zizu: app aberto ✓ · treino ? · salgado ✓✓✓",
];

function BoasVindas({ c, saudacao, frase, titulo, sub, pergunta, fechar }) {
  const [saindo, setSaindo] = useState(false);
  const sair = useCallback(() => setSaindo(true), []);
  useEffect(() => { const t = setTimeout(sair, pergunta ? 6500 : 4600); return () => clearTimeout(t); }, [sair, pergunta]);
  useEffect(() => { if (!saindo) return; const t = setTimeout(fechar, 320); return () => clearTimeout(t); }, [saindo, fechar]);
  const anilha = (h, w, cor, atraso, lado) => (
    <span className="block rounded-[3px]" style={{
      height: h, width: w, background: cor,
      animation: `${lado === "e" ? "zfEntraEsq" : "zfEntraDir"} .55s cubic-bezier(.2,.9,.3,1.25) ${atraso}s both`,
    }} />
  );
  const placas = (lado) => {
    const ps = [[78, 15, c.accent, 0.15], [64, 12, "#F5F5F4", 0.35], [50, 10, "#6B6F78", 0.55]];
    const xs = ps.map(([h, w, cor, at], i) => <React.Fragment key={i}>{anilha(h, w, cor, at, lado)}</React.Fragment>);
    return <div className="flex items-center gap-[3px]">{lado === "e" ? [...xs].reverse() : xs}</div>;
  };
  return (
    <div role="dialog" aria-modal="true" aria-label={`${saudacao}. ${titulo}`} onClick={sair}
      className="fixed inset-0 flex flex-col items-center justify-center px-8 text-center cursor-pointer"
      style={{
        zIndex: 80, background: `radial-gradient(120% 80% at 50% 38%, ${c.accent}1C 0%, #09090A 60%), #09090A`, color: "#F5F5F4",
        animation: saindo ? "zfSai .32s ease forwards" : "zfFade .25s ease both",
      }}>
      {/* barra sendo carregada e levantada */}
      <div className="flex items-center" style={{ animation: "zfLevanta 1.6s ease-in-out 1s infinite" }} aria-hidden="true">
        {placas("e")}
        <span className="block h-[7px] w-[22px] rounded-sm" style={{ background: "#BFC2C8" }} />
        <span className="block h-[5px] w-[120px]" style={{ background: "linear-gradient(#D9DBDF,#8E929A)" }} />
        <span className="block h-[7px] w-[22px] rounded-sm" style={{ background: "#BFC2C8" }} />
        {placas("d")}
      </div>
      <div className="mt-10 text-lg font-semibold" style={{ color: "#C9CBD1", animation: "zfSobe .5s ease .75s both" }}>{saudacao}</div>
      <div className="mt-3 text-[17px] leading-snug max-w-[300px] font-medium" style={{ color: "#F5F5F4", animation: "zfSobe .5s ease 1.05s both" }}>
        {frase}
      </div>
      {pergunta && (
        <div className="mt-4 px-4 py-2 rounded-full text-[15px] font-bold" style={{ background: "#1F2023", color: c.accent, animation: "zfSobe .5s ease 1.4s both" }}>
          {pergunta}
        </div>
      )}
      <div className="zf-display mt-7 font-extrabold italic uppercase leading-[0.9]"
        style={{ fontSize: 64, color: c.accent, animation: `zfSobe .5s cubic-bezier(.2,.9,.3,1.3) ${pergunta ? 1.8 : 1.45}s both, zfPulso 1.4s ease-in-out ${pergunta ? 2.4 : 2}s infinite` }}>
        {titulo}
      </div>
      {sub && <div className="mt-3 text-[15px] font-semibold" style={{ color: "#C9CBD1", animation: `zfSobe .5s ease ${pergunta ? 2.1 : 1.75}s both` }}>{sub}</div>}
      <div className="absolute left-0 right-0 text-xs font-medium" style={{ bottom: "calc(env(safe-area-inset-bottom) + 28px)", color: "#8E929A", animation: "zfFade .4s ease 2.2s both" }}>
        toque para entrar
      </div>
    </div>
  );
}

function Selo({ c, status }) {
  const s = STATUS[status];
  if (!s) return null;
  const cor = c[s.cor] || c.muted;
  return (
    <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold inline-flex items-center gap-1"
      style={{ color: cor, background: `${cor}1F` }}>
      {status === "atencao" && "⚠"} {s.label}
    </span>
  );
}

/* aviso de uma linha; toca para ler inteiro */
function Aviso({ c, texto, cor, icone: Icone = Info }) {
  const [aberto, setAberto] = useState(false);
  return (
    <button type="button" onClick={() => setAberto((a) => !a)}
      className="w-full flex items-start gap-2.5 px-3.5 py-2.5 rounded-2xl text-left text-sm"
      style={{ background: c.surface2 }}>
      <Icone size={16} style={{ color: cor || c.muted, flexShrink: 0, marginTop: 2 }} />
      <span className={`flex-1 min-w-0 ${aberto ? "" : "truncate"}`}>{texto}</span>
      <ChevronDown size={16} style={{ color: c.muted, flexShrink: 0, marginTop: 2, transform: aberto ? "rotate(180deg)" : "none" }} />
    </button>
  );
}

/* botão redondo só com ícone */
function BotaoIcone({ c, icone: Icone, onClick, ativo, rotulo, size = 18 }) {
  return (
    <button type="button" onClick={onClick} aria-label={rotulo} title={rotulo}
      className="w-9 h-9 rounded-full flex items-center justify-center shrink-0"
      style={{ background: ativo ? c.accentSoft : c.surface2, color: ativo ? c.accent : c.ink }}>
      <Icone size={size} />
    </button>
  );
}

const INICIAL_DIA = { 1: "S", 2: "T", 3: "Q", 4: "Q", 5: "S", 6: "S", 0: "D" };
const subtituloTreino = (t) => t.nome; /* v26: nome inteiro ("Inferior B · Posterior + Glúteo") — é como ele chama os treinos */

/* ------------------------------------------------------------ tela 1 */

const SIGLA_DIA = { 0: "Dom", 1: "Seg", 2: "Ter", 3: "Qua", 4: "Qui", 5: "Sex", 6: "Sáb" };
/* "Superior B · Dorsal + Peito" → ["Superior B", "Dorsal + Peito"] */
const partesNome = (t) => { const [a, ...r] = t.nome.split("·"); return [a.trim(), r.join("·").trim()]; };
const treinoDaData = (treinos, iso) => {
  const agenda = semanaEspecial(iso)?.treinos;
  const dow = dowDe(iso);
  return (agenda ? treinos.find((x) => x.id === agenda[dow]) : treinos.find((x) => DOW[x.dia] === dow)) || null;
};

/* v27 — Hoje só com o necessário para a hora do treino: a semana em
   sequência (hoje em destaque, o resto apagado), e 3 abas: Treino ·
   Aeróbico · Alongamento. Tocar noutro dia mostra o treino daquele dia
   (para repor um treino ou adiantar). Sem lista de treinos, sem fim de
   semana, sem handebol. */
function TelaHoje({ c, treinos, sessao, progresso, iniciar, continuar, cardios, registrarCardio, removerCardio, bike, abrirBike, marcos = [], creatina = [], marcarCreatina }) {
  const h = hoje();
  const [diaSel, setDiaSel] = useState(h);
  const [painel, setPainel] = useState("treino");
  /* abas do dia: o Benício só tem Treino (sem aeróbico) → a barra some. v32: o
     alongamento saiu daqui (opcional, ficava sempre incompleto) e virou aba própria */
  const abasDia = [
    ["treino", "Treino"],
    ...(RECURSOS.aerobico ? [["aerobico", "Aeróbico"]] : []),
  ];
  const recCardio = cardioDoDia();
  const cardioFeito = cardios.some((x) => x.data === h);

  const dias = [1, 2, 3, 4, 5, 6, 0].map((dow, i) => {
    const iso = addDias(progresso.inicio, i);
    const tr = iso === h ? treinoDoDia(treinos, progresso.treinosFeitos) : treinoDaData(treinos, iso);
    const feito = progresso.dias.has(iso);
    return { iso, dow, tr, feito };
  });
  const sel = dias.find((d) => d.iso === diaSel) || dias.find((d) => d.iso === h);
  const t = sel?.tr || null;
  const feitoSemana = t && progresso.treinosFeitos.has(t.id);
  const avisos = marcosDoAviso(marcos);

  const escolherDia = (iso) => { setDiaSel(iso); setPainel("treino"); };

  return (
    <div className="px-4 space-y-4">
      {avisos.map((m, i) => (
        <div key={i} className="flex items-start gap-2.5 px-3.5 py-3 rounded-2xl text-sm leading-snug" style={{ background: c.surface, color: c.ink }}>
          <Flag size={16} style={{ color: (TIPOS_MARCO.find((x) => x.id === m.tipo) || TIPOS_MARCO[0]).cor, flexShrink: 0, marginTop: 2 }} />
          <span>{m.txt}</span>
        </div>
      ))}

      {/* ---------- semana em sequência ---------- */}
      <nav aria-label="Dias da semana" className="flex items-stretch gap-1.5">
        {dias.map((d) => {
          const ehHoje = d.iso === h;
          const ativo = d.iso === diaSel;
          const passou = d.iso < h;
          if (ehHoje) {
            return (
              <button key={d.iso} type="button" onClick={() => escolherDia(d.iso)} aria-current="date"
                aria-label={`Hoje, ${NOME_DIA[d.dow]}: ${d.tr ? `treino ${d.tr.id}` : "sem treino"}${d.feito ? ", feito" : ""}`}
                className="flex-[2.7] min-w-0 rounded-2xl px-3 py-2.5 text-left relative overflow-hidden"
                style={{ background: c.accent, color: c.accentInk, boxShadow: ativo ? "none" : `inset 0 0 0 2px ${c.accent}`, opacity: ativo ? 1 : 0.75 }}>
                <div className="text-[11px] font-bold uppercase tracking-wide" style={{ opacity: 0.75 }}>Hoje · {SIGLA_DIA[d.dow]}</div>
                <div className="zf-display text-[26px] font-extrabold uppercase leading-none mt-1 truncate">
                  {d.tr ? `Treino ${d.tr.id}` : "Livre"}
                </div>
                {d.feito && <Check size={16} strokeWidth={3} className="absolute right-2.5 top-2.5" />}
              </button>
            );
          }
          return (
            <button key={d.iso} type="button" onClick={() => escolherDia(d.iso)}
              aria-label={`${NOME_DIA[d.dow]}: ${d.tr ? `treino ${d.tr.id}` : "sem treino"}${d.feito ? ", feito" : ""}`}
              aria-pressed={ativo}
              className="flex-1 min-w-0 rounded-2xl py-2 flex flex-col items-center justify-center gap-1"
              style={{
                background: ativo ? c.surface2 : "transparent",
                boxShadow: ativo ? `inset 0 0 0 1.5px ${c.muted}` : "none",
                opacity: ativo ? 1 : passou && !d.feito ? 0.32 : 0.5,
              }}>
              <span className="text-[11px] font-bold" style={{ color: c.muted }}>{INICIAL_DIA[d.dow]}</span>
              <span className="w-7 h-7 rounded-full flex items-center justify-center text-[13px] font-extrabold"
                style={{ background: d.feito ? c.accentSoft : c.surface2, color: d.feito ? c.accent : c.ink }}>
                {d.feito ? <Check size={14} strokeWidth={3} /> : (d.tr?.id || "·")}
              </span>
            </button>
          );
        })}
      </nav>
      {diaSel !== h && (
        <button type="button" onClick={() => setDiaSel(h)} className="-mt-1 text-[13px] font-semibold" style={{ color: c.muted }}>
          Mostrando {NOME_DIA[sel.dow].toLowerCase()} · <u style={{ color: c.ink }}>voltar para hoje</u>
        </button>
      )}

      {marcarCreatina && <CardCreatina c={c} dias={creatina} marcar={marcarCreatina} inicioSemana={progresso.inicio} />}

      {/* ---------- abas do dia ---------- */}
      {abasDia.length > 1 && (
      <div role="tablist" aria-label="O que fazer hoje" className="grid grid-cols-2 gap-1 p-1 rounded-2xl" style={{ background: c.surface }}>
        {abasDia.map(([id, rot]) => [id, rot, { treino: feitoSemana && diaSel === h, aerobico: cardioFeito }[id]]).map(([id, rot, ok]) => {
          const at = painel === id;
          return (
            <button key={id} type="button" role="tab" aria-selected={at} onClick={() => setPainel(id)}
              className="py-2.5 rounded-xl text-[14px] font-bold flex items-center justify-center gap-1.5"
              style={{ background: at ? c.surface2 : "transparent", color: at ? c.ink : c.muted }}>
              {ok && <Check size={14} strokeWidth={3} style={{ color: c.accent }} aria-label="feito" />}
              {rot}
            </button>
          );
        })}
      </div>
      )}

      {painel === "treino" && (
        t ? (() => {
          const [titulo, sub] = partesNome(t);
          const sessaoDeste = sessao?.treino === t.id;
          return (
            <section className="rounded-3xl p-5" style={{ background: c.surface }}>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12px] font-bold uppercase tracking-[0.14em]" style={{ color: c.accent }}>
                  Treino {t.id}{t.opcional ? " · opcional" : ""}
                </span>
                <span className="text-[13px] font-semibold" style={{ color: c.muted }}>
                  {t.exercicios.length} exercícios{t.duracao ? ` · ${t.duracao.split("+")[0].trim()}` : ""}
                </span>
              </div>
              <h2 className="zf-display text-[44px] font-extrabold uppercase leading-[0.92] mt-2">{titulo}</h2>
              {sub && <p className="text-[17px] font-semibold mt-1" style={{ color: c.muted }}>{sub}</p>}

              <ol className="mt-4 space-y-0.5">
                {t.exercicios.map((e, i) => (
                  <li key={e.nome} className="flex items-baseline gap-3 py-1.5" style={{ borderTop: i ? `1px solid ${c.line}` : "none" }}>
                    <span className="w-5 text-[13px] font-bold tabular-nums" style={{ color: c.muted }}>{i + 1}</span>
                    <span className="flex-1 min-w-0 text-[15px] font-medium leading-snug">{e.nome}</span>
                    <span className="text-[13px] font-semibold tabular-nums whitespace-nowrap" style={{ color: c.muted }}>
                      {e.ladoExtra ? `${e.series - 1}+1` : e.series}×{String(e.reps).replace(/ cada (lado|perna)/, "").replace(/\s/g, "")}
                    </span>
                  </li>
                ))}
              </ol>

              {sessaoDeste ? (
                <BotaoGrande c={c} onClick={continuar}>Continuar treino <ArrowRight size={22} /></BotaoGrande>
              ) : feitoSemana && diaSel === h ? (
                <div className="w-full mt-5 py-4 rounded-2xl font-bold text-lg flex items-center justify-center gap-2" style={{ background: c.accentSoft, color: c.accent }}>
                  <Check size={22} strokeWidth={3} /> Treino {t.id} feito
                </div>
              ) : sessao ? (
                <BotaoGrande c={c} onClick={continuar} secundario>Treino {sessao.treino} em andamento <ArrowRight size={20} /></BotaoGrande>
              ) : (
                <BotaoGrande c={c} onClick={() => iniciar(t)}>
                  <Play size={22} fill="currentColor" /> {diaSel === h ? "Começar treino" : `Começar o ${t.id} hoje`}
                </BotaoGrande>
              )}
              {feitoSemana && diaSel !== h && (
                <p className="text-[13px] text-center mt-2" style={{ color: c.muted }}>Este treino já foi feito nesta semana.</p>
              )}
            </section>
          );
        })() : (
          <section className="rounded-3xl p-6 text-center" style={{ background: c.surface }}>
            <div className="zf-display text-[44px] font-extrabold uppercase leading-none">Descanso</div>
            <p className="text-[15px] mt-2" style={{ color: c.muted }}>Sem treino neste dia. Músculo cresce quando descansa.</p>
          </section>
        )
      )}

      {painel === "aerobico" && (
        <PainelAerobico c={c} rec={recCardio} cardios={cardios} registrar={registrarCardio} remover={removerCardio} bike={bike} abrirBike={abrirBike} />
      )}

    </div>
  );
}

function BotaoGrande({ c, onClick, children, secundario }) {
  return (
    <button type="button" onClick={onClick}
      className="w-full mt-5 py-4 rounded-2xl font-extrabold text-[18px] flex items-center justify-center gap-2"
      style={secundario ? { background: c.surface2, color: c.ink } : { background: c.accent, color: c.accentInk, boxShadow: `0 12px 28px -14px ${c.accent}` }}>
      {children}
    </button>
  );
}

/* ------------------------------------------------ cena do aeróbico (v32)
   Ele pediu algo chamativo no lugar de "só o timer". A cena é viva: o
   ciclista pedala na cadência-alvo da etapa (dá para acompanhar a perna dele),
   o cenário muda de cor e de velocidade com o esforço, e o sol cruza o céu
   conforme o treino avança. Tudo em SVG, animado por requestAnimationFrame
   direto nos elementos (sem redesenhar o React a cada quadro). */
const CORES_CENA = {
  aquec: { ceu: ["#0A1030", "#27407A", "#F08C5A"], longe: "#22305F", perto: "#121B3B", luz: "#FFB27D", cor: "#FFB27D" },
  z2: { ceu: ["#050F0A", "#14432B", "#9CC52B"], longe: "#10371F", perto: "#082014", luz: "#E4FF7A", cor: "#C8F031" },
  tiro: { ceu: ["#1A0307", "#8A1220", "#FF7A2B"], longe: "#560D19", perto: "#2C060E", luz: "#FFD08A", cor: "#FF6B4A" },
  recup: { ceu: ["#04101E", "#0D3F69", "#54B8EE"], longe: "#0E3354", perto: "#071C31", luz: "#D5F1FF", cor: "#6CC8FA" },
  calma: { ceu: ["#0C0820", "#35246E", "#C77BD6"], longe: "#2A1D59", perto: "#160E33", luz: "#F3D1FA", cor: "#D29BE0" },
  continuo: { ceu: ["#050F0A", "#14432B", "#9CC52B"], longe: "#10371F", perto: "#082014", luz: "#E4FF7A", cor: "#C8F031" },
};
const corCena = (tipo) => (CORES_CENA[tipo] || CORES_CENA.z2).cor;
/* fora da cena: no tema claro os tons vivos somem no branco, então escurecem */
const COR_CLARA = { aquec: "#B4541A", z2: "#4D7C0F", tiro: "#D0341B", recup: "#1B75B0", calma: "#8A459C", continuo: "#4D7C0F" };
const corFolha = (tipo, c) => (c.accent === "#C8F031" ? corCena(tipo) : COR_CLARA[tipo] || COR_CLARA.z2);
const CENA_L = 390, CENA_A = 380, CHAO = 330;
/* cenário que se repete a cada 390 px */
const SERRA_LONGE = "M0 330V232L46 196 84 224 132 168 178 214 222 186 268 226 316 178 356 216 390 232V330Z";
const SERRA_PERTO = "M0 330V282C40 258 76 262 112 276S188 296 226 272 306 250 340 264 376 280 390 282V330Z";
const PINHEIROS = [[22, 34], [58, 24], [131, 30], [205, 22], [246, 36], [318, 26], [362, 31]];

function CenaAerobico({ tipo, esporte = "bike", rodando = true, progresso = 0, altura = 360, escala = 1.5, children, raio = 28 }) {
  const et = ETAPAS_BIKE[tipo] || ETAPAS_BIKE.z2;
  const cor = CORES_CENA[tipo] || CORES_CENA.z2;
  const refs = useRef({});
  const r = (k) => (el) => { refs.current[k] = el; };
  const est = useRef({ ang: 0.6, x: 0, vel: 0 });
  const alvo = useRef({ rpm: 85, vel: 90 });
  alvo.current = { rpm: et.rpm || 60, vel: et.vel || 80 };

  useEffect(() => {
    /* "reduzir movimento" ligado no aparelho: a paisagem para, só a perna gira (é o guia de cadência) */
    const calmo = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const bike = esporte === "bike";
    const joelho = (hx, hy, fx, fy, a, b) => {
      const dx = fx - hx, dy = fy - hy, d = Math.min(Math.hypot(dx, dy), a + b - 0.01);
      const m = (a * a - b * b + d * d) / (2 * d), h = Math.sqrt(Math.max(0, a * a - m * m));
      return [hx + (m * dx) / d + (h * dy) / d, hy + (m * dy) / d - (h * dx) / d];
    };
    const pinta = () => {
      const { ang, x } = est.current, R = refs.current;
      R.longe?.setAttribute("transform", `translate(${-((x * 0.12) % CENA_L)} 0)`);
      R.perto?.setAttribute("transform", `translate(${-((x * 0.38) % CENA_L)} 0)`);
      R.faixa?.setAttribute("stroke-dashoffset", String(x % 64));
      R.vento?.setAttribute("stroke-dashoffset", String((x * 1.9) % 520));
      if (bike) {
        const giro = (x / 21) * (180 / Math.PI) / escala;
        R.rodaT?.setAttribute("transform", `translate(-34 0) rotate(${giro % 360})`);
        R.rodaF?.setAttribute("transform", `translate(34 0) rotate(${giro % 360})`);
        [["A", 0], ["B", Math.PI]].forEach(([k, fase]) => {
          const px = -3 + 8.5 * Math.cos(ang + fase), py = 1 + 8.5 * Math.sin(ang + fase);
          const [jx, jy] = joelho(-13, -42, px, py - 2, 27, 27);
          R["perna" + k]?.setAttribute("d", `M-13 -42L${jx.toFixed(2)} ${jy.toFixed(2)}L${px.toFixed(2)} ${(py - 2).toFixed(2)}`);
          R["pe" + k]?.setAttribute("d", `M${(px - 3).toFixed(2)} ${(py - 1).toFixed(2)}h8`);
          R["pedivela" + k]?.setAttribute("d", `M-3 1L${px.toFixed(2)} ${py.toFixed(2)}`);
        });
        R.corpo?.setAttribute("transform", `translate(0 ${(Math.sin(ang * 2) * 0.7).toFixed(2)})`);
      } else {
        [["A", 0], ["B", Math.PI]].forEach(([k, fase]) => {
          const s = Math.sin(ang + fase), coxa = 0.5 * s, canela = coxa - 0.75 * Math.max(0, Math.cos(ang + fase));
          const jx = 22 * Math.sin(coxa), jy = -44 + 22 * Math.cos(coxa);
          R["perna" + k]?.setAttribute("d", `M0 -44L${jx.toFixed(2)} ${jy.toFixed(2)}L${(jx + 22 * Math.sin(canela)).toFixed(2)} ${(jy + 22 * Math.cos(canela)).toFixed(2)}`);
          const b = -0.55 * s, cx = 2 + 13 * Math.sin(b), cy = -68 + 13 * Math.cos(b);
          R["braco" + k]?.setAttribute("d", `M2 -68L${cx.toFixed(2)} ${cy.toFixed(2)}L${(cx + 12 * Math.sin(b + 0.9)).toFixed(2)} ${(cy + 12 * Math.cos(b + 0.9)).toFixed(2)}`);
        });
        R.corpo?.setAttribute("transform", `translate(0 ${(-Math.abs(Math.cos(ang)) * 2).toFixed(2)})`);
      }
    };
    pinta();
    if (!rodando) { est.current.vel = 0; return; }
    let id = 0, antes = performance.now();
    const quadro = (agora) => {
      const dt = Math.min(0.1, (agora - antes) / 1000);
      antes = agora;
      const e = est.current, a = alvo.current;
      e.vel += (a.vel - e.vel) * Math.min(1, dt * 1.8);
      e.rpm = (e.rpm ?? a.rpm) + (a.rpm - (e.rpm ?? a.rpm)) * Math.min(1, dt * 1.8);
      if (!calmo) e.x += e.vel * dt;
      e.ang = (e.ang + (e.rpm / 60) * 2 * Math.PI * dt) % (2 * Math.PI);
      pinta();
      id = requestAnimationFrame(quadro);
    };
    id = requestAnimationFrame(quadro);
    return () => cancelAnimationFrame(id);
  }, [rodando, esporte, escala]);

  const p = Math.max(0, Math.min(1, progresso));
  const solX = 40 + 310 * p, solY = 222 - 34 * Math.sin(Math.PI * p);
  const traco = { fill: "none", strokeLinecap: "round", strokeLinejoin: "round" };
  const troca = { transition: "fill .9s ease, stroke .9s ease" };
  return (
    <div className="relative overflow-hidden" style={{ height: altura, borderRadius: raio, background: "#0B0B0D", isolation: "isolate" }}>
      {Object.entries(CORES_CENA).map(([k, v]) => (
        <div key={k} className="absolute inset-x-0 top-0" aria-hidden="true"
          style={{ bottom: 32, background: `linear-gradient(180deg, ${v.ceu[0]} 0%, ${v.ceu[1]} 48%, ${v.ceu[2]} 84%)`, opacity: k === tipo ? 1 : 0, transition: "opacity .9s ease" }} />
      ))}
      <svg viewBox={`0 0 ${CENA_L} ${CENA_A}`} preserveAspectRatio="xMidYMax slice" className="absolute inset-0 w-full h-full" aria-hidden="true">
        <g style={{ transform: `translate(${solX}px, ${solY}px)`, transition: "transform 1s linear" }}>
          <circle r="46" fill={cor.luz} opacity="0.12" style={troca} /><circle r="30" fill={cor.luz} opacity="0.2" style={troca} />
          <circle r="17" fill={cor.luz} opacity="0.95" style={troca} />
        </g>
        <g ref={r("longe")}>{[0, 1].map((k) => <path key={k} d={SERRA_LONGE} transform={`translate(${k * CENA_L} 0)`} fill={cor.longe} stroke={cor.longe} style={troca} />)}</g>
        <g ref={r("perto")}>
          {[0, 1].map((k) => (
            <g key={k} transform={`translate(${k * CENA_L} 0)`}>
              <path d={SERRA_PERTO} fill={cor.perto} stroke={cor.perto} style={troca} />
              {PINHEIROS.map(([x, h]) => <path key={x} d={`M${x} ${302 - h}l${h * 0.32} ${h}h${-h * 0.64}z`} fill={cor.perto} style={troca} />)}
            </g>
          ))}
        </g>
        <rect x="0" y={CHAO - 4} width={CENA_L} height={CENA_A - CHAO + 4} fill="#0B0B0D" />
        <rect x="0" y={CHAO - 4} width={CENA_L} height="2.5" fill={cor.cor} opacity="0.9" style={troca} />
        <path ref={r("faixa")} d={`M0 ${CHAO + 26}H${CENA_L}`} stroke="#F5F5F4" strokeOpacity="0.4" strokeWidth="4" strokeDasharray="38 26" />
        <g ref={r("ventoG")} style={{ opacity: et.forte && rodando ? 1 : 0, transition: "opacity .4s ease" }}>
          <path ref={r("vento")} d={`M0 178H${CENA_L}M0 206H${CENA_L}M0 236H${CENA_L}M0 262H${CENA_L}M0 292H${CENA_L}`} stroke="#fff" strokeOpacity="0.5" strokeWidth="2" strokeDasharray="70 190" />
        </g>

        {esporte === "bike" ? (
          <g transform={`translate(195 ${CHAO - 21 * escala - 1}) scale(${escala})`}>
            <ellipse cx="0" cy="22" rx="56" ry="2.6" fill="#000" opacity="0.45" />
            {/* perna de trás, bike, perna da frente */}
            <path ref={r("pedivelaB")} stroke="#8D9099" strokeWidth="2.4" {...traco} />
            <path ref={r("pernaB")} stroke="#8A5A3C" strokeWidth="6.4" {...traco} />
            <path ref={r("peB")} stroke="#D9D9D6" strokeWidth="3.6" {...traco} />
            {["rodaT", "rodaF"].map((k) => (
              <g key={k} ref={r(k)}>
                <circle r="20" fill="none" stroke="#101114" strokeWidth="3.4" /><circle r="17.6" fill="none" stroke={cor.cor} strokeWidth="1.3" />
                {[0, 30, 60, 90, 120, 150].map((a) => <path key={a} d="M-17 0H17" transform={`rotate(${a})`} stroke="#E8E8E6" strokeOpacity="0.55" strokeWidth="0.6" />)}
                <circle r="2.4" fill="#E8E8E6" />
              </g>
            ))}
            <path d="M-34 0L-3 1L-12 -31L23 -33L-3 1M-34 0L-12 -31M23 -33L34 0" stroke={cor.cor} strokeWidth="3" {...traco} />
            <path d="M-12 -31L-14 -37M-20 -38H-8M23 -33L24 -41L31 -43" stroke="#F5F5F4" strokeWidth="2.6" {...traco} />
            <circle cx="-3" cy="1" r="5" fill="none" stroke="#E8E8E6" strokeWidth="1.8" />
            <g ref={r("corpo")}>
              <path d="M-13 -42L11 -66" stroke="#C8F031" strokeWidth="12" {...traco} />
              <path d="M10 -65L20 -51L31 -44" stroke="#A86F4A" strokeWidth="5" {...traco} />
              <path d="M10 -65L15 -58" stroke="#C8F031" strokeWidth="7" {...traco} />
              <circle cx="20" cy="-77" r="7.2" fill="#A86F4A" />
              <path d="M11.5 -78.5C11.5 -88 27.5 -90 29.5 -79Z" fill="#F5F5F4" /><path d="M14 -81.5C18 -85 24 -85.500 27 -81.500" stroke="#0E0F10" strokeWidth="1.3" {...traco} />
            </g>
            <path ref={r("pedivelaA")} stroke="#E8E8E6" strokeWidth="2.6" {...traco} />
            <path ref={r("pernaA")} stroke="#A86F4A" strokeWidth="7" {...traco} />
            <path ref={r("peA")} stroke="#F5F5F4" strokeWidth="4" {...traco} />
            <path d="M-13 -42l4 4" stroke="#17181B" strokeWidth="10" {...traco} />
          </g>
        ) : (
          <g transform={`translate(195 ${CHAO - 2}) scale(${escala})`}>
            <ellipse cx="0" cy="1" rx="22" ry="2.4" fill="#000" opacity="0.45" />
            <g ref={r("corpo")}>
              <path ref={r("bracoB")} stroke="#8A5A3C" strokeWidth="4.6" {...traco} />
              <path ref={r("pernaB")} stroke="#8A5A3C" strokeWidth="6.6" {...traco} />
              <path d="M0 -44L2 -68" stroke="#C8F031" strokeWidth="12" {...traco} />
              <path ref={r("pernaA")} stroke="#A86F4A" strokeWidth="7.2" {...traco} />
              <path d="M0 -44v2" stroke="#17181B" strokeWidth="12" {...traco} />
              <circle cx="4" cy="-84" r="7.4" fill="#A86F4A" /><path d="M-3.6 -84C-4 -94 10 -95 11 -86Z" fill="#17181B" />
              <path ref={r("bracoA")} stroke="#A86F4A" strokeWidth="5" {...traco} />
            </g>
          </g>
        )}
      </svg>
      {children}
    </div>
  );
}

/* percurso = o treino inteiro como relevo: morro alto é tiro, colina é zona 2.
   Etapa curta ganha uma largura mínima para aparecer. */
function alturaDaEtapa(tipo, u) {
  const sobe = Math.sin(Math.PI * Math.max(0, Math.min(1, u)));
  switch (tipo) {
    case "tiro": return 0.24 + 0.74 * Math.pow(sobe, 0.7);
    case "aquec": return 0.12 + 0.3 * u;
    case "calma": return 0.4 - 0.3 * u;
    case "recup": return 0.24 - 0.08 * sobe;
    default: return 0.42 + 0.26 * Math.pow(Math.sin(Math.PI * 3 * u), 2) + 0.1 * Math.sin(Math.PI * 5 * u);
  }
}
function PerfilPercurso({ c, etapas, idx = -1, dentro = 0, alt = 74 }) {
  const idRef = useRef("pp" + uid());
  const L = 340, base = alt - 6, topo = 12;
  const total = etapas.reduce((n, e) => n + e.seg, 0) || 1;
  const pesos = etapas.map((e) => Math.max(e.seg, total * (e.tipo === "tiro" ? 0.045 : 0.03)));
  const soma = pesos.reduce((a, b) => a + b, 0);
  let x0 = 0;
  const trechos = etapas.map((e, i) => { const w = (pesos[i] / soma) * L, t = { ...e, x: x0, w }; x0 += w; return t; });
  const ponto = (t, u) => [t.x + t.w * u, base - (base - topo) * alturaDaEtapa(t.tipo, u)];
  const pts = trechos.flatMap((t) => { const n = Math.max(4, Math.round(t.w / 3)); return Array.from({ length: n + 1 }, (_, k) => ponto(t, k / n)); });
  const linha = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join("");
  const area = `${linha}L${L} ${base}L0 ${base}Z`;
  const eu = idx >= 0 ? ponto(trechos[idx], Math.max(0, Math.min(1, dentro))) : null;
  const corte = eu ? eu[0] : 0;
  return (
    <svg viewBox={`-6 0 ${L + 16} ${alt}`} className="w-full block" role="img"
      aria-label={`Percurso: ${etapas.length} etapas, ${Math.round(total / 60)} minutos`}>
      <defs>
        <linearGradient id={idRef.current} gradientUnits="userSpaceOnUse" x1="0" x2={L} y1="0" y2="0">
          {trechos.flatMap((t, i) => [
            <stop key={`a${i}`} offset={t.x / L} stopColor={corFolha(t.tipo, c)} />,
            <stop key={`b${i}`} offset={(t.x + t.w) / L} stopColor={corFolha(t.tipo, c)} />,
          ])}
        </linearGradient>
        <clipPath id={`${idRef.current}c`}><rect x="-6" y="0" width={corte + 6} height={alt} /></clipPath>
      </defs>
      <path d={area} fill={`url(#${idRef.current})`} opacity={eu ? 0.2 : 0.38} />
      <path d={linha} fill="none" stroke={`url(#${idRef.current})`} strokeWidth="2" strokeLinejoin="round" opacity={eu ? 0.5 : 1} />
      {eu && (
        <g clipPath={`url(#${idRef.current}c)`}>
          <path d={area} fill={`url(#${idRef.current})`} opacity="0.85" />
          <path d={linha} fill="none" stroke={`url(#${idRef.current})`} strokeWidth="2.6" strokeLinejoin="round" />
        </g>
      )}
      <path d={`M${L} ${base}V${topo - 6}l9 4.500l-9 4.500`} fill={c.ink} stroke={c.ink} strokeWidth="1.6" strokeLinejoin="round" />
      {eu && (
        <g transform={`translate(${eu[0].toFixed(1)} ${eu[1].toFixed(1)})`}>
          <circle r="9" fill={corFolha(etapas[idx].tipo, c)} opacity="0.3" /><circle r="5" fill={c.ink} stroke={c.bg} strokeWidth="2" />
        </g>
      )}
    </svg>
  );
}

/* esforço 0–10 em barrinhas crescentes */
function MedidorEsforco({ c, nivel, cor }) {
  return (
    <div className="flex items-end gap-[3px] h-7" aria-hidden="true">
      {Array.from({ length: 10 }, (_, i) => (
        <span key={i} className="flex-1 rounded-[2px]" style={{ height: `${28 + i * 8}%`, background: i < nivel ? cor : c.line, transition: "background .4s ease" }} />
      ))}
    </div>
  );
}
const TITULO_CENA = { textShadow: "0 2px 18px rgba(0,0,0,.45)", color: "#fff" };

/* aba Aeróbico do Hoje: a cena, o relevo do treino e o botão */
function PainelAerobico({ c, rec, cardios, registrar, remover, bike, abrirBike }) {
  const emAndamento = !!bike && !!bike.inicio && !bike.fim;
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!emAndamento) return;
    const iv = setInterval(() => setTick((n) => n + 1), 1000);
    return () => clearInterval(iv);
  }, [emAndamento]);
  const deHoje = cardios.filter((x) => x.data === hoje());
  const minFeitos = deHoje.reduce((n, x) => n + (x.minutos || 0), 0);
  if (!rec && !emAndamento && !deHoje.length) {
    return (
      <section className="rounded-3xl p-6 text-center" style={{ background: c.surface }}>
        <div className="zf-display text-[40px] font-extrabold uppercase leading-none">Sem aeróbico</div>
        <p className="text-[15px] mt-2" style={{ color: c.muted }}>Hoje não tem cardio marcado.</p>
      </section>
    );
  }
  const tipo = emAndamento ? bike.tipo : rec?.tipo || deHoje[0]?.tipo || "bike";
  const nome = TIPO_CARDIO[tipo] || tipo;
  const etapas = emAndamento ? bike.etapas : novaBike(rec || { tipo, min: minFeitos || 20 }).etapas;
  const feito = !emAndamento && deHoje.length > 0;
  const min = feito ? minFeitos : Math.round(etapas.reduce((n, e) => n + e.seg, 0) / 60);
  const est = emAndamento ? estadoBike(bike) : null;
  const nTiros = etapas.filter((e) => e.tipo === "tiro").length;
  const modo = nTiros ? `${nTiros} tiros` : tipo === "bike" ? (/leve/.test(rec?.nota || "") ? "leve" : "zona 2") : "contínuo";
  const cena = est ? est.etapa.tipo : nTiros ? "tiro" : etapas.some((e) => e.tipo === "z2") ? "z2" : "continuo";
  /* o que vem, em blocos: aquecimento · parte principal · volta à calma */
  const m = (tp) => Math.round(etapas.filter((e) => e.tipo === tp).reduce((n, e) => n + e.seg, 0) / 60);
  const blocos = nTiros
    ? [["aquec", "aquece", `${m("aquec")} min`], ["tiro", "tiros", `${nTiros} × ${etapas.find((e) => e.tipo === "tiro").seg} s`], ["recup", "recupera", `${etapas.find((e) => e.tipo === "recup").seg} s`], ["calma", "solta", `${m("calma")} min`]]
    : tipo === "bike" ? [["aquec", "aquece", `${m("aquec")} min`], ["z2", "zona 2", `${m("z2")} min`], ["calma", "solta", `${m("calma")} min`]] : [];
  return (
    <section className="rounded-3xl overflow-hidden" style={{ background: c.surface }}>
      <CenaAerobico tipo={cena} esporte={tipo} rodando={!feito && !bike?.pausadoEm} progresso={0.86} altura={248} escala={1.3} raio={0}>
        <div className="absolute inset-x-0 top-0 p-5" style={TITULO_CENA}>
          <div className="text-[12px] font-bold uppercase tracking-[0.14em]" style={{ color: corCena(cena) }}>{nome} · {modo}{rec?.opcional ? " · opcional" : ""}</div>
          <h2 className="zf-display font-extrabold uppercase leading-[0.85] mt-1.5" style={{ fontSize: 62 }}>{est ? mmss(Math.ceil((est.totalMs - est.decMs) / 1000)) : <>{min} <span style={{ fontSize: 34 }}>min</span></>}</h2>
        </div>
      </CenaAerobico>
      <div className="px-5 pb-5 pt-3">
        <PerfilPercurso c={c} etapas={etapas} idx={feito ? etapas.length - 1 : est ? est.idx : -1} dentro={feito ? 1 : est ? 1 - est.restanteEtapaMs / (est.etapa.seg * 1000) : 0} />
        {blocos.length > 0 && (
          <div className="flex justify-between gap-2 mt-2.5">
            {blocos.map(([tp, rot, v]) => (
              <div key={tp} className="min-w-0">
                <div className="flex items-center gap-1.5 text-[12px] font-semibold" style={{ color: c.muted }}><span className="w-2 h-2 rounded-full shrink-0" style={{ background: corFolha(tp, c) }} />{rot}</div>
                <div className="zf-display text-[21px] font-extrabold leading-tight tabular-nums">{v}</div>
              </div>
            ))}
          </div>
        )}
        {emAndamento ? (
          <BotaoGrande c={c} onClick={abrirBike}>{bike.pausadoEm ? "Pausado · abrir" : "Voltar para a pedalada"} <ArrowRight size={20} /></BotaoGrande>
        ) : feito ? (
          <>
            <div className="w-full mt-5 py-4 rounded-2xl font-bold text-lg flex items-center justify-center gap-2" style={{ background: c.accentSoft, color: c.accent }}>
              <Check size={22} strokeWidth={3} /> Feito · {minFeitos} min
            </div>
            <button type="button" onClick={() => deHoje.forEach((x) => remover(x.id))} className="w-full mt-1 py-2.5 text-[14px] font-semibold" style={{ color: c.muted }}>
              Desfazer
            </button>
          </>
        ) : (
          <>
            <BotaoGrande c={c} onClick={abrirBike}><Play size={22} fill="currentColor" /> Começar {nome.toLowerCase()}</BotaoGrande>
            <button type="button" onClick={() => registrar({ tipo: rec.tipo, minutos: rec.min })} className="w-full mt-1 py-2.5 text-[14px] font-semibold" style={{ color: c.muted }}>
              Já fiz sem o cronômetro
            </button>
          </>
        )}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------ creatina (v30)
   Creatina monohidratada 5 g/dia, todo dia (inclusive fim de semana e dia sem
   treino) — Kreider et al., JISSN 2017; Antonio et al., JISSN 2021. O horário
   pouco importa: o que conta é não falhar dias. Um toque no pote marca o dia;
   a sequência conta dias seguidos e "esqueceu" = dias desde o início sem marca
   (hoje só conta depois que acaba). */
const NOTA_MARCO_CREATINA = "Início da creatina — 5 g por dia, todo dia (inclusive fim de semana).";
const HORA_AVISO_CREATINA = 18;
const CHAVE_AVISO_CREATINA = chavePerfil("zizufit:avisoCreatina");

function statsCreatina(lista, h = hoje()) {
  const set = new Set(lista);
  const ordem = [...set].filter((d) => d <= h).sort();
  const ini = ordem[0] || null;
  let seq = 0;
  for (let d = set.has(h) ? h : addDias(h, -1); set.has(d); d = addDias(d, -1)) seq++;
  let rec = 0, cur = 0, ant = null;
  for (const d of ordem) { cur = ant && addDias(ant, 1) === d ? cur + 1 : 1; rec = Math.max(rec, cur); ant = d; }
  let esqueceu = 0;
  if (ini) for (let d = ini; d < h; d = addDias(d, 1)) if (!set.has(d)) esqueceu++;
  return { set, ini, seq, rec, total: ordem.length, esqueceu, tomouHoje: set.has(h) };
}

/* pote de suplemento: tampa, corpo e rótulo */
function IconePote({ size = 30, cor = "currentColor", cheio }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <rect x="8.5" y="2.5" width="15" height="6" rx="1.8" fill={cor} />
      <rect x="10" y="9" width="12" height="1.8" rx="0.6" fill={cor} opacity="0.55" />
      <path d="M8.5 11.8h15a1.7 1.7 0 0 1 1.7 1.7v13.3a2.7 2.7 0 0 1-2.7 2.7h-13a2.7 2.7 0 0 1-2.7-2.7V13.5a1.7 1.7 0 0 1 1.7-1.7z"
        fill={cheio ? cor : "none"} fillOpacity={cheio ? 0.18 : 0} stroke={cor} strokeWidth="2" />
      <rect x="9.5" y="16" width="13" height="7.5" rx="1.2" fill={cor} opacity={cheio ? 1 : 0.4} />
    </svg>
  );
}

/* bolinha de um dia: tomou · esqueceu · hoje pendente · ainda não chegou */
function BolinhaCreatina({ c, estado, rotulo, onClick, grande }) {
  const tam = grande ? "w-7 h-7" : "w-6 h-6";
  const estilo = {
    tomou: { background: c.accent, color: c.accentInk },
    esqueceu: { background: "transparent", boxShadow: `inset 0 0 0 1.5px ${c.pr}`, color: c.pr },
    hoje: { background: "transparent", boxShadow: `inset 0 0 0 2px ${c.accent}`, color: c.accent },
    nada: { background: c.surface2, color: c.muted, opacity: 0.6 },
  }[estado];
  return (
    <button type="button" onClick={onClick} disabled={!onClick} aria-label={rotulo} title={rotulo}
      className={`${tam} rounded-full flex items-center justify-center shrink-0`} style={estilo}>
      {estado === "tomou" ? <Check size={13} strokeWidth={3.5} /> : estado === "esqueceu" ? <X size={12} strokeWidth={3} /> : null}
    </button>
  );
}

function CardCreatina({ c, dias, marcar, inicioSemana }) {
  const h = hoje();
  const st = statsCreatina(dias, h);
  const [aberto, setAberto] = useState(false);
  const atrasado = !st.tomouHoje && new Date().getHours() >= HORA_AVISO_CREATINA;
  const estadoDe = (iso) =>
    st.set.has(iso) ? "tomou" : iso === h ? "hoje" : iso < h && st.ini && iso > st.ini ? "esqueceu" : "nada";
  const rotuloDe = (iso, est) => `${dataBR(iso)}: ${{ tomou: "tomou", esqueceu: "esqueceu", hoje: "hoje, ainda não marcou", nada: "—" }[est]}`;
  /* corrigir um dia que já passou pede 2 toques (evita marcar sem querer) */
  const [confirmar, setConfirmar] = useState(null);
  useEffect(() => { if (!confirmar) return; const t = setTimeout(() => setConfirmar(null), 3000); return () => clearTimeout(t); }, [confirmar]);
  const tocarDia = (iso) => {
    if (iso > h) return;
    if (iso === h) { marcar(iso); return; }
    if (confirmar === iso) { marcar(iso); setConfirmar(null); } else setConfirmar(iso);
  };
  const semana = Array.from({ length: 7 }, (_, i) => addDias(inicioSemana, i));
  /* histórico: 5 semanas (seg → dom) terminando nesta */
  const grade = Array.from({ length: 35 }, (_, i) => addDias(inicioSemana, i - 28));

  return (
    <section className="rounded-3xl p-3.5" style={{ background: c.surface, boxShadow: atrasado ? `inset 0 0 0 1.5px ${c.warn}` : "none" }}>
      <div className="flex items-center gap-3">
        <button type="button" onClick={() => marcar(h)} aria-pressed={st.tomouHoje}
          aria-label={st.tomouHoje ? "Creatina de hoje marcada — tocar desmarca" : "Marcar a creatina de hoje"}
          className="w-14 h-14 rounded-2xl flex items-center justify-center relative shrink-0 transition-transform active:scale-95"
          style={st.tomouHoje
            ? { background: c.accent, color: c.accentInk, boxShadow: `0 10px 24px -12px ${c.accent}` }
            : { background: c.surface2, color: atrasado ? c.warn : c.ink }}>
          <IconePote size={32} cheio={st.tomouHoje} />
          {st.tomouHoje && (
            <span className="absolute -right-1 -top-1 w-5 h-5 rounded-full flex items-center justify-center"
              style={{ background: c.ink, color: c.bg }}><Check size={12} strokeWidth={3.5} /></span>
          )}
        </button>

        <button type="button" onClick={() => setAberto((a) => !a)} aria-expanded={aberto}
          className="flex-1 min-w-0 text-left">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[15px] font-bold">Creatina <span style={{ color: c.muted, fontWeight: 600 }}>· 5 g</span></span>
            <span className="flex items-center gap-1 text-[14px] font-extrabold tabular-nums" style={{ color: st.seq ? c.accent : c.muted }}
              aria-label={`${st.seq} ${st.seq === 1 ? "dia seguido" : "dias seguidos"}`}>
              <Flame size={15} fill={st.seq ? "currentColor" : "none"} /> {st.seq}
            </span>
          </div>
          <div className="text-[13px] font-medium mt-0.5 truncate" style={{ color: st.tomouHoje ? c.accent : atrasado ? c.warn : c.muted }}>
            {st.tomouHoje ? "Tomada hoje" : st.total ? (atrasado ? "Ainda não tomou hoje" : "Toque no pote quando tomar") : "Toque no pote no 1º dia"}
          </div>
        </button>
      </div>

      {/* semana: as mesmas S T Q Q S S D da faixa de treinos */}
      <div className="mt-3 grid grid-cols-7 gap-1.5">
        {semana.map((iso) => {
          const est = estadoDe(iso);
          return (
            <div key={iso} className="flex flex-col items-center gap-1">
              <span className="text-[10px] font-bold" style={{ color: iso === h ? c.ink : c.muted }}>{INICIAL_DIA[dowDe(iso)]}</span>
              <BolinhaCreatina c={c} estado={est} rotulo={rotuloDe(iso, est)} onClick={iso <= h ? () => tocarDia(iso) : null} />
            </div>
          );
        })}
      </div>
      {confirmar && (
        <p className="text-[12px] text-center mt-2" style={{ color: c.warn }}>
          Toque de novo em {dataBR(confirmar).slice(0, 5)} para {st.set.has(confirmar) ? "desmarcar" : "marcar como tomada"}.
        </p>
      )}

      {aberto && (
        <div className="mt-3 pt-3" style={{ borderTop: `1px solid ${c.line}` }}>
          <div className="grid grid-cols-4 gap-2 text-center">
            {[
              ["Seguidos", st.seq],
              ["Recorde", st.rec],
              ["Tomou", st.total],
              ["Esqueceu", st.esqueceu],
            ].map(([rot, n]) => (
              <div key={rot} className="rounded-xl py-2" style={{ background: c.surface2 }}>
                <div className="zf-display text-[24px] font-extrabold leading-none tabular-nums"
                  style={{ color: rot === "Esqueceu" && n ? c.pr : c.ink }}>{n}</div>
                <div className="text-[11px] font-semibold mt-1" style={{ color: c.muted }}>{rot}</div>
              </div>
            ))}
          </div>
          <div className="mt-3 grid grid-cols-7 gap-1.5 justify-items-center">
            {["S", "T", "Q", "Q", "S", "S", "D"].map((l, i) => (
              <span key={`l${i}`} className="text-[10px] font-bold" style={{ color: c.muted }}>{l}</span>
            ))}
            {grade.map((iso) => {
              const est = estadoDe(iso);
              return <BolinhaCreatina key={iso} c={c} estado={iso > h ? "nada" : est} rotulo={rotuloDe(iso, est)}
                onClick={iso <= h ? () => tocarDia(iso) : null} />;
            })}
          </div>
          <p className="text-[12px] mt-3 leading-snug" style={{ color: c.muted }}>
            {st.ini ? `Começou em ${dataBR(st.ini).slice(0, 5)} (está no calendário de Marcos). ` : ""}
            Últimas 5 semanas. Esqueceu de marcar um dia? Toque duas vezes nele.
          </p>
        </div>
      )}
    </section>
  );
}

/* marcos que viram aviso no Hoje: os de hoje e, se for de fotos, também na véspera */
function marcosDoAviso(marcos) {
  const h = hoje(), amanha = addDias(h, 1);
  return marcos.flatMap((m) => {
    if (m.tipo === "pr" || m.tipo === "creatina") return [];
    const rot = (TIPOS_MARCO.find((x) => x.id === m.tipo) || TIPOS_MARCO[0]).label;
    if (m.data === h) return [{ ...m, txt: `Hoje · ${rot}: ${m.nota}` }];
    if (m.tipo === "fotos" && m.data === amanha) return [{ ...m, txt: `Amanhã de manhã · ${rot}: ${m.nota}` }];
    return [];
  });
}

/* ------------------------------------------------------------ acorda */

/* Tela da rotina Acorda: checklist (toque no círculo) + como fazer (toque no
   nome) + modo guiado com contagem e bip, que marca cada item sozinho. */
function TelaMatinal({ c, feitos, marcar }) {
  const [versao, setVersao] = useState("completa");
  const [aberto, setAberto] = useState(null);
  const [guia, setGuia] = useState(null); /* mesmo formato da bike: { inicio, etapas, pausadoEm, pausaMs, pulouMs, fim } */
  const [verMidia, setVerMidia] = useState(false);
  const [, setTick] = useState(0);
  const marca = useRef({ idx: 0, chave: null });
  const itens = versao === "minima" ? ROTINA_MATINAL.filter((x) => x.minima) : ROTINA_MATINAL;
  const n = itens.filter((x) => feitos.includes(x.id)).length; /* só aparece depois que ele começa */
  const faltam = itens.filter((x) => !feitos.includes(x.id));
  const ativo = !!guia && !guia.fim;

  const comecar = () => {
    desbloquearAudio();
    const lista = faltam.length ? faltam : itens;
    marca.current = { idx: 0, chave: null };
    setVerMidia(false);
    setAberto(null);
    setGuia({ inicio: Date.now(), etapas: etapasMatinal(lista), pausadoEm: 0, pausaMs: 0, pulouMs: 0, fim: 0 });
    bipEtapa(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const pausar = () => setGuia((g) => (!g ? g : g.pausadoEm
    ? { ...g, pausaMs: g.pausaMs + Date.now() - g.pausadoEm, pausadoEm: 0 }
    : { ...g, pausadoEm: Date.now() }));
  const mais15 = () => setGuia((g) => {
    if (!g) return g;
    const { idx } = estadoBike(g);
    return { ...g, etapas: g.etapas.map((x, i) => (i === idx ? { ...x, seg: x.seg + 15 } : x)) };
  });
  const proximo = () => setGuia((g) => {
    if (!g) return g;
    const e = estadoBike(g);
    return e.acabou ? g : { ...g, pulouMs: g.pulouMs + e.restanteEtapaMs };
  });

  /* relógio do guiado: bip na troca de etapa, 3-2-1 no fim de cada uma,
     marca o item quando sai dele */
  useEffect(() => {
    if (!guia || guia.fim) return;
    const upd = () => {
      const e = estadoBike(guia);
      const m = marca.current;
      if (e.idx !== m.idx) {
        const antes = guia.etapas[m.idx];
        if (antes && antes.item !== e.etapa.item) marcar(antes.item, true);
        m.idx = e.idx;
        if (!e.acabou) bipEtapa(e.etapa.tipo === "faz");
      }
      if (e.acabou) {
        marcar(guia.etapas[guia.etapas.length - 1].item, true);
        bip(3);
        setGuia((g) => (g ? { ...g, fim: Date.now() } : g));
        return;
      }
      if (guia.pausadoEm) return;
      const s = Math.ceil(e.restanteEtapaMs / 1000);
      const k = `${e.idx}:${s}`;
      if (s >= 1 && s <= 3 && e.etapa.seg > 5 && m.chave !== k) { m.chave = k; bipCurto(); }
      setTick((x) => x + 1);
    };
    upd();
    const iv = setInterval(upd, 200);
    const onVis = () => { if (document.visibilityState === "visible") upd(); };
    document.addEventListener("visibilitychange", onVis);
    return () => { clearInterval(iv); document.removeEventListener("visibilitychange", onVis); };
  }, [guia, marcar]);

  /* tela acesa enquanto o guiado roda */
  useEffect(() => {
    if (!ativo || !("wakeLock" in navigator)) return;
    let lock = null;
    const pedir = () => navigator.wakeLock.request("screen").then((l) => { lock = l; }).catch(() => {});
    pedir();
    const onVis = () => { if (document.visibilityState === "visible") pedir(); };
    document.addEventListener("visibilitychange", onVis);
    return () => { document.removeEventListener("visibilitychange", onVis); if (lock) lock.release().catch(() => {}); };
  }, [ativo]);

  const e = ativo ? estadoBike(guia) : null;
  const itAtual = e ? ROTINA_MATINAL.find((x) => x.id === e.etapa.item) : null;
  useEffect(() => { setVerMidia(false); }, [itAtual?.id]);
  const idsGuia = guia ? [...new Set(guia.etapas.map((x) => x.item))] : [];
  const proxItem = itAtual ? ROTINA_MATINAL.find((x) => x.id === idsGuia[idsGuia.indexOf(itAtual.id) + 1]) : null;
  const vale = e?.etapa.tipo === "faz";
  const seg = e ? Math.ceil(e.restanteEtapaMs / 1000) : 0;
  const pct = e ? 100 * (1 - e.restanteEtapaMs / (e.etapa.seg * 1000)) : 0;

  return (
    <div>
      <div className="px-4 space-y-3">
        {!ativo && (
          <>
            <div className="grid grid-cols-2 gap-1 p-1 rounded-2xl" style={{ background: c.surface2 }}>
              {[["completa", `Completa · ${ROTINA_MATINAL.length}`], ["minima", `Mínima · ${ROTINA_MATINAL.filter((x) => x.minima).length}`]].map(([id, rot]) => (
                <button key={id} type="button" onClick={() => { setVersao(id); setGuia(null); }}
                  className="py-2 rounded-xl text-sm font-semibold"
                  style={{ background: versao === id ? c.surface : "transparent", color: versao === id ? c.ink : c.muted, boxShadow: versao === id ? "0 1px 3px rgba(0,0,0,.15)" : "none" }}>
                  {rot}
                </button>
              ))}
            </div>
            {versao === "minima" && <p className="text-xs text-center" style={{ color: c.muted }}>Dia corrido: só o essencial.</p>}
            {guia?.fim && (
              <div className="px-4 py-3 rounded-2xl text-center font-bold" style={{ background: `${c.ok}1F`, color: c.ok }}>
                ✓ Alongamento feito.
              </div>
            )}
            <button type="button" onClick={comecar}
              className="w-full py-4 rounded-2xl font-bold text-lg flex items-center justify-center gap-2"
              style={{ background: faltam.length ? c.accent : c.surface2, color: faltam.length ? c.accentInk : c.ink }}>
              <Play size={20} fill="currentColor" />
              {!faltam.length ? "Fazer de novo, guiado" : n ? `Continuar guiado · faltam ${faltam.length}` : `Começar guiado · ~${minutosMatinal(itens)} min`}
            </button>
          </>
        )}

        {ativo && (
          <section className="rounded-3xl p-5" style={{ background: c.surface, boxShadow: c.sombra }}>
            <div className="text-xs font-semibold" style={{ color: c.muted }}>
              Movimento {idsGuia.indexOf(itAtual.id) + 1} de {idsGuia.length}{guia.pausadoEm ? " · pausado" : ""}
            </div>
            <h2 className="text-[24px] font-extrabold leading-tight tracking-tight mt-1">{itAtual.nome}</h2>
            <div className="mt-3 p-4 rounded-2xl text-center" style={{ background: vale ? c.accent : c.surface2, color: vale ? c.accentInk : c.ink }}>
              <div className="text-sm font-bold uppercase tracking-wide" style={{ opacity: 0.85 }}>{e.etapa.rotulo}</div>
              <div className="text-[64px] font-extrabold leading-none tabular-nums mt-1" aria-live="polite">{seg}</div>
              <div className="h-1.5 rounded-full mt-3 overflow-hidden" style={{ background: vale ? "rgba(0,0,0,.18)" : c.line }}>
                <div className="h-full" style={{ width: `${pct}%`, background: vale ? c.accentInk : c.accent }} />
              </div>
            </div>
            <p className="text-sm mt-3 leading-snug" style={{ color: c.muted }}>{itAtual.como}</p>
            {itAtual.m && (
              <button type="button" onClick={() => setVerMidia((v) => !v)} className="mt-2 text-sm font-semibold flex items-center gap-1.5" style={{ color: c.accent }}>
                <Video size={16} /> {verMidia ? "Esconder" : "Ver como faz"}
              </button>
            )}
            {verMidia && itAtual.m && <PainelMidia c={c} nome={itAtual.nome} midia={itAtual.m} />}
            {proxItem && <div className="text-xs mt-3" style={{ color: c.muted }}>Depois: <b style={{ color: c.ink }}>{proxItem.nome}</b></div>}
            <div className="grid grid-cols-3 gap-2 mt-4">
              <button type="button" onClick={pausar} className="py-3 rounded-2xl font-bold flex items-center justify-center gap-1.5"
                style={{ background: c.surface2, color: c.ink }}>
                {guia.pausadoEm ? <><Play size={16} fill="currentColor" /> Seguir</> : <><Pause size={16} /> Pausar</>}
              </button>
              <button type="button" onClick={mais15} className="py-3 rounded-2xl font-bold" style={{ background: c.surface2, color: c.ink }}>+15 s</button>
              <button type="button" onClick={proximo} className="py-3 rounded-2xl font-bold flex items-center justify-center gap-1"
                style={{ background: c.surface2, color: c.ink }}>
                Próximo <SkipForward size={16} />
              </button>
            </div>
            <button type="button" onClick={() => setGuia(null)} className="w-full mt-2 py-2 text-sm font-semibold" style={{ color: c.muted }}>
              Parar o guiado
            </button>
          </section>
        )}

        <section className="rounded-3xl overflow-hidden" style={{ background: c.surface, boxShadow: c.sombra }}>
          {itens.map((it, k) => {
            const feito = feitos.includes(it.id);
            const agora = itAtual?.id === it.id;
            return (
              <div key={it.id} style={{ borderTop: k ? `1px solid ${c.line}` : "none", background: agora ? c.accentSoft : "transparent" }}>
                <div className="flex items-center gap-3 px-4 py-3">
                  <button type="button" onClick={() => marcar(it.id)} aria-label={feito ? `Desmarcar ${it.nome}` : `Marcar ${it.nome} como feito`}
                    className="w-7 h-7 rounded-full flex items-center justify-center shrink-0"
                    style={{ background: feito ? c.ok : "transparent", border: feito ? "none" : `2px solid ${c.line}` }}>
                    {feito && <Check size={16} strokeWidth={3} color="#fff" />}
                  </button>
                  <button type="button" onClick={() => setAberto(aberto === it.id ? null : it.id)} className="flex-1 min-w-0 text-left">
                    <div className="text-[15px] font-semibold truncate" style={{ color: feito ? c.muted : c.ink }}>{it.nome}</div>
                    <div className="text-xs" style={{ color: c.muted }}>{it.dose}</div>
                  </button>
                  <ChevronDown size={16} style={{ color: c.muted, transform: aberto === it.id ? "rotate(180deg)" : "none" }} />
                </div>
                {aberto === it.id && (
                  <div className="px-4 pb-4">
                    <p className="text-sm leading-snug" style={{ color: c.muted }}>{it.como}</p>
                    {it.m && <PainelMidia c={c} nome={it.nome} midia={it.m} />}
                  </div>
                )}
              </div>
            );
          })}
        </section>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------ mais */

function Grupo({ c, titulo, children, rodape }) {
  return (
    <div>
      {titulo && <div className="px-1 pb-2 text-sm font-bold">{titulo}</div>}
      <section className="rounded-3xl overflow-hidden" style={{ background: c.surface, boxShadow: c.sombra }}>{children}</section>
      {rodape && <div className="px-2 pt-2 text-xs" style={{ color: c.muted }}>{rodape}</div>}
    </div>
  );
}

function LinhaMais({ c, icone: Icone, texto, onClick, primeira }) {
  return (
    <button type="button" onClick={onClick} className="w-full flex items-center gap-3 px-4 py-3.5 text-left"
      style={{ borderTop: primeira ? "none" : `1px solid ${c.line}` }}>
      <Icone size={19} style={{ color: c.accent }} />
      <span className="flex-1 font-medium">{texto}</span>
      <ChevronRight size={18} style={{ color: c.muted }} />
    </button>
  );
}

/* ---------------------------------------------------- nuvem: telas (v28) */
function CaixaCodigo({ c, codigo }) {
  const [copiado, setCopiado] = useState(false);
  const copiar = async () => {
    try { await navigator.clipboard.writeText(codigo); setCopiado(true); setTimeout(() => setCopiado(false), 2000); } catch { /* ignore */ }
  };
  return (
    <div className="flex items-center gap-2 p-3 rounded-2xl" style={{ background: c.surface2 }}>
      <div className="flex-1 text-center text-lg font-bold tracking-wide select-all" style={{ fontFamily: MONO, color: c.accent }}>{codigo}</div>
      <button type="button" onClick={copiar} aria-label="Copiar código"
        className="px-3 py-2 rounded-xl text-sm font-bold flex items-center gap-1.5" style={{ background: c.surface, color: c.ink }}>
        {copiado ? <Check size={15} /> : <Copy size={15} />} {copiado ? "Copiado" : "Copiar"}
      </button>
    </div>
  );
}

function AvisoCodigo({ c, fechar }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4" style={{ background: "rgba(0,0,0,.6)" }}
      role="dialog" aria-modal="true" aria-label="Seu código da nuvem">
      <div className="w-full max-w-md p-5 rounded-3xl space-y-4" style={{ background: c.surface, color: c.ink }}>
        <div className="flex items-center gap-2 text-xl font-bold zf-display"><Cloud size={22} style={{ color: c.accent }} /> BACKUP NA NUVEM LIGADO</div>
        <p className="text-sm leading-relaxed" style={{ color: c.muted }}>
          Seus treinos agora vão sozinhos para a nuvem. Se apagar o app ou trocar de celular, é com este código que você recupera tudo.
          <b style={{ color: c.ink }}> Tire um print ou anote.</b>
        </p>
        <CaixaCodigo c={c} codigo={lerCodigo()} />
        <button type="button" onClick={fechar} className="w-full py-3.5 rounded-2xl font-bold"
          style={{ background: c.accent, color: "#09090A" }}>Já guardei</button>
      </div>
    </div>
  );
}

function TelaRecuperar({ c, recuperar, importar, doZero }) {
  const [txt, setTxt] = useState("");
  const [estado, setEstado] = useState(null); // null | "buscando" | mensagem de erro
  const [confirmaZero, setConfirmaZero] = useState(false);
  const buscar = async () => {
    const cod = normalizarCodigo(txt);
    if (!cod) { setEstado("Código incompleto. Ele tem este formato: zizu-xxxx-xxxx-xxxx."); return; }
    setEstado("buscando");
    try { await recuperar(cod); }
    catch (e) {
      setEstado(e?.message === "vazio"
        ? "Não achei nada com esse código. Confira as letras."
        : e?.message === "outro-perfil"
          ? "Esse código é de outro perfil — não dá para usar aqui."
          : "Não consegui falar com a nuvem. Veja a internet e tente de novo.");
    }
  };
  /* v31: no app do Benício a 1ª abertura é o normal — começar é o botão
     principal; o código fica embaixo para o dia em que ele trocar de celular */
  const [comCodigo, setComCodigo] = useState(false);
  if (BENICIO && !comCodigo) {
    return (
      <div className="max-w-md mx-auto px-5 pb-10 space-y-6" style={{ paddingTop: "max(4rem, env(safe-area-inset-top))" }}>
        <div className="space-y-3">
          <Marca c={c} tamanho={40} />
          <h1 className="text-5xl font-extrabold zf-display uppercase leading-[0.95]">Bem-vindo,<br /><span style={{ color: c.accent }}>Benício</span></h1>
          <p className="text-[15px] leading-relaxed" style={{ color: c.muted }}>
            Seu treino já está aqui dentro: 3 essenciais e 2 extras por semana. Nesta primeira semana cada exercício é teste de carga — você anota o peso que usou e o app sobe a carga sozinho nas próximas.
          </p>
        </div>
        <button type="button" onClick={doZero} className="w-full py-4 rounded-2xl font-extrabold text-[18px] flex items-center justify-center gap-2"
          style={{ background: c.accent, color: c.accentInk }}>
          <Play size={20} fill="currentColor" /> Começar
        </button>
        <div className="space-y-1 pt-2">
          <button type="button" onClick={() => setComCodigo(true)} className="w-full py-3 text-sm font-semibold" style={{ color: c.muted }}>
            Já usei o app e apaguei · tenho o código
          </button>
          <button type="button" onClick={importar} className="w-full py-3 text-sm font-semibold" style={{ color: c.muted }}>
            Importar arquivo de backup
          </button>
        </div>
      </div>
    );
  }
  return (
    <div className="max-w-md mx-auto px-5 pt-16 pb-10 space-y-6" style={{ paddingTop: "max(4rem, env(safe-area-inset-top))" }}>
      <div className="space-y-2">
        <Cloud size={36} style={{ color: c.accent }} />
        <h1 className="text-4xl font-bold zf-display">RECUPERAR SEUS TREINOS</h1>
        <p className="text-sm leading-relaxed" style={{ color: c.muted }}>
          Este aparelho está sem dados. Digite o seu código da nuvem e o histórico volta inteiro.
        </p>
      </div>
      <div className="space-y-3">
        <input value={txt} onChange={(e) => { setTxt(e.target.value); if (estado && estado !== "buscando") setEstado(null); }}
          placeholder="zizu-xxxx-xxxx-xxxx" aria-label="Código da nuvem"
          autoCapitalize="none" autoCorrect="off" spellCheck={false} inputMode="text"
          onKeyDown={(e) => { if (e.key === "Enter") buscar(); }}
          className="w-full px-4 py-4 rounded-2xl text-lg text-center outline-none"
          style={{ background: c.surface, color: c.ink, fontFamily: MONO, border: `1px solid ${c.surface2}` }} />
        <button type="button" onClick={buscar} disabled={estado === "buscando"}
          className="w-full py-4 rounded-2xl font-bold text-base" style={{ background: c.accent, color: "#09090A", opacity: estado === "buscando" ? 0.6 : 1 }}>
          {estado === "buscando" ? "Buscando…" : "Recuperar da nuvem"}
        </button>
        {estado && estado !== "buscando" && <p className="text-sm font-semibold" role="alert" style={{ color: c.pr }}>{estado}</p>}
      </div>
      <div className="space-y-2 pt-2">
        <button type="button" onClick={importar} className="w-full py-3.5 rounded-2xl font-bold flex items-center justify-center gap-2"
          style={{ background: c.surface, color: c.ink }}>
          <Upload size={17} /> Importar arquivo de backup
        </button>
        {!confirmaZero ? (
          <button type="button" onClick={() => setConfirmaZero(true)} className="w-full py-3 text-sm font-semibold" style={{ color: c.muted }}>
            Começar do zero
          </button>
        ) : (
          <button type="button" onClick={doZero} className="w-full py-3 rounded-2xl text-sm font-bold" style={{ background: c.surface2, color: c.pr }}>
            Toque de novo: começar sem histórico neste aparelho
          </button>
        )}
      </div>
    </div>
  );
}

function GrupoNuvem({ c, nuvem, enviarNuvem, recuperarDaNuvem, verCodigo }) {
  const codigo = lerCodigo();
  const [aberto, setAberto] = useState(false);
  const [dias, setDias] = useState(null); // null | "carregando" | [aaaa-mm-dd]
  const [confirma, setConfirma] = useState(null); // dia escolhido (ou "atual")
  const [erro, setErro] = useState("");
  if (!NUVEM_ATIVA) return null;
  const e = nuvem.estado;
  const status = !codigo ? "Desligado."
    : e === "ok" ? `Tudo salvo na nuvem às ${horaBR(nuvem.em)}.`
    : e === "enviando" ? "Enviando para a nuvem…"
    : e === "offline" ? "Sem internet agora. Envio sozinho quando ela voltar."
    : e === "erro" ? `A nuvem não respondeu (${nuvem.erro}). Tento de novo na próxima mudança.`
    : e === "conflito" ? null
    : "Conferindo a nuvem…";
  const abrirCopias = async () => {
    setAberto((v) => !v);
    if (aberto || !codigo) return;
    setDias("carregando"); setErro("");
    try {
      const r = await chamarNuvem("dias", codigo);
      setDias(Array.isArray(r.dias) ? r.dias : []);
    } catch { setDias([]); setErro("Sem internet para ver as cópias."); }
  };
  const trazer = async (dia) => {
    setErro("");
    try { await recuperarDaNuvem(codigo, dia === "atual" ? undefined : dia); setConfirma(null); setAberto(false); }
    catch { setErro("Não consegui trazer essa cópia agora."); }
  };
  return (
    <Grupo c={c} titulo="Backup na nuvem" rodape={status}>
      {e === "conflito" && (
        <div className="p-4 space-y-2" style={{ borderBottom: `1px solid ${c.surface2}` }}>
          <p className="text-sm leading-relaxed">
            A nuvem tem <b>{nuvem.meta?.n ?? "mais"}</b> séries e este aparelho só <b>{nuvem.local}</b>. Não substituí para não perder nada.
          </p>
          <button type="button" onClick={() => trazer("atual")} className="w-full py-3 rounded-2xl font-bold"
            style={{ background: c.accent, color: "#09090A" }}>Trazer os treinos da nuvem</button>
          <button type="button" onClick={() => enviarNuvem({ forcar: true })} className="w-full py-2 text-sm font-semibold" style={{ color: c.pr }}>
            Substituir a nuvem pelo que está aqui
          </button>
        </div>
      )}
      <LinhaMais c={c} icone={e === "offline" || e === "erro" ? CloudOff : Cloud} texto="Ver meu código" onClick={verCodigo} primeira={e !== "conflito"} />
      <LinhaMais c={c} icone={History} texto="Voltar a uma cópia de outro dia" onClick={abrirCopias} />
      {aberto && (
        <div className="px-4 pb-4 space-y-2">
          {dias === "carregando" && <p className="text-sm" style={{ color: c.muted }}>Buscando cópias…</p>}
          {Array.isArray(dias) && !dias.length && !erro && <p className="text-sm" style={{ color: c.muted }}>Ainda não há cópias de dias anteriores.</p>}
          {Array.isArray(dias) && dias.map((d) => (
            confirma === d ? (
              <button key={d} type="button" onClick={() => trazer(d)} className="w-full py-3 rounded-2xl text-sm font-bold"
                style={{ background: c.surface2, color: c.pr }}>Toque de novo: trocar tudo pela cópia de {dataBR(d)}</button>
            ) : (
              <button key={d} type="button" onClick={() => setConfirma(d)} className="w-full py-3 rounded-2xl text-sm font-semibold text-left px-4"
                style={{ background: c.surface2, color: c.ink }}>Cópia de {dataBR(d)}</button>
            )
          ))}
          {erro && <p className="text-sm font-semibold" style={{ color: c.pr }}>{erro}</p>}
        </div>
      )}
    </Grupo>
  );
}

function TelaMais({ c, modoTema, setModoTema, ultimoSalvo, onExportar, onImportar, abrir, nuvem, enviarNuvem, recuperarDaNuvem, verCodigo }) {
  const salvoTxt = ultimoSalvo
    ? `Salvo neste aparelho às ${new Date(ultimoSalvo).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}.`
    : "Ainda não salvo.";
  const [abrirTeste, setAbrirTeste] = useState(false);
  const [linkMsg, setLinkMsg] = useState("");
  const linkEnzo = `${window.location.origin}/?exercicios`;
  const compartilhar = async () => {
    try {
      if (navigator.share) { await navigator.share({ title: "ZizuFIT · Exercícios", url: linkEnzo }); return; }
      await navigator.clipboard.writeText(linkEnzo);
      setLinkMsg("Link copiado. É só colar no WhatsApp do Enzo.");
    } catch { setLinkMsg(linkEnzo); }
  };
  return (
    <div className="px-4 space-y-6">
      {MODO_TESTE && (
        <div className="p-4 rounded-3xl" style={{ background: `${COR_TESTE}1F`, border: `2px solid ${COR_TESTE}` }}>
          <div className="flex items-center gap-2 font-bold" style={{ color: COR_TESTE }}>
            <FlaskConical size={18} /> Você está no modo teste
          </div>
          <p className="text-sm mt-1.5 leading-relaxed" style={{ color: c.muted }}>
            Pode começar treino, registrar série e apagar à vontade: nada disso entra no seu histórico de verdade.
          </p>
          <button type="button" onClick={() => trocarModoTeste(false)}
            className="w-full mt-3 py-3 rounded-2xl font-bold" style={{ background: COR_TESTE, color: "#fff" }}>
            Sair do teste e voltar aos dados reais
          </button>
          <button type="button" onClick={() => trocarModoTeste(true)}
            className="w-full mt-2 py-2 text-sm font-semibold" style={{ color: COR_TESTE }}>
            Recomeçar o teste do zero (cópia nova dos dados reais)
          </button>
        </div>
      )}

      <Grupo c={c}>
        <LinhaMais c={c} icone={History} texto="Histórico" onClick={() => abrir("historico")} primeira />
        <LinhaMais c={c} icone={CalendarDays} texto="Marcos" onClick={() => abrir("marcos")} />
        {RECURSOS.guia && <LinhaMais c={c} icone={BookOpen} texto="Guia e referências" onClick={() => abrir("guia")} />}
      </Grupo>

      {RECURSOS.enzo && (
        <Grupo c={c} titulo="Enzo" rodape={linkMsg || "Abre só a busca de exercícios. Ele não vê nem mexe no seu treino."}>
          <LinhaMais c={c} icone={Upload} texto="Mandar o link dos exercícios" onClick={compartilhar} primeira />
        </Grupo>
      )}

      <Grupo c={c} titulo="Aparência">
        <div className="p-4">
          <div className="grid grid-cols-2 gap-1 p-1 rounded-2xl" style={{ background: c.surface2 }} role="radiogroup" aria-label="Tema">
            {[["dark", "Escuro", Moon], ["light", "Claro", Sun]].map(([id, nome, Ic]) => (
              <button key={id} type="button" role="radio" aria-checked={modoTema === id} onClick={() => setModoTema(id)}
                className="py-2.5 rounded-xl text-sm font-bold flex items-center justify-center gap-1.5"
                style={{ background: modoTema === id ? c.surface : "transparent", color: modoTema === id ? c.ink : c.muted }}>
                <Ic size={15} /> {nome}
              </button>
            ))}
          </div>
        </div>
      </Grupo>

      <GrupoNuvem c={c} nuvem={nuvem} enviarNuvem={enviarNuvem} recuperarDaNuvem={recuperarDaNuvem} verCodigo={verCodigo} />

      <Grupo c={c} titulo="Arquivo de backup" rodape={salvoTxt}>
        <LinhaMais c={c} icone={Download} texto="Exportar backup" onClick={onExportar} primeira />
        <LinhaMais c={c} icone={Upload} texto="Importar backup" onClick={onImportar} />
      </Grupo>

      {!MODO_TESTE && (
        <Grupo c={c} titulo="Teste">
          <LinhaMais c={c} icone={FlaskConical} texto="Modo teste" onClick={() => setAbrirTeste((v) => !v)} primeira />
          {abrirTeste && (
            <div className="px-4 pb-4">
              <p className="text-sm leading-relaxed" style={{ color: c.muted }}>
                Abre uma cópia do app com os seus dados de agora. Lá você pode começar treinos e mexer em tudo
                sem estragar o histórico real. A tela fica com uma borda roxa enquanto estiver no teste.
              </p>
              <button type="button" onClick={() => trocarModoTeste(true)}
                className="w-full mt-3 py-3 rounded-2xl font-bold" style={{ background: COR_TESTE, color: "#fff" }}>
                Entrar no modo teste
              </button>
            </div>
          )}
        </Grupo>
      )}

      <div className="text-center text-xs pb-2" style={{ color: c.muted }}>ZizuFIT{BENICIO ? " · perfil do Benício" : ""} · versão {VERSAO_APP}</div>
    </div>
  );
}

/* ------------------------------------------------------------ tela 2 */

/* Tela do treino (v27): modo foco, sem o menu de baixo.
   Topo fixo (voltar · treino · tempo · exercício N de M) → pílulas, a
   primeira é o Aquecimento (checklist) → card do exercício: trocar (só as 2
   trocas do programa) e vídeo; faixa SUBIR/MANTER bem visível; tabela de
   séries (toque numa série feita para corrigir); steppers grandes → dock
   com o descanso e "Registrar série". */
const unidadeCarga = (ex) => (emPlacas(ex) ? "Placas" : { anilha: "kg por lado", halter: "kg por halter", placa: "kg na máquina" }[tipoCarga(ex)] || "Carga (kg)");
const unidadeCurta = (ex) => (emPlacas(ex) ? "Placas" : { anilha: "kg/lado", halter: "kg/halter", placa: "kg" }[tipoCarga(ex)] || "kg");

function TelaSessao({ c, sessao, setSessao, treinos, trocar, series, registrar, encerrar, removerSerie, editarSerie, onExportar, timer, sair }) {
  const treino = treinos.find((t) => t.id === sessao.treino);
  const ex = treino.exercicios.find((e) => e.nome === sessao.exercicio) || treino.exercicios[0];
  const aq = AQUECIMENTOS[treino.aquecimento] || null;
  const aquecidos = sessao.aquecido || [];
  const [trocaAberta, setTrocaAberta] = useState(false);
  const [reps, setReps] = useState("");
  const [carga, setCarga] = useState("");
  const [obs, setObs] = useState("");
  const [erro, setErro] = useState("");
  const [menu, setMenu] = useState(false);
  const [editId, setEditId] = useState(null);
  const [midiaAberta, setMidiaAberta] = useState(false);
  const [notaAberta, setNotaAberta] = useState(false);
  const [confirmaFim, setConfirmaFim] = useState(false);
  const pilulasRef = useRef(null);

  /* cronômetro do treino */
  const [, setTick] = useState(0);
  useEffect(() => {
    const iv = setInterval(() => setTick((n) => n + 1), 1000);
    return () => clearInterval(iv);
  }, []);
  const decorrido = sessao.inicio ? Date.now() - sessao.inicio : 0;

  const feitasNoDia = (nome) => series.filter((s) => s.exercicio === nome && diaLocal(s.data) === hoje()).length;
  const feitasHoje = series.filter((s) => s.exercicio === ex.nome && diaLocal(s.data) === hoje());

  const idx = treino.exercicios.findIndex((e) => e.nome === ex.nome);
  const totalSeriesPlano = treino.exercicios.reduce((n, e) => n + e.series, 0);
  const seriesFeitasHoje = treino.exercicios.reduce((n, e) => n + Math.min(feitasNoDia(e.nome), e.series), 0);
  const completoEx = feitasHoje.length >= ex.series;
  const proximo = treino.exercicios.find((e) => e.nome !== ex.nome && feitasNoDia(e.nome) < e.series);
  const pctSessao = Math.min(100, Math.round((seriesFeitasHoje / totalSeriesPlano) * 100));

  /* aquecimento = primeira "aba" do treino; abre nele se ainda não começou */
  const [verAquec, setVerAquec] = useState(() => !!aq && seriesFeitasHoje === 0 && aquecidos.length < aq.itens.length);
  const aquecOk = !!aq && aquecidos.length >= aq.itens.length;

  /* bi-set: par e o que vem depois desta série */
  const par = parceiroBiset(treino, ex);
  const vaiProPar = par && feitasNoDia(par.nome) < par.series && feitasNoDia(par.nome) + (par.jaFeitas || 0) <= feitasHoje.length + (ex.jaFeitas || 0);
  const depoisTxt = !par ? null
    : vaiProPar ? `depois vai direto para ${nomeCurto(par.nome, treino.exercicios)}, sem descanso`
    : `depois: descanso ${mmss(ex.descanso)}`;
  const blocos = [];
  treino.exercicios.forEach((e) => {
    const ultimo = blocos[blocos.length - 1];
    if (e.biset && ultimo && ultimo[0].biset === e.biset) ultimo.push(e);
    else blocos.push([e]);
  });

  const anterior = useMemo(() => sessaoDeReferencia(ex, series, treino.id), [series, ex, treino.id]);
  const decisao = useMemo(() => decisaoDeHoje(ex, series, treino.id), [ex, series, treino.id]);
  const assistida = ehAssistida(ex);
  const placas = emPlacas(ex) || (assistida && !BENICIO); /* digita placas, grava kg */

  /* troca de exercício: carrega a carga (a nova, se é dia de subir) e fecha os painéis */
  useEffect(() => {
    const retorno = anterior && naSemanaDeRetorno() && anterior.data < RETORNO.inicio;
    const ultHoje = feitasHoje[feitasHoje.length - 1]; /* voltando ao exercício (ex.: bi-set): repete a série de agora há pouco */
    /* barra fixa: a 1ª é sem ajuda e a 2ª já vem com a ajuda (também ao voltar para o exercício) */
    const ajudaDaVez = assistida && feitasHoje.length === 1 && ultHoje?.carga === 0 ? decisao?.cargas?.[1] : null;
    const base = ajudaDaVez != null ? ajudaDaVez : ultHoje ? ultHoje.carga : ex.tempo ? 0 : retorno ? cargaRetorno(Math.max(...anterior.cargasArr), ex)
      : decisao ? decisao.carga : ex.alvo;
    setCarga(String(base));
    setReps(String(ultHoje ? ultHoje.reps : (parseInt(ex.reps, 10) || 10)));
    setErro("");
    setEditId(null);
    setMidiaAberta(false);
    setNotaAberta(false);
    setTrocaAberta(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
    centralizarAtivo(pilulasRef.current);
  }, [ex.nome]); // eslint-disable-line
  useEffect(() => { centralizarAtivo(pilulasRef.current); }, [verAquec]);

  const bar = barraDe(ex);
  const tipo = tipoCarga(ex);
  const cargaNum = Number(carga) || 0;

  const enviar = () => {
    const r = Number(reps), k = Number(carga);
    if (!r || r < 1) return setErro("Coloque pelo menos 1 repetição.");
    if (isNaN(k) || (k < 0 && !assistida)) return setErro("A carga não pode ser negativa.");
    if (r > (ex.tempo ? 300 : 120)) return setErro(ex.tempo ? "Mais de 5 minutos? Confere esse número." : "Mais de 120 reps? Confere esse número.");
    setErro("");
    registrar({ exercicio: ex.nome, reps: r, carga: k, obs, descansoEx: ex.descanso });
    /* barra fixa: a 1ª é sem ajuda; a próxima já vem com a ajuda da última vez */
    if (assistida && !feitasHoje.length && k === 0 && decisao?.cargas?.[1] != null) setCarga(String(decisao.cargas[1]));
    setObs("");
    setNotaAberta(false);
  };

  const avancar = () => {
    if (proximo) setSessao({ ...sessao, exercicio: proximo.nome });
    else encerrar();
  };
  const irPara = (nome) => { setVerAquec(false); setSessao({ ...sessao, exercicio: nome }); };
  const marcarAquec = (i) => setSessao({
    ...sessao,
    aquecido: aquecidos.includes(i) ? aquecidos.filter((x) => x !== i) : [...aquecidos, i],
  });

  /* dica do equipamento, embaixo da carga */
  const halterInexistente = tipo === "halter" && cargaNum > 0 && !HALTERES.includes(cargaNum);
  const dicaCarga = tipo === "anilha" && bar != null ? `total ${fmtKg(bar + 2 * cargaNum)} kg`
    : halterInexistente ? "esse halter não existe"
    : assistida ? (cargaNum < 0 ? (placas ? `≈ ${fmtKg(-cargaNum)} kg a menos` : "a máquina tira esse peso") : "só o peso do corpo")
    : placas ? `≈ ${fmtKg(cargaNum)} kg`
    : tipo === "placa" && cargaNum && !BENICIO ? `≈ ${nPlacas(cargaNum)}`
    : tipo === "corpo" && !cargaNum ? "peso do corpo" : null;

  const nLinhas = Math.max(ex.series, feitasHoje.length + (completoEx ? 0 : 1));
  const ehSerieExtra = (i) => !!ex.ladoExtra && i === ex.series - 1;
  const agoraExtra = !completoEx && ehSerieExtra(feitasHoje.length);
  const COLUNAS = "30px 1fr 70px 52px 26px";
  const porPasso = placas ? PLACA_KG : 1;
  /* na barra fixa a coluna é a ajuda da máquina: "sem" ou quanto */
  const num = (k) => (placas ? placasDe(k) : fmtKg(Math.abs(k)));
  const kgNaTabela = (k) => (assistida && !(Number(k) < 0) ? "sem" : num(k));
  const avisoTreino = avisoDoTreino(treino);
  const corDecisao = decisao?.tipo === "subir" ? { bg: c.accent, fg: c.accentInk, sub: c.accentInk }
    : { bg: c.surface2, fg: c.ink, sub: c.muted };

  return (
    <div>
      {/* ---------- topo fixo ---------- */}
      <div className="sticky top-0 z-20" style={{ background: c.bg, paddingTop: "max(0.5rem, env(safe-area-inset-top))" }}>
        <div className="px-2 flex items-center h-14 relative">
          <button type="button" onClick={sair} className="w-11 h-11 flex items-center justify-center rounded-full" aria-label="Voltar para Hoje">
            <ChevronLeft size={26} />
          </button>
          <div className="flex-1 text-center min-w-0">
            <div className="zf-display text-[22px] font-extrabold uppercase leading-none truncate">Treino {treino.id}</div>
            <div className="text-[13px] font-semibold mt-1 tabular-nums" style={{ color: c.muted }}>
              {fmtDur(decorrido)} · {verAquec ? "Aquecimento" : `Exercício ${idx + 1} de ${treino.exercicios.length}`}
            </div>
          </div>
          <button type="button" onClick={() => { setMenu((m) => !m); setConfirmaFim(false); }} className="w-11 h-11 flex items-center justify-center rounded-full" aria-label="Opções do treino" aria-expanded={menu}>
            <MoreHorizontal size={24} />
          </button>
          {menu && (
            <>
              <div className="fixed inset-0 z-30" onClick={() => setMenu(false)} />
              <div className="absolute right-3 top-14 z-40 w-56 rounded-2xl overflow-hidden"
                style={{ background: c.raised, border: `1px solid ${c.line}`, boxShadow: "0 16px 40px -12px rgba(0,0,0,.6)" }}>
                <button type="button" onClick={() => { if (!confirmaFim) return setConfirmaFim(true); setMenu(false); encerrar(); }}
                  className="w-full flex items-center gap-2.5 px-4 py-3.5 text-sm font-semibold text-left" style={{ color: c.pr }}>
                  <Flag size={16} /> {confirmaFim ? "Toque de novo para encerrar" : "Encerrar treino agora"}
                </button>
                <button type="button" onClick={() => { setMenu(false); onExportar(); }}
                  className="w-full flex items-center gap-2.5 px-4 py-3.5 text-sm font-semibold text-left"
                  style={{ color: c.ink, borderTop: `1px solid ${c.line}` }}>
                  <Download size={16} /> Exportar backup
                </button>
              </div>
            </>
          )}
        </div>
        <div className="h-[3px]" style={{ background: c.surface2 }}>
          <div className="h-full transition-all" style={{ width: `${pctSessao}%`, background: c.accent }} />
        </div>
      </div>

      <div className="px-4 pt-3 space-y-3">
        {/* ---------- pílulas: aquecimento + exercícios ---------- */}
        <div ref={pilulasRef} className="relative flex gap-2 overflow-x-auto sem-barra -mx-4 px-4 py-0.5 items-center">
          {aq && (
            <button type="button" onClick={() => setVerAquec(true)} data-ativo={verAquec ? "1" : undefined} aria-pressed={verAquec}
              className="shrink-0 flex items-center gap-1.5 px-3.5 py-2.5 rounded-full text-[14px] whitespace-nowrap font-bold"
              style={{
                background: verAquec ? c.warn : aquecOk ? c.accentSoft : c.surface,
                color: verAquec ? "#1A1204" : aquecOk ? c.accent : c.ink,
              }}>
              {aquecOk && !verAquec ? <Check size={15} strokeWidth={3} /> : <Flame size={15} />} Aquecimento
            </button>
          )}
          {blocos.map((bloco) => {
            const pilulas = bloco.map((e, j) => {
              const ativo = !verAquec && e.nome === ex.nome;
              const n = feitasNoDia(e.nome);
              const completo = n >= e.series;
              return (
                <React.Fragment key={e.nome}>
                  {j > 0 && <span className="text-xs font-bold" style={{ color: c.biset }} aria-hidden="true">⇄</span>}
                  <button type="button" onClick={() => irPara(e.nome)}
                    data-ativo={ativo ? "1" : undefined} aria-pressed={ativo}
                    className="shrink-0 flex items-center gap-1.5 px-3.5 py-2.5 rounded-full text-[14px] whitespace-nowrap font-bold"
                    style={{
                      background: ativo ? c.accent : completo ? c.accentSoft : c.surface,
                      color: ativo ? c.accentInk : completo ? c.accent : c.ink,
                    }}>
                    {completo && !ativo && <Check size={15} strokeWidth={3} />}
                    {nomeCurto(e.nome, treino.exercicios)}
                    {!completo && <span style={{ opacity: 0.6 }}>{n}/{e.series}</span>}
                  </button>
                </React.Fragment>
              );
            });
            if (bloco.length < 2) return pilulas;
            return (
              <div key={`bs${bloco[0].biset}`} className="shrink-0 flex items-center gap-1 p-[3px] rounded-full"
                style={{ border: `1.5px solid ${c.biset}66` }}>
                {pilulas}
              </div>
            );
          })}
        </div>

        {avisoTreino && seriesFeitasHoje === 0 && (
          <p className="flex items-start gap-2 px-1 text-[14px] leading-snug" style={{ color: c.muted }}>
            <Info size={16} style={{ color: c.warn, flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
            <span>{avisoTreino}</span>
          </p>
        )}

        {verAquec && aq ? (
          /* ---------- aquecimento: checklist ---------- */
          <section className="rounded-3xl p-4" style={{ background: c.surface }}>
            <div className="flex items-center justify-between">
              <h2 className="zf-display text-[30px] font-extrabold uppercase leading-none">Aquecimento</h2>
              <span className="text-[14px] font-bold tabular-nums" style={{ color: aquecOk ? c.accent : c.muted }}>{aquecidos.length}/{aq.itens.length}</span>
            </div>
            <div className="mt-2">
              {aq.itens.map((it, i) => {
                const f = aquecidos.includes(i);
                return (
                  <button type="button" key={i} onClick={() => marcarAquec(i)} aria-pressed={f}
                    className="w-full flex items-start gap-3 py-3 text-left" style={{ borderTop: i ? `1px solid ${c.line}` : "none" }}>
                    <span className="w-7 h-7 rounded-full flex items-center justify-center shrink-0"
                      style={{ background: f ? c.accent : "transparent", border: f ? "none" : `2px solid ${c.line}` }}>
                      {f && <Check size={16} strokeWidth={3} color={c.accentInk} />}
                    </span>
                    <span className="text-[15px] leading-snug min-w-0">
                      <b style={{ color: f ? c.muted : c.ink }}>{it.nome}</b>
                      {it.detalhe && <span className="block mt-0.5" style={{ color: c.muted }}>{it.detalhe}</span>}
                      {it.aprox?.map((ap) => passosDeAproximacao(treino, series, ap)).filter(Boolean).map((p) => (
                        <span key={p.ex.nome} className="block mt-2">
                          <span className="block text-[14px] font-semibold" style={{ color: f ? c.muted : c.ink }}>
                            {nomeCurto(p.ex.nome, treino.exercicios)}{p.hoje && <span className="font-medium" style={{ color: c.muted }}> · hoje {p.hoje}</span>}
                          </span>
                          <span className="flex flex-wrap gap-1.5 mt-1.5">
                            {p.passos.map((x, k) => (
                              <span key={k} className="px-2.5 py-1.5 rounded-xl text-[14px] font-bold tabular-nums" style={{ background: c.surface2, color: f ? c.muted : c.ink }}>
                                <span style={{ color: f ? c.muted : c.accent }}>{x.reps}×</span> {x.txt}{x.pct ? <span className="text-[12px] font-semibold" style={{ color: c.muted }}> {Math.round(x.pct * 100)}%</span> : null}
                              </span>
                            ))}
                          </span>
                        </span>
                      ))}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        ) : (
          /* ---------- card do exercício ---------- */
          <section className="rounded-3xl p-4" style={{ background: c.surface }}>
            <div className="flex items-start gap-2">
              <h2 className="flex-1 text-[23px] font-extrabold leading-tight tracking-tight">{ex.nome}</h2>
              {ex.alt?.length > 0 && !ex.original && (
                <BotaoIcone c={c} icone={ArrowLeftRight} ativo={trocaAberta} rotulo="Trocar exercício hoje"
                  onClick={() => setTrocaAberta((v) => !v)} />
              )}
              <BotaoIcone c={c} icone={Video} onClick={() => setMidiaAberta((v) => !v)} ativo={midiaAberta} rotulo="Ver como faz (foto e vídeo)" />
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 mt-1 text-[14px]" style={{ color: c.muted }}>
              <span><b style={{ color: c.ink }}>{ex.ladoExtra ? `${ex.series - 1} + 1 só esq.` : ex.series} × {ex.reps}</b>{/^[\d\s–-]+$/.test(String(ex.reps)) ? " reps" : ""}</span>
              <span>descanso <b style={{ color: c.ink }}>{mmss(ex.descanso)}</b>{par ? " após o par" : ""}</span>
              {par && (
                <span className="px-2 py-0.5 rounded-full text-[12px] font-semibold" style={{ background: `${c.biset}22`, color: c.biset }}>
                  bi-set com {nomeCurto(par.nome, treino.exercicios)}
                </span>
              )}
            </div>
            {ex.original && (
              <div className="mt-1.5 text-[13px]" style={{ color: c.muted }}>
                hoje no lugar de {ex.original}{ex.jaFeitas ? ` (${ex.jaFeitas} ${ex.jaFeitas > 1 ? "séries já feitas" : "série já feita"} lá)` : ""}
                {!feitasHoje.length && <> ·{" "}<button type="button" onClick={() => trocar(ex.original, null)} className="font-semibold underline" style={{ color: c.ink }}>desfazer</button></>}
              </div>
            )}

            {trocaAberta && (
              <div className="mt-3 p-3 rounded-2xl" style={{ background: c.surface2 }}>
                <div className="text-[13px] font-semibold mb-2" style={{ color: c.muted }}>Trocar só hoje por:</div>
                <div className="grid gap-2">
                  {ex.alt.map(([n, eq]) => {
                    /* mostra a prescrição do novo: as séries, reps e carga dele, não as do original */
                    const novo = exercicioTrocado(ex, { nome: n, equip: eq, feitas: feitasHoje.length });
                    const ant = sessaoAnterior(series, n, treino.id);
                    const d = decisaoDeHoje(novo, series, treino.id);
                    return (
                      <button type="button" key={n} onClick={() => { trocar(ex.nome, n, eq); setTrocaAberta(false); }}
                        className="w-full flex items-center justify-between gap-2 px-3.5 py-3 rounded-xl text-left"
                        style={{ background: c.surface, color: c.ink }}>
                        <span className="min-w-0">
                          <span className="block text-[15px] font-semibold leading-snug">{n}</span>
                          <span className="block text-[13px] font-medium mt-0.5" style={{ color: c.muted }}>
                            {novo.series} × {novo.reps}{d?.carga > 0 ? ` · ${emPlacas(novo) ? textoCarga(novo, d.carga) : `${ant ? "" : "~"}${fmtKg(d.carga)} ${unidadeCurta(novo)}`}` : ""}
                          </span>
                        </span>
                        <ArrowRight size={17} style={{ color: c.muted, flexShrink: 0 }} />
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {agoraExtra ? (
              <div className="mt-3 px-3.5 py-2.5 rounded-xl text-[15px] font-extrabold leading-snug flex items-center gap-2"
                style={{ background: c.warn, color: "#1A1204" }}>
                <ArrowLeftRight size={18} /> Série {feitasHoje.length + 1}: SÓ o lado ESQUERDO
              </div>
            ) : ex.alerta && (
              <div className="mt-3 px-3.5 py-2.5 rounded-xl text-[14px] font-semibold leading-snug"
                style={{ background: `${c.warn}1F`, color: c.ink, boxShadow: `inset 3px 0 0 ${c.warn}` }}>
                {ex.alerta}
              </div>
            )}

            {midiaAberta && <PainelMidia c={c} nome={ex.nome} />}

            {/* ---------- subir × manter, bem visível ---------- */}
            {decisao && (
              <div className="mt-3 flex items-center gap-3 px-4 py-3 rounded-2xl" style={{ background: corDecisao.bg, color: corDecisao.fg }}>
                <span className="zf-display text-[26px] font-extrabold uppercase leading-none shrink-0">
                  {{ subir: "↑ Subir", manter: "= Manter", ajustar: "Ajustar", novo: "Novo" }[decisao.tipo]}
                </span>
                <span className="text-[14px] font-semibold leading-snug min-w-0" style={{ color: corDecisao.sub }}>{decisao.txt}</span>
              </div>
            )}

            {/* ---------- tabela de séries ---------- */}
            <div className="mt-4">
              <div className="grid items-center px-2 pb-1.5 text-[11px] font-bold uppercase tracking-wide"
                style={{ gridTemplateColumns: COLUNAS, color: c.muted }}>
                <span>Série</span><span className="pl-2">Anterior</span><span className="text-center">{assistida ? "Ajuda" : unidadeCurta(ex)}</span><span className="text-center">{ex.tempo ? "Seg" : "Reps"}</span><span />
              </div>
              <div className="space-y-1">
                {Array.from({ length: nLinhas }, (_, i) => {
                  const s = feitasHoje[i];
                  const atual = !s && i === feitasHoje.length && !completoEx;
                  const ant = anterior && anterior.repsArr[i] != null ? `${kgNaTabela(anterior.cargasArr[i])} × ${anterior.repsArr[i]}` : "—";
                  if (s && editId === s.id) {
                    return <EditRow key={s.id} c={c} s={s} assistida={assistida} placas={placas}
                      salvar={(patch) => { editarSerie(s.id, patch); setEditId(null); }}
                      remover={() => { removerSerie(s.id); setEditId(null); }}
                      cancelar={() => setEditId(null)} />;
                  }
                  return (
                    <button type="button" key={s ? s.id : `p${i}`} disabled={!s} onClick={() => s && setEditId(s.id)}
                      aria-label={s ? `Série ${i + 1}: ${fmtCarga(s.carga)} quilos, ${s.reps} repetições. Toque para corrigir.` : undefined}
                      className="w-full grid items-center px-2 py-2.5 rounded-xl text-left"
                      style={{
                        gridTemplateColumns: COLUNAS,
                        background: s ? c.accentSoft : atual ? c.surface2 : "transparent",
                        boxShadow: atual ? `inset 0 0 0 1.5px ${c.accent}` : "none",
                      }}>
                      <span className="w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold"
                        style={{ background: s ? c.accent : atual ? c.accent : c.surface2, color: s || atual ? c.accentInk : c.muted }}>
                        {i + 1}
                      </span>
                      <span className="pl-2 text-[14px] truncate" style={{ color: c.muted }}>
                        {ehSerieExtra(i) && <b style={{ color: c.warn }}>só esq. · </b>}{ant}
                      </span>
                      <span className="text-center text-[17px] font-bold tabular-nums" style={{ color: s ? c.ink : atual ? c.accent : c.muted }}>
                        {s ? kgNaTabela(s.carga) : atual ? kgNaTabela(cargaNum) : "—"}
                      </span>
                      <span className="text-center text-[17px] font-bold tabular-nums" style={{ color: s ? c.ink : atual ? c.accent : c.muted }}>
                        {s ? s.reps : atual ? (reps || 0) : "—"}
                      </span>
                      <span className="flex justify-end">
                        {s ? <Check size={18} strokeWidth={3} style={{ color: c.accent }} /> : null}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* ---------- entrada da série atual ---------- */}
            {!completoEx && (
              <>
                {ex.tempo && (
                  <TimerSerie c={c} key={`${ex.nome}-${feitasHoje.length}`} seg={Number(reps) || ex.tempo.seg} lados={ex.tempo.lados} />
                )}
                <div className="grid grid-cols-2 gap-2.5 mt-4">
                  {assistida ? (
                    <Stepper c={c} rotulo={placas ? "Placas de ajuda" : "Ajuda (kg)"} valor={String(Math.max(0, -cargaNum) / porPasso)} passo={AJUDA_KG / porPasso} min={0} dica={dicaCarga}
                      setValor={(v) => setCarga((k) => {
                        const n = Number(typeof v === "function" ? v(String(Math.max(0, -(Number(k) || 0)) / porPasso)) : v) || 0;
                        return String(n > 0 ? -n * porPasso : 0);
                      })} />
                  ) : placas ? (
                    <Stepper c={c} rotulo="Placas" valor={carga === "" ? "" : String(Number((cargaNum / PLACA_KG).toFixed(1)))} passo={1} min={0} dica={dicaCarga}
                      ajusta={(v, dir) => proximaCarga(ex, v * PLACA_KG, dir) / PLACA_KG}
                      setValor={(v) => setCarga((k) => {
                        const n = typeof v === "function" ? v(String((Number(k) || 0) / PLACA_KG)) : v;
                        return n === "" ? "" : String((Number(n) || 0) * PLACA_KG);
                      })} />
                  ) : (
                    <Stepper c={c} rotulo={unidadeCarga(ex)}
                      valor={carga} setValor={setCarga} passo={1} min={0} dica={dicaCarga} dicaCor={halterInexistente ? c.warn : null}
                      ajusta={(v, dir) => proximaCarga(ex, v, dir)} />
                  )}
                  <Stepper c={c} rotulo={ex.tempo ? (ex.tempo.lados > 1 ? "Segundos (cada lado)" : "Segundos") : "Repetições"}
                    valor={reps} setValor={setReps} passo={ex.tempo ? 5 : 1} min={0} />
                </div>
                {notaAberta ? (
                  <input value={obs} onChange={(e) => setObs(e.target.value)} autoFocus aria-label="Anotação da série"
                    placeholder="Como foi a série?"
                    className="w-full mt-2.5 px-3.5 py-2.5 rounded-xl text-[15px] outline-none"
                    style={{ background: c.surface2, color: c.ink }} />
                ) : (
                  <button type="button" onClick={() => setNotaAberta(true)} className="mt-2 px-1 py-1.5 text-[13px] font-semibold flex items-center gap-1.5" style={{ color: c.muted }}>
                    <Pencil size={13} /> anotar algo nesta série
                  </button>
                )}
              </>
            )}
            {erro && <div className="mt-2 text-sm font-semibold" style={{ color: c.pr }} role="alert">{erro}</div>}
          </section>
        )}
      </div>

      {/* ---------- dock: descanso + ação principal ---------- */}
      <div className="fixed bottom-0 left-0 right-0 z-30"
        style={{ paddingBottom: "max(12px, env(safe-area-inset-bottom))", background: `linear-gradient(to top, ${c.bg} 72%, ${c.bg}00)` }}>
        <div className="max-w-md mx-auto px-4 pt-6 space-y-2">
          {timer && <TimerGrande c={c} {...timer} />}
          {verAquec ? (
            <button type="button" onClick={() => irPara(treino.exercicios.find((e) => feitasNoDia(e.nome) < e.series)?.nome || ex.nome)}
              className="w-full py-4 rounded-2xl font-extrabold text-[18px] flex items-center justify-center gap-2"
              style={{ background: aquecOk ? c.accent : c.surface2, color: aquecOk ? c.accentInk : c.ink }}>
              {aquecOk ? "Aquecido · " : "Pular · "}ir para o treino <ArrowRight size={20} />
            </button>
          ) : (
            <>
              {!timer && !completoEx && depoisTxt && (
                <div className="text-center text-[13px] font-semibold" style={{ color: vaiProPar ? c.biset : c.muted }}>
                  {vaiProPar ? "⇄ " : ""}{depoisTxt}
                </div>
              )}
              <div className="flex gap-2">
                {completoEx && (
                  <button type="button" onClick={enviar} className="px-4 rounded-2xl text-sm font-bold shrink-0"
                    style={{ background: c.surface2, color: c.ink }} aria-label="Registrar série extra">+1 série</button>
                )}
                {!completoEx ? (
                  <button type="button" onClick={enviar}
                    className="flex-1 py-4 rounded-2xl font-extrabold text-[19px] flex items-center justify-center gap-2.5"
                    style={{ background: c.accent, color: c.accentInk, boxShadow: `0 12px 28px -14px ${c.accent}` }}>
                    <Check size={22} strokeWidth={3} /> Registrar série
                  </button>
                ) : proximo ? (
                  <button type="button" onClick={avancar}
                    className="flex-1 py-4 rounded-2xl font-extrabold text-[18px] flex items-center justify-center gap-2"
                    style={{ background: c.accent, color: c.accentInk }}>
                    Próximo: {nomeCurto(proximo.nome, treino.exercicios)} <ArrowRight size={20} />
                  </button>
                ) : (
                  <button type="button" onClick={encerrar}
                    className="flex-1 py-4 rounded-2xl font-extrabold text-[18px] flex items-center justify-center gap-2"
                    style={{ background: c.accent, color: c.accentInk }}>
                    <Flag size={19} /> Finalizar treino {treino.id}
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/* como faz: 2 fotos alternando (começo e fim) e/ou vídeo que só carrega no
   play. Sem foto nem vídeo, fica a busca no YouTube como reserva. */
function PainelMidia({ c, nome, midia }) {
  const m = midia || MIDIA[nome] || MIDIA_ACERVO[nome] || {};
  const [quadro, setQuadro] = useState(0);
  const [fotoOk, setFotoOk] = useState(true);
  const [tocando, setTocando] = useState(false);
  useEffect(() => { setFotoOk(true); setTocando(false); setQuadro(0); }, [nome]);
  useEffect(() => {
    if (!m.f || !fotoOk) return;
    const iv = setInterval(() => setQuadro((q) => 1 - q), 1000);
    return () => clearInterval(iv);
  }, [m.f, fotoOk]);
  const temFoto = !!m.f && fotoOk;
  const busca = `https://www.youtube.com/results?search_query=${encodeURIComponent(`${nome} execução`)}`;
  return (
    <div className="mt-3 rounded-2xl overflow-hidden" style={{ background: c.surface2 }}>
      {temFoto && (
        <div className="relative w-full" style={{ aspectRatio: "4 / 3", background: "#fff" }}>
          {[0, 1].map((n) => (
            <img key={n} src={URL_FOTO(m.f, n)} alt={`${nome} — ${n ? "fim" : "começo"} do movimento`}
              loading="lazy" onError={() => setFotoOk(false)}
              className="absolute inset-0 w-full h-full object-contain"
              style={{ opacity: quadro === n ? 1 : 0, transition: "opacity .25s" }} />
          ))}
          <span className="absolute left-2 bottom-2 px-2 py-0.5 rounded-full text-[11px] font-bold"
            style={{ background: "rgba(0,0,0,.55)", color: "#fff" }}>{quadro ? "fim" : "começo"}</span>
        </div>
      )}
      {m.v && (tocando ? (
        <div className="relative w-full" style={{ aspectRatio: "16 / 9", background: "#000" }}>
          <iframe src={`https://www.youtube-nocookie.com/embed/${m.v}?playsinline=1&rel=0&autoplay=1`} title={`Vídeo: ${nome}`}
            className="absolute inset-0 w-full h-full" style={{ border: 0 }}
            allow="autoplay; encrypted-media; picture-in-picture" allowFullScreen />
        </div>
      ) : (
        <button type="button" onClick={() => setTocando(true)} className="relative w-full block"
          style={{ aspectRatio: "16 / 9", background: "#000" }} aria-label={`Ver vídeo: ${nome}`}>
          <img src={`https://i.ytimg.com/vi/${m.v}/hqdefault.jpg`} alt="" loading="lazy"
            className="absolute inset-0 w-full h-full object-cover" style={{ opacity: 0.8 }} />
          <span className="absolute inset-0 flex items-center justify-center">
            <span className="w-14 h-14 rounded-full flex items-center justify-center" style={{ background: c.accent, color: c.accentInk }}>
              <Play size={24} fill="currentColor" />
            </span>
          </span>
        </button>
      ))}
      <div className="flex items-center justify-between gap-2 px-3 py-2 text-[11px]" style={{ color: c.muted }}>
        <span>{temFoto ? "fotos: free-exercise-db" : m.v ? "vídeo: YouTube" : "sem foto deste exercício"}</span>
        <a href={busca} target="_blank" rel="noreferrer" className="font-semibold underline" style={{ color: c.ink }}>buscar no YouTube</a>
      </div>
    </div>
  );
}

/* cronômetro da série por tempo (Copenhagen, prancha): prepara 5 s →
   lado 1 → troca 5 s → lado 2. Bip forte quando começa a valer, 3-2-1 no
   fim de cada fase e bip duplo no fim. Tudo pelo relógio (estadoBike). */
function TimerSerie({ c, seg, lados = 1 }) {
  const [run, setRun] = useState(null);
  const [fim, setFim] = useState(false);
  const [, setTick] = useState(0);
  const marca = useRef({ idx: 0, chave: null });
  const iniciar = () => {
    desbloquearAudio();
    const etapas = [{ tipo: "prep", seg: 5, rotulo: "Prepare" }];
    for (let l = 1; l <= lados; l++) {
      if (l > 1) etapas.push({ tipo: "troca", seg: 5, rotulo: "Troque de lado" });
      etapas.push({ tipo: "lado", seg: Math.max(5, seg), rotulo: lados > 1 ? `Lado ${l}` : "Segure" });
    }
    marca.current = { idx: 0, chave: null };
    setFim(false);
    setRun({ inicio: Date.now(), etapas, pausadoEm: 0, pausaMs: 0, pulouMs: 0, fim: 0 });
  };
  useEffect(() => {
    if (!run) return;
    const upd = () => {
      const e = estadoBike(run);
      const m = marca.current;
      if (e.acabou) { bip(2); setRun(null); setFim(true); return; }
      if (e.idx !== m.idx) { m.idx = e.idx; bipEtapa(e.etapa.tipo === "lado"); }
      const s = Math.ceil(e.restanteEtapaMs / 1000);
      const k = `${e.idx}:${s}`;
      if (s >= 1 && s <= 3 && m.chave !== k) { m.chave = k; bipCurto(); }
      setTick((n) => n + 1);
    };
    upd();
    const iv = setInterval(upd, 150);
    return () => clearInterval(iv);
  }, [run]);

  if (!run) {
    return (
      <div className="mt-4">
        {fim && <div className="mb-2 text-sm font-semibold text-center" style={{ color: c.ok }}>✓ Tempo feito — registre a série</div>}
        <button type="button" onClick={iniciar}
          className="w-full py-3 rounded-2xl font-bold flex items-center justify-center gap-2"
          style={{ background: c.accentSoft, color: c.accent, boxShadow: `inset 0 0 0 1.5px ${c.accent}` }}>
          <Timer size={18} /> {fim ? "Cronômetro de novo" : "Cronômetro"} · {Math.max(5, seg)} s{lados > 1 ? " cada lado" : ""}
        </button>
      </div>
    );
  }
  const e = estadoBike(run);
  const vale = e.etapa.tipo === "lado";
  const s = Math.ceil(e.restanteEtapaMs / 1000);
  const pct = 100 * (1 - e.restanteEtapaMs / (e.etapa.seg * 1000));
  return (
    <div className="mt-4 p-4 rounded-2xl text-center" style={{ background: vale ? c.accent : c.surface2, color: vale ? c.accentInk : c.ink }}>
      <div className="text-sm font-bold uppercase tracking-wide" style={{ opacity: 0.85 }}>{e.etapa.rotulo}</div>
      <div className="text-[56px] font-extrabold leading-none tabular-nums mt-1" aria-live="polite">{s}</div>
      <div className="h-1.5 rounded-full mt-3 overflow-hidden" style={{ background: vale ? "rgba(0,0,0,.18)" : c.line }}>
        <div className="h-full" style={{ width: `${pct}%`, background: vale ? c.accentInk : c.accent }} />
      </div>
      <button type="button" onClick={() => setRun(null)} className="mt-3 px-4 py-1.5 rounded-full text-sm font-semibold"
        style={{ background: vale ? "rgba(0,0,0,.18)" : c.surface, color: "inherit" }}>Parar</button>
    </div>
  );
}

/* rola uma fileira de pílulas só na horizontal até a ativa ([data-ativo]) */
function centralizarAtivo(box) {
  const el = box?.querySelector('[data-ativo="1"]');
  if (!el) return;
  let x = 0;
  for (let n = el; n && n !== box; n = n.offsetParent) x += n.offsetLeft;
  box.scrollTo({ left: Math.max(0, x - box.clientWidth / 2 + el.offsetWidth / 2), behavior: "smooth" });
}

/* descanso em destaque, dentro da tela do treino (v27: só o tempo, pausar e pular) */
function TimerGrande({ c, restante, total, pausado, acabou, alternar, fechar }) {
  const size = 50, stroke = 5;
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const off = total ? circ * (1 - Math.min(1, restante / total)) : circ;
  const btn = "h-12 rounded-xl text-[15px] font-bold flex items-center justify-center shrink-0";
  return (
    <div className="rounded-3xl pl-3 pr-2 py-2 flex items-center gap-3"
      style={{ background: c.raised, border: `1.5px solid ${acabou ? c.accent : c.line}`, boxShadow: "0 16px 40px -16px rgba(0,0,0,.6)" }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="shrink-0" aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={c.surface2} strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={c.accent} strokeWidth={stroke}
          strokeLinecap="round" strokeDasharray={circ} strokeDashoffset={acabou ? 0 : off}
          transform={`rotate(-90 ${size / 2} ${size / 2})`} style={{ transition: "stroke-dashoffset .5s linear" }} />
      </svg>
      <div className="zf-display flex-1 min-w-0 text-[40px] font-extrabold leading-none tabular-nums" role="timer" aria-live="off"
        aria-label={acabou ? "Descanso acabou" : `Descanso: ${mmss(restante)}`} style={{ color: acabou ? c.accent : c.ink, opacity: pausado ? 0.55 : 1 }}>
        {acabou ? "BORA!" : mmss(restante)}
      </div>
      {!acabou && (
        <button type="button" onClick={alternar} className={`${btn} w-12`} style={{ background: c.surface2, color: c.ink }} aria-label={pausado ? "Seguir descanso" : "Pausar descanso"}>
          {pausado ? <Play size={18} fill="currentColor" /> : <Pause size={18} fill="currentColor" />}
        </button>
      )}
      <button type="button" onClick={fechar} className={`${btn} ${acabou ? "px-4" : "w-12"}`}
        style={{ background: acabou ? c.accent : c.surface2, color: acabou ? c.accentInk : c.ink }} aria-label={acabou ? "Fechar descanso" : "Pular descanso"}>
        {acabou ? "Fechar" : <SkipForward size={18} />}
      </button>
    </div>
  );
}

function EditRow({ c, s, salvar, remover, cancelar, assistida, placas }) {
  const un = placas ? PLACA_KG : 1; /* na polia edita em placas, grava kg */
  const [r, setR] = useState(String(s.reps));
  const [k, setK] = useState(String((assistida ? Math.max(0, -s.carga) : s.carga) / un));
  const campo = { color: c.ink, background: c.surface };
  return (
    <div className="flex items-center gap-2 px-2 py-2 rounded-xl" style={{ background: c.surface2, boxShadow: `inset 0 0 0 1.5px ${c.accent}` }}>
      <span className="w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold shrink-0" style={{ background: c.accent, color: c.accentInk }}>{s.serie}</span>
      <input value={k} inputMode="decimal" onChange={(e) => setK(e.target.value.replace(",", "."))} onFocus={(e) => e.target.select()}
        className="w-16 text-center py-1.5 rounded-lg text-base font-bold outline-none" style={campo} aria-label={placas ? "Placas" : assistida ? "Ajuda da máquina" : "Carga"} />
      {placas && <span className="text-xs" style={{ color: c.muted }}>pl.</span>}
      <span className="text-sm" style={{ color: c.muted }}>×</span>
      <input value={r} inputMode="numeric" onChange={(e) => setR(e.target.value)} onFocus={(e) => e.target.select()}
        className="w-12 text-center py-1.5 rounded-lg text-base font-bold outline-none" style={campo} aria-label="Repetições" />
      <button type="button" onClick={remover} className="ml-auto w-8 h-8 rounded-lg flex items-center justify-center" style={{ color: c.pr }} aria-label="Apagar série">
        <Trash2 size={16} />
      </button>
      <button type="button" onClick={cancelar} className="w-8 h-8 rounded-lg flex items-center justify-center" style={{ color: c.muted }} aria-label="Cancelar">
        <X size={16} />
      </button>
      <button type="button" onClick={() => salvar({ reps: Number(r) || s.reps, carga: assistida ? (Number(k) > 0 ? -Number(k) * un : 0) : (Number(k) || 0) * un })}
        className="px-3 h-8 rounded-lg text-sm font-bold" style={{ background: c.accent, color: c.accentInk }}>ok</button>
    </div>
  );
}

/* v27: fim do treino = só "Treino X feito!", a duração e a bike */
function FimTreino({ c, info, fechar, cardio }) {
  const { treino, auto, duracao } = info || {};
  const rec = cardioDoDia();
  return (
    <div role="dialog" aria-modal="true" aria-label={`Treino ${treino} feito`}
      className="fixed inset-0 z-40 flex flex-col items-center justify-center px-6 text-center"
      style={{ background: `radial-gradient(110% 70% at 50% 35%, ${c.accent}22 0%, ${c.bg} 62%), ${c.bg}`, color: c.ink, animation: "zfFade .25s ease both" }}>
      <button type="button" onClick={fechar} aria-label="Fechar e voltar para Hoje"
        className="absolute w-11 h-11 rounded-full flex items-center justify-center"
        style={{ top: "calc(env(safe-area-inset-top) + 14px)", right: 14, background: c.surface2, color: c.ink }}>
        <X size={20} />
      </button>
      <div className="zf-display font-extrabold italic uppercase leading-[0.88]" style={{ fontSize: 76, animation: "zfSobe .45s cubic-bezier(.2,.9,.3,1.3) both" }}>
        Treino <span style={{ color: c.accent }}>{treino}</span><br />feito!
      </div>
      {!auto ? (
        <div className="mt-6" style={{ animation: "zfSobe .45s ease .15s both" }}>
          <div className="zf-display text-[48px] font-extrabold leading-none tabular-nums">{fmtDur(duracao || 0)}</div>
          <div className="text-[14px] font-semibold mt-1" style={{ color: c.muted }}>duração</div>
        </div>
      ) : (
        <p className="mt-5 text-[15px]" style={{ color: c.muted }}>Finalizado automaticamente — a sessão tinha ficado aberta de outro dia.</p>
      )}
      {!auto && rec && (
        <button type="button" onClick={cardio}
          className="w-full max-w-sm mt-10 py-4 rounded-2xl font-extrabold text-[19px] flex items-center justify-center gap-2.5"
          style={{ background: c.accent, color: c.accentInk, boxShadow: `0 14px 30px -14px ${c.accent}`, animation: "zfSobe .45s ease .3s both" }}>
          <Bike size={22} /> Começar {(TIPO_CARDIO[rec.tipo] || rec.tipo).toLowerCase()} · {rec.min} min
        </button>
      )}
    </div>
  );
}

function Stepper({ c, rotulo, valor, setValor, passo, min, ajusta, dica, dicaCor }) {
  const muda = (d) => setValor((v) => String(Math.max(min, Number((ajusta
    ? ajusta(Number(v || 0), Math.sign(d))
    : Number(v || 0) + d).toFixed(2)))));
  const botao = { background: c.surface, color: c.ink, boxShadow: c.sombra === "none" ? "none" : "0 1px 2px rgba(0,0,0,.08)" };
  const n = String(valor).length;
  return (
    <div className="rounded-2xl px-2 pt-2 pb-1.5" style={{ background: c.surface2 }}>
      <div className="text-[11px] font-bold uppercase tracking-wide text-center" style={{ color: c.muted }}>{rotulo}</div>
      <div className="flex items-center justify-between gap-0.5 mt-0.5">
        <button type="button" onClick={() => muda(-passo)} className="w-11 h-12 rounded-xl flex items-center justify-center shrink-0"
          style={botao} aria-label={`Diminuir ${rotulo}`}><Minus size={20} strokeWidth={2.5} /></button>
        <input value={valor} inputMode="decimal" onFocus={(e) => e.target.select()}
          onChange={(e) => setValor(e.target.value.replace(",", "."))}
          className="zf-display w-full min-w-0 text-center font-extrabold bg-transparent outline-none"
          style={{ color: c.ink, fontSize: n > 4 ? 22 : n > 3 ? 27 : n > 2 ? 33 : 38, lineHeight: 1, padding: 0 }} aria-label={rotulo} />
        <button type="button" onClick={() => muda(passo)} className="w-11 h-12 rounded-xl flex items-center justify-center shrink-0"
          style={botao} aria-label={`Aumentar ${rotulo}`}><Plus size={20} strokeWidth={2.5} /></button>
      </div>
      <div className="text-[12px] font-medium text-center h-4 mt-0.5" style={{ color: dicaCor || c.muted }}>{dica || ""}</div>
    </div>
  );
}

/* ------------------------------------------------------------ tela 3 */

/* Músculos de cada exercício (v16). Casamento por palavra-chave no nome sem
   acento, na ordem — assim pega também os exercícios antigos do histórico.
   Músculo principal conta 1 série; auxiliar conta ½. */
const MUSCULOS = [
  ["peito", "Peito"], ["costas", "Costas"], ["ombros", "Ombros"], ["biceps", "Bíceps"],
  ["triceps", "Tríceps"], ["antebraco", "Antebraço"], ["core", "Core"], ["quadriceps", "Quadríceps"],
  ["posterior", "Posterior"], ["gluteos", "Glúteos"], ["adutores", "Adutores"], ["panturrilha", "Panturrilha"],
];
const NOME_MUSCULO = Object.fromEntries(MUSCULOS);
const REGRAS_MUSCULO = [
  [/mobilidade|livro aberto|profundo segurando/, [], []],
  [/flexao de braco|paralela \(mergulho\)/, ["peito"], ["triceps", "ombros"]],
  [/supino fechado/, ["triceps"], ["peito"]],
  [/remada alta/, ["ombros"], ["costas"]],
  [/subida no banco/, ["quadriceps"], ["gluteos"]],
  [/bom dia/, ["posterior"], ["gluteos"]],
  [/pull through|ponte de gluteo/, ["gluteos"], ["posterior"]],
  [/roda abdominal|canivete|obliquo|bicicleta|rotacao russa/, ["core"], []],
  [/salto/, ["quadriceps"], ["gluteos", "panturrilha"]],
  [/bulgaro|afundo|passada/, ["quadriceps", "gluteos"], ["adutores"]],
  [/agachamento|leg press|hack squat/, ["quadriceps"], ["gluteos", "adutores"]],
  [/extensora/, ["quadriceps"], []],
  [/flexora|nordico/, ["posterior"], []],
  [/stiff|terra/, ["posterior"], ["gluteos"]],
  [/hiperextensao/, ["gluteos"], ["posterior"]],
  [/pelvica|gluteo|abdutora/, ["gluteos"], ["posterior"]],
  [/abducao|caminhada lateral/, ["gluteos"], []],
  [/adutor|aducao|copenhagen/, ["adutores"], ["core"]],
  [/panturrilha|gemeos/, ["panturrilha"], []],
  [/invertido|face pull/, ["ombros"], ["costas"]],
  [/rotacao externa/, ["ombros"], []],
  [/supino/, ["peito"], ["triceps", "ombros"]],
  [/voador|crossover|crucifixo/, ["peito"], []],
  [/pullover/, ["costas"], []],
  [/puxada|barra fixa|pulldown/, ["costas"], ["biceps"]],
  [/remada/, ["costas"], ["biceps", "ombros"]],
  [/encolhimento/, ["costas"], []],
  [/desenvolvimento/, ["ombros"], ["triceps"]],
  [/elevacao lateral|elevacao frontal/, ["ombros"], []],
  [/triceps|mergulho/, ["triceps"], []],
  [/rosca inversa|punho/, ["antebraco"], ["biceps"]],
  [/martelo/, ["biceps"], ["antebraco"]],
  [/rosca/, ["biceps"], []],
  [/abdominal|prancha|dead bug|pallof|elevacao de pernas/, ["core"], []],
];
const semAcento = (t) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
function musculosDe(nome) {
  const n = semAcento(nome);
  const r = REGRAS_MUSCULO.find(([re]) => re.test(n));
  return r ? { p: r[1], s: r[2] } : { p: [], s: [] };
}
/* séries por músculo nas séries dadas */
function seriesPorMusculo(lista) {
  const m = Object.fromEntries(MUSCULOS.map(([k]) => [k, 0]));
  lista.forEach((s) => {
    const { p, s: sec } = musculosDe(s.exercicio);
    p.forEach((k) => { m[k] += 1; });
    sec.forEach((k) => { m[k] += 0.5; });
  });
  return m;
}
const META_SERIES = 10; /* ≥10 séries/semana por músculo (Schoenfeld, Ogborn & Krieger, 2017) */

/* boneco de frente e de costas; cada região pinta pela quantidade de séries */
/* nível 0–3 de um músculo (0 = nada, 3 = bateu a meta) */
const nivelMusculo = (v, meta) => (v <= 0 ? 0 : v < meta * 0.5 ? 1 : v < meta ? 2 : 3);
const OPAC_NIVEL = [0, 0.3, 0.62, 1];

function MapaMusculos({ c, valores, meta = META_SERIES, sel, onSel }) {
  const cor = (k) => {
    const v = valores[k] || 0;
    const n = nivelMusculo(v, meta);
    const base = n ? { fill: c.accent, fillOpacity: OPAC_NIVEL[n] } : { fill: c.surface2 };
    const marcado = sel === k ? { stroke: c.ink, strokeWidth: 1.4 } : {};
    return onSel ? { ...base, ...marcado, onClick: () => onSel(k), style: { cursor: "pointer" } } : base;
  };
  const neutro = { fill: c.surface2, fillOpacity: 0.5 };
  const linha = { stroke: c.surface, strokeWidth: 1.1, strokeLinecap: "round", fill: "none" };
  const espelho = (lado) => (
    <>
      <g>{lado}</g>
      <g transform="matrix(-1 0 0 1 100 0)">{lado}</g>
    </>
  );
  /* metade esquerda; a direita é o espelho */
  const bracos = (sup) => (
    <>
      <ellipse cx="27" cy="37.5" rx="6.6" ry="8.2" transform="rotate(22 27 37.5)" {...cor("ombros")} />
      <ellipse cx="22.2" cy="56" rx="4.9" ry="10.2" transform="rotate(9 22.2 56)" {...cor(sup)} />
      <ellipse cx="18.4" cy="78.5" rx="4.1" ry="11" transform="rotate(11 18.4 78.5)" {...cor("antebraco")} />
      <circle cx="15.6" cy="93.5" r="3.4" {...neutro} />
      <ellipse cx="42" cy="147" rx="3.8" ry="2.8" {...neutro} />
      <ellipse cx="42" cy="190" rx="5" ry="2.8" {...neutro} />
    </>
  );
  const cabeca = (
    <>
      <ellipse cx="50" cy="12.5" rx="8.3" ry="10" {...neutro} />
      <path d="M45 21.5 H55 L56.5 29 H43.5 Z" {...neutro} />
    </>
  );
  const frente = (
    <>
      {cabeca}
      {espelho(
        <>
          {bracos("biceps")}
          <path d="M49.2 31 V49.5 C44 52 38 51 34.2 47 C33 41 33.8 35 37.2 32 Z" {...cor("peito")} />
          <rect x="35.2" y="55" width="3.8" height="27" rx="1.9" {...cor("core")} />
          <path d="M36.6 98 C34 112 34.5 128 38 143 L46 143 C47 132 47.5 121 46 116.5 C44.4 112 44.2 104 45 98 Z" {...cor("quadriceps")} />
          <path d="M46.5 99 L49.3 99 L49.3 123 C47.6 118.5 45.8 110 46.5 99 Z" {...cor("adutores")} />
          <path d="M38 151 C36.3 160 37 172 40 184.5 L45 184.5 C46.8 172 47 160 46 151 Z" {...cor("panturrilha")} />
        </>
      )}
      <rect x="40.5" y="53" width="19" height="33" rx="6" {...cor("core")} />
      <path d="M50 55 V84 M41.5 64 H58.5 M41.5 74 H58.5" {...linha} />
      <path d="M38.5 88 H61.5 L58.5 97.5 H41.5 Z" {...neutro} />
    </>
  );
  const costas = (
    <>
      {cabeca}
      <path d="M43 24 H57 L66 33 L50 45 L34 33 Z" {...cor("costas")} />
      {espelho(
        <>
          {bracos("triceps")}
          <path d="M35 36.5 L48.8 47.5 V77 C43 75 39 69 36.4 61 C34.4 53 34.2 44 35 36.5 Z" {...cor("costas")} />
          <ellipse cx="43.6" cy="96.5" rx="7" ry="8.6" {...cor("gluteos")} />
          <path d="M37 107 C35 119 36 131 39 143 L46.8 143 C48 131 48.6 119 48.2 107 Z" {...cor("posterior")} />
          <path d="M37.6 150.5 C35.2 158 35.8 168 39.6 176 L40.8 184.5 L45 184.5 L46.2 176 C48.6 168 48.6 158 46.6 150.5 Z" {...cor("panturrilha")} />
        </>
      )}
      <rect x="42" y="78.5" width="16" height="8.5" rx="3" {...cor("costas")} />
    </>
  );
  return (
    <div className="grid grid-cols-2 gap-3">
      {[["Frente", frente], ["Costas", costas]].map(([rot, corpo]) => (
        <figure key={rot} className="flex flex-col items-center">
          <svg viewBox="8 0 84 196" className="w-full" style={{ maxHeight: 250 }} role="img" aria-label={`Músculos trabalhados — ${rot.toLowerCase()}`}>
            {corpo}
          </svg>
          <figcaption className="text-[11px] font-semibold mt-1" style={{ color: c.muted }}>{rot}</figcaption>
        </figure>
      ))}
    </div>
  );
}

const fmtNum = (n) => String(Math.round(n * 10) / 10).replace(".", ",");
const DIA_CURTO = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const segundaDe = (iso) => addDias(iso, -((dowDe(iso) + 6) % 7));

function Segmentado({ c, opcoes, valor, setValor }) {
  return (
    <div className="grid gap-1 p-1 rounded-2xl" style={{ background: c.surface2, gridTemplateColumns: `repeat(${opcoes.length}, 1fr)` }}>
      {opcoes.map(([id, nome]) => (
        <button key={id} type="button" onClick={() => setValor(id)}
          className="py-2 rounded-xl text-sm font-semibold"
          style={{ background: valor === id ? c.surface : "transparent", color: valor === id ? c.ink : c.muted, boxShadow: valor === id ? "0 1px 3px rgba(0,0,0,.15)" : "none" }}>
          {nome}
        </button>
      ))}
    </div>
  );
}

function TelaHistorico({ c, series, treinos }) {
  /* v27: Histórico mora em Mais; o resumo de músculos foi para Corpo */
  const [vista, setVista] = useState("treinos");
  if (!series.length) return <Vazio c={c} texto="Seu histórico aparece aqui depois da primeira série registrada." />;
  return (
    <div className="px-4 space-y-4">
      <Segmentado c={c} valor={vista} setValor={setVista}
        opcoes={[["treinos", "Treinos"], ["exercicios", "Exercícios"]]} />
      {vista === "treinos" && <HistTreinos c={c} series={series} />}
      {vista === "exercicios" && <HistExercicios c={c} series={series} treinos={treinos} />}
    </div>
  );
}

/* ---------- Treinos: lista de sessões, toca para ver as séries */
function HistTreinos({ c, series }) {
  const [aberto, setAberto] = useState(null);
  const [limite, setLimite] = useState(12);
  const sessoes = useMemo(() => {
    const m = new Map();
    series.forEach((s) => {
      const dia = diaLocal(s.data);
      const k = `${dia}|${s.treino || "?"}`;
      if (!m.has(k)) m.set(k, { k, dia, treino: s.treino, ex: new Map(), n: 0, volume: 0 });
      const at = m.get(k);
      if (!at.ex.has(s.exercicio)) at.ex.set(s.exercicio, []);
      at.ex.get(s.exercicio).push(s);
      at.n += 1;
      at.volume += Math.max(0, Number(s.carga) || 0) * (Number(s.reps) || 0);
    });
    return [...m.values()].sort((a, b) => b.dia.localeCompare(a.dia));
  }, [series]);

  return (
    <div className="space-y-2.5">
      {sessoes.slice(0, limite).map((ss) => {
        const exs = [...ss.ex.entries()];
        const ab = aberto === ss.k;
        return (
          <section key={ss.k} className="rounded-3xl overflow-hidden" style={{ background: c.surface, boxShadow: c.sombra }}>
            <button type="button" onClick={() => setAberto(ab ? null : ss.k)} className="w-full flex items-center gap-3 px-4 py-3.5 text-left">
              <div className="w-11 h-11 rounded-xl flex flex-col items-center justify-center shrink-0" style={{ background: c.surface2 }}>
                <span className="text-[10px] font-bold uppercase leading-none" style={{ color: c.muted }}>{DIA_CURTO[dowDe(ss.dia)]}</span>
                <span className="text-base font-extrabold leading-tight">{ss.dia.slice(8, 10)}</span>
              </div>
              <div className="flex-1 min-w-0">
                <div className="font-bold text-[15px]">Treino {ss.treino || "—"} <span className="font-medium text-sm" style={{ color: c.muted }}>· {dataBR(ss.dia).slice(0, 5)}</span></div>
                <div className="text-xs truncate" style={{ color: c.muted }}>
                  {exs.length} exercícios · {ss.n} séries{ss.volume ? ` · ${fmtNum(ss.volume / 1000)} t` : ""}
                </div>
              </div>
              <ChevronDown size={18} style={{ color: c.muted, transform: ab ? "rotate(180deg)" : "none", transition: "transform .15s" }} />
            </button>
            {ab && (
              <div className="px-4 pb-3.5 space-y-2.5" style={{ borderTop: `1px solid ${c.line}` }}>
                {exs.map(([nome, ls]) => (
                  <div key={nome} className="pt-2.5">
                    <div className="text-sm font-semibold">{nome}</div>
                    <div className="flex flex-wrap gap-1.5 mt-1">
                      {ls.map((s, i) => (
                        <span key={s.id || i} className="px-2 py-0.5 rounded-lg text-xs font-bold" style={{ background: c.surface2 }}>
                          {fmtCarga(s.carga)} × {s.reps}
                        </span>
                      ))}
                    </div>
                    {ls.filter((s) => s.obs).map((s, i) => (
                      <div key={`o${i}`} className="text-xs mt-1 flex gap-1.5" style={{ color: c.muted }}>
                        <Pencil size={11} style={{ marginTop: 2, flexShrink: 0 }} /> série {ls.indexOf(s) + 1}: {s.obs}
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            )}
          </section>
        );
      })}
      {sessoes.length > limite && (
        <button type="button" onClick={() => setLimite((l) => l + 12)} className="w-full py-3 rounded-2xl text-sm font-semibold"
          style={{ background: c.surface2, color: c.ink }}>Ver treinos mais antigos</button>
      )}
    </div>
  );
}

/* ---------- Exercícios: evolução de um exercício */
const COLS_HIST = "1.1fr 1fr .9fr .8fr 1.1fr";

function HistExercicios({ c, series, treinos }) {
  /* do programa atual primeiro (na ordem dos treinos), depois os antigos */
  const exercicios = useMemo(() => {
    const feitos = new Set(series.map((s) => s.exercicio));
    const doPrograma = [...new Set(treinos.flatMap((t) => t.exercicios.map((e) => e.nome)))].filter((n) => feitos.has(n));
    const antigos = [...feitos].filter((n) => !doPrograma.includes(n)).sort();
    return [...doPrograma, ...antigos];
  }, [series, treinos]);
  const [sel, setSel] = useState("");
  const [metrica, setMetrica] = useState("carga"); // carga | volume
  const chipsRef = useRef(null);
  useEffect(() => { centralizarAtivo(chipsRef.current); }, [sel]);
  useEffect(() => {
    if (sel || !exercicios.length) return;
    const recente = [...series].filter((s) => Number(s.carga) > 0).sort((a, b) => String(b.data).localeCompare(String(a.data)))[0];
    setSel(recente?.exercicio || exercicios[0]);
  }, [exercicios, sel, series]);

  const porDia = useMemo(() => {
    const m = new Map();
    series.filter((s) => s.exercicio === sel).forEach((s) => {
      const d = diaLocal(s.data);
      const at = m.get(d) || { data: d, carga: 0, reps: 0, series: 0, volume: 0, ajuda: 0 };
      at.carga = Math.max(at.carga, s.carga);
      at.ajuda = Math.max(at.ajuda, -s.carga);
      at.reps += s.reps;
      at.series += 1;
      at.volume += Math.max(0, Number(s.carga) || 0) * (Number(s.reps) || 0);
      m.set(d, at);
    });
    return [...m.values()].sort((a, b) => a.data.localeCompare(b.data));
  }, [series, sel]);

  const grafico = porDia.map((d) => ({ ...d, rotulo: dataBR(d.data).slice(0, 5) }));
  const ultimos5 = [...porDia].reverse().slice(0, 5);
  /* só peso do corpo (ou com ajuda da máquina): o que evolui são as reps */
  const soReps = porDia.length > 0 && porDia.every((d) => d.carga <= 0);
  const val = (d) => (soReps ? d.reps : metrica === "carga" ? d.carga : Math.round(d.volume));
  const unidade = soReps ? "reps" : metrica === "carga" ? "kg" : "kg·rep";
  const delta = grafico.length > 1 ? val(grafico.at(-1)) - val(grafico[0]) : 0;
  const musc = sel ? musculosDe(sel) : { p: [], s: [] };

  return (
    <>
      <div ref={chipsRef} className="relative flex gap-2 overflow-x-auto sem-barra -mx-4 px-4 pb-1">
        {exercicios.map((e) => (
          <button type="button" key={e} onClick={() => setSel(e)} data-ativo={e === sel ? "1" : undefined}
            className="shrink-0 px-3 py-2 rounded-full text-[13px] font-semibold whitespace-nowrap"
            style={{ background: e === sel ? c.accent : c.surface, color: e === sel ? c.accentInk : c.ink, boxShadow: e === sel ? "none" : c.sombra }}>
            {e}
          </button>
        ))}
      </div>

      <section className="p-4 rounded-3xl" style={{ background: c.surface, boxShadow: c.sombra }}>
        <div className="font-bold leading-tight">{sel}</div>
        {(musc.p.length > 0 || musc.s.length > 0) && (
          <div className="flex flex-wrap gap-1.5 mt-1.5">
            {musc.p.map((k) => <span key={k} className="px-2 py-0.5 rounded-full text-[11px] font-semibold" style={{ background: c.accentSoft, color: c.accent }}>{NOME_MUSCULO[k]}</span>)}
            {musc.s.map((k) => <span key={k} className="px-2 py-0.5 rounded-full text-[11px] font-semibold" style={{ background: c.surface2, color: c.muted }}>{NOME_MUSCULO[k]}</span>)}
          </div>
        )}
        <div className="flex items-center justify-between mt-3 mb-3">
          {soReps ? <span className="text-sm font-semibold" style={{ color: c.muted }}>Total de reps no dia</span>
            : <div className="w-44"><Segmentado c={c} valor={metrica} setValor={setMetrica} opcoes={[["carga", "Carga"], ["volume", "Volume"]]} /></div>}
          <span className="text-2xl font-extrabold tracking-tight">
            {grafico.length ? `${fmtNum(val(grafico.at(-1)))}` : "—"}
            <span className="text-sm font-bold ml-1" style={{ color: c.muted }}>{unidade}</span>
            {delta !== 0 && (
              <span className="text-sm font-bold ml-2" style={{ color: delta > 0 ? c.ok : c.pr }}>{delta > 0 ? "+" : ""}{fmtNum(delta)}</span>
            )}
          </span>
        </div>
        <div style={{ height: 190 }}>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={grafico} margin={{ top: 4, right: 8, bottom: 0, left: -6 }}>
              <CartesianGrid stroke={c.grid} vertical={false} />
              <XAxis dataKey="rotulo" tick={{ fill: c.muted, fontSize: 11 }} tickLine={false} axisLine={false} />
              <YAxis tick={{ fill: c.muted, fontSize: 11 }} tickLine={false} axisLine={false} width={46} />
              <Tooltip
                contentStyle={{ background: c.surface2, border: `1px solid ${c.line}`, borderRadius: 12, color: c.ink, fontSize: 12 }}
                labelStyle={{ color: c.muted }} formatter={(v) => [`${v} ${unidade}`, soReps ? "total" : metrica]} />
              <Line type="monotone" dataKey={soReps ? "reps" : metrica === "carga" ? "carga" : "volume"} stroke={c.accent} strokeWidth={2.5}
                dot={{ r: 3, fill: c.accent, strokeWidth: 0 }} activeDot={{ r: 5 }} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </section>

      <section className="rounded-3xl overflow-hidden" style={{ background: c.surface, boxShadow: c.sombra }}>
        <div className="grid gap-2 px-4 py-2.5 text-[11px] font-bold uppercase tracking-wide"
          style={{ gridTemplateColumns: COLS_HIST, color: c.muted, borderBottom: `1px solid ${c.line}` }}>
          <span>data</span><span className="text-right">kg</span>
          <span className="text-right">séries</span><span className="text-right">reps</span><span className="text-right">volume</span>
        </div>
        {ultimos5.map((d) => (
          <div key={d.data} className="grid gap-2 px-4 py-3 text-sm" style={{ gridTemplateColumns: COLS_HIST }}>
            <span className="font-medium">{dataBR(d.data).slice(0, 5)}</span>
            <span className="text-right font-bold">{d.ajuda > 0 ? `−${fmtKg(d.ajuda)}` : fmtKg(d.carga)}</span>
            <span className="text-right" style={{ color: c.muted }}>{d.series}</span>
            <span className="text-right" style={{ color: c.muted }}>{d.reps}</span>
            <span className="text-right" style={{ color: c.muted }}>{Math.round(d.volume)}</span>
          </div>
        ))}
      </section>
    </>
  );
}

/* ------------------------------------------------- acervo de exercícios (v27)
   Aba Exercícios (e o link do Enzo): os do programa + os mais comuns de
   academia. [nome, grupo, foto no free-exercise-db (ou ""), "dica | dica | dica"].
   Sem foto, fica o vídeo do YouTube. Músculos vêm de REGRAS_MUSCULO. */
const GRUPOS_ACERVO = [
  ["peito", "Peito"], ["costas", "Costas"], ["ombros", "Ombros"], ["biceps", "Bíceps"], ["triceps", "Tríceps"],
  ["quadriceps", "Quadríceps"], ["posterior", "Posterior"], ["gluteo", "Glúteo e adutor"], ["panturrilha", "Panturrilha"],
  ["abdomen", "Abdômen"], ["mobilidade", "Mobilidade"],
];
const ACERVO_BRUTO = [
  /* peito */
  ["Supino Reto com Barra", "peito", "Barbell_Bench_Press_-_Medium_Grip", "Escápulas presas e peito alto | Desce controlando até encostar no peito | Pés firmes no chão, glúteo no banco"],
  ["Supino Reto com Halteres", "peito", "Dumbbell_Bench_Press", "Halteres descem ao lado do peito | Cotovelos a ~45° do tronco | Sobe aproximando, sem bater um no outro"],
  ["Supino Reto no Smith", "peito", "Smith_Machine_Bench_Press", "Barra desce na linha do mamilo | Escápulas presas no banco | Não trave o cotovelo com força em cima"],
  ["Supino Reto Articulado", "peito", "Leverage_Chest_Press", "Pegada na altura do meio do peito | Empurra sem tirar as costas do banco | Volta devagar até alongar"],
  ["Supino na Máquina (sentado)", "peito", "Machine_Bench_Press", "Banco com a pegada na linha do peito | Ombros para trás e para baixo | Controla a volta, sem soltar a carga"],
  ["Supino Inclinado com Barra", "peito", "Barbell_Incline_Bench_Press_-_Medium_Grip", "Banco a 30–45° | Barra desce na parte de cima do peito | Cotovelos levemente para dentro"],
  ["Supino Inclinado com Halteres", "peito", "Incline_Dumbbell_Press", "Banco a 30° | Desce até alongar o peito | Punho sempre em cima do cotovelo"],
  ["Supino Inclinado no Smith", "peito", "Smith_Machine_Incline_Bench_Press", "Banco a 30° dentro do Smith | Barra desce na parte de cima do peito | Escápulas presas o tempo todo"],
  ["Supino Inclinado Articulado", "peito", "Leverage_Incline_Chest_Press", "Ajuste o banco para a pegada ficar na altura do peito | Empurra para cima e para a frente | Desce até sentir o peito alongar"],
  ["Supino Declinado com Barra", "peito", "Decline_Barbell_Bench_Press", "Pés presos no apoio | Barra desce na parte de baixo do peito | Movimento curto e controlado"],
  ["Crucifixo com Halteres", "peito", "Dumbbell_Flyes", "Cotovelos levemente dobrados e fixos | Abre até alongar o peito | Fecha como se abraçasse uma árvore"],
  ["Crucifixo Inclinado com Halteres", "peito", "Incline_Dumbbell_Flyes", "Banco a 30° | Abre devagar, sem descer demais o ombro | Fecha na linha do peito"],
  ["Voador (Peck Deck)", "peito", "Butterfly", "Pegada na altura do peito | Abre até alongar | Pausa de 1 s com os braços fechados"],
  ["Crossover na Polia", "peito", "Cable_Crossover", "Polias no alto, um pé à frente | Desce as mãos em arco até a frente do quadril | Cotovelos levemente dobrados"],
  ["Crossover de Baixo para Cima", "peito", "Low_Cable_Crossover", "Polias embaixo | Sobe as mãos em arco até a altura do queixo | Foca na parte de cima do peito"],
  ["Flexão de Braço", "peito", "Pushups", "Mãos um pouco mais abertas que os ombros | Corpo reto da cabeça ao pé | Peito quase no chão"],
  ["Paralela (Mergulho)", "peito", "Dips_-_Chest_Version", "Tronco inclinado à frente | Desce até o ombro ficar na altura do cotovelo | Sobe sem travar o cotovelo"],
  /* costas */
  ["Barra Fixa", "costas", "Pullups", "Pegada um pouco mais aberta que o ombro | Sobe levando o peito até a barra, sem balanço | Desce até esticar o braço"],
  ["Barra Fixa Supinada", "costas", "Chin-Up", "Palmas para você, na largura do ombro | Puxa o queixo acima da barra | Desce controlando"],
  ["Puxada Frontal na Polia", "costas", "Wide-Grip_Lat_Pulldown", "Pegada aberta, peito alto | Puxa a barra até o alto do peito | Sobe devagar até alongar as costas"],
  ["Puxada Supinada", "costas", "Underhand_Cable_Pulldowns", "Palmas para você, na largura do ombro | Cotovelos descem rente ao corpo | Sobe alongando bem"],
  ["Puxada com Triângulo", "costas", "V-Bar_Pulldown", "Pegada neutra no triângulo | Puxa até o peito, tronco levemente para trás | Controla a volta"],
  ["Puxada Unilateral no Cabo", "costas", "One_Arm_Lat_Pulldown", "Um braço por vez | Cotovelo desce em direção ao bolso | Pausa embaixo e alonga em cima"],
  ["Puxada Articulada (unilateral)", "costas", "Leverage_High_Row", "Um braço por vez, o outro segura o apoio | Cotovelo desce em direção ao quadril | Alonga bem em cima"],
  ["Puxada Articulada", "costas", "Leverage_High_Row", "Ajuste o banco para alcançar a pegada esticado | Puxa os cotovelos para baixo e para trás | Volta devagar"],
  ["Remada Baixa no Cabo", "costas", "Seated_Cable_Rows", "Costas retas, joelhos levemente dobrados | Puxa até a barriga, peito aberto | Volta alongando sem curvar a lombar"],
  ["Remada Unilateral no Cabo", "costas", "Seated_One-arm_Cable_Pulley_Rows", "Um braço por vez | Cotovelo vai para trás rente ao corpo | Deixa o ombro ir à frente na volta"],
  ["Remada Curvada com Barra", "costas", "Bent_Over_Barbell_Row", "Tronco inclinado ~45°, costas retas | Puxa a barra até o umbigo | Sem dar tranco com o quadril"],
  ["Remada Curvada c/ Halteres", "costas", "Bent_Over_Two-Dumbbell_Row", "Tronco inclinado, costas neutras | Cotovelos para trás, perto do corpo | Desce devagar"],
  ["Remada Unilateral com Halter (serrote)", "costas", "One-Arm_Dumbbell_Row", "Mão e joelho apoiados no banco | Cotovelo vai em direção ao quadril | Alonga bem embaixo"],
  ["Remada Cavalinho", "costas", "T-Bar_Row_with_Handle", "Peito apoiado (se tiver) e costas retas | Puxa com os cotovelos para trás | Sem embalo do tronco"],
  ["Remada Unilateral na Máquina", "costas", "Leverage_Iso_Row", "Peito apoiado, um braço por vez | Cotovelo vai para trás rente ao corpo | Deixa o ombro ir à frente na volta"],
  ["Remada Articulada", "costas", "Leverage_Iso_Row", "Peito apoiado no encosto | Puxa até as mãos chegarem ao lado do corpo | Volta controlando"],
  ["Remada no Banco Inclinado", "costas", "Dumbbell_Incline_Row", "Peito apoiado no banco inclinado | Puxa os halteres até a cintura | Aperta as escápulas em cima"],
  ["Pullover na Polia", "costas", "Straight-Arm_Pulldown", "Braços quase retos | Puxa a barra até a coxa sentindo a dorsal | Volta alongando acima da cabeça"],
  ["Pullover com Halter", "costas", "Straight-Arm_Dumbbell_Pullover", "Deitado, halter acima do peito | Leva para trás da cabeça com o braço quase reto | Volta até em cima do peito"],
  ["Encolhimento com Halteres", "costas", "Dumbbell_Shrug", "Braços estendidos ao lado do corpo | Sobe os ombros em direção às orelhas | Segura 1 s em cima"],
  ["Hiperextensão Lombar", "costas", "Hyperextensions_Back_Extensions", "Quadril apoiado, pés presos | Desce com as costas retas | Sobe só até o corpo ficar alinhado"],
  /* ombros */
  ["Desenvolvimento com Halteres", "ombros", "Dumbbell_Shoulder_Press", "Sentado com encosto | Halteres descem até a altura das orelhas | Sobe sem bater um no outro"],
  ["Desenvolvimento na Máquina", "ombros", "Machine_Shoulder_Military_Press", "Pegada na altura do queixo | Cotovelos um pouco à frente do corpo | Sobe sem travar o cotovelo"],
  ["Desenvolvimento no Smith", "ombros", "Smith_Machine_Overhead_Shoulder_Press", "Banco reto embaixo da barra | Barra desce até o queixo | Abdômen firme, sem arquear"],
  ["Desenvolvimento com Barra", "ombros", "Standing_Military_Press", "Em pé, glúteo e abdômen contraídos | Barra sai do peito e passa perto do rosto | Termina com a barra acima da cabeça"],
  ["Desenvolvimento Arnold", "ombros", "Arnold_Dumbbell_Press", "Começa com as palmas para você | Gira as mãos enquanto sobe | Desce invertendo o giro"],
  ["Elevação Lateral com Halteres", "ombros", "Side_Lateral_Raise", "Cotovelos levemente dobrados | Sobe até a linha do ombro | Sem embalo, desce em 2 s"],
  ["Elevação Lateral na Máquina", "ombros", "Side_Lateral_Raise", "Ombro alinhado com o eixo da máquina | Sobe até a linha do ombro | Desce devagar"],
  ["Elevação Lateral no Cabo", "ombros", "Cable_Seated_Lateral_Raise", "Um braço por vez, cabo passando à frente do corpo | Sobe até a linha do ombro | Tensão o tempo todo"],
  ["Elevação Frontal com Halteres", "ombros", "Front_Dumbbell_Raise", "Braço quase reto | Sobe à frente até a altura dos olhos | Sem jogar o tronco para trás"],
  ["Elevação Frontal na Polia", "ombros", "Front_Cable_Raise", "De costas para a polia baixa | Sobe à frente até a linha do ombro | Desce controlando"],
  ["Crucifixo Invertido no Peck Deck", "ombros", "Reverse_Machine_Flyes", "De frente para o aparelho | Braços quase retos, abre para trás | Pausa de 1 s aberto"],
  ["Crucifixo Invertido com Halteres", "ombros", "Seated_Bent-Over_Rear_Delt_Raise", "Tronco inclinado à frente | Abre os braços para os lados | Foco no ombro de trás, não na escápula"],
  ["Crucifixo Invertido no Cabo", "ombros", "Cable_Rear_Delt_Fly", "Cabos cruzados na altura do ombro | Abre os braços para trás | Volta devagar"],
  ["Face Pull na Polia (corda)", "ombros", "Face_Pull", "Polia na altura do rosto | Puxa a corda até a testa abrindo as mãos | Cotovelos altos"],
  ["Remada Alta", "ombros", "Upright_Barbell_Row", "Pegada na largura do ombro | Sobe a barra até o peito, cotovelos na frente | Pare se incomodar o ombro"],
  ["Rotação Externa na Polia", "ombros", "External_Rotation_with_Cable", "Cotovelo colado no corpo, a 90° | Gira o antebraço para fora | Carga leve e lenta"],
  ["Rotação Externa com Elástico", "ombros", "External_Rotation_with_Band", "Cotovelo colado no corpo | Gira para fora contra o elástico | Volta devagar"],
  ["Rotação Externa com Halter (deitado)", "ombros", "External_Rotation", "Deitado de lado, cotovelo apoiado | Gira o halter para cima | Bem leve, sem pressa"],
  /* bíceps */
  ["Rosca Direta com Barra", "biceps", "Barbell_Curl", "Cotovelos parados ao lado do corpo | Sobe sem jogar o tronco | Desce até quase esticar"],
  ["Rosca Direta (Barra W)", "biceps", "EZ-Bar_Curl", "Pegada na parte angulada da barra | Cotovelos fixos | Desce controlando"],
  ["Rosca Alternada com Halteres", "biceps", "Dumbbell_Alternate_Bicep_Curl", "Um braço por vez | Gira a palma para cima enquanto sobe | Sem balançar o corpo"],
  ["Rosca Martelo", "biceps", "Hammer_Curls", "Pegada neutra (palmas uma para a outra) | Cotovelo parado | Sobe e desce devagar"],
  ["Rosca Inclinada com Halteres", "biceps", "Incline_Dumbbell_Curl", "Banco a ~45°, braços pendurados para trás | Sobe sem mexer o cotovelo | Alonga bem embaixo"],
  ["Rosca Scott", "biceps", "Machine_Preacher_Curls", "Axila encaixada no apoio | Desce até quase esticar o cotovelo | Sobe sem tirar o braço do apoio"],
  ["Rosca Scott com Barra W", "biceps", "Preacher_Curl", "Braço todo apoiado no banco | Desce devagar até quase esticar | Sobe contraindo"],
  ["Rosca Concentrada", "biceps", "Concentration_Curls", "Sentado, cotovelo apoiado na parte interna da coxa | Sobe girando a palma para cima | Desce devagar"],
  ["Rosca na Polia Baixa", "biceps", "Standing_Biceps_Cable_Curl", "De frente para a polia baixa | Cotovelo parado ao lado do corpo | Tensão até embaixo"],
  ["Rosca Martelo na Polia (corda)", "biceps", "Cable_Hammer_Curls_-_Rope_Attachment", "Corda na polia baixa, pegada neutra | Cotovelos fixos | Sobe até a altura do peito"],
  ["Rosca Bayesian no Cabo", "biceps", "", "De costas para a polia, braço para trás | Sobe sem levar o cotovelo à frente | Alonga bem o bíceps embaixo"],
  ["Rosca Inversa", "biceps", "Reverse_Barbell_Curl", "Pegada pronada (palmas para baixo) | Cotovelos parados | Trabalha antebraço e braquial"],
  /* tríceps */
  ["Tríceps Corda na Polia", "triceps", "Triceps_Pushdown_-_Rope_Attachment", "Cotovelos colados no corpo | Empurra a corda para baixo | Abre as mãos no fim"],
  ["Tríceps Barra Reta na Polia", "triceps", "Triceps_Pushdown", "Cotovelos colados no corpo | Estende o braço todo | Volta só até 90°"],
  ["Tríceps Francês na Polia (corda)", "triceps", "Cable_Rope_Overhead_Triceps_Extension", "De costas para a polia, braços acima da cabeça | Estende à frente | Alonga bem atrás da cabeça"],
  ["Tríceps Francês com Halter", "triceps", "Standing_Dumbbell_Triceps_Extension", "Halter com as duas mãos acima da cabeça | Desce atrás da cabeça | Cotovelos apontando para o teto"],
  ["Tríceps Testa na Polia", "triceps", "Cable_Lying_Triceps_Extension", "Deitado com a cabeça perto da polia | Cotovelos parados | Estende até esticar o braço"],
  ["Tríceps Testa com Barra W", "triceps", "EZ-Bar_Skullcrusher", "Deitado, barra acima do peito | Desce em direção à testa só dobrando o cotovelo | Cotovelos apontando para cima"],
  ["Tríceps Coice com Halter", "triceps", "Tricep_Dumbbell_Kickback", "Tronco inclinado, braço colado no corpo | Estende o antebraço para trás | Segura 1 s esticado"],
  ["Tríceps Unilateral na Polia", "triceps", "Cable_One_Arm_Tricep_Extension", "Um braço por vez | Cotovelo colado no corpo | Estende até o fim"],
  ["Mergulho no Banco", "triceps", "Bench_Dips", "Mãos no banco atrás de você | Desce até o cotovelo a 90° | Costas perto do banco"],
  ["Paralela para Tríceps", "triceps", "Dips_-_Triceps_Version", "Tronco reto (vertical) | Desce até o cotovelo a 90° | Sobe sem travar"],
  ["Supino Fechado", "triceps", "Close-Grip_Barbell_Bench_Press", "Mãos na largura do ombro | Cotovelos rentes ao corpo | Barra desce na parte de baixo do peito"],
  /* quadríceps */
  ["Agachamento Livre", "quadriceps", "Barbell_Squat", "Barra apoiada no trapézio | Desce até a coxa passar da paralela | Joelho acompanha a ponta do pé"],
  ["Agachamento no Smith", "quadriceps", "Smith_Machine_Squat", "Pés um pouco à frente da barra | Desce com o tronco firme | Sobe empurrando o chão"],
  ["Agachamento no Hack", "quadriceps", "Hack_Squat", "Costas inteiras no encosto | Desce até a coxa passar da paralela | Não trave o joelho em cima"],
  ["Agachamento no Pêndulo", "quadriceps", "", "Costas e ombros no apoio | Desce fundo, joelho à frente | Sobe sem travar o joelho"],
  ["Agachamento Frontal", "quadriceps", "Front_Barbell_Squat", "Barra apoiada na frente do ombro, cotovelos altos | Tronco bem reto | Desce fundo"],
  ["Agachamento Goblet", "quadriceps", "Goblet_Squat", "Halter colado no peito | Desce entre os joelhos, tronco alto | Bom para aprender o agachamento"],
  ["Agachamento Sumô com Halter", "quadriceps", "Plie_Dumbbell_Squat", "Pés bem abertos, pontas para fora | Halter pendurado entre as pernas | Joelhos abrem junto com os pés"],
  ["Leg Press 45°", "quadriceps", "Leg_Press", "Pés na largura do quadril no meio da plataforma | Joelho a ~90° embaixo | Quadril sem sair do banco"],
  ["Leg Press 45° (pés altos)", "quadriceps", "Leg_Press", "Pés altos e afastados na plataforma | Mais glúteo e posterior | Não deixe a lombar descolar"],
  ["Leg Press Unilateral", "quadriceps", "", "Uma perna por vez, pé no meio da plataforma | Desce até o joelho a ~90° | Quadril não sai do banco"],
  ["Leg Press Horizontal", "quadriceps", "", "Costas inteiras no encosto | Empurra até quase esticar | Volta devagar, joelho a ~90°"],
  ["Cadeira Extensora", "quadriceps", "Leg_Extensions", "Joelho alinhado com o eixo da máquina | Pausa de 1 s em cima | Desce em 2–3 s"],
  ["Afundo com Halteres", "quadriceps", "Dumbbell_Lunges", "Passo grande à frente | Joelho de trás quase no chão | Tronco reto"],
  ["Afundo Reverso no Smith", "quadriceps", "Dumbbell_Rear_Lunge", "Dá o passo para trás | Joelho de trás quase no chão | Empurra com o pé da frente"],
  ["Passada com Halteres", "quadriceps", "Barbell_Walking_Lunge", "Anda dando passos longos | Joelho de trás quase no chão | Tronco alto"],
  ["Agachamento Búlgaro", "quadriceps", "Split_Squat_with_Dumbbells", "Pé de trás apoiado no banco | Desce reto, joelho da frente estável | Tronco levemente à frente = mais glúteo"],
  ["Subida no Banco (step-up)", "quadriceps", "Dumbbell_Step_Ups", "Pé inteiro em cima do banco | Sobe empurrando com a perna de cima | Desce devagar"],
  ["Agachamento Sissy", "quadriceps", "Weighted_Sissy_Squat", "Joelhos vão à frente, corpo inclina para trás | Desce só até onde controla | Segure em algo para equilibrar"],
  /* posterior */
  ["Stiff com Barra", "posterior", "Romanian_Deadlift", "Quadril vai para trás, joelho quase reto | Barra rente às pernas | Desce até sentir o posterior alongar"],
  ["Stiff com Halteres", "posterior", "Stiff-Legged_Dumbbell_Deadlift", "Halteres na frente das coxas | Quadril para trás, costas neutras | Sobe apertando o glúteo"],
  ["Stiff no Smith", "posterior", "Smith_Machine_Stiff-Legged_Deadlift", "Barra rente às pernas | Quadril para trás | Costas sempre retas"],
  ["Levantamento Terra", "posterior", "Barbell_Deadlift", "Barra rente à canela | Costas retas, peito alto | Empurra o chão e estica quadril e joelho juntos"],
  ["Bom Dia com Barra", "posterior", "Good_Morning", "Barra no trapézio | Inclina o tronco levando o quadril para trás | Costas retas o tempo todo"],
  ["Cadeira Flexora (Sentado)", "posterior", "Seated_Leg_Curl", "Joelho alinhado com o eixo | Puxa até o fim | Volta em 2–3 s"],
  ["Mesa Flexora", "posterior", "Lying_Leg_Curls", "Quadril colado no banco | Puxa o calcanhar em direção ao glúteo | Desce devagar"],
  ["Flexora Unilateral em Pé", "posterior", "Standing_Leg_Curl", "Uma perna por vez | Quadril parado | Desce controlando"],
  ["Nórdico Assistido", "posterior", "Natural_Glute_Ham_Raise", "Joelhos no chão, pés presos | Desce o mais devagar que conseguir, quadril esticado | Use as mãos para voltar"],
  /* glúteo e adutor */
  ["Elevação Pélvica com Barra", "gluteo", "Barbell_Hip_Thrust", "Costas apoiadas no banco na altura da escápula | Sobe o quadril até alinhar com o tronco | Aperta o glúteo 1 s em cima"],
  ["Ponte de Glúteo", "gluteo", "Butt_Lift_Bridge", "Deitado, pés perto do glúteo | Sobe o quadril apertando o glúteo | Sem arquear a lombar"],
  ["Hiperextensão 45° (glúteo)", "gluteo", "Hyperextensions_Back_Extensions", "Pés virados para fora, costas de cima arredondadas | Sobe empurrando o quadril no apoio | Sem arquear a lombar no topo"],
  ["Glúteo no Cabo (coice)", "gluteo", "One-Legged_Cable_Kickback", "Tornozeleira presa na polia baixa | Leva a perna para trás e para cima | Sem arquear a lombar"],
  ["Glúteo na Máquina (coice)", "gluteo", "", "Apoie bem o tronco | Empurra a plataforma para trás com o calcanhar | Volta devagar"],
  ["Levantamento Terra Sumô", "gluteo", "Sumo_Deadlift", "Pés bem abertos, mãos por dentro das pernas | Joelhos abertos | Sobe empurrando o chão"],
  ["Pull Through no Cabo", "gluteo", "Pull_Through", "De costas para a polia baixa, corda entre as pernas | Quadril vai para trás | Sobe apertando o glúteo"],
  ["Cadeira Abdutora", "gluteo", "Thigh_Abductor", "Costas no encosto | Abre as pernas até o fim | Volta devagar, sem bater a carga"],
  ["Abdução no Cabo", "gluteo", "", "Tornozeleira na polia baixa, perna de fora | Leva a perna para o lado | Tronco parado"],
  ["Caminhada Lateral com Elástico", "gluteo", "", "Elástico acima dos joelhos, semi-agachado | Passos laterais curtos | Joelhos sempre para fora"],
  ["Cadeira Adutora", "gluteo", "Thigh_Adductor", "Costas no encosto | Fecha as pernas até encostar | Abre devagar até alongar"],
  ["Adução no Cabo", "gluteo", "Cable_Hip_Adduction", "Tornozeleira na polia baixa, perna de dentro | Puxa a perna cruzando à frente | Volta devagar"],
  ["Copenhagen (adutor)", "gluteo", "", "Deitado de lado, pé (ou joelho) de cima no banco | Sobe o quadril e segura | Corpo reto da cabeça ao pé"],
  /* panturrilha */
  ["Panturrilha em Pé (máquina)", "panturrilha", "Standing_Calf_Raises", "Ponta do pé na borda | Desce até alongar, pausa de 2 s | Sobe tudo na ponta"],
  ["Panturrilha Sentado", "panturrilha", "Seated_Calf_Raise", "Joelho embaixo do apoio | Pausa de 1 s embaixo | Sobe até o máximo"],
  ["Panturrilha no Leg Press", "panturrilha", "Calf_Press_On_The_Leg_Press_Machine", "Só a ponta do pé na plataforma | Joelho esticado, sem travar | Alonga bem embaixo"],
  ["Panturrilha no Smith", "panturrilha", "Smith_Machine_Calf_Raise", "Ponta do pé num degrau | Barra nos ombros | Desce devagar e sobe tudo"],
  ["Panturrilha Unilateral com Halter", "panturrilha", "Standing_Dumbbell_Calf_Raise", "Um pé no degrau, halter na mão do mesmo lado | Segure em algo para equilibrar | Amplitude total"],
  /* abdômen */
  ["Abdominal Supra com Anilha", "abdomen", "Crunches", "Anilha no peito | Enrola o tronco tirando as escápulas do chão | Desce devagar"],
  ["Abdominal na Polia (ajoelhado)", "abdomen", "Cable_Crunch", "Ajoelhado, corda atrás da cabeça | Enrola o tronco levando os cotovelos aos joelhos | Quadril parado"],
  ["Abdominal na Máquina", "abdomen", "Ab_Crunch_Machine", "Costas no encosto | Enrola o tronco para a frente | Volta devagar"],
  ["Abdominal Infra (elevação de pernas)", "abdomen", "Flat_Bench_Lying_Leg_Raise", "Deitado, mãos ao lado do corpo | Sobe as pernas enrolando o quadril | Desce sem tirar a lombar do chão"],
  ["Abdominal Infra Suspenso", "abdomen", "Hanging_Leg_Raise", "Pendurado na barra | Sobe os joelhos enrolando o quadril | Sem balançar"],
  ["Elevação de Pernas na Paralela", "abdomen", "Knee_Hip_Raise_On_Parallel_Bars", "Apoiado nos antebraços | Sobe os joelhos enrolando o quadril | Sem embalo"],
  ["Abdominal Prancha", "abdomen", "Plank", "Cotovelos embaixo dos ombros | Glúteo apertado, corpo reto | Não deixe o quadril cair"],
  ["Prancha Lateral", "abdomen", "Side_Bridge", "Cotovelo embaixo do ombro | Quadril alto, corpo reto | Respira normalmente"],
  ["Abdominal Canivete", "abdomen", "Jackknife_Sit-Up", "Deitado, braços acima da cabeça | Sobe mãos e pés ao mesmo tempo | Desce controlando"],
  ["Abdominal Oblíquo", "abdomen", "Oblique_Crunches_-_On_The_Floor", "Deitado de lado | Leva o ombro em direção ao quadril | Curto e controlado"],
  ["Abdominal Bicicleta", "abdomen", "Air_Bike", "Cotovelo vai em direção ao joelho oposto | Perna de baixo estica | Sem puxar o pescoço"],
  ["Rotação Russa", "abdomen", "Russian_Twist", "Sentado, tronco inclinado para trás | Gira o tronco de um lado ao outro | Pés no chão é mais fácil"],
  ["Pallof Press", "abdomen", "Pallof_Press", "De lado para a polia | Empurra as mãos à frente sem deixar o tronco girar | Segura 2 s esticado"],
  ["Roda Abdominal", "abdomen", "Ab_Roller", "De joelhos | Rola à frente com o abdômen firme | Volta sem afundar a lombar"],
  ["Dead Bug", "abdomen", "Dead_Bug", "Deitado, braços e joelhos para cima | Estica braço e perna opostos | Lombar sempre no chão"],
];

const ACERVO = [
  ...ACERVO_BRUTO.map(([nome, grupo, f, dicas]) => ({
    nome, grupo, m: MIDIA[nome] || (f ? { f } : {}), dicas: dicas.split("|").map((x) => x.trim()),
  })),
  ...ROTINA_MATINAL.map((it) => ({ nome: it.nome, grupo: "mobilidade", m: it.m || {}, dicas: [it.como], dose: it.dose })),
];
const MIDIA_ACERVO = Object.fromEntries(ACERVO.map((e) => [e.nome, e.m]));
/* texto de busca de cada exercício: nome + grupo + músculos */
const buscaDe = (e) => {
  if (e._busca) return e._busca;
  const mu = musculosDe(e.nome);
  e._busca = semAcento(`${e.nome} ${NOME_GRUPO[e.grupo]} ${[...mu.p, ...mu.s].map((k) => NOME_MUSCULO[k]).join(" ")}`);
  return e._busca;
};
const NOME_GRUPO = Object.fromEntries(GRUPOS_ACERVO);

/* aba Exercícios: busca + grupos + página do exercício (fotos, vídeo,
   músculos e 3 dicas). `series` só no app do Breno (mostra a última vez). */
function TelaExercicios({ c, series = null }) {
  const [busca, setBusca] = useState("");
  const [grupo, setGrupo] = useState("todos");
  const [sel, setSel] = useState(null);
  const [foco, setFoco] = useState(false);
  const chipsRef = useRef(null);
  const posRef = useRef(0);
  const termo = semAcento(busca.trim());
  const lista = ACERVO.filter((e) => (grupo === "todos" || e.grupo === grupo)
    && (!termo || buscaDe(e).includes(termo)));
  const porGrupo = GRUPOS_ACERVO.map(([id, rot]) => [id, rot, lista.filter((e) => e.grupo === id)]).filter(([, , l]) => l.length);

  const abrir = (e) => { posRef.current = window.scrollY; setSel(e); window.scrollTo(0, 0); };
  const voltar = () => { setSel(null); requestAnimationFrame(() => window.scrollTo(0, posRef.current)); };

  if (sel) return <DetalheExercicio c={c} ex={sel} series={series} voltar={voltar} />;

  return (
    <div className="px-4 space-y-3">
      <label className="flex items-center gap-2.5 px-4 rounded-2xl" style={{ background: c.surface, boxShadow: foco ? `inset 0 0 0 1.5px ${c.accent}` : "none" }}>
        <Search size={19} style={{ color: c.muted, flexShrink: 0 }} aria-hidden="true" />
        <input type="text" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar exercício ou músculo"
          onFocus={() => setFoco(true)} onBlur={() => setFoco(false)}
          aria-label="Buscar exercício" enterKeyHint="search" autoComplete="off"
          className="flex-1 min-w-0 py-3.5 bg-transparent text-[16px] font-medium" style={{ color: c.ink, outline: "none" }} />
        {busca && (
          <button type="button" onClick={() => setBusca("")} aria-label="Limpar busca" className="w-8 h-8 -mr-2 flex items-center justify-center rounded-full">
            <X size={17} style={{ color: c.muted }} />
          </button>
        )}
      </label>

      <div ref={chipsRef} className="flex gap-2 overflow-x-auto sem-barra -mx-4 px-4 py-0.5" role="group" aria-label="Filtrar por grupo">
        {[["todos", "Todos"], ...GRUPOS_ACERVO].map(([id, rot]) => {
          const at = grupo === id;
          return (
            <button key={id} type="button" onClick={() => setGrupo(id)} aria-pressed={at}
              className="shrink-0 px-3.5 py-2 rounded-full text-[14px] font-bold whitespace-nowrap"
              style={{ background: at ? c.accent : c.surface, color: at ? c.accentInk : c.ink }}>
              {rot}
            </button>
          );
        })}
      </div>

      <div className="text-[13px] font-semibold px-1" style={{ color: c.muted }} aria-live="polite">
        {lista.length} {lista.length === 1 ? "exercício" : "exercícios"}
      </div>

      {porGrupo.map(([id, rot, l]) => (
        <section key={id}>
          {grupo === "todos" && <h2 className="zf-display text-[22px] font-extrabold uppercase px-1 pt-2 pb-2">{rot}</h2>}
          <ul className="rounded-3xl overflow-hidden" style={{ background: c.surface }}>
            {l.map((e, i) => {
              const mu = musculosDe(e.nome);
              const desc = mu.p.length ? [...mu.p, ...mu.s].slice(0, 3).map((k) => NOME_MUSCULO[k]).join(" · ") : e.dose || NOME_GRUPO[e.grupo];
              return (
                <li key={e.nome} style={{ borderTop: i ? `1px solid ${c.line}` : "none" }}>
                  <button type="button" onClick={() => abrir(e)} className="w-full flex items-center gap-3 px-3 py-2.5 text-left">
                    <Miniatura c={c} m={e.m} />
                    <span className="flex-1 min-w-0">
                      <span className="block text-[15px] font-semibold leading-snug">{e.nome}</span>
                      <span className="block text-[13px] truncate" style={{ color: c.muted }}>{desc}</span>
                    </span>
                    <ChevronRight size={18} style={{ color: c.muted, flexShrink: 0 }} aria-hidden="true" />
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}

      {!lista.length && (
        <div className="px-6 py-12 text-center text-[15px]" style={{ color: c.muted }}>
          Nada com “{busca}”. Tente outro nome (ex.: supino, remada, glúteo).
        </div>
      )}
    </div>
  );
}

/* primeira foto do movimento (ou ícone, se só tiver vídeo) */
function Miniatura({ c, m }) {
  const [ok, setOk] = useState(true);
  return (
    <span className="w-14 h-14 rounded-xl overflow-hidden shrink-0 flex items-center justify-center" style={{ background: m.f && ok ? "#fff" : c.surface2 }}>
      {m.f && ok
        ? <img src={URL_FOTO(m.f, 1)} alt="" loading="lazy" decoding="async" onError={() => setOk(false)} className="w-full h-full object-cover" />
        : m.v ? <Video size={20} style={{ color: c.muted }} aria-hidden="true" /> : <Dumbbell size={20} style={{ color: c.muted }} aria-hidden="true" />}
    </span>
  );
}

function DetalheExercicio({ c, ex, series, voltar }) {
  const mu = musculosDe(ex.nome);
  const ultima = useMemo(() => {
    if (!series) return null;
    const xs = series.filter((s) => s.exercicio === ex.nome);
    if (!xs.length) return null;
    const d = xs.map((s) => diaLocal(s.data)).sort().at(-1);
    const doDia = xs.filter((s) => diaLocal(s.data) === d);
    if (doDia.some((s) => Number(s.carga) < 0)) return { d, txt: doDia.map((s) => `${s.reps}${Number(s.carga) < 0 ? ` (−${fmtKg(-s.carga)})` : ""}`).join(" / ") };
    return { d, txt: `${fmtKg(Math.max(...doDia.map((s) => Number(s.carga) || 0)))} kg × ${doDia.map((s) => s.reps).join("/")}` };
  }, [series, ex.nome]);
  return (
    <div className="px-4 space-y-3">
      <button type="button" onClick={voltar} className="flex items-center gap-0.5 -ml-1.5 py-1 text-[15px] font-semibold" style={{ color: c.accent }}>
        <ChevronLeft size={20} /> Exercícios
      </button>
      <div>
        <div className="text-[12px] font-bold uppercase tracking-[0.14em]" style={{ color: c.accent }}>{NOME_GRUPO[ex.grupo]}</div>
        <h2 className="zf-display text-[38px] font-extrabold uppercase leading-[0.95] mt-1">{ex.nome}</h2>
        {(mu.p.length > 0 || mu.s.length > 0) && (
          <div className="flex flex-wrap gap-1.5 mt-2.5">
            {mu.p.map((k) => <span key={k} className="px-2.5 py-1 rounded-full text-[12px] font-bold" style={{ background: c.accentSoft, color: c.accent }}>{NOME_MUSCULO[k]}</span>)}
            {mu.s.map((k) => <span key={k} className="px-2.5 py-1 rounded-full text-[12px] font-semibold" style={{ background: c.surface2, color: c.muted }}>{NOME_MUSCULO[k]}</span>)}
          </div>
        )}
      </div>
      <PainelMidia c={c} nome={ex.nome} midia={ex.m} />
      <section className="rounded-3xl p-4" style={{ background: c.surface }}>
        <h3 className="text-[13px] font-bold uppercase tracking-[0.12em]" style={{ color: c.muted }}>Como fazer{ex.dose ? ` · ${ex.dose}` : ""}</h3>
        <ol className="mt-2.5 space-y-2.5">
          {ex.dicas.map((d, i) => (
            <li key={i} className="flex gap-3 text-[16px] leading-snug">
              <span className="zf-display w-6 h-6 rounded-full flex items-center justify-center shrink-0 text-[15px] font-extrabold" style={{ background: c.accent, color: c.accentInk }}>{i + 1}</span>
              <span>{d}</span>
            </li>
          ))}
        </ol>
      </section>
      {ultima && (
        <div className="px-4 py-3 rounded-2xl text-[14px] flex items-center justify-between" style={{ background: c.surface }}>
          <span style={{ color: c.muted }}>Sua última vez · {dataBR(ultima.d).slice(0, 5)}</span>
          <b className="tabular-nums">{ultima.txt}</b>
        </div>
      )}
    </div>
  );
}

/* --------------------------------------------------- app do Enzo (?exercicios)
   Só o acervo. Não lê nem grava nada do treino (no celular dele não existe
   treino nenhum). Tira o manifest para o iPhone guardar o link com
   ?exercicios quando ele "Adicionar à Tela de Início". */
function AppAmigo() {
  useFonte();
  const c = useMemo(() => ({ ...THEMES.dark, accentSoft: `${THEMES.dark.accent}24` }), []);
  const [boasVindas, setBoasVindas] = useState(() => primeiraAberturaDoDia("zizufit:boasvindas-enzo"));
  const [dica, setDica] = useState(false);
  useEffect(() => {
    document.body.style.background = c.bg;
    document.documentElement.style.colorScheme = "dark";
    document.title = "ZizuFIT · Exercícios";
    document.querySelectorAll('link[rel="manifest"]').forEach((l) => l.remove());
    let m = document.querySelector('meta[name="apple-mobile-web-app-title"]');
    if (!m) { m = document.createElement("meta"); m.name = "apple-mobile-web-app-title"; document.head.appendChild(m); }
    m.content = "Exercícios";
    let t = document.querySelector('meta[name="theme-color"]');
    if (!t) { t = document.createElement("meta"); t.name = "theme-color"; document.head.appendChild(t); }
    t.content = c.bg;
  }, [c.bg]);
  const instalado = (() => { try { return window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone; } catch { return false; } })();
  return (
    <div style={{ background: c.bg, color: c.ink, fontFamily: SANS, minHeight: "100dvh" }}>
      <div className="max-w-md mx-auto pb-16">
        <Topo c={c} titulo="Exercícios" />
        <TelaExercicios c={c} />
        {!instalado && (
          <div className="px-4 pt-6">
            <button type="button" onClick={() => setDica((v) => !v)} className="w-full px-4 py-3 rounded-2xl text-[14px] font-semibold text-left flex items-center justify-between"
              style={{ background: c.surface, color: c.muted }} aria-expanded={dica}>
              Colocar na tela de início do celular
              <ChevronDown size={18} style={{ transform: dica ? "rotate(180deg)" : "none" }} />
            </button>
            {dica && (
              <p className="px-4 pt-2 text-[14px] leading-relaxed" style={{ color: c.muted }}>
                iPhone: no Safari, toque em <b style={{ color: c.ink }}>Compartilhar</b> → <b style={{ color: c.ink }}>Adicionar à Tela de Início</b>.
                Android: no Chrome, menu ⋮ → <b style={{ color: c.ink }}>Adicionar à tela inicial</b>.
              </p>
            )}
          </div>
        )}
      </div>
      {boasVindas && (
        <BoasVindas c={c} fechar={() => setBoasVindas(false)}
          saudacao={`${saudacaoDaHora()}, Enzo!`}
          frase={fraseDoDia(FRASES_ENZO, 7)}
          pergunta="Já correu os 5 km de hoje?"
          titulo="Bom treino!" />
      )}
    </div>
  );
}

/* ------------------------------------------------------------- marcos */

function TelaMarcos({ c, marcos, setMarcos }) {
  const agora = new Date();
  const [mes, setMes] = useState(new Date(agora.getFullYear(), agora.getMonth(), 1));
  const [form, setForm] = useState(null);

  const nomeMes = (() => { const t = mes.toLocaleDateString("pt-BR", { month: "long", year: "numeric" }); return t.charAt(0).toUpperCase() + t.slice(1); })();
  const primeiroDia = new Date(mes.getFullYear(), mes.getMonth(), 1).getDay();
  const totalDias = new Date(mes.getFullYear(), mes.getMonth() + 1, 0).getDate();
  const iso = (d) => `${mes.getFullYear()}-${String(mes.getMonth() + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  const doMes = marcos.filter((m) => m.data.startsWith(iso(1).slice(0, 7)));

  return (
    <div className="px-4 space-y-4">
      <div className="p-4 rounded-2xl" style={{ background: c.surface, boxShadow: c.sombra }}>
        <div className="flex items-center justify-between mb-3">
          <button type="button" onClick={() => setMes(new Date(mes.getFullYear(), mes.getMonth() - 1, 1))} className="p-2"><ChevronLeft size={18} /></button>
          <span className="font-semibold">{nomeMes}</span>
          <button type="button" onClick={() => setMes(new Date(mes.getFullYear(), mes.getMonth() + 1, 1))} className="p-2"><ChevronRight size={18} /></button>
        </div>

        <div className="grid grid-cols-7 gap-1 text-center text-xs mb-1" style={{ color: c.muted, fontFamily: MONO }}>
          {["D", "S", "T", "Q", "Q", "S", "S"].map((d, i) => <div key={i}>{d}</div>)}
        </div>
        <div className="grid grid-cols-7 gap-1">
          {Array.from({ length: primeiroDia }).map((_, i) => <div key={`v${i}`} />)}
          {Array.from({ length: totalDias }).map((_, i) => {
            const dia = i + 1;
            const doDia = marcos.filter((m) => m.data === iso(dia));
            const marco = doDia.find((m) => m.tipo !== "creatina") || doDia[0]; /* v30: um dia pode ter mais de um marco */
            const cores = doDia.map((m) => (TIPOS_MARCO.find((t) => t.id === m.tipo) || TIPOS_MARCO[0]).cor);
            return (
              <button type="button" key={dia} onClick={() => setForm({ data: iso(dia), tipo: marco?.tipo || "pr", nota: marco?.nota || "" })}
                className="aspect-square rounded-lg flex flex-col items-center justify-center text-sm"
                style={{ background: marco ? c.surface2 : "transparent", fontFamily: MONO }}>
                <span style={{ color: marco ? c.ink : c.muted }}>{dia}</span>
                {cores.length > 0 && (
                  <span className="flex gap-0.5 mt-0.5">
                    {cores.map((cor, k) => <span key={k} className="w-1.5 h-1.5 rounded-full" style={{ background: cor }} />)}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {form && (
        <div className="p-4 rounded-3xl space-y-3" style={{ background: c.surface, boxShadow: `inset 0 0 0 1.5px ${c.accent}` }}>
          <div className="font-semibold">Marcar {dataBR(form.data)}</div>
          <div className="flex gap-2 flex-wrap">
            {TIPOS_MARCO.map((t) => (
              <button type="button" key={t.id} onClick={() => setForm({ ...form, tipo: t.id })}
                className="flex-1 py-2 rounded-xl text-sm min-w-[45%]"
                style={{ background: form.tipo === t.id ? t.cor : c.surface2, color: form.tipo === t.id ? "#fff" : c.ink }}>
                {t.label}
              </button>
            ))}
          </div>
          <input value={form.nota} onChange={(e) => setForm({ ...form, nota: e.target.value })}
            placeholder="Nota (ex: puxada frontal 55 kg)"
            className="w-full px-3 py-2 rounded-xl text-sm outline-none"
            style={{ background: c.surface2, color: c.ink, border: `1px solid ${c.line}` }} />
          <div className="flex gap-2">
            <button type="button" onClick={() => setForm(null)} className="flex-1 py-3 rounded-xl" style={{ background: c.surface2 }}>Cancelar</button>
            <button type="button"
              onClick={() => {
                setMarcos((ms) => [...ms.filter((m) => m.data !== form.data), { data: form.data, tipo: form.tipo, nota: form.nota }]);
                setForm(null);
              }}
              className="flex-1 py-3 rounded-xl font-semibold" style={{ background: c.accent, color: c.accentInk }}>
              Salvar marco
            </button>
          </div>
        </div>
      )}

      <div className="flex gap-3 text-xs flex-wrap" style={{ color: c.muted }}>
        {TIPOS_MARCO.map((t) => (
          <span key={t.id} className="flex items-center gap-1">
            <span className="w-2 h-2 rounded-full" style={{ background: t.cor }} />{t.label}
          </span>
        ))}
      </div>

      {doMes.length > 0 && (
        <div className="space-y-2">
          {doMes.sort((a, b) => a.data.localeCompare(b.data)).map((m) => (
            <div key={m.data} className="flex items-center gap-3 px-4 py-3 rounded-xl"
              style={{ background: c.surface, boxShadow: c.sombra }}>
              <Flag size={16} style={{ color: (TIPOS_MARCO.find((t) => t.id === m.tipo) || TIPOS_MARCO[0]).cor }} />
              <div className="flex-1 min-w-0">
                <div className="text-sm font-medium">{(TIPOS_MARCO.find((t) => t.id === m.tipo) || TIPOS_MARCO[0]).label}</div>
                {m.nota && <div className="text-sm" style={{ color: c.muted }}>{m.nota}</div>}
              </div>
              <span className="text-sm shrink-0" style={{ color: c.muted, fontFamily: MONO }}>{dataBR(m.data).slice(0, 5)}</span>
              <button type="button" onClick={() => setMarcos((ms) => ms.filter((x) => x.data !== m.data))} aria-label="Remover marco">
                <X size={16} style={{ color: c.muted }} />
              </button>
            </div>
          ))}
        </div>
      )}

    </div>
  );
}

/* ------------------------------------------------------------- aquecimento */

/* ------------------------------------------------------------- bike (v23) */

function DadosBike({ c, bike, dado, aberto, setAberto }) {
  const preenchidos = CAMPOS_BIKE.filter(([k]) => String(bike.dados?.[k] ?? "").trim()).length;
  return (
    <section className="rounded-3xl" style={{ background: c.surface, boxShadow: c.sombra }}>
      <button type="button" onClick={() => setAberto((a) => !a)} className="w-full flex items-center gap-2 px-4 py-3.5 text-left"
        aria-expanded={aberto}>
        <span className="flex-1 text-sm font-semibold">
          Dados da bike <span className="font-medium" style={{ color: c.muted }}>· {preenchidos ? `${preenchidos} preenchido${preenchidos > 1 ? "s" : ""}` : "opcional"}</span>
        </span>
        <ChevronDown size={18} style={{ color: c.muted, transform: aberto ? "rotate(180deg)" : "none", transition: "transform .2s" }} />
      </button>
      {aberto && (
        <div className="grid grid-cols-2 gap-2 px-4 pb-4">
          {CAMPOS_BIKE.map(([k, rot, un]) => (
            <label key={k} className="rounded-2xl px-3 py-2 block" style={{ background: c.surface2 }}>
              <div className="text-[11px] font-bold uppercase tracking-wide" style={{ color: c.muted }}>{rot}</div>
              <div className="flex items-baseline gap-1">
                <input value={bike.dados?.[k] ?? ""} inputMode="decimal" placeholder="—"
                  onChange={(e) => dado(k, e.target.value.replace(/[^\d.,]/g, ""))}
                  className="w-full min-w-0 bg-transparent outline-none text-xl font-bold" style={{ color: c.ink }} aria-label={rot} />
                <span className="text-xs font-semibold shrink-0" style={{ color: c.muted }}>{un}</span>
              </div>
            </label>
          ))}
        </div>
      )}
    </section>
  );
}

function TelaBike({ c, bike, alternar, pular, maisMinuto, encerrar, dado, fechar, sair }) {
  const rodando = !!bike.inicio && !bike.fim && !bike.pausadoEm;
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!rodando) return;
    const iv = setInterval(() => setTick((n) => n + 1), 250);
    return () => clearInterval(iv);
  }, [rodando]);
  const [confirmaFim, setConfirmaFim] = useState(false);
  useEffect(() => {
    if (!confirmaFim) return;
    const t = setTimeout(() => setConfirmaFim(false), 4000);
    return () => clearTimeout(t);
  }, [confirmaFim]);
  const [dadosAbertos, setDadosAbertos] = useState(false);
  useEffect(() => { window.scrollTo(0, 0); }, []);

  const est = estadoBike(bike);
  const nome = TIPO_CARDIO[bike.tipo] || bike.tipo;
  const totalMin = Math.round(est.totalMs / 60000);
  const rotuloModo = bike.modo === "tiros" ? `${bike.tiros} tiros` : bike.modo === "z2" ? "zona 2" : "contínuo";

  const topo = (titulo, sub, voltar, rotuloVoltar) => (
    <div className="sticky top-0 z-20" style={{ background: c.bg, paddingTop: "max(0.5rem, env(safe-area-inset-top))" }}>
      <div className="px-2 flex items-center h-12">
        <button type="button" onClick={voltar} className="w-10 h-10 flex items-center justify-center rounded-full" aria-label={rotuloVoltar}>
          <ChevronLeft size={24} />
        </button>
        <div className="flex-1 text-center min-w-0">
          <div className="font-bold text-[15px] truncate">{titulo}</div>
          <div className="text-xs font-medium" style={{ color: c.muted }}>{sub}</div>
        </div>
        <div className="w-10" />
      </div>
    </div>
  );
  const dock = (conteudo) => (
    <div className="fixed bottom-0 left-0 right-0 z-30"
      style={{ paddingBottom: "max(12px, env(safe-area-inset-bottom))", background: `linear-gradient(to top, ${c.bg} 72%, ${c.bg}00)` }}>
      <div className="max-w-md mx-auto px-4 pt-6 space-y-2">{conteudo}</div>
    </div>
  );
  const btnPrincipal = "w-full py-4 rounded-2xl font-bold text-lg flex items-center justify-center gap-2";

  /* ---------- terminou: resumo + dados opcionais ---------- */
  if (bike.fim) {
    return (
      <div>
        {topo(nome, rotuloModo, fechar, "Fechar e voltar")}
        <div className="px-4 pt-3 space-y-3">
          <CenaAerobico tipo="calma" esporte={bike.tipo} rodando={false} progresso={bike.parcial ? est.decMs / est.totalMs : 1} altura={330} escala={1.6}>
            <div className="absolute inset-x-0 top-0 pt-6 text-center" style={TITULO_CENA}>
              <div className="zf-display text-[24px] font-extrabold uppercase leading-none">{bike.parcial ? "Encerrada" : "Percurso completo"}</div>
              <div className="zf-display font-extrabold tabular-nums leading-[0.9] mt-1.5" style={{ fontSize: 92 }}>{minutosBike(est.realMs)}<span style={{ fontSize: 36 }}> min</span></div>
            </div>
          </CenaAerobico>
          <section className="rounded-3xl px-4 pt-3 pb-3.5" style={{ background: c.surface }}>
            <PerfilPercurso c={c} etapas={bike.etapas} idx={bike.parcial ? est.idx : bike.etapas.length - 1} dentro={bike.parcial ? 1 - est.restanteEtapaMs / (est.etapa.seg * 1000) : 1} />
          </section>
          <DadosBike c={c} bike={bike} dado={dado} aberto={dadosAbertos} setAberto={setDadosAbertos} />
        </div>
        {dock(
          <button type="button" onClick={fechar} className={btnPrincipal} style={{ background: c.accent, color: c.accentInk }}>
            <Check size={20} strokeWidth={3} /> Pronto
          </button>
        )}
      </div>
    );
  }

  /* ---------- pedalando ---------- */
  const tipo = est.etapa.tipo;
  const et = ETAPAS_BIKE[tipo];
  const cor = corCena(tipo), corF = corFolha(tipo, c);
  const pausado = !!bike.pausadoEm;
  const forte = !!et.forte;
  const restS = Math.ceil(est.restanteEtapaMs / 1000);
  const faltaS = Math.ceil((est.totalMs - est.decMs) / 1000);
  const prox = est.proxima ? ETAPAS_BIKE[est.proxima.tipo] : null;
  const vemTiro = !pausado && est.proxima?.tipo === "tiro" && restS <= 5;
  const btnLado = "h-14 w-16 rounded-2xl text-sm font-bold flex items-center justify-center shrink-0 disabled:opacity-30";
  return (
    <div>
      {topo(`${nome} · ${rotuloModo}`, `${mmss(Math.floor(est.realMs / 1000))} feitos · faltam ${mmss(faltaS)}`, sair, "Voltar (o cronômetro continua)")}
      <div className="px-4 pt-2 space-y-2.5">
        <CenaAerobico tipo={tipo} esporte={bike.tipo} rodando={rodando} progresso={est.decMs / est.totalMs} altura={352}>
          <div className="absolute inset-x-0 top-0 pt-5 text-center" style={TITULO_CENA}>
            <div className="zf-display text-[27px] font-extrabold uppercase leading-none" aria-live="polite"
              style={{ color: vemTiro ? "#FFD08A" : cor, animation: vemTiro ? "zfPulso .5s ease infinite" : "none" }}>
              {pausado ? "Pausado" : vemTiro ? "Prepara o tiro!" : et.nome}{tipo === "tiro" && !pausado ? ` ${est.tiroN} de ${est.nTiros}` : ""}
            </div>
            <div className="zf-display font-extrabold tabular-nums leading-[0.88] mt-1"
              style={{ fontSize: 108, opacity: pausado ? 0.55 : 1, animation: forte && !pausado ? "zfPulso 1s ease infinite" : "none" }}>
              {mmss(restS)}
            </div>
          </div>
          {/* tiros: um raio por tiro, aceso quando já foi */}
          {est.nTiros > 0 && (
            <div className="absolute inset-x-0 bottom-2.5 flex justify-center gap-1.5" role="img" aria-label={`${est.tiroN} de ${est.nTiros} tiros`}>
              {Array.from({ length: est.nTiros }, (_, i) => (
                <span key={i} className="h-1.5 rounded-full" style={{ width: i === est.tiroN - 1 && forte ? 26 : 14, background: i < est.tiroN ? CORES_CENA.tiro.cor : "rgba(255,255,255,.25)", transition: "all .3s ease" }} />
              ))}
            </div>
          )}
        </CenaAerobico>

        <section className="rounded-3xl px-4 pt-2 pb-3" style={{ background: c.surface }}>
          <PerfilPercurso c={c} etapas={bike.etapas} idx={est.idx} dentro={1 - est.restanteEtapaMs / (est.etapa.seg * 1000)} />
          <div className="flex items-center justify-between text-[13px] mt-1.5">
            <span style={{ color: c.muted }}>Depois</span>
            <span className="font-semibold flex items-center gap-1.5">
              {prox ? <><span className="w-2 h-2 rounded-full" style={{ background: corFolha(est.proxima.tipo, c) }} />{prox.nome} · {mmss(est.proxima.seg)}</> : "chegada"}
            </span>
          </div>
        </section>

        <div className="grid grid-cols-2 gap-2.5">
          <section className="rounded-3xl px-4 py-3" style={{ background: c.surface }}>
            <div className="flex items-baseline justify-between">
              <span className="text-[12px] font-semibold" style={{ color: c.muted }}>Esforço</span>
              <span className="zf-display text-[24px] font-extrabold leading-none" style={{ color: corF }}>{et.esforco}<span className="text-[15px]" style={{ color: c.muted }}>/10</span></span>
            </div>
            <div className="mt-1.5"><MedidorEsforco c={c} nivel={et.rpe} cor={corF} /></div>
            <div className="text-[12px] font-medium mt-1.5 leading-snug" style={{ color: c.muted }}>{et.sente}</div>
          </section>
          <section className="rounded-3xl px-4 py-3" style={{ background: c.surface }}>
            <span className="text-[12px] font-semibold" style={{ color: c.muted }}>{bike.tipo === "bike" ? "Cadência" : "Ritmo"}</span>
            <div className="zf-display text-[38px] font-extrabold leading-none mt-1 tabular-nums" style={{ color: corF }}>
              {bike.tipo === "bike" ? <>{et.rpm}{forte ? "+" : ""}<span className="text-[17px]" style={{ color: c.muted }}> rpm</span></> : "Rápido"}
            </div>
            <div className="text-[12px] font-medium mt-1.5 leading-snug" style={{ color: c.muted }}>{bike.tipo === "bike" ? "gire no ritmo do ciclista" : "passo firme, braço solto"}</div>
          </section>
        </div>

        <DadosBike c={c} bike={bike} dado={dado} aberto={dadosAbertos} setAberto={setDadosAbertos} />
      </div>

      {dock(
        <>
          <div className="flex gap-2">
            <button type="button" onClick={maisMinuto} className={btnLado} style={{ background: c.surface2, color: c.ink }}
              aria-label="Mais 1 minuto nesta etapa">+1 min</button>
            <button type="button" onClick={alternar}
              className="flex-1 h-14 rounded-2xl font-bold text-lg flex items-center justify-center gap-2"
              style={pausado ? { background: c.accent, color: c.accentInk } : { background: c.ink, color: c.bg }}>
              {pausado ? <><Play size={20} fill="currentColor" /> Seguir</> : <><Pause size={20} fill="currentColor" /> Pausar</>}
            </button>
            <button type="button" onClick={pular} disabled={!est.proxima} className={btnLado} style={{ background: c.surface2, color: c.ink }}
              aria-label="Pular para a próxima etapa"><SkipForward size={20} /></button>
          </div>
          <button type="button" onClick={() => (confirmaFim ? encerrar() : setConfirmaFim(true))}
            className="w-full py-2 text-sm font-semibold flex items-center justify-center gap-1.5" style={{ color: confirmaFim ? c.pr : c.muted }}>
            <Flag size={14} /> {confirmaFim ? "Toque de novo para encerrar e salvar" : "Encerrar bike"}
          </button>
        </>
      )}
    </div>
  );
}

function PilulaBike({ c, bike, acima, onClick }) {
  const [, setTick] = useState(0);
  useEffect(() => {
    const iv = setInterval(() => setTick((n) => n + 1), 500);
    return () => clearInterval(iv);
  }, []);
  const est = estadoBike(bike);
  const et = ETAPAS_BIKE[est.etapa.tipo];
  const cor = corFolha(est.etapa.tipo, c);
  return (
    <div className="fixed left-0 right-0 z-20"
      style={{ bottom: acima ? "max(7.75rem, calc(7.75rem + env(safe-area-inset-bottom)))" : "max(4.5rem, calc(4.5rem + env(safe-area-inset-bottom)))" }}>
      <div className="max-w-md mx-auto px-4">
        <button type="button" onClick={onClick}
          className="w-full flex items-center gap-3 px-4 py-3 rounded-2xl"
          style={{ background: c.surface, color: c.ink, border: `1.5px solid ${cor}`, boxShadow: "0 10px 30px -12px rgba(0,0,0,.4)" }}>
          <Bike size={18} style={{ color: cor }} />
          <span className="font-semibold">{bike.pausadoEm ? "Bike pausada" : et.nome}{est.etapa.tipo === "tiro" ? ` ${est.tiroN}/${est.nTiros}` : ""}</span>
          <span className="tabular-nums text-sm font-bold" style={{ color: cor }}>{mmss(Math.ceil(est.restanteEtapaMs / 1000))}</span>
          <ArrowRight size={18} className="ml-auto" />
        </button>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------- corpo */

function addDias(iso, n) {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + n);
  return diaLocal(d);
}
const fmt1 = (n) => (n == null ? "—" : n.toFixed(1).replace(".", ","));

/* v27 — Corpo: em cima só registrar o peso (a cintura saiu; as medidas
   antigas continuam no backup). Embaixo, os músculos dos últimos 30 dias
   num mapa simples: 3 tons, toque num músculo para ver as séries. */
const META_30D = Math.round((META_SERIES * 30) / 7); /* 10 séries/semana ≈ 43 em 30 dias */

function TelaCorpo({ c, pesos, setPesos, series }) {
  const ordenados = useMemo(() => [...pesos].sort((a, b) => a.data.localeCompare(b.data)), [pesos]);
  const ultimo = ordenados.at(-1);
  const [kg, setKg] = useState(ultimo ? String(ultimo.kg) : "");
  const [data, setData] = useState(hoje());
  const [erro, setErro] = useState("");
  const [info, setInfo] = useState(false);
  const [verRegistros, setVerRegistros] = useState(false);
  const [musc, setMusc] = useState(null);

  const media = useCallback((fim, dias = 7) => {
    const ini = addDias(fim, -(dias - 1));
    const xs = ordenados.filter((p) => p.data >= ini && p.data <= fim);
    return xs.length ? xs.reduce((n, p) => n + p.kg, 0) / xs.length : null;
  }, [ordenados]);

  const m7 = media(hoje());
  const m7ant = media(addDias(hoje(), -7));
  const delta = m7 != null && m7ant != null ? m7 - m7ant : null;
  const grafico = ordenados.slice(-60).map((p) => ({ rotulo: dataBR(p.data).slice(0, 5), kg: p.kg, media: Math.round(media(p.data) * 10) / 10 }));

  const valores = useMemo(() => {
    const ini = addDias(hoje(), -29);
    return seriesPorMusculo(series.filter((s) => diaLocal(s.data) >= ini));
  }, [series]);

  const salvar = () => {
    const k = Number(String(kg).replace(",", "."));
    if (!k || k < 30 || k > 250) return setErro("Confere o peso (em kg).");
    setErro("");
    setPesos((ps) => {
      const antigo = ps.find((p) => p.data === data);
      const novo = { id: antigo?.id || uid(), data, kg: k };
      if (antigo?.cintura) novo.cintura = antigo.cintura;
      return [...ps.filter((p) => p.data !== data), novo];
    });
  };
  const jaHoje = ordenados.some((p) => p.data === data);

  return (
    <div className="px-4 space-y-4">
      {/* ---------- peso ---------- */}
      <section className="p-4 rounded-3xl" style={{ background: c.surface }}>
        <div className="flex items-center justify-between gap-2">
          <h2 className="zf-display text-[26px] font-extrabold uppercase leading-none flex-1">Peso</h2>
          <BotaoIcone c={c} icone={Info} onClick={() => setInfo((v) => !v)} ativo={info} rotulo="Como se pesar" size={16} />
          <input type="date" value={data} max={hoje()} onChange={(e) => setData(e.target.value || hoje())} aria-label="Data da pesagem"
            className="px-2.5 py-1.5 rounded-lg text-sm font-semibold outline-none"
            style={{ background: c.surface2, color: c.ink, border: `1px solid ${c.line}`, colorScheme: c.bg === THEMES.dark.bg ? "dark" : "light" }} />
        </div>
        {info && <p className="text-sm mt-3 p-3 rounded-2xl leading-relaxed" style={{ background: c.surface2, color: c.muted }}>
          Sempre do mesmo jeito: em casa, de manhã, depois do banheiro e antes de comer. O peso de um dia varia 1–2 kg por água e comida; vale a média de 7 dias.
        </p>}
        <div className="mt-3"><Stepper c={c} rotulo="kg" valor={kg} setValor={setKg} passo={0.1} min={0} /></div>
        {erro && <div className="text-sm mt-2 font-semibold" style={{ color: c.pr }} role="alert">{erro}</div>}
        <button type="button" onClick={salvar} className="w-full mt-3 py-3.5 rounded-2xl font-extrabold text-[17px] flex items-center justify-center gap-2"
          style={{ background: c.accent, color: c.accentInk }}>
          <Check size={19} strokeWidth={3} /> {jaHoje ? "Atualizar" : "Salvar"} {data === hoje() ? "hoje" : dataBR(data).slice(0, 5)}
        </button>
        <div className="flex items-center justify-between mt-3 text-[13px] font-semibold tabular-nums" style={{ color: c.muted }}>
          <span>último <b style={{ color: c.ink }}>{ultimo ? fmt1(ultimo.kg) : "—"}</b>{ultimo ? ` · ${dataBR(ultimo.data).slice(0, 5)}` : ""}</span>
          <span>média 7d <b style={{ color: c.ink }}>{fmt1(m7)}</b></span>
          <span>semana <b style={{ color: delta == null ? c.muted : c.ink }}>{delta != null ? `${delta > 0 ? "+" : ""}${fmt1(delta)}` : "—"}</b></span>
        </div>
      </section>

      {/* ---------- músculos 30 dias ---------- */}
      <section className="p-4 rounded-3xl" style={{ background: c.surface }}>
        <div className="flex items-baseline justify-between">
          <h2 className="zf-display text-[26px] font-extrabold uppercase leading-none">Músculos</h2>
          <span className="text-[13px] font-semibold" style={{ color: c.muted }}>últimos 30 dias</span>
        </div>
        <div className="mt-3 px-3"><MapaMusculos c={c} valores={valores} meta={META_30D} sel={musc} onSel={(k) => setMusc((m) => (m === k ? null : k))} /></div>
        <div className="mt-2 min-h-[44px] flex items-center justify-center text-center px-2 py-2 rounded-2xl text-[14px]" style={{ background: c.surface2 }} aria-live="polite">
          {musc ? (
            <span><b>{NOME_MUSCULO[musc]}</b> · {fmtNum(valores[musc] || 0)} séries <span style={{ color: c.muted }}>(~{fmtNum((valores[musc] || 0) / (30 / 7))}/semana)</span></span>
          ) : <span style={{ color: c.muted }}>Toque num músculo para ver as séries</span>}
        </div>
        <div className="flex items-center justify-center gap-4 mt-3 text-[12px] font-semibold" style={{ color: c.muted }}>
          {[["pouco", 1], ["bom", 2], ["meta", 3]].map(([rot, n]) => (
            <span key={rot} className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-full" style={{ background: c.accent, opacity: OPAC_NIVEL[n] }} />{rot}
            </span>
          ))}
        </div>
      </section>

      {/* ---------- evolução + registros ---------- */}
      {grafico.length > 1 && (
        <section className="p-4 rounded-3xl" style={{ background: c.surface }}>
          <div className="flex items-baseline justify-between mb-2">
            <span className="font-bold">Evolução do peso</span>
            <span className="flex items-center gap-1.5 text-[12px] font-semibold" style={{ color: c.muted }}>
              <span className="w-3 h-0.5 rounded" style={{ background: c.accent }} />média 7 dias
            </span>
          </div>
          <div style={{ height: 170 }}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={grafico} margin={{ top: 4, right: 8, bottom: 0, left: -6 }}>
                <CartesianGrid stroke={c.grid} vertical={false} />
                <XAxis dataKey="rotulo" tick={{ fill: c.muted, fontSize: 11 }} tickLine={false} axisLine={false} minTickGap={18} />
                <YAxis domain={["dataMin - 1", "dataMax + 1"]} tick={{ fill: c.muted, fontSize: 11 }}
                  tickLine={false} axisLine={false} width={36} tickFormatter={(v) => Math.round(v)} />
                <Tooltip contentStyle={{ background: c.surface2, border: `1px solid ${c.line}`, borderRadius: 12, color: c.ink, fontSize: 12 }}
                  labelStyle={{ color: c.muted }} formatter={(v, n) => [`${fmt1(v)} kg`, n === "kg" ? "dia" : "média 7d"]} />
                <Line type="monotone" dataKey="kg" stroke="transparent" dot={{ r: 2.5, fill: c.muted, strokeWidth: 0 }} activeDot={{ r: 5 }} isAnimationActive={false} />
                <Line type="monotone" dataKey="media" stroke={c.accent} strokeWidth={2.5} dot={false} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </section>
      )}

      {ordenados.length > 0 && (
        <section className="rounded-3xl overflow-hidden" style={{ background: c.surface }}>
          <button type="button" onClick={() => setVerRegistros((v) => !v)} aria-expanded={verRegistros}
            className="w-full flex items-center justify-between px-4 py-3.5 text-[15px] font-semibold">
            Ver registros <span className="flex items-center gap-1" style={{ color: c.muted }}>{ordenados.length}
              <ChevronDown size={18} style={{ transform: verRegistros ? "rotate(180deg)" : "none" }} /></span>
          </button>
          {verRegistros && [...ordenados].reverse().slice(0, 30).map((p) => (
            <div key={p.id || p.data} className="flex items-center gap-3 px-4 py-2.5 text-[15px] tabular-nums" style={{ borderTop: `1px solid ${c.line}` }}>
              <span style={{ color: c.muted }}>{dataBR(p.data)}</span>
              <span className="ml-auto font-semibold">{fmt1(p.kg)} kg</span>
              <button type="button" onClick={() => setPesos((ps) => ps.filter((x) => x.data !== p.data))} aria-label={`Apagar o peso de ${dataBR(p.data)}`}
                className="w-9 h-9 -mr-2 flex items-center justify-center rounded-lg">
                <Trash2 size={15} style={{ color: c.muted }} />
              </button>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}

/* ------------------------------------------------------------- guia */

const REFERENCIAS = [
  "Schoenfeld, Ogborn & Krieger (2017). Dose-response relationship between weekly resistance training volume and increases in muscle mass. J Sports Sci.",
  "Pelland et al. (2024, preprint SportRxiv). The resistance training dose-response: meta-regressions on volume and frequency.",
  "Refalo et al. (2023). Influence of resistance training proximity-to-failure on skeletal muscle hypertrophy. Sports Med 53(3).",
  "Schoenfeld et al. (2016). Longer interset rest periods enhance muscle strength and hypertrophy in resistance-trained men. J Strength Cond Res.",
  "Singer et al. (2024). Give it a rest: rest interval duration and hypertrophy, Bayesian meta-analysis. Front Sports Act Living.",
  "Maeo et al. (2021). Greater hamstrings hypertrophy after training at long vs short muscle lengths (flexora sentada vs deitada). Med Sci Sports Exerc 53(4).",
  "Maeo et al. (2022). Triceps hypertrophy: overhead vs neutral arm position. Eur J Sport Sci.",
  "Schumann et al. (2022). Compatibility of concurrent aerobic and strength training for skeletal muscle size and function. Sports Med 52.",
  "Eddens, van Someren & Howatson (2018). The role of intra-session exercise sequence in the interference effect. Sports Med.",
  "Behm et al. (2016). Acute effects of muscle stretching on physical performance. Appl Physiol Nutr Metab.",
  "Andersson et al. (2017). Preventing overuse shoulder injuries among throwing athletes (OSTRC, 660 jogadores de handebol). Br J Sports Med 51(14).",
  "Garthe et al. (2011). Effect of two different weight-loss rates on body composition and strength in elite athletes. Int J Sport Nutr Exerc Metab.",
  "Helms, Aragon & Fitschen (2014). Evidence-based recommendations for natural bodybuilding contest preparation: nutrition and supplementation. J Int Soc Sports Nutr 11.",
  "Hall et al. (2019). Ultra-processed diets cause excess calorie intake and weight gain: an inpatient randomized controlled trial. Cell Metab 30(1).",
  "Iversen et al. (2021). No time to lift? Designing time-efficient training programs for strength and hypertrophy. Sports Med 51.",
  "Willis et al. (2012). Effects of aerobic and/or resistance training on body mass and fat mass in overweight or obese adults. J Appl Physiol 113.",
  "Donnelly et al. (2009). ACSM position stand: physical activity for weight loss and prevention of weight regain. Med Sci Sports Exerc 41(2).",
  "Wilson et al. (2012). Concurrent training: a meta-analysis examining interference of aerobic and resistance exercises. J Strength Cond Res 26(8).",
  "Morton et al. (2018). Protein supplementation and resistance training-induced gains in muscle mass and strength: meta-analysis. Br J Sports Med 52.",
  "van Dyk, Behan & Whiteley (2019). Including the Nordic hamstring exercise in injury prevention programmes halves the rate of hamstring injuries (8459 atletas). Br J Sports Med 53.",
  "Harøy et al. (2019). The Adductor Strengthening Programme prevents groin problems among male football players. Br J Sports Med 53.",
  "Slimani et al. (2016). Effects of plyometric training on physical fitness in team sport athletes: a systematic review. J Hum Kinet 53.",
];

function Secao({ c, titulo, children }) {
  return (
    <div className="p-4 rounded-2xl" style={{ background: c.surface, boxShadow: c.sombra }}>
      <div className="text-xs uppercase tracking-wide mb-2" style={{ color: c.muted, fontFamily: MONO }}>{titulo}</div>
      {children}
    </div>
  );
}

function Itens({ c, itens }) {
  return (
    <ul className="space-y-2">
      {itens.map(([t, d], i) => (
        <li key={i} className="text-sm"><b>{t}</b><span style={{ color: c.muted }}> — {d}</span></li>
      ))}
    </ul>
  );
}

function TelaGuia({ c, treinos }) {
  return (
    <div className="px-4 space-y-4">
      <Secao c={c} titulo="sua semana">
        <div className="space-y-2">
          {[1, 2, 3, 4, 5, 6, 0].map((dow) => {
            const t = treinos.find((x) => DOW[x.dia] === dow);
            const rec = CARDIO_POR_DIA[dow];
            const handebol = HANDEBOL_PADRAO.dias.includes(dow);
            return (
              <div key={dow} className="flex items-start gap-3 px-3 py-2.5 rounded-xl"
                style={{ background: c.surface2, opacity: t?.extra ? 0.9 : 1 }}>
                <span className="w-7 text-center font-bold shrink-0" style={{ fontFamily: MONO, color: t?.extra ? c.muted : c.ink }}>{t?.id || "–"}</span>
                <div className="flex-1 min-w-0 text-sm">
                  <div>
                    <b>{NOME_DIA[dow]}</b>{" "}
                    <span className="px-1.5 py-0.5 rounded text-[9px] uppercase tracking-wide align-middle"
                      style={{ fontFamily: MONO, background: t && !t.extra ? c.accent : c.surface, color: t && !t.extra ? c.accentInk : c.muted }}>
                      {t?.opcional ? "opcional" : t && !t.extra ? "essencial" : "extra"}
                    </span>
                  </div>
                  {t && <div style={{ color: c.muted }}>{t.nome.split("·").slice(1).join("·").trim()}</div>}
                  <div className="text-xs mt-0.5" style={{ fontFamily: MONO, color: c.muted }}>
                    {t?.duracao}
                    {handebol && <span style={{ color: c.warn }}> · handebol {HANDEBOL_PADRAO.hora}</span>}
                    {rec && <span> · {(TIPO_CARDIO[rec.tipo] || rec.tipo).toLowerCase()} {rec.min} min</span>}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
        <p className="text-xs mt-3" style={{ color: c.muted }}>
          Academia de segunda a sexta: seg–qui alterna inferior e superior (48 h entre o mesmo grupo) e a sexta é ombro + braço.
          Cada músculo 2× por semana, 10–15 séries. Treino perdido não é dívida: não se paga em dobro.
          Sábado e domingo são opcionais: treine só se tiver vontade, descansar também conta. Alongamento é opcional, na aba Alongar.
        </p>
      </Secao>

      <Secao c={c} titulo="como treinar">
        <Itens c={c} itens={[
          ["Quanto puxar", "termine as séries com 1–3 reps sobrando. Chegar perto da falha faz crescer; ir até a falha em toda série não traz ganho extra e cansa mais (Refalo et al., 2023)."],
          ["Quando subir a carga", "progressão dupla: fechou TODAS as séries no teto da faixa (ex.: 3×10 em 8–10)? Na próxima, suba o menor salto possível e volte ao começo da faixa. Polia/máquina: +1 placa. Halter: o próximo que existe (de 1 em 1 kg até 10, de 2 em 2 a partir de 12). Barra, Smith e leg press: +1 kg por lado. Se o salto passar de ~10% da carga, faça 2 reps acima do teto antes de subir."],
          ["Descanso", "2–3 min nos exercícios grandes (agachamento, leg press, supino, puxada, remadas); 60–90 s nos isolados. Descansos de 1 min deram menos ganho (Schoenfeld et al., 2016; Singer et al., 2024)."],
          ["Volume", "10–15 séries duras por músculo por semana, divididas em 2 dias. Acima disso o ganho extra é pequeno e o cansaço cobra (Schoenfeld et al., 2017; Pelland et al., 2024). A dorsal esquerda ganha 2 séries a mais por semana para alcançar a direita."],
          ["Bi-sets", "dois exercícios de grupos diferentes em sequência (ex.: supino + puxada): faz um, vai direto para o outro sem descanso, e só então descansa. Um descanso por rodada. Corta o tempo da sessão sem perder ganho (Iversen et al., 2021). Não use nos exercícios principais de perna. No app, o bi-set aparece em roxo."],
          ["Prevenção para a quadra", "saltos (potência), posterior forte e Copenhagen (virilha) entram porque ponta corre, salta e corta o tempo todo. O posterior hoje é stiff + flexoras; o nórdico, que ele ainda não consegue fazer, pode voltar perto da temporada: em estudos reduziu pela metade as lesões de posterior (van Dyk et al., 2019); o programa de adutor reduziu os problemas de virilha no futebol (Harøy et al., 2019)."],
          ["Faixas de reps", "6–10 nos exercícios principais, para puxar força; 10–15 nos isolados. Para hipertrofia várias faixas funcionam; o que importa é chegar perto da falha."],
          ["Posição alongada", "flexora sentada e tríceps com o braço acima da cabeça cresceram mais que as versões tradicionais (Maeo et al., 2021; 2022)."],
        ]} />
      </Secao>

      <Secao c={c} titulo="aeróbico e perda de gordura">
        <Itens c={c} itens={[
          ["Por que entra", "sem dieta controlada, o gasto vem do movimento. Aeróbico foi o que mais tirou gordura; musculação foi o que mais ganhou massa magra; os dois juntos deram a melhor composição corporal (Willis et al., 2012)."],
          ["Quanto", "bike depois de todo treino: 15 leve (seg) + 30 (ter) + 15 leve (qua) + 30 (qui) + tiros (sex) ≈ 110 min, + 8–10 mil passos por dia — a faixa que realmente mexe no peso e na gordura (Donnelly et al., 2009). O fim de semana, se rolar, é bônus."],
          ["Zona 2", "esforço 4–5/10: dá para conversar em frases, mas não para cantar. Nos tiros de sexta, o forte é 9/10. A partir de 04/01 a quinta vira esteira (corrida intervalada) para chegar em fevereiro adaptado à quadra."],
          ["Atrapalha o ganho de massa?", "não: somar aeróbico à musculação não reduziu hipertrofia nem força máxima (Schumann et al., 2022). Bike atrapalha menos que corrida (Wilson et al., 2012)."],
          ["Sempre depois da musculação", "fazer o aeróbico antes reduziu o ganho de força nas pernas (Eddens et al., 2018)."],
          ["Por que bike", "é a sua preferência e também o que menos atrapalha o ganho de força e massa (Wilson et al., 2012). Depois de perna (seg e qua) ela é curta e leve."],
          ["Comida: o que mais acelera", "sem pesar nada, em ordem de impacto: 1) proteína em toda refeição, 1–2 palmas (~130–170 g/dia; Morton et al., 2018); 2) zero bebida calórica (refri, suco, álcool); 3) prato com metade salada/legumes, ¼ proteína, ¼ arroz e feijão, sem repetir; 4) menos ultraprocessado — com comida ultraprocessada as pessoas comeram ~500 kcal/dia a mais sem perceber (Hall et al., 2019); 5) nada de beliscar entre as refeições; 6) fim de semana: 1 refeição livre, não 2 dias livres. Comece por 2 ou 3."],
          ["Ritmo certo", "~0,5% do peso por semana (~0,4 kg). Mais rápido que ~1% por semana costuma levar músculo e força junto (Garthe et al., 2011; Helms et al., 2014). Confira pela média de 7 dias e pela cintura de domingo: 2 semanas sem cair → mais um item. No polimento (09/03) volta a comer para manter: campeonato com energia."],
        ]} />
      </Secao>

      <Secao c={c} titulo="aquecimento">
        <Itens c={c} itens={[
          ["Geral", "5 min de bike leve para subir a temperatura, sem cansar."],
          ["Dinâmico, não estático", "alongar segurando 60 s ou mais por músculo antes do treino tira um pouco de força; menos de 60 s quase não interfere (Behm et al., 2016)."],
          ["Ombro de quem arremessa", "rotação externa e escápula ~3x/semana reduziram em 28% os problemas de ombro em jogadores de handebol (Andersson et al., 2017). Já está no aquecimento dos treinos."],
          ["Séries de aproximação", "no 1º exercício: 1×10 com ~50% e 1×5 com ~75% da carga antes das séries que valem."],
        ]} />
      </Secao>

      <Secao c={c} titulo="peso e cintura">
        <Itens c={c} itens={[
          ["Alvo", "média semanal estável (ou caindo até ~0,5% por semana), cintura caindo e cargas subindo = recomposição funcionando. Quem perdeu peso devagar ganhou massa magra; quem perdeu rápido, não (Garthe et al., 2011)."],
          ["Cintura", "medir 1x por semana. Peso estável com cintura caindo e cargas subindo é exatamente o que você quer."],
        ]} />
      </Secao>

      <Secao c={c} titulo="referências">
        <ol className="space-y-1.5 list-decimal pl-4">
          {REFERENCIAS.map((r) => <li key={r} className="text-xs" style={{ color: c.muted }}>{r}</li>)}
        </ol>
      </Secao>
    </div>
  );
}

/* ------------------------------------------------------------- timer */

/* UM contexto de áudio para o app todo. O iPhone só deixa tocar som depois
   de um toque na tela (e volta a suspender quando o app sai da frente), então
   cada toque chama desbloquearAudio(). Com a chave do silencioso ligada o
   iPhone não toca nada. */
let AUDIO = null;
function audioCtx() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    if (!AUDIO || AUDIO.state === "closed") AUDIO = new Ctx();
    if (AUDIO.state !== "running") AUDIO.resume().catch(() => {});
    return AUDIO;
  } catch { return null; }
}
function desbloquearAudio() {
  const ac = audioCtx();
  if (!ac || ac.__liberado) return;
  try {
    const src = ac.createBufferSource();
    src.buffer = ac.createBuffer(1, 1, 22050);
    src.connect(ac.destination);
    src.start(0);
    ac.__liberado = true;
  } catch { /* sem áudio */ }
}
function tom(freq, t0, dur, vol = 0.4) {
  const ac = audioCtx();
  if (!ac) return;
  try {
    const o = ac.createOscillator(), g = ac.createGain();
    o.connect(g); g.connect(ac.destination);
    o.type = "sine"; o.frequency.value = freq;
    const t = ac.currentTime + 0.02 + t0;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.start(t);
    o.stop(t + dur + 0.02);
  } catch { /* sem áudio */ }
}
function bip(vezes = 1) {
  for (let i = 0; i < vezes; i++) {
    tom(880, i * 0.5, 0.16);
    tom(1174, i * 0.5 + 0.18, 0.24);
  }
}
/* bike: 3-2-1 grave e curto; troca de etapa = dois tons; tiro = três agudos */
const bipCurto = () => tom(660, 0, 0.12, 0.35);
function bipEtapa(forte) {
  if (forte) [0, 0.15, 0.3].forEach((t) => tom(1320, t, 0.12, 0.5));
  else { tom(880, 0, 0.18); tom(1174, 0.2, 0.3); }
}

function BarraTimer({ c, restante, total, pausado, acabou, alternar, fechar, comPilula }) {
  const size = 40, stroke = 4;
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const off = total ? circ * (1 - Math.min(1, restante / total)) : circ;
  const cor = acabou ? c.ok : c.accent;
  return (
    <div className="fixed left-0 right-0 z-20"
      style={{ bottom: comPilula ? "max(7.5rem, calc(7.5rem + env(safe-area-inset-bottom)))" : "max(4.5rem, calc(4.5rem + env(safe-area-inset-bottom)))" }}>
      <div className="max-w-md mx-auto px-4">
        <div className="rounded-2xl flex items-center gap-3 px-4 py-3"
          style={{ background: c.surface, border: `1.5px solid ${acabou ? c.ok : c.line}`, boxShadow: "0 10px 30px -12px rgba(0,0,0,.4)" }}>
          <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="shrink-0" aria-hidden="true">
            <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={c.surface2} strokeWidth={stroke} />
            <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={cor} strokeWidth={stroke}
              strokeLinecap="round" strokeDasharray={circ} strokeDashoffset={off}
              transform={`rotate(-90 ${size / 2} ${size / 2})`} style={{ transition: "stroke-dashoffset .5s linear" }} />
          </svg>
          <div>
            <div className="text-2xl font-bold tabular-nums leading-none" style={{ color: acabou ? c.ok : c.ink }} aria-live="polite">
              {mmss(restante)}
            </div>
            <div className="text-[11px] uppercase tracking-wide mt-0.5" style={{ color: c.muted, fontFamily: MONO }}>
              {acabou ? "descanso acabou" : pausado ? "pausado" : "descanso"}
            </div>
          </div>
          <div className="flex-1" />
          <button type="button" onClick={acabou ? fechar : alternar} className="px-3 py-2 rounded-xl text-sm font-semibold"
            style={{ background: acabou ? c.accent : c.surface2, color: acabou ? c.accentInk : c.ink }}>
            {acabou ? "Fechar" : pausado ? "Seguir" : "Pausar"}
          </button>
        </div>
      </div>
    </div>
  );
}

/* --------------------------------------------------------------- pílula + abas */

function PilulaSessao({ c, sessao, onClick }) {
  const [, setTick] = useState(0);
  useEffect(() => {
    const iv = setInterval(() => setTick((n) => n + 1), 1000);
    return () => clearInterval(iv);
  }, []);
  const dur = sessao.inicio ? Date.now() - sessao.inicio : 0;
  return (
    <div className="fixed left-0 right-0 z-20"
      style={{ bottom: "max(4.5rem, calc(4.5rem + env(safe-area-inset-bottom)))" }}>
      <div className="max-w-md mx-auto px-4">
        <button type="button" onClick={onClick}
          className="w-full flex items-center gap-3 px-4 py-3 rounded-2xl"
          style={{ background: c.accent, color: c.accentInk, boxShadow: "0 10px 30px -12px rgba(0,0,0,.4)" }}>
          <span className="w-2 h-2 rounded-full animate-pulse" style={{ background: c.accentInk }} />
          <span className="font-semibold">Treino {sessao.treino} em andamento</span>
          <span className="tabular-nums text-sm opacity-80" style={{ fontFamily: MONO }}>{fmtDur(dur)}</span>
          <ArrowRight size={18} className="ml-auto" />
        </button>
      </div>
    </div>
  );
}

function Abas({ c, aba, setAba }) {
  const itens = [
    { id: "treinos", icone: Dumbbell, label: "Hoje" },
    ...(RECURSOS.acorda ? [{ id: "matinal", icone: PersonStanding, label: "Alongar" }] : []),
    { id: "exercicios", icone: Search, label: "Exercícios" },
    { id: "corpo", icone: Scale, label: "Corpo" },
    { id: "mais", icone: MoreHorizontal, label: "Mais", tambem: ["marcos", "guia", "historico"] },
  ];
  return (
    <nav aria-label="Seções do app" className="fixed bottom-0 left-0 right-0 z-30"
      style={{ background: `${c.bg}EB`, borderTop: `1px solid ${c.line}`, backdropFilter: "blur(16px)", WebkitBackdropFilter: "blur(16px)" }}>
      <div className="max-w-md mx-auto grid" style={{ gridTemplateColumns: `repeat(${itens.length}, minmax(0, 1fr))`, paddingBottom: "env(safe-area-inset-bottom)" }}>
        {itens.map((i) => {
          const Icone = i.icone;
          const ativo = aba === i.id || (i.id === "treinos" && aba === "sessao") || i.tambem?.includes(aba);
          return (
            <button type="button" key={i.id} onClick={() => setAba(i.id)} aria-current={ativo ? "page" : undefined}
              className="flex flex-col items-center gap-1 pt-2.5 pb-2" style={{ color: ativo ? c.accent : c.muted }}>
              <Icone size={23} strokeWidth={ativo ? 2.5 : 2} aria-hidden="true" />
              <span className="text-[11px] font-bold">{i.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}

function Vazio({ c, texto, acao, onAcao }) {
  return (
    <div className="px-8 py-16 text-center">
      <p style={{ color: c.muted }}>{texto}</p>
      {acao && (
        <button type="button" onClick={onAcao} className="mt-4 px-5 py-3 rounded-xl font-semibold"
          style={{ background: c.accent, color: c.accentInk }}>{acao}</button>
      )}
    </div>
  );
}
