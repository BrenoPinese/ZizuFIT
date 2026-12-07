import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";
import {
  LineChart, Line, BarChart, Bar, Cell, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from "recharts";
import {
  Dumbbell, History, CalendarDays, Play, Check, Plus, Minus,
  ChevronLeft, ChevronRight, Timer, Sun, Moon, X, Flag, Video, Flame, Info,
  Trash2, ArrowRight, ArrowLeftRight, MoreVertical, Download, Upload, Pencil, Activity,
  Scale, BookOpen, Bike, ChevronDown, MoreHorizontal, Smartphone, SkipForward, Pause, FlaskConical,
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
const THEMES = {
  light: {
    bg: "#F2F2F5", surface: "#FFFFFF", surface2: "#EEEFF2", raised: "#FFFFFF", line: "#E3E4E8",
    ink: "#111215", muted: "#6B6F78", accent: "#EA580C", accentInk: "#FFFFFF",
    pr: "#DC2626", ok: "#16A34A", warn: "#B7791F", grid: "#E6E7EB", biset: "#7C4DDB",
    sombra: "0 1px 2px rgba(16,18,24,.06), 0 8px 24px -12px rgba(16,18,24,.12)",
  },
  dark: {
    bg: "#0B0C0E", surface: "#16181C", surface2: "#202329", raised: "#1B1E23", line: "#2A2E35",
    ink: "#F5F6F7", muted: "#8E949E", accent: "#FF6A1A", accentInk: "#170A02",
    pr: "#F05252", ok: "#3FCF74", warn: "#E8B417", grid: "#24282F", biset: "#A47EF5",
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
const VERSAO_APP = 26;

const SANS = '"Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
const MONO = SANS; /* números: Inter com algarismos tabulares (ver useFonte) */
/* Modo TESTE (v25, ele pediu 06/12/2026): o app inteiro funciona igual, mas
   lê e grava em outra chave. Ao entrar, copia os dados reais de agora; ao
   sair, volta para os dados reais intactos. Troca de modo = recarregar. */
const CHAVE_REAL = "treino:v2";
const CHAVE_TESTE = "treino:teste";
const CHAVE_MODO = "zizufit:modo";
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

/* --------------------------------------------------- programa do Breno
   v14 (07/12/2026) — férias, estética em 1º lugar, pensando no campeonato
   de handebol (19–26/03/2027). Exercícios escolhidos pelo que a pesquisa
   mostra de melhor (posição alongada, máquinas estáveis nos principais,
   unilaterais para a dorsal ESQUERDA menor). 5 treinos de seg a sex, cada
   músculo 2×/semana (Schoenfeld et al., 2016):
   - A Seg · Inferior A (quadríceps)            — perna descansada do fim de semana
   - B Ter · Superior A (peito + costas pesado)
   - C Qua · Inferior B (posterior + glúteo + prevenção: Nórdico)
   - D Qui · Superior B (dorsal unilateral + peito) — sem braço (sexta é braço)
   - E Sex · Ombros + Braços (pump) + Copenhagen · tiros na bike
   Bloco 1 até 27/12 (reps sobrando por semana 3 → 2 → 1–2 → 0–1 nos
   isolados); deload 28/12–03/01; Bloco 2 em 04/01; temporada 01/02;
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

const INICIO_PROGRAMA = "2026-12-07"; /* "última vez" de cada treino só conta a partir daqui (as letras A–E mudaram de significado na v14) */
const PROGRAMA_VERSAO = 14; /* v14 (07/12) = exercícios novos, A–E na ordem da semana (perna na segunda, sexta de ombro + braço), alerta/lado extra/cronômetro por exercício; v13 (01/12) = programa de férias; v8–v12 = programas de novembro */

const STATUS = {
  subir: { label: "pode subir", cor: "ok" },
  manter: { label: "manter", cor: "warn" },
  atencao: { label: "atenção", cor: "pr" },
  novo: { label: "não testado", cor: "muted" },
};

const ALERTA_ESQUERDO = "Comece pelo ESQUERDO · o direito faz as mesmas reps, nunca mais · a última série é SÓ do esquerdo.";
const AVISO_BLOCO = "Bloco 1: siga as reps sobrando da semana. Descida em 2–3 s. Exercício novo: 1ª série de teste.";

const TREINOS_PADRAO = [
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
      { nome: "Barra Fixa", equip: "corpo", series: 3, reps: "6-10", descanso: 120, alvo: 0, status: "novo", alerta: "TESTE: 1ª série no máximo, parando com 1–2 reps sobrando. Deu 5 ou mais → segue. Menos de 5 → troque (⇄) pela Puxada Articulada nas outras séries.", obs: "Pegada pronada um pouco mais aberta que o ombro, sem balanço. Desce até esticar o braço.", alt: [["Puxada Articulada", "anilha"], ["Puxada Frontal na Polia", "placa"]] },
      { nome: "Supino Inclinado com Halteres", equip: "halter", series: 3, reps: "8-10", descanso: 120, alvo: 20, status: "manter", obs: "Banco a 30° (2º furo). Desce até alongar o peito.", alt: [["Supino Inclinado no Smith", "anilha"], ["Crossover de Baixo para Cima", "placa"]] },
      { nome: "Remada Cavalinho", equip: "anilha", series: 3, reps: "8-10", descanso: 120, alvo: 40, status: "manter", obs: "Pegada neutra. Cotovelos para trás, sem embalo do tronco.", alt: [["Remada Baixa no Cabo", "placa"], ["Remada Curvada c/ Halteres", "halter"]] },
      { nome: "Elevação Lateral na Máquina", equip: "placa", series: 3, reps: "12-15", descanso: 90, alvo: 0, status: "manter", biset: 1, obs: "Sobe até a linha do ombro, desce em 2 s.", alt: [["Elevação Lateral com Halteres", "halter"], ["Elevação Lateral no Cabo", "placa"]] },
      { nome: "Tríceps Francês na Polia (corda)", equip: "placa", series: 3, reps: "10-12", descanso: 90, alvo: 25, status: "manter", biset: 1, obs: "Braços acima da cabeça, alonga bem embaixo.", alt: [["Tríceps Francês com Halter", "halter"], ["Tríceps Testa na Polia", "placa"]] },
      { nome: "Rosca na Polia Baixa", equip: "placa", series: 3, reps: "10-12", descanso: 90, alvo: 30, status: "manter", obs: "Cotovelo parado ao lado do corpo.", alt: [["Rosca Direta (Barra W)", "anilha"], ["Rosca Alternada com Halteres", "halter"]] },
    ],
  },
  {
    id: "C", nome: "Inferior B · Posterior + Glúteo", dia: "Quarta", duracao: "~60 min + 15 bike", aquecimento: "infB",
    aviso: AVISO_BLOCO,
    exercicios: [
      { nome: "Stiff com Barra", equip: "anilha", series: 3, reps: "6-10", descanso: 150, alvo: 20, status: "novo", obs: "Quadril para trás, costas neutras, barra rente às pernas.", alt: [["Stiff no Smith", "anilha"], ["Stiff com Halteres", "halter"]] },
      { nome: "Nórdico Assistido", equip: "corpo", series: 3, reps: "6", descanso: 120, alvo: 0, status: "novo", obs: "Pés presos, quadril esticado. Desce o mais devagar que der e use as mãos para voltar.", alt: [["Cadeira Flexora (Sentado)", "placa"], ["Mesa Flexora", "placa"]] },
      { nome: "Hiperextensão 45° (glúteo)", equip: "corpo", series: 3, reps: "10-15", descanso: 90, alvo: 0, status: "novo", obs: "Pés virados para fora, costas de cima arredondadas. Sobe empurrando o quadril no apoio, sem arquear a lombar no topo.", alt: [["Glúteo no Cabo (coice)", "placa"], ["Glúteo na Máquina (coice)", "placa"]] },
      { nome: "Leg Press 45° (pés altos)", equip: "anilha", series: 3, reps: "10-12", descanso: 120, alvo: 60, status: "manter", obs: "Pés altos e afastados: mais glúteo e posterior.", alt: [["Agachamento Sumô com Halter", "halter"], ["Afundo Reverso no Smith", "anilha"]] },
      { nome: "Cadeira Adutora", equip: "placa", series: 3, reps: "12-15", descanso: 75, alvo: 0, status: "manter", biset: 1, alt: [["Adução no Cabo", "placa"], ["Copenhagen (adutor)", "corpo"]] },
      { nome: "Cadeira Abdutora", equip: "placa", series: 3, reps: "15-20", descanso: 75, alvo: 0, status: "manter", biset: 1, alt: [["Abdução no Cabo", "placa"], ["Caminhada Lateral com Elástico", "corpo"]] },
      { nome: "Panturrilha em Pé (máquina)", equip: "placa", series: 4, reps: "10-15", descanso: 75, alvo: 0, status: "manter", biset: 2, obs: "Pausa de 2 s embaixo, alongando.", alt: [["Panturrilha no Smith", "anilha"], ["Panturrilha no Leg Press", "anilha"]] },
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
const RENOMEAR_EXERCICIOS = {
  "Supino Reto na Máquina (Hack)": "Supino Reto com Barra",
};
/* Renomeia só as séries desses dias: em 18/11 e 24/11 ele fez o Afundo
   Reverso no Smith (carga por lado) lançando no card do Búlgaro. */
const RENOMEAR_POR_DATA = [
  { de: "Agachamento Búlgaro", para: "Afundo Reverso no Smith", datas: ["2026-11-18", "2026-11-24"] },
];

/* Histórico importado do chat. Formato: [data, treino, exercício, [[reps, carga], ...]] */
const HISTORICO_IMPORTADO = [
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

const MARCOS_IMPORTADOS = [
  { data: "2026-07-27", tipo: "ciclo", nota: "Início do acompanhamento — split ABCDE ajustado ao handebol" },
  { data: "2026-08-17", tipo: "pr", nota: "Puxada Frontal 55 kg (11 anilhas)" },
  { data: "2026-09-08", tipo: "ciclo", nota: "Novo ciclo — divisão Superior/Inferior baseada em evidência (frequência 2x/semana por grupo muscular)" },
];

/* fotos do corpo a cada 4 semanas, sempre domingo de manhã (mesmo dia da cintura) */
const PROTOCOLO_FOTOS = "De manhã, em jejum, depois do banheiro. Mesmo lugar e mesma luz, celular em pé na altura do umbigo a 2–2,5 m, timer de 10 s, sem camisa, relaxado: frente, frente abrindo a dorsal, lado direito, costas, costas abrindo a dorsal. Salvar em ZIZUFIT › fotos-corpo › pasta da data.";
/* marcos do programa atual — entram na migração (substituem marcos de revisão antigos) */
const MARCOS_PROGRAMA = [
  { data: "2026-10-26", tipo: "ciclo", nota: "Programa v5 — hipertrofia e força. Seg e qua essenciais (corpo todo); ter, qui e sex complementam." },
  { data: "2026-11-09", tipo: "ciclo", nota: "Programa v6 — recomposição. Seg/qua/sex corpo todo (~55 min) + 20–25 min de aeróbico zona 2; fim de semana: aeróbico longo e reposição. Prevenção para a quadra: saltos, nórdico, Copenhagen." },
  { data: "2026-11-10", tipo: "ciclo", nota: "Academia de segunda a sexta: A, B e C (seg/qua/sex) essenciais; D e E (ter/qui) extras; sábado e domingo opcionais. Bi-sets com um descanso por rodada; bike depois de todo treino." },
  { data: "2026-11-14", tipo: "revisao", nota: "Reformular o programa inteiro com o Claude (não está do jeito que o Breno quer) — exportar backup antes." },
  { data: "2026-11-28", tipo: "revisao", nota: "Férias da faculdade (sem handebol até o ano que vem) — exportar backup e pedir ao Claude o plano de férias." },
  { data: "2026-12-01", tipo: "ciclo", nota: "Férias · Bloco 1 (hipertrofia, estética): 5 treinos — Sup A · Inf A · Ombros + Braços · Sup B · Inf B. Cada músculo 2×/semana, bike zona 2 depois de todo treino e tiros na quarta. RIR 3 → 0–1 em 4 semanas." },
  { data: "2026-12-07", tipo: "ciclo", nota: "Programa v14: exercícios novos, perna na segunda, sexta de ombro + braço, +1 série só do lado esquerdo na dorsal, rotina Acorda toda manhã. Fotos base do corpo tiradas hoje." },
  { data: "2026-12-28", tipo: "deload", nota: "Deload das festas (28/12–03/01): metade das séries, mesma carga." },
  { data: "2027-01-03", tipo: "fotos", nota: `Fotos do corpo #2 (4 semanas). ${PROTOCOLO_FOTOS}` },
  { data: "2027-01-04", tipo: "revisao", nota: "Montar o Bloco 2 com o Claude (hipertrofia pesada + saltos, esteira na quinta, tiros de handebol) — exportar backup e mandar as fotos de 03/01 antes." },
  { data: "2027-01-31", tipo: "fotos", nota: `Fotos do corpo #3 (fim do Bloco 2). ${PROTOCOLO_FOTOS}` },
  { data: "2027-02-01", tipo: "revisao", nota: "Volta das aulas e do handebol: treino de temporada (4×/semana) — refazer com o Claude." },
  { data: "2027-02-28", tipo: "fotos", nota: `Fotos do corpo #4 (antes do polimento). ${PROTOCOLO_FOTOS}` },
  { data: "2027-03-09", tipo: "deload", nota: "Polimento para o campeonato: séries −40–50%, carga mantida." },
  { data: "2027-03-19", tipo: "ciclo", nota: "Campeonato de handebol (19–26/03)." },
];
const MARCOS_REMOVIDOS = ["2026-10-27", "2026-10-19", "2026-12-07", "2026-12-14", "2026-12-29"];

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
/* muda campos de exercícios pelo nome, só na semana: { "Nórdico Assistido": { series: 2, reps: "4" } } */
const ajustarTreino = (id, mudancas) => ({
  exercicios: TREINOS_PADRAO.find((t) => t.id === id).exercicios
    .map((e) => (mudancas[e.nome] ? { ...e, ...mudancas[e.nome] } : e)),
});
/* deload: metade das séries (arredonda para cima), mesma carga; o lado extra continua */
const metadeDasSeries = (id, mudancas = {}) => ({
  exercicios: TREINOS_PADRAO.find((t) => t.id === id).exercicios.map((e) => {
    const base = e.ladoExtra ? e.series - 1 : e.series;
    return { ...e, series: Math.ceil(base / 2) + (e.ladoExtra ? 1 : 0), ...(mudancas[e.nome] || {}) };
  }),
});
const COPENHAGEN_JOELHO = { alerta: "Nesta semana: JOELHO no banco (versão mais fácil).", obs: "Quadril alto, corpo reto da cabeça ao joelho." };
const SEMANAS_ESPECIAIS = [
  {
    inicio: "2026-12-28", fim: "2027-01-03",
    /* deload das festas (Ano Novo na quinta): metade das séries, mesma
       carga, 2–3 reps sobrando. 3 treinos já fecham a semana. Sem tiros. */
    meta: 3,
    cardio: { 5: { tipo: "bike", min: 20, nota: "leve · deload" } },
    nota: "Deload + festas: metade das séries, mesma carga, 2–3 reps sobrando. 3 treinos já fecham a semana. Domingo (03/01) tem fotos do corpo.",
    avisos: {
      A: "Deload: metade das séries, mesma carga, 2–3 reps sobrando.",
      B: "Deload: metade das séries, mesma carga, 2–3 reps sobrando. Barra fixa: repita o teste.",
      C: "Deload: metade das séries, mesma carga, 2–3 reps sobrando.",
      D: "Deload: metade das séries, mesma carga. Comece pelo esquerdo.",
      E: "Deload: metade das séries, mesma carga. Sem tiros hoje: bike leve.",
    },
    trocas: {
      A: metadeDasSeries("A"),
      B: metadeDasSeries("B"),
      C: metadeDasSeries("C", { "Nórdico Assistido": { series: 2, reps: "4" } }),
      D: metadeDasSeries("D"),
      E: metadeDasSeries("E", { "Copenhagen (adutor)": { series: 1, reps: "15-20 s cada lado", tempo: { seg: 15, lados: 2 } } }),
    },
  },
  {
    inicio: "2026-12-21", fim: "2026-12-27",
    /* semana 4 do Bloco 1: a mais dura antes do deload. Natal na sexta. */
    cardio: { 5: { tipo: "bike", min: 26, tiros: 8, nota: NOTA_TIROS_8 } },
    nota: "Semana 4 (a mais dura): compostos com 1 rep sobrando, isolados 0–1. Natal na sexta: se não der, faça o treino no sábado ou pule — não é dívida.",
    avisos: {
      A: "Semana 4: compostos 1 rep sobrando, isolados 0–1.",
      B: "Semana 4: compostos 1 rep sobrando, isolados 0–1. +1 série na Elevação Lateral.",
      C: "Semana 4: compostos 1 rep sobrando, isolados 0–1. Nórdico 3×5.",
      D: "Semana 4: compostos 1 rep sobrando, isolados 0–1. +1 série na Elevação Lateral.",
      E: "Semana 4: isolados 0–1 rep sobrando. Copenhagen agora com o PÉ no banco. Depois, 8 tiros.",
    },
    trocas: {
      B: ajustarTreino("B", { "Elevação Lateral na Máquina": { series: 4 } }),
      C: ajustarTreino("C", { "Nórdico Assistido": { series: 3, reps: "5" } }),
      D: ajustarTreino("D", { "Elevação Lateral com Halteres": { series: 4 } }),
      E: ajustarTreino("E", { "Copenhagen (adutor)": { alerta: "Agora com o PÉ no banco (mais difícil): volte para 15–20 s.", reps: "15-20 s cada lado", tempo: { seg: 15, lados: 2 } } }),
    },
  },
  {
    inicio: "2026-12-14", fim: "2026-12-20",
    /* semana 3 do Bloco 1: ordem normal da semana (A seg … E sex). */
    nota: "Semana 3: 1–2 reps sobrando. +1 série na Elevação Lateral (terça e quinta). Nórdico 2×5.",
    avisos: {
      A: "Semana 3: 1–2 reps sobrando.",
      B: "Semana 3: 1–2 reps sobrando. +1 série na Elevação Lateral. Barra fixa: repita o teste.",
      C: "Semana 3: 1–2 reps sobrando. Nórdico 2×5.",
      D: "Semana 3: 1–2 reps sobrando. +1 série na Elevação Lateral.",
      E: "Semana 3: 1–2 reps sobrando. Copenhagen ainda com o JOELHO no banco. Depois, tiros na bike.",
    },
    trocas: {
      B: ajustarTreino("B", { "Elevação Lateral na Máquina": { series: 4 } }),
      C: ajustarTreino("C", { "Nórdico Assistido": { series: 2, reps: "5" } }),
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
      C: ajustarTreino("C", { "Nórdico Assistido": { series: 2, reps: "4" } }),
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

const TIPOS_MARCO = [
  { id: "ciclo", label: "Novo ciclo", cor: "#1E5BC6" },
  { id: "deload", label: "Deload", cor: "#E8B417" },
  { id: "pr", label: "PR", cor: "#D42D2D" },
  { id: "revisao", label: "Revisão do treino", cor: "#8A63D2" },
  { id: "fotos", label: "Fotos do corpo", cor: "#0E9F9A" },
];

/* Aquecimento: geral curto (temperatura) + dinâmico + séries de aproximação.
   Alongamento estático longo (≥60 s por músculo) antes do treino tira um
   pouco de força (Behm et al., 2016), então fica de fora. O bloco de ombro
   segue a ideia do programa OSTRC, que reduziu problemas de ombro em
   jogadores de handebol (Andersson et al., 2017). */
const AQUECIMENTOS = {
  supA: {
    titulo: "Aquecimento · supino + barra fixa", duracao: "~10 min",
    itens: [
      { nome: "Bike leve", detalhe: "5 min em ritmo de conversa" },
      { nome: "Ombro", detalhe: "Rotação externa no cabo leve, 1×15 por braço + face pull leve, 1×10" },
      { nome: "Escápula", detalhe: "Pendurado na barra fixa: 5 vezes desce e sobe só os ombros, braço reto" },
      { nome: "Aproximação", detalhe: "Supino: barra vazia ×10, depois ~75% da carga ×5. Barra fixa: 1×3 fácil." },
    ],
  },
  infA: {
    titulo: "Aquecimento · hack + leg press", duracao: "~10 min",
    itens: [
      { nome: "Bike leve", detalhe: "5 min em ritmo de conversa" },
      { nome: "Quadril e tornozelo", detalhe: "10 agachamentos sem peso + 5 afundos com giro de tronco por perna + 10 balanços de perna (frente e lado)" },
      { nome: "Aproximação", detalhe: "Hack: 1×8 só com o carrinho, 1×5 com ~75% e 1×2 com ~90% da carga. Leg press: 1×8 com ~60%." },
    ],
  },
  ombros: {
    titulo: "Aquecimento · ombro + cotovelo", duracao: "~7 min",
    itens: [
      { nome: "Bike leve", detalhe: "4–5 min em ritmo de conversa" },
      { nome: "Ombro", detalhe: "Rotação externa no cabo leve, 1×15 por braço + crucifixo invertido bem leve, 1×15" },
      { nome: "Aproximação", detalhe: "Desenvolvimento: 1×10 com ~50% e 1×5 com ~75% da carga" },
    ],
  },
  supB: {
    titulo: "Aquecimento · dorsal + peito", duracao: "~8 min",
    itens: [
      { nome: "Bike leve", detalhe: "4–5 min em ritmo de conversa" },
      { nome: "Ombro e escápula", detalhe: "Rotação externa no cabo leve, 1×15 por braço + 10 pullovers bem leves no cabo" },
      { nome: "Aproximação", detalhe: "Puxada unilateral: 1×10 leve por lado, esquerdo primeiro. Inclinado articulado: 1×10 com ~50%." },
    ],
  },
  infB: {
    titulo: "Aquecimento · posterior + glúteo", duracao: "~10 min",
    itens: [
      { nome: "Bike leve", detalhe: "5 min em ritmo de conversa" },
      { nome: "Posterior e quadril", detalhe: "10 balanços de perna para a frente + 8 “bom dia” sem peso (costas retas) + 10 pontes de glúteo" },
      { nome: "Adutor", detalhe: "5 afundos laterais por lado" },
      { nome: "Aproximação", detalhe: "Stiff: barra vazia ×8 e ~75% ×5. Nórdico: 2 descidas curtas, só até a metade." },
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
const CARDIO_POR_DIA = {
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
  aquec: { nome: "Aquecimento", dica: "leve · esforço 3/10", leve: true },
  z2: { nome: "Zona 2", dica: "esforço 4–5/10 · dá para falar frases inteiras" },
  tiro: { nome: "Tiro", dica: "esforço 9/10 · tudo, cadência alta", forte: true },
  recup: { nome: "Recupera", dica: "esforço 2–3/10 · pedala solto", leve: true },
  calma: { nome: "Volta à calma", dica: "esforço 3/10 · baixa a carga", leve: true },
  continuo: { nome: "Caminhada", dica: "passo rápido · esforço 4–5/10" },
};
const corEtapaBike = (tipo, c) => (ETAPAS_BIKE[tipo]?.forte ? c.pr : ETAPAS_BIKE[tipo]?.leve ? "#3B82F6" : c.ok);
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

/* troca feita na hora, só neste treino: `sessao.trocas` = { nomeOriginal: { nome, equip } }.
   O exercício novo herda séries/reps/descanso/bi-set do original; as séries são
   gravadas com o nome novo, então o histórico e a carga anterior ficam certos. */
function aplicarTrocasSessao(lista, sessao) {
  const trocas = sessao?.trocas;
  if (!trocas || !Object.keys(trocas).length) return lista;
  return lista.map((t) => (t.id !== sessao.treino ? t : {
    ...t,
    exercicios: t.exercicios.map((e) => (trocas[e.nome]
      ? {
          ...e, nome: trocas[e.nome].nome, equip: trocas[e.nome].equip, alvo: 0, status: "novo", obs: "", original: e.nome,
          alerta: undefined, tempo: undefined, /* aviso e cronômetro eram do exercício original */
          ...(e.ladoExtra && !/unilateral|serrote/i.test(trocas[e.nome].nome)
            ? { ladoExtra: undefined, series: e.series - 1 } : {}),
        }
      : e)),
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
const nomeCurto = (n) => {
  const p = (n.replace(/\s*\(.*?\)/g, "").trim() || n).split(" ");
  return p.slice(0, LIGACOES.has((p[1] || "").toLowerCase()) ? 3 : 2).join(" ");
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
  const p = tipoCarga(ex) === "placa" ? PLACA_KG : 1;
  const prox = dir > 0 ? Math.floor(v / p + 1e-9) * p + p : Math.ceil(v / p - 1e-9) * p - p;
  return Math.max(0, Number(prox.toFixed(2)));
}

/* arredonda uma carga para o que existe no equipamento */
function arredondaCarga(ex, kg) {
  const v = Number(kg) || 0;
  if (tipoCarga(ex) === "halter") {
    return HALTERES.reduce((m, h) => (Math.abs(h - v) < Math.abs(m - v) ? h : m), HALTERES[0]);
  }
  const p = tipoCarga(ex) === "placa" ? PLACA_KG : 1;
  return Math.max(0, Math.round(v / p) * p);
}

const fmtKg = (kg) => String(Number(Number(kg).toFixed(2))).replace(".", ",");
const placasDe = (kg) => Math.round((Number(kg) || 0) / PLACA_KG);

/* texto do próximo salto, ex.: "+1 placa (55 kg)" */
function textoSalto(ex, kg) {
  const prox = proximaCarga(ex, kg, 1);
  switch (tipoCarga(ex)) {
    case "placa": return `+1 placa (${fmtKg(prox)} kg · ${placasDe(prox)} placas)`;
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

/* sugestão de progressão a partir da última sessão registrada */
function sugestaoProgressao(ex, anterior) {
  const [lo, hi] = parseFaixa(ex.reps);
  if (ex.tempo || !anterior || !hi || !anterior.repsArr?.length) return null; /* por tempo: a progressão está no aviso da semana */
  const completou = anterior.repsArr.length >= ex.series;
  const todasNoTeto = completou && anterior.repsArr.every((r) => r >= hi);
  const falhou = anterior.repsArr.some((r) => r < lo);
  if (todasNoTeto) {
    const atual = Number(anterior.carga) || 0;
    const salto = proximaCarga(ex, atual, 1) - atual;
    const grande = atual > 0 && salto / atual > 0.1 && tipoCarga(ex) !== "anilha";
    return {
      tom: "ok",
      txt: `Fechou ${hi} em todas as séries — hoje: ${textoSalto(ex, atual)}.` +
        (grande ? ` Se o salto pesar demais (é ~${Math.round((salto / atual) * 100)}%), fique na carga e faça ${hi + 2} reps antes de subir.` : ""),
    };
  }
  if (falhou) return { tom: "pr", txt: `Última vez ficou abaixo de ${lo} rep — repita a carga e ganhe as repetições.` };
  return { tom: "muted", txt: `Faixa ${lo}–${hi}. Sobe a carga só quando fechar todas no teto.` };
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
    ...(d.marcos || []).filter((m) => !MARCOS_REMOVIDOS.includes(m.data) && !datasNovas.has(m.data)),
    ...MARCOS_PROGRAMA,
  ];
  const series = (d.series || []).map((s) => {
    const r = RENOMEAR_POR_DATA.find((x) => x.de === s.exercicio && x.datas.includes(diaLocal(s.data)));
    if (r) return { ...s, exercicio: r.para };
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
    l.href = "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap";
    document.head.appendChild(l);
    const st = document.createElement("style");
    st.textContent = `body{font-feature-settings:"tnum" 1,"cv11" 1;-webkit-font-smoothing:antialiased;-moz-osx-font-smoothing:grayscale}
      button,input{-webkit-tap-highlight-color:transparent}
      .sem-barra::-webkit-scrollbar{display:none}.sem-barra{scrollbar-width:none}`;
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

export default function AppTreino() {
  useFonte();
  const sistemaEscuro = useSistemaEscuro();
  const [modoTema, setModoTema] = useState("auto"); // auto (segue o celular) | light | dark
  const [corDestaque, setCorDestaque] = useState("laranja");
  const [aba, setAba] = useState("treinos");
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
  const [descanso, setDescanso] = useState(90);
  const [sessao, setSessao] = useState(null); // { treino, exercicio, inicio, aquecido?, trocas? }
  const treinosSessao = aplicarTrocasSessao(treinos, sessao); /* com a troca feita na hora */
  const [aviso, setAviso] = useState(null);
  const [treinoFinalizado, setTreinoFinalizado] = useState(null);
  const importInput = useRef(null);

  const tema = modoTema === "auto" ? (sistemaEscuro ? "dark" : "light") : modoTema;
  const c = useMemo(() => {
    const cor = (CORES_DESTAQUE[corDestaque] || CORES_DESTAQUE.laranja)[tema];
    return { ...THEMES[tema], ...cor, accentSoft: `${cor.accent}22` };
  }, [tema, corDestaque]);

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
        if (d.migrou) mostrarAviso("Programa novo carregado — seu histórico foi mantido.", 6000);
        setDescanso(d.descanso ?? 90);
        /* v15: o tema antigo (claro/escuro fixo) é ignorado — agora segue o celular */
        if (d.modoTema) setModoTema(d.modoTema);
        if (d.corDestaque && CORES_DESTAQUE[d.corDestaque]) setCorDestaque(d.corDestaque);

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
      } else {
        setSeries(semear());
        setMarcos([...MARCOS_IMPORTADOS, ...MARCOS_PROGRAMA]);
        mostrarAviso("Primeira vez neste aparelho: toque em ⋮ → Importar backup para trazer seu histórico.", 8000);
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
      programaVersao: PROGRAMA_VERSAO,
      treinos: treinosSalvos, series, marcos, conclusoes, pesos, cardios, matinal, descanso, sessao, modoTema, corDestaque,
      fimEm, pausadoEm, totalDescanso, bike,
    });
    setSemPersistencia(!ok);
    if (ok) setUltimoSalvo(Date.now());
  }, [treinosSalvos, series, marcos, conclusoes, pesos, cardios, matinal, descanso, sessao, modoTema, corDestaque, fimEm, pausadoEm, totalDescanso, bike]);

  useEffect(() => { if (!carregando) salvar(); }, [series, marcos, conclusoes, pesos, cardios, matinal, descanso, sessao, modoTema, corDestaque, treinosSalvos, fimEm, pausadoEm, bike, carregando]); // eslint-disable-line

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
    if (par && feitas(par.nome) < par.series && feitas(par.nome) < nSerie) {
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

  /* troca o exercício só neste treino; as séries de hoje já lançadas no card vão junto.
     nome = null desfaz a troca e devolve as séries ao original. */
  const trocarExercicio = (original, atual, nome, equip) => {
    const destino = nome || original;
    setSeries((a) => a.map((s) => (s.exercicio === atual && s.treino === sessao.treino && diaLocal(s.data) === hoje()
      ? { ...s, exercicio: destino } : s)));
    setSessao((s) => {
      const trocas = { ...(s.trocas || {}) };
      if (nome) trocas[original] = { nome, equip };
      else delete trocas[original];
      return { ...s, trocas, exercicio: destino };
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
    const volume = doDia.reduce((n, s) => n + (Number(s.carga) || 0) * (Number(s.reps) || 0), 0);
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
    return { feitos: diasUteis, meta: semanaEspecial()?.meta || 5, dias, inicio, treinosFeitos, handebol, essenciaisFeitos, essenciaisMeta: essenciais.length };
  }, [series, conclusoes, cardios, treinos]);

  const exportarDados = () => {
    try {
      const payload = JSON.stringify({
        v: 8, programaVersao: PROGRAMA_VERSAO, exportado: new Date().toISOString(),
        treinos: treinosSalvos, series, marcos, conclusoes, pesos, cardios, matinal, descanso, modoTema, corDestaque,
      }, null, 2);
      const blob = new Blob([payload], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `zizufit-${MODO_TESTE ? "TESTE" : "backup"}-${hoje()}.json`;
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
        if (!bruto || (!bruto.series && !bruto.conclusoes)) throw new Error("formato");
        const d = migrarPrograma(bruto);
        if (d.treinos?.length) setTreinos(d.treinos);
        if (d.series) setSeries(d.series);
        if (d.marcos) setMarcos(d.marcos);
        if (d.conclusoes) setConclusoes(d.conclusoes);
        if (d.pesos) setPesos(d.pesos);
        if (d.cardios) setCardios(d.cardios);
        if (d.matinal) setMatinal(d.matinal);
        if (d.descanso != null) setDescanso(d.descanso);
        if (d.modoTema) setModoTema(d.modoTema);
        if (d.corDestaque && CORES_DESTAQUE[d.corDestaque]) setCorDestaque(d.corDestaque);
        mostrarAviso(d.migrou
          ? "Backup importado e programa novo aplicado — histórico mantido."
          : "Backup importado.", 6000);
      } catch {
        mostrarAviso("Arquivo inválido — esperava um backup .json do ZizuFIT.");
      }
    };
    fr.readAsText(file);
  };

  if (carregando) {
    return (
      <div className="flex items-center justify-center h-96"
        style={{ background: c.bg, color: c.muted, fontFamily: SANS }}>
        Carregando seus treinos…
      </div>
    );
  }

  const emSessao = aba === "sessao" && !!sessao;
  const emBike = aba === "bike" && !!bike;
  const emMatinal = aba === "matinal";
  const emFoco = emSessao || emBike || emMatinal;
  const bikeNaPilula = !!bike && !!bike.inicio && !bike.fim && !emFoco;
  const timer = fimEm > 0 ? {
    restante, total: totalDescanso, pausado: !!pausadoEm, acabou: restante <= 0,
    alternar: alternarDescanso, mais: () => maisDescanso(15), fechar: fecharDescanso,
  } : null;
  const TITULOS = { treinos: "Hoje", historico: "Histórico", corpo: "Corpo", mais: "Mais", marcos: "Marcos", guia: "Guia" };

  return (
    <div style={{ background: c.bg, color: c.ink, fontFamily: SANS, minHeight: "100dvh" }}>
      <input ref={importInput} type="file" accept="application/json,.json" hidden
        onChange={(e) => { importarDados(e.target.files?.[0]); e.target.value = ""; }} />

      <div className={`max-w-md mx-auto ${emFoco ? "pb-64" : "pb-40"}`}>
        {!emFoco && (
          <Topo c={c} titulo={TITULOS[aba] || "Hoje"} progresso={progressoSemanal}
            voltar={aba === "marcos" || aba === "guia" ? () => setAba("mais") : null} />
        )}

        {semPersistencia && (
          <div className="mx-4 mb-3 px-3 py-2.5 rounded-xl text-sm font-medium" style={{ background: c.pr, color: "#fff" }}>
            Não estou conseguindo salvar neste dispositivo. Vá em Mais →{" "}
            <b>Exportar backup</b> agora e evite recarregar a página.
          </div>
        )}

        {aba === "treinos" && (
          <TelaTreinos c={c} treinos={treinos} ultimaVez={ultimaVez} sessao={sessao}
            progresso={progressoSemanal} iniciar={iniciarTreino} continuar={() => setAba("sessao")}
            toggleHandebol={toggleHandebol} conclusoes={conclusoes}
            cardios={cardios} registrarCardio={registrarCardio} removerCardio={removerCardio}
            bike={bike} abrirBike={abrirBike} marcos={marcos}
            matinalFeitos={matinal[hoje()] || []} abrirMatinal={() => setAba("matinal")} />
        )}

        {aba === "matinal" && (
          <TelaMatinal c={c} feitos={matinal[hoje()] || []} marcar={marcarMatinal}
            sair={() => setAba(sessao ? "sessao" : "treinos")} />
        )}

        {aba === "sessao" && (
          sessao
            ? <TelaSessao c={c} sessao={sessao} setSessao={setSessao} treinos={treinosSessao} trocar={trocarExercicio}
                series={series} registrar={registrarSerie} encerrar={encerrarSessao}
                removerSerie={removerSerie} editarSerie={editarSerie} onExportar={exportarDados}
                cardios={cardios} registrarCardio={registrarCardio} removerCardio={removerCardio}
                bike={bike} abrirBike={abrirBike}
                timer={timer} sair={() => setAba("treinos")} />
            : <Vazio c={c} texto="Nenhum treino em andamento." acao="Escolher treino" onAcao={() => setAba("treinos")} />
        )}

        {aba === "bike" && (
          bike
            ? <TelaBike c={c} bike={bike} alternar={alternarBike}
                pular={pularEtapaBike} maisMinuto={maisMinutoBike} encerrar={() => concluirBike(true)}
                dado={dadoBike} fechar={fecharBike} sair={() => setAba(sessao ? "sessao" : "treinos")} />
            : <Vazio c={c} texto="Nenhuma bike em andamento." acao="Voltar para Hoje" onAcao={() => setAba("treinos")} />
        )}

        {aba === "historico" && <TelaHistorico c={c} series={series} treinos={treinos} />}
        {aba === "corpo" && <TelaCorpo c={c} pesos={pesos} setPesos={setPesos} />}
        {aba === "mais" && (
          <TelaMais c={c} modoTema={modoTema} setModoTema={setModoTema}
            corDestaque={corDestaque} setCorDestaque={setCorDestaque} tema={tema}
            descanso={descanso} setDescanso={setDescanso} ultimoSalvo={ultimoSalvo}
            onExportar={exportarDados} onImportar={() => importInput.current?.click()} abrir={setAba} />
        )}
        {aba === "marcos" && <TelaMarcos c={c} marcos={marcos} setMarcos={setMarcos} />}
        {aba === "guia" && <TelaGuia c={c} treinos={treinos} />}
      </div>

      {aviso && (
        <div className="fixed left-0 right-0 z-50 pointer-events-none"
          style={{ top: emFoco ? "calc(max(0.5rem, env(safe-area-inset-top)) + 3.6rem)" : "max(0.75rem, env(safe-area-inset-top))" }}>
          <div className="max-w-md mx-auto px-4">
            <div className="px-4 py-3 rounded-2xl text-sm font-medium"
              style={{ background: c.ink, color: c.bg, boxShadow: "0 12px 30px -10px rgba(0,0,0,.45)" }}>{aviso}</div>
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
        <ModalFinalizado c={c} info={treinoFinalizado}
          cardio={() => { setTreinoFinalizado(null); abrirBike(); }}
          fechar={() => { setTreinoFinalizado(null); setAba("historico"); }} />
      )}

      {!emFoco && <Abas c={c} aba={aba} setAba={setAba} />}

      {/* moldura roxa em todas as telas: deixa claro que nada aqui vale */}
      {MODO_TESTE && (
        <div className="fixed inset-0 pointer-events-none" style={{ zIndex: 70, boxShadow: `inset 0 0 0 3px ${COR_TESTE}` }} />
      )}
    </div>
  );
}

/* ---------------------------------------------------------------- topo */

function AnelSemana({ c, feitos, meta, size = 20, stroke = 3 }) {
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const off = circ * (1 - Math.min(1, feitos / meta));
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={c.surface2} strokeWidth={stroke} />
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={c.ok} strokeWidth={stroke}
        strokeLinecap="round" strokeDasharray={circ} strokeDashoffset={off}
        transform={`rotate(-90 ${size / 2} ${size / 2})`} />
    </svg>
  );
}

const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

function Topo({ c, titulo, progresso, voltar }) {
  const agora = new Date();
  const dataTxt = `${NOME_DIA[agora.getDay()]}, ${agora.getDate()} ${MESES[agora.getMonth()]}`;
  return (
    <header className="flex items-end justify-between px-4 pb-4"
      style={{ paddingTop: "max(1.25rem, env(safe-area-inset-top))" }}>
      <div className="min-w-0">
        {voltar ? (
          <button type="button" onClick={voltar} className="flex items-center gap-0.5 -ml-1 text-sm font-semibold" style={{ color: c.accent }}>
            <ChevronLeft size={18} /> Mais
          </button>
        ) : (
          <div className="text-[13px] font-semibold flex items-center gap-1.5" style={{ color: c.muted }}>
            <span><span style={{ color: c.accent }}>ZizuFIT</span> · {dataTxt}</span>
            {MODO_TESTE && (
              <span className="px-1.5 py-0.5 rounded-md text-[10px] font-extrabold tracking-wider" style={{ background: COR_TESTE, color: "#fff" }}>TESTE</span>
            )}
          </div>
        )}
        <h1 className="text-[32px] font-extrabold tracking-tight leading-none mt-1.5">{titulo}</h1>
      </div>
      <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-full shrink-0" style={{ background: c.surface2 }}
        title="Dias treinados na semana (seg–sex)">
        <AnelSemana c={c} feitos={progresso.feitos} meta={progresso.meta} />
        <span className="text-xs font-bold">{progresso.feitos}/{progresso.meta}</span>
      </div>
    </header>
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

function TelaTreinos({ c, treinos, ultimaVez, iniciar, sessao, continuar, progresso, toggleHandebol, conclusoes, cardios, registrarCardio, removerCardio, bike, abrirBike, marcos = [], matinalFeitos = [], abrirMatinal }) {
  const treinoDeHoje = treinoDoDia(treinos, progresso.treinosFeitos);
  /* fim de semana é opcional: só lembra, sem cobrar, se faltou um essencial */
  const dowHoje = dowDe(hoje());
  const fimDeSemana = dowHoje === 6 || dowHoje === 0;
  const faltou = fimDeSemana ? treinos.find((t) => !t.extra && !progresso.treinosFeitos.has(t.id)) || null : null;
  const essenciais = treinos.filter((t) => !t.extra);
  const extras = treinos.filter((t) => t.extra && !t.opcional);
  const opcionais = treinos.filter((t) => t.opcional);
  const handebol = handebolDaSemana();
  const diaDeHandebol = ehDiaDeHandebol();
  const especial = semanaEspecial();
  const handebolHoje = conclusoes.some((x) => x.data === hoje() && x.treino === "handebol");

  const avisos = [
    hoje() < RETORNO.inicio && { cor: c.accent, icone: CalendarDays, txt: `O programa novo começa na segunda, ${dataBR(RETORNO.inicio).slice(0, 5)}, com a semana de retorno (~90% das cargas).` },
    naSemanaDeRetorno() && { cor: c.warn, icone: Info, txt: RETORNO.txt },
    ...marcosDoAviso(marcos).map((m) => ({ cor: (TIPOS_MARCO.find((x) => x.id === m.tipo) || TIPOS_MARCO[0]).cor, icone: Flag, txt: m.txt })),
    especial?.nota && { cor: c.accent, icone: CalendarDays, txt: especial.nota },
  ].filter(Boolean);

  const t = treinoDeHoje;
  const feitoHoje = t && progresso.treinosFeitos.has(t.id);
  const tag = t ? (t.opcional ? "opcional" : t.extra ? "extra" : "essencial") : null;
  const sessaoDeOutro = sessao && t && sessao.treino !== t.id;

  return (
    <div className="px-4 space-y-4">
      {avisos.map((a, i) => <Aviso key={i} c={c} texto={a.txt} cor={a.cor} icone={a.icone} />)}

      <CardAcorda c={c} feitos={matinalFeitos} abrir={abrirMatinal} />

      {/* ---------- herói: o treino de hoje ---------- */}
      <section className="rounded-3xl overflow-hidden" style={{ background: c.surface, boxShadow: c.sombra }}>
        <div className="p-5">
          {t ? (
            <>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wide" style={{ color: feitoHoje ? c.ok : c.accent }}>
                  {feitoHoje ? "Feito hoje" : t.opcional ? "Hoje · se tiver vontade" : "Treino de hoje"}
                </span>
                <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold"
                  style={{ background: tag === "essencial" ? c.accentSoft : c.surface2, color: tag === "essencial" ? c.accent : c.muted }}>
                  {tag}
                </span>
              </div>
              <h2 className="text-[34px] font-extrabold tracking-tight leading-none mt-2">Treino {t.id}</h2>
              <p className="text-base mt-1.5 leading-snug" style={{ color: c.muted }}>{subtituloTreino(t)}</p>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-3 text-sm font-medium">
                <span className="flex items-center gap-1.5"><Dumbbell size={15} style={{ color: c.muted }} /> {t.exercicios.length} exercícios</span>
                {t.duracao && <span className="flex items-center gap-1.5"><Timer size={15} style={{ color: c.muted }} /> {t.duracao.split("+")[0].trim()}</span>}
                {diaDeHandebol && <span style={{ color: c.warn }}>handebol {handebol.hora}</span>}
              </div>

              {sessao && !sessaoDeOutro ? (
                <button type="button" onClick={continuar}
                  className="w-full mt-5 py-4 rounded-2xl font-bold text-lg flex items-center justify-center gap-2"
                  style={{ background: c.accent, color: c.accentInk }}>
                  Continuar treino <ArrowRight size={20} />
                </button>
              ) : feitoHoje ? (
                <div className="w-full mt-5 py-3.5 rounded-2xl font-semibold flex items-center justify-center gap-2"
                  style={{ background: `${c.ok}1F`, color: c.ok }}>
                  <Check size={20} /> Treino {t.id} concluído
                </div>
              ) : (
                <button type="button" onClick={() => iniciar(t)}
                  className="w-full mt-5 py-4 rounded-2xl font-bold text-lg flex items-center justify-center gap-2"
                  style={{ background: t.opcional ? c.surface2 : c.accent, color: t.opcional ? c.ink : c.accentInk }}>
                  <Play size={20} fill="currentColor" /> Começar treino
                </button>
              )}
              {faltou && !feitoHoje && (
                <button type="button" onClick={() => iniciar(faltou)} className="w-full mt-2 py-2 text-sm font-medium" style={{ color: c.muted }}>
                  O {faltou.id} não saiu esta semana — <u style={{ color: c.ink }}>fazer o {faltou.id} hoje</u>
                </button>
              )}
            </>
          ) : (
            <>
              <span className="text-xs font-bold uppercase tracking-wide" style={{ color: diaDeHandebol ? c.warn : c.muted }}>Hoje</span>
              <h2 className="text-[30px] font-extrabold tracking-tight leading-none mt-2">{diaDeHandebol ? "Handebol" : "Dia livre"}</h2>
              <p className="text-base mt-1.5" style={{ color: c.muted }}>
                {diaDeHandebol ? `Sem academia · jogo às ${handebol.hora}` : "Sem treino marcado. Descanse ou escolha um abaixo."}
              </p>
            </>
          )}
        </div>
        <CardCardio c={c} cardios={cardios} registrar={registrarCardio} remover={removerCardio} bike={bike} abrirBike={abrirBike} embutido />
      </section>

      {/* ---------- semana ---------- */}
      <section className="rounded-3xl p-4" style={{ background: c.surface, boxShadow: c.sombra }}>
        <div className="flex items-baseline justify-between mb-3">
          <span className="font-bold">Semana</span>
          <span className="text-sm" style={{ color: c.muted }}>
            <b style={{ color: progresso.essenciaisFeitos >= progresso.essenciaisMeta ? c.ok : c.ink }}>{progresso.essenciaisFeitos}/{progresso.essenciaisMeta}</b> essenciais
          </span>
        </div>
        <div className="grid grid-cols-7 gap-1">
          {[1, 2, 3, 4, 5, 6, 0].map((dow, i) => {
            const iso = addDias(progresso.inicio, i);
            const agenda = semanaEspecial(iso)?.treinos;
            const tr = agenda ? treinos.find((x) => x.id === agenda[dow]) : treinos.find((x) => DOW[x.dia] === dow);
            const f = progresso.dias.has(iso);
            const ehHoje = iso === hoje();
            const essencial = tr && !tr.extra;
            const hb = handebolDaSemana(iso).dias.includes(dow);
            const opc = (dow === 6 || dow === 0) && !essencial;
            return (
              <div key={dow} className="flex flex-col items-center gap-1.5">
                <span className="text-[11px] font-semibold" style={{ color: ehHoje ? c.accent : c.muted }}>{INICIAL_DIA[dow]}</span>
                <div className="w-9 h-9 rounded-full flex items-center justify-center text-sm font-bold"
                  style={{
                    background: f ? c.ok : ehHoje ? c.accentSoft : "transparent",
                    color: f ? "#fff" : ehHoje ? c.accent : essencial ? c.ink : c.muted,
                    border: f ? "none" : ehHoje ? `2px solid ${c.accent}` : `1.5px ${opc ? "dashed" : "solid"} ${c.line}`,
                  }}>
                  {f ? <Check size={16} strokeWidth={3} /> : (opc ? "·" : tr?.id || "–")}
                </div>
                <span className="w-1 h-1 rounded-full" style={{ background: hb ? c.warn : "transparent" }} title={hb ? "handebol" : undefined} />
              </div>
            );
          })}
        </div>
      </section>

      {/* ---------- todos os treinos ---------- */}
      <div>
        <div className="px-1 pb-2 text-sm font-bold">Todos os treinos</div>
        <section className="rounded-3xl overflow-hidden" style={{ background: c.surface, boxShadow: c.sombra }}>
          {[["Essenciais", essenciais], ["Extras", extras], ["Fim de semana", opcionais]].filter(([, l]) => l.length).map(([titulo, lista], gi) => (
            <div key={titulo}>
              <div className="px-4 pt-3 pb-1 text-[11px] font-bold uppercase tracking-wide"
                style={{ color: c.muted, borderTop: gi ? `1px solid ${c.line}` : "none" }}>{titulo}</div>
              {lista.map((tr) => {
                const u = ultimaVez(tr.id);
                const feito = progresso.treinosFeitos.has(tr.id);
                return (
                  <button type="button" key={tr.id} onClick={() => (sessao?.treino === tr.id ? continuar() : iniciar(tr))}
                    className="w-full flex items-center gap-3 px-4 py-2.5 text-left">
                    <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 text-base font-extrabold"
                      style={{ background: feito ? `${c.ok}1F` : c.surface2, color: feito ? c.ok : tr.extra ? c.muted : c.ink }}>
                      {tr.id}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-[15px] font-semibold truncate">{subtituloTreino(tr)}</div>
                      <div className="text-xs" style={{ color: c.muted }}>
                        {diaDoTreino(tr)} · {tr.exercicios.length} exercícios · {u ? diasAtras(u) : "sem registro"}
                      </div>
                    </div>
                    {feito ? <Check size={18} style={{ color: c.ok }} /> : <ChevronRight size={18} style={{ color: c.muted }} />}
                  </button>
                );
              })}
            </div>
          ))}
          <button type="button" onClick={toggleHandebol}
            className="w-full flex items-center gap-3 px-4 py-3 text-left" style={{ borderTop: `1px solid ${c.line}` }}>
            <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 text-xl" style={{ background: handebolHoje ? `${c.warn}26` : c.surface2 }}>🤾</div>
            <div className="flex-1 min-w-0">
              <div className="text-[15px] font-semibold">Handebol</div>
              <div className="text-xs truncate" style={{ color: c.muted }}>
                {handebolHoje ? "registrado hoje · toque para desfazer" : textoHandebol(handebol)}
              </div>
            </div>
            {handebolHoje ? <Check size={18} style={{ color: c.warn }} /> : <Plus size={18} style={{ color: c.muted }} />}
          </button>
        </section>
      </div>
    </div>
  );
}

/* marcos que viram aviso no Hoje: os de hoje e, se for de fotos, também na véspera */
function marcosDoAviso(marcos) {
  const h = hoje(), amanha = addDias(h, 1);
  return marcos.flatMap((m) => {
    if (m.tipo === "pr") return [];
    const rot = (TIPOS_MARCO.find((x) => x.id === m.tipo) || TIPOS_MARCO[0]).label;
    if (m.data === h) return [{ ...m, txt: `Hoje · ${rot}: ${m.nota}` }];
    if (m.tipo === "fotos" && m.data === amanha) return [{ ...m, txt: `Amanhã de manhã · ${rot}: ${m.nota}` }];
    return [];
  });
}

/* ------------------------------------------------------------ acorda */

/* card da rotina da manhã no Hoje: vira uma linha verde quando feita */
function CardAcorda({ c, feitos, abrir }) {
  const total = ROTINA_MATINAL.length;
  const minimas = ROTINA_MATINAL.filter((x) => x.minima);
  const n = ROTINA_MATINAL.filter((x) => feitos.includes(x.id)).length;
  const completa = n >= total;
  const minima = !completa && minimas.every((x) => feitos.includes(x.id));
  const ok = completa || minima;
  const sub = completa ? "feita hoje"
    : minima ? "versão mínima feita hoje"
    : n ? `${n} de ${total} feitos · toque para continuar`
    : `${total} movimentos · ~${minutosMatinal(ROTINA_MATINAL)} min · mínima ~${minutosMatinal(minimas)} min`;
  return (
    <button type="button" onClick={abrir} className="w-full flex items-center gap-3 px-4 py-3 rounded-3xl text-left"
      style={{ background: c.surface, boxShadow: c.sombra }}>
      <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
        style={{ background: ok ? `${c.ok}1F` : c.accentSoft, color: ok ? c.ok : c.accent }}>
        {ok ? <Check size={20} strokeWidth={3} /> : <Sun size={20} />}
      </div>
      <div className="flex-1 min-w-0">
        <div className="text-[15px] font-bold">Acorda · rotina da manhã</div>
        <div className="text-xs truncate" style={{ color: ok ? c.ok : c.muted }}>{sub}</div>
      </div>
      <ChevronRight size={18} style={{ color: c.muted }} />
    </button>
  );
}

/* Tela da rotina Acorda: checklist (toque no círculo) + como fazer (toque no
   nome) + modo guiado com contagem e bip, que marca cada item sozinho. */
function TelaMatinal({ c, feitos, marcar, sair }) {
  const [versao, setVersao] = useState("completa");
  const [aberto, setAberto] = useState(null);
  const [guia, setGuia] = useState(null); /* mesmo formato da bike: { inicio, etapas, pausadoEm, pausaMs, pulouMs, fim } */
  const [verMidia, setVerMidia] = useState(false);
  const [, setTick] = useState(0);
  const marca = useRef({ idx: 0, chave: null });
  const itens = versao === "minima" ? ROTINA_MATINAL.filter((x) => x.minima) : ROTINA_MATINAL;
  const n = itens.filter((x) => feitos.includes(x.id)).length;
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
      <div className="sticky top-0 z-20" style={{ background: c.bg, paddingTop: "max(0.5rem, env(safe-area-inset-top))" }}>
        <div className="px-2 flex items-center h-12">
          <button type="button" onClick={sair} className="w-10 h-10 flex items-center justify-center rounded-full" aria-label="Voltar">
            <ChevronLeft size={24} />
          </button>
          <div className="flex-1 text-center min-w-0">
            <div className="font-bold text-[15px]">Acorda</div>
            <div className="text-xs font-medium" style={{ color: c.muted }}>{n}/{itens.length} feitos · ~{minutosMatinal(itens)} min</div>
          </div>
          <div className="w-10" />
        </div>
        <div className="h-[3px]" style={{ background: c.surface2 }}>
          <div className="h-full transition-all" style={{ width: `${Math.round((n / itens.length) * 100)}%`, background: c.ok }} />
        </div>
      </div>

      <div className="px-4 pt-3 space-y-3">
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
            {versao === "minima" && <p className="text-xs text-center" style={{ color: c.muted }}>Dia corrido. Nunca zero.</p>}
            {guia?.fim && (
              <div className="px-4 py-3 rounded-2xl text-center font-bold" style={{ background: `${c.ok}1F`, color: c.ok }}>
                ✓ Acorda feita. Bom dia!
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

function TelaMais({ c, modoTema, setModoTema, corDestaque, setCorDestaque, tema, descanso, setDescanso, ultimoSalvo, onExportar, onImportar, abrir }) {
  const [infoCor, setInfoCor] = useState(false);
  const salvoTxt = ultimoSalvo
    ? `Salvo neste aparelho às ${new Date(ultimoSalvo).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}.`
    : "Ainda não salvo.";
  const [abrirTeste, setAbrirTeste] = useState(false);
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

      <Grupo c={c} titulo="Aparência">
        <div className="p-4">
          <div className="text-sm font-semibold mb-2">Tema</div>
          <div className="grid grid-cols-3 gap-1 p-1 rounded-2xl" style={{ background: c.surface2 }}>
            {[["auto", "Celular", Smartphone], ["light", "Claro", Sun], ["dark", "Escuro", Moon]].map(([id, nome, Ic]) => (
              <button key={id} type="button" onClick={() => setModoTema(id)}
                className="py-2 rounded-xl text-sm font-semibold flex items-center justify-center gap-1.5"
                style={{ background: modoTema === id ? c.surface : "transparent", color: modoTema === id ? c.ink : c.muted, boxShadow: modoTema === id ? "0 1px 3px rgba(0,0,0,.15)" : "none" }}>
                <Ic size={15} /> {nome}
              </button>
            ))}
          </div>
          <div className="flex items-center justify-between mt-5 mb-2">
            <span className="text-sm font-semibold">Cor de destaque</span>
            <BotaoIcone c={c} icone={Info} onClick={() => setInfoCor((v) => !v)} ativo={infoCor} rotulo="Por que essas cores" size={16} />
          </div>
          {infoCor && (
            <p className="text-sm mb-3 p-3 rounded-2xl leading-relaxed" style={{ background: c.surface2, color: c.muted }}>
              O efeito das cores existe, mas é pequeno e dura pouco. O que tem mais estudo é o <b style={{ color: c.ink }}>vermelho</b>:
              ver vermelho logo antes de um esforço curto aumentou a força e a velocidade em alguns experimentos (Elliot & Aarts, 2011)
              e ele aparece ligado a vencer mais no esporte de combate (Hill & Barton, 2005). O <b style={{ color: c.ink }}>laranja</b> pega
              parte dessa energia sem parecer alerta de erro. O <b style={{ color: c.ink }}>volt</b> é a cor que o olho mais enxerga e destaca
              o botão no meio do treino. O <b style={{ color: c.ink }}>azul</b> acalma.
            </p>
          )}
          <div className="grid grid-cols-2 gap-2">
            {Object.entries(CORES_DESTAQUE).map(([id, cor]) => {
              const ativo = corDestaque === id;
              const hex = cor[tema].accent;
              return (
                <button key={id} type="button" onClick={() => setCorDestaque(id)}
                  className="flex items-center gap-2.5 p-2.5 rounded-2xl text-left"
                  style={{ background: ativo ? `${hex}1F` : c.surface2, border: `2px solid ${ativo ? hex : "transparent"}` }}>
                  <span className="w-7 h-7 rounded-full shrink-0 flex items-center justify-center" style={{ background: hex }}>
                    {ativo && <Check size={15} strokeWidth={3} color={cor[tema].accentInk} />}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-bold">{cor.nome}</span>
                    <span className="block text-[11px] leading-tight" style={{ color: c.muted }}>{cor.porque}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </Grupo>

      <Grupo c={c} titulo="Treino">
        <div className="p-4">
          <div className="text-sm font-semibold mb-2">Descanso padrão</div>
          <div className="grid grid-cols-4 gap-1 p-1 rounded-2xl" style={{ background: c.surface2 }}>
            {[45, 60, 90, 120].map((sg) => (
              <button key={sg} type="button" onClick={() => setDescanso(sg)}
                className="py-2 rounded-xl text-sm font-bold"
                style={{ background: descanso === sg ? c.surface : "transparent", color: descanso === sg ? c.ink : c.muted, boxShadow: descanso === sg ? "0 1px 3px rgba(0,0,0,.15)" : "none" }}>
                {mmss(sg)}
              </button>
            ))}
          </div>
          <p className="text-xs mt-2" style={{ color: c.muted }}>Usado só quando o exercício não tem descanso próprio.</p>
        </div>
      </Grupo>

      <Grupo c={c} titulo="Planejamento">
        <LinhaMais c={c} icone={CalendarDays} texto="Marcos" onClick={() => abrir("marcos")} primeira />
        <LinhaMais c={c} icone={BookOpen} texto="Guia e referências" onClick={() => abrir("guia")} />
      </Grupo>

      <Grupo c={c} titulo="Dados" rodape={salvoTxt}>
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

      <div className="text-center text-xs pb-2" style={{ color: c.muted }}>ZizuFIT · versão {VERSAO_APP}</div>
    </div>
  );
}

/* ------------------------------------------------------------ tela 2 */

/* Tela do treino (v15): modo foco, sem o menu de baixo.
   Topo fixo (voltar · treino · tempo) → exercícios em pílulas → card do
   exercício com a TABELA DE SÉRIES (anterior × hoje) e os dois steppers
   grandes → botão de registrar sempre visível embaixo, com o descanso em
   destaque logo acima dele. Dicas e textos ficam atrás do "i". */
function TelaSessao({ c, sessao, setSessao, treinos, trocar, series, registrar, encerrar, removerSerie, editarSerie, onExportar, cardios, registrarCardio, removerCardio, bike, abrirBike, timer, sair }) {
  const treino = treinos.find((t) => t.id === sessao.treino);
  const ex = treino.exercicios.find((e) => e.nome === sessao.exercicio) || treino.exercicios[0];
  /* troca de exercício na hora */
  const [trocaAberta, setTrocaAberta] = useState(false);
  const [nomeTroca, setNomeTroca] = useState("");
  const [equipTroca, setEquipTroca] = useState(null); /* null = adivinha pelo nome */
  const [erroTroca, setErroTroca] = useState("");
  const nomesConhecidos = useMemo(() => {
    const doTreino = new Set(treino.exercicios.map((e) => e.nome));
    const todos = new Set([...series.map((s) => s.exercicio), ...treinos.flatMap((t) => t.exercicios.map((e) => e.nome))]);
    return [...todos].filter((n) => n && !doTreino.has(n)).sort((a, b) => a.localeCompare(b, "pt-BR"));
  }, [series, treinos, treino]);
  const equipConhecido = (nome) => {
    const n = nome.trim().toLowerCase();
    if (!n) return null;
    const doPrograma = treinos.flatMap((t) => t.exercicios).find((e) => e.nome.toLowerCase() === n && e.equip);
    return doPrograma ? doPrograma.equip : tipoCarga({ nome: nome.trim() });
  };
  const equipEscolhido = equipTroca || equipConhecido(nomeTroca) || ex.equip || "livre";
  const confirmarTroca = () => {
    const nome = nomeTroca.trim().replace(/\s+/g, " ");
    if (nome.length < 3) return setErroTroca("Escreva o nome do exercício que você fez.");
    if (nome.toLowerCase() === ex.nome.toLowerCase()) return setErroTroca("É o mesmo exercício.");
    if (treino.exercicios.some((e) => e.nome.toLowerCase() === nome.toLowerCase())) return setErroTroca("Esse já está no treino de hoje.");
    trocar(ex.original || ex.nome, ex.nome, nome, equipEscolhido);
    setTrocaAberta(false);
  };
  const [reps, setReps] = useState("");
  const [carga, setCarga] = useState("");
  const [obs, setObs] = useState("");
  const [erro, setErro] = useState("");
  const [menu, setMenu] = useState(false);
  const [editId, setEditId] = useState(null);
  const [info, setInfo] = useState(false);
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
  const tudoFeito = !treino.exercicios.some((e) => feitasNoDia(e.nome) < e.series);
  const pctSessao = Math.min(100, Math.round((seriesFeitasHoje / totalSeriesPlano) * 100));

  /* bi-set: par e o que vem depois desta série */
  const par = parceiroBiset(treino, ex);
  const vaiProPar = par && feitasNoDia(par.nome) < par.series && feitasNoDia(par.nome) <= feitasHoje.length;
  const depoisTxt = !par ? null
    : vaiProPar ? `depois vai direto para ${nomeCurto(par.nome)}, sem descanso`
    : `depois: descanso ${mmss(ex.descanso)}`;
  /* blocos para as pílulas: bi-set junto num só bloco */
  const blocos = [];
  treino.exercicios.forEach((e) => {
    const ultimo = blocos[blocos.length - 1];
    if (e.biset && ultimo && ultimo[0].biset === e.biset) ultimo.push(e);
    else blocos.push([e]);
  });

  const anterior = useMemo(() => {
    const antigas = series.filter((s) => s.exercicio === ex.nome && diaLocal(s.data) !== hoje());
    if (!antigas.length) return null;
    const d = antigas.map((s) => diaLocal(s.data)).sort().at(-1);
    const doDia = antigas.filter((s) => diaLocal(s.data) === d);
    return {
      data: d,
      carga: Math.max(...doDia.map((s) => s.carga)),
      reps: doDia.map((s) => s.reps).join("/"),
      repsArr: doDia.map((s) => s.reps),
      cargasArr: doDia.map((s) => s.carga),
    };
  }, [series, ex.nome]);

  const emRetorno = !!anterior && naSemanaDeRetorno() && anterior.data < RETORNO.inicio;
  const sugestao = useMemo(() => (emRetorno
    ? { tom: "warn", curto: "Retorno: ~90%", txt: `Retorno: ~90% da última (${fmtKg(cargaRetorno(anterior.carga, ex))} kg). Se fechar o teto da faixa com folga, suba no próximo treino.` }
    : sugestaoProgressao(ex, anterior)), [ex, anterior, emRetorno]);
  const chipSugestao = sugestao && ({ ok: "↑ Pode subir a carga", pr: "Repita a carga", warn: sugestao.curto }[sugestao.tom]);

  /* troca de exercício: carrega a carga sugerida e fecha os painéis */
  useEffect(() => {
    const retorno = anterior && naSemanaDeRetorno() && anterior.data < RETORNO.inicio;
    const ultHoje = feitasHoje[feitasHoje.length - 1]; /* voltando ao exercício (ex.: bi-set): repete a série de agora há pouco */
    setCarga(String(ultHoje ? ultHoje.carga : ex.tempo ? 0 : retorno ? cargaRetorno(anterior.carga, ex) : (anterior ? anterior.carga : ex.alvo)));
    setReps(String(ultHoje ? ultHoje.reps : (parseInt(ex.reps, 10) || 10)));
    setErro("");
    setEditId(null);
    setInfo(false);
    setMidiaAberta(false);
    setNotaAberta(false);
    setTrocaAberta(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
    centralizarAtivo(pilulasRef.current);
  }, [ex.nome]); // eslint-disable-line

  const bar = barraDe(ex);
  const tipo = tipoCarga(ex);
  const cargaNum = Number(carga) || 0;
  const anilhas = bar != null && cargaNum > 0 ? calcAnilhas(cargaNum) : null;

  const enviar = () => {
    const r = Number(reps), k = Number(carga);
    if (!r || r < 1) return setErro("Coloque pelo menos 1 repetição.");
    if (isNaN(k) || k < 0) return setErro("A carga não pode ser negativa.");
    if (r > (ex.tempo ? 300 : 120)) return setErro(ex.tempo ? "Mais de 5 minutos? Confere esse número." : "Mais de 120 reps? Confere esse número.");
    setErro("");
    registrar({ exercicio: ex.nome, reps: r, carga: k, obs, descansoEx: ex.descanso });
    setObs("");
    setNotaAberta(false);
  };

  const avancar = () => {
    if (proximo) setSessao({ ...sessao, exercicio: proximo.nome });
    else encerrar();
  };

  /* dica do equipamento, embaixo da carga */
  const halterInexistente = tipo === "halter" && cargaNum > 0 && !HALTERES.includes(cargaNum);
  const dicaCarga = tipo === "placa" && cargaNum > 0 ? `${fmtKg(cargaNum / PLACA_KG)} ${cargaNum / PLACA_KG === 1 ? "placa" : "placas"}`
    : tipo === "anilha" && bar != null ? `total ${fmtKg(bar + 2 * cargaNum)} kg`
    : halterInexistente ? "esse halter não existe"
    : tipo === "corpo" && !cargaNum ? "peso do corpo" : null;

  const nLinhas = Math.max(ex.series, feitasHoje.length + (completoEx ? 0 : 1));
  /* dorsal esquerda menor: a última série do plano é só do lado esquerdo */
  const ehSerieExtra = (i) => !!ex.ladoExtra && i === ex.series - 1;
  const agoraExtra = !completoEx && ehSerieExtra(feitasHoje.length);
  const COLUNAS = "30px 1fr 64px 52px 30px";
  const avisoTreino = avisoDoTreino(treino);
  const proxNoTimer = !completoEx ? `${nomeCurto(ex.nome)} · série ${feitasHoje.length + 1}` : proximo ? nomeCurto(proximo.nome) : null;

  return (
    <div>
      {/* ---------- topo fixo ---------- */}
      <div className="sticky top-0 z-20" style={{ background: c.bg, paddingTop: "max(0.5rem, env(safe-area-inset-top))" }}>
        <div className="px-2 flex items-center h-12 relative">
          <button type="button" onClick={sair} className="w-10 h-10 flex items-center justify-center rounded-full" aria-label="Voltar para Hoje">
            <ChevronLeft size={24} />
          </button>
          <div className="flex-1 text-center min-w-0">
            <div className="font-bold text-[15px] truncate">Treino {treino.id}</div>
            <div className="text-xs font-medium" style={{ color: c.muted }}>
              {fmtDur(decorrido)} · {seriesFeitasHoje}/{totalSeriesPlano} séries
            </div>
          </div>
          <button type="button" onClick={() => { setMenu((m) => !m); setConfirmaFim(false); }} className="w-10 h-10 flex items-center justify-center rounded-full" aria-label="Opções do treino">
            <MoreHorizontal size={22} />
          </button>
          {menu && (
            <>
              <div className="fixed inset-0 z-30" onClick={() => setMenu(false)} />
              <div className="absolute right-3 top-12 z-40 w-52 rounded-2xl overflow-hidden"
                style={{ background: c.surface, border: `1px solid ${c.line}`, boxShadow: "0 16px 40px -12px rgba(0,0,0,.45)" }}>
                <button type="button" onClick={() => { if (!confirmaFim) return setConfirmaFim(true); setMenu(false); encerrar(); }}
                  className="w-full flex items-center gap-2.5 px-4 py-3.5 text-sm font-medium text-left" style={{ color: c.pr }}>
                  <Flag size={16} /> {confirmaFim ? "Toque de novo para encerrar" : "Encerrar treino agora"}
                </button>
                <button type="button" onClick={() => { setMenu(false); onExportar(); }}
                  className="w-full flex items-center gap-2.5 px-4 py-3.5 text-sm font-medium text-left"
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
        {/* ---------- pílulas dos exercícios ---------- */}
        <div ref={pilulasRef} className="relative flex gap-2 overflow-x-auto sem-barra -mx-4 px-4 py-0.5 items-center">
          {blocos.map((bloco) => {
            const pilulas = bloco.map((e, j) => {
              const ativo = e.nome === ex.nome;
              const n = feitasNoDia(e.nome);
              const completo = n >= e.series;
              return (
                <React.Fragment key={e.nome}>
                  {j > 0 && <span className="text-xs font-bold" style={{ color: c.biset }}>⇄</span>}
                  <button type="button" onClick={() => setSessao({ ...sessao, exercicio: e.nome })}
                    data-ativo={ativo ? "1" : undefined}
                    className="shrink-0 flex items-center gap-1.5 px-3 py-2 rounded-full text-[13px] whitespace-nowrap font-semibold"
                    style={{
                      background: ativo ? c.accent : completo ? `${c.ok}1F` : c.surface,
                      color: ativo ? c.accentInk : completo ? c.ok : c.ink,
                    }}>
                    {completo && !ativo && <Check size={14} strokeWidth={3} />}
                    {nomeCurto(e.nome)}
                    {!completo && <span style={{ opacity: 0.65 }}>{n}/{e.series}</span>}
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

        {avisoTreino && seriesFeitasHoje === 0 && <Aviso c={c} texto={avisoTreino} cor={c.warn} />}

        {AQUECIMENTOS[treino.aquecimento] && (
          <CardAquecimento c={c} aq={AQUECIMENTOS[treino.aquecimento]}
            feitos={sessao.aquecido || []}
            toggle={(i) => setSessao({
              ...sessao,
              aquecido: (sessao.aquecido || []).includes(i)
                ? sessao.aquecido.filter((x) => x !== i)
                : [...(sessao.aquecido || []), i],
            })} />
        )}

        {/* ---------- card do exercício ---------- */}
        <section className="rounded-3xl p-4" style={{ background: c.surface, boxShadow: c.sombra }}>
          <div className="flex items-center gap-2 text-xs font-semibold" style={{ color: c.muted }}>
            <span>Exercício {idx + 1} de {treino.exercicios.length}</span>
            {par && (
              <span className="px-2 py-0.5 rounded-full truncate" style={{ background: `${c.biset}22`, color: c.biset }}>
                bi-set com {nomeCurto(par.nome)}
              </span>
            )}
          </div>
          <div className="flex items-start gap-2 mt-1">
            <h2 className="flex-1 text-[22px] font-extrabold leading-tight tracking-tight">{ex.nome}</h2>
            <BotaoIcone c={c} icone={ArrowLeftRight} ativo={trocaAberta} rotulo="Trocar exercício hoje"
              onClick={() => { setTrocaAberta((v) => !v); setNomeTroca(""); setEquipTroca(null); setErroTroca(""); setInfo(false); }} />
            <BotaoIcone c={c} icone={Info} onClick={() => { setInfo((v) => !v); setTrocaAberta(false); }} ativo={info} rotulo="Dicas do exercício" />
            <BotaoIcone c={c} icone={Video} onClick={() => setMidiaAberta((v) => !v)} ativo={midiaAberta} rotulo="Ver como faz (foto e vídeo)" />
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 mt-1.5 text-sm" style={{ color: c.muted }}>
            <span><b style={{ color: c.ink }}>{ex.ladoExtra ? `${ex.series - 1} + 1 só esq.` : ex.series} × {ex.reps}</b>{/^[\d\s–-]+$/.test(String(ex.reps)) ? " reps" : ""}</span>
            <span>descanso <b style={{ color: c.ink }}>{mmss(ex.descanso)}</b>{par ? " após o par" : ""}</span>
            {chipSugestao && (
              <button type="button" onClick={() => setInfo(true)} className="px-2 py-0.5 rounded-full text-xs font-semibold"
                style={{ background: `${c[sugestao.tom]}1F`, color: c[sugestao.tom] }}>{chipSugestao}</button>
            )}
          </div>
          {ex.original && (
            <div className="mt-1.5 text-xs" style={{ color: c.muted }}>
              hoje no lugar de {ex.original} ·{" "}
              <button type="button" onClick={() => trocar(ex.original, ex.nome, null)} className="font-semibold underline" style={{ color: c.ink }}>desfazer</button>
            </div>
          )}

          {agoraExtra ? (
            <div className="mt-3 px-3.5 py-2.5 rounded-xl text-[15px] font-extrabold leading-snug flex items-center gap-2"
              style={{ background: c.warn, color: "#1A1204" }}>
              <ArrowLeftRight size={18} /> Série {feitasHoje.length + 1}: SÓ o lado ESQUERDO
            </div>
          ) : ex.alerta && (
            <div className="mt-3 px-3.5 py-2.5 rounded-xl text-[13px] font-semibold leading-snug"
              style={{ background: `${c.warn}1F`, color: c.ink, boxShadow: `inset 3px 0 0 ${c.warn}` }}>
              {ex.alerta}
            </div>
          )}

          {midiaAberta && <PainelMidia c={c} nome={ex.nome} />}

          {trocaAberta && (
            <div className="mt-3 p-3 rounded-2xl text-sm space-y-2.5" style={{ background: c.surface2 }}>
              <div className="font-semibold">O que você vai fazer no lugar?</div>
              {ex.alt?.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {ex.alt.map(([n, eq]) => (
                    <button type="button" key={n} onClick={() => { setNomeTroca(n); setEquipTroca(eq); setErroTroca(""); }}
                      className="px-2.5 py-1.5 rounded-xl text-xs font-semibold text-left"
                      style={{ background: nomeTroca === n ? c.accent : c.surface, color: nomeTroca === n ? c.accentInk : c.ink }}>
                      {n}
                    </button>
                  ))}
                </div>
              )}
              <input list="zizu-nomes-ex" value={nomeTroca} autoFocus
                onChange={(e) => { setNomeTroca(e.target.value); setErroTroca(""); }}
                onKeyDown={(e) => { if (e.key === "Enter") confirmarTroca(); }}
                placeholder="ex.: Afundo no Smith" className="w-full px-3 py-2.5 rounded-xl text-[15px] outline-none"
                style={{ background: c.surface, color: c.ink, border: `1px solid ${c.line}` }} />
              <datalist id="zizu-nomes-ex">
                {nomesConhecidos.map((n) => <option key={n} value={n} />)}
              </datalist>
              <div className="flex flex-wrap gap-1.5">
                {OPCOES_EQUIP.map(([id, rotulo]) => (
                  <button type="button" key={id} onClick={() => setEquipTroca(id)}
                    className="px-2.5 py-1 rounded-full text-xs font-semibold"
                    style={{ background: equipEscolhido === id ? c.accent : c.surface, color: equipEscolhido === id ? c.accentInk : c.ink }}>
                    {rotulo}
                  </button>
                ))}
              </div>
              <div className="text-xs" style={{ color: c.muted }}>
                Só hoje — o programa não muda.{feitasHoje.length === 1 ? " A série já lançada aqui vai junto." : feitasHoje.length > 1 ? ` As ${feitasHoje.length} séries já lançadas aqui vão junto.` : ""}
              </div>
              {erroTroca && <div className="text-xs font-semibold" style={{ color: c.pr }}>{erroTroca}</div>}
              <div className="flex gap-2">
                <button type="button" onClick={confirmarTroca} className="flex-1 py-2.5 rounded-xl font-semibold"
                  style={{ background: c.accent, color: c.accentInk }}>Trocar</button>
                <button type="button" onClick={() => setTrocaAberta(false)} className="px-4 py-2.5 rounded-xl font-semibold"
                  style={{ background: c.surface, color: c.ink }}>Cancelar</button>
              </div>
            </div>
          )}

          {info && (
            <div className="mt-3 p-3 rounded-2xl text-sm space-y-2 leading-snug" style={{ background: c.surface2 }}>
              {ex.status && STATUS[ex.status] && <div><Selo c={c} status={ex.status} /></div>}
              {ex.obs && <p>{ex.obs}</p>}
              {sugestao && <p style={{ color: sugestao.tom === "muted" ? c.muted : c[sugestao.tom] }}>{sugestao.txt}</p>}
              {anilhas && (
                <div className="flex flex-wrap items-center gap-1.5 text-xs" style={{ color: c.muted }}>
                  <span>anilhas por lado</span>
                  {anilhas.list.length
                    ? anilhas.list.map((a, i) => {
                        const co = corAnilha(a, c);
                        return <span key={i} className="px-1.5 py-0.5 rounded font-bold" style={{ background: co.bg, color: co.fg }}>{fmtKg(a)}</span>;
                      })
                    : <span>só a barra</span>}
                  {anilhas.resto > 0 && <span style={{ color: c.warn }}>+{fmtKg(anilhas.resto)} sem anilha</span>}
                  <span>· total {fmtKg(bar + 2 * cargaNum)} kg</span>
                </div>
              )}
              {avisoTreino && <p style={{ color: c.muted }}>{avisoTreino}</p>}
            </div>
          )}

          {/* ---------- tabela de séries ---------- */}
          <div className="mt-4">
            <div className="grid items-center px-2 pb-1.5 text-[11px] font-bold uppercase tracking-wide"
              style={{ gridTemplateColumns: COLUNAS, color: c.muted }}>
              <span>Série</span><span className="pl-2">Anterior</span><span className="text-center">kg</span><span className="text-center">{ex.tempo ? "Seg" : "Reps"}</span><span />
            </div>
            <div className="space-y-1">
              {Array.from({ length: nLinhas }, (_, i) => {
                const s = feitasHoje[i];
                const atual = !s && i === feitasHoje.length && !completoEx;
                const ant = anterior && anterior.repsArr[i] != null ? `${fmtKg(anterior.cargasArr[i])} × ${anterior.repsArr[i]}` : "—";
                if (s && editId === s.id) {
                  return <EditRow key={s.id} c={c} s={s}
                    salvar={(patch) => { editarSerie(s.id, patch); setEditId(null); }}
                    remover={() => { removerSerie(s.id); setEditId(null); }}
                    cancelar={() => setEditId(null)} />;
                }
                return (
                  <button type="button" key={s ? s.id : `p${i}`} disabled={!s} onClick={() => s && setEditId(s.id)}
                    className="w-full grid items-center px-2 py-2.5 rounded-xl text-left"
                    style={{
                      gridTemplateColumns: COLUNAS,
                      background: s ? `${c.ok}14` : atual ? c.accentSoft : "transparent",
                      boxShadow: atual ? `inset 0 0 0 1.5px ${c.accent}` : "none",
                    }}>
                    <span className="w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold"
                      style={{ background: s ? c.ok : atual ? c.accent : c.surface2, color: s ? "#fff" : atual ? c.accentInk : c.muted }}>
                      {i + 1}
                    </span>
                    <span className="pl-2 text-sm truncate" style={{ color: c.muted }}>
                      {ehSerieExtra(i) && <b style={{ color: c.warn }}>só esq. · </b>}{ant}
                    </span>
                    <span className="text-center text-base font-bold" style={{ color: s ? c.ink : atual ? c.accent : c.muted }}>
                      {s ? fmtKg(s.carga) : atual ? fmtKg(cargaNum) : "—"}
                    </span>
                    <span className="text-center text-base font-bold" style={{ color: s ? c.ink : atual ? c.accent : c.muted }}>
                      {s ? s.reps : atual ? (reps || 0) : "—"}
                    </span>
                    <span className="flex justify-end">
                      {s ? <Check size={18} strokeWidth={3} style={{ color: c.ok }} />
                        : atual ? <span className="w-2 h-2 rounded-full" style={{ background: c.accent }} /> : null}
                    </span>
                  </button>
                );
              })}
            </div>
            {feitasHoje.length > 0 && !editId && (
              <div className="text-[11px] text-center mt-1.5" style={{ color: c.muted }}>toque numa série feita para corrigir</div>
            )}
          </div>

          {/* ---------- entrada da série atual ---------- */}
          {!completoEx && (
            <>
              {ex.tempo && (
                <TimerSerie c={c} key={`${ex.nome}-${feitasHoje.length}`} seg={Number(reps) || ex.tempo.seg} lados={ex.tempo.lados} />
              )}
              <div className="grid grid-cols-2 gap-2.5 mt-4">
                <Stepper c={c} rotulo={tipo === "anilha" ? "kg por lado" : tipo === "halter" ? "kg por halter" : "Carga (kg)"}
                  valor={carga} setValor={setCarga} passo={1} min={0} dica={dicaCarga} dicaCor={halterInexistente ? c.warn : null}
                  ajusta={(v, dir) => proximaCarga(ex, v, dir)} />
                <Stepper c={c} rotulo={ex.tempo ? (ex.tempo.lados > 1 ? "Segundos (cada lado)" : "Segundos") : "Repetições"}
                  valor={reps} setValor={setReps} passo={ex.tempo ? 5 : 1} min={0} />
              </div>
              {notaAberta ? (
                <input value={obs} onChange={(e) => setObs(e.target.value)} autoFocus
                  placeholder="Como foi a série?"
                  className="w-full mt-2.5 px-3.5 py-2.5 rounded-xl text-sm outline-none"
                  style={{ background: c.surface2, color: c.ink }} />
              ) : (
                <button type="button" onClick={() => setNotaAberta(true)} className="mt-2 px-1 py-1 text-xs font-semibold flex items-center gap-1" style={{ color: c.muted }}>
                  <Pencil size={12} /> anotar algo nesta série
                </button>
              )}
            </>
          )}
          {erro && <div className="mt-2 text-sm font-medium" style={{ color: c.pr }}>{erro}</div>}
        </section>

        {tudoFeito && (
          <CardCardio c={c} cardios={cardios} registrar={registrarCardio} remover={removerCardio} bike={bike} abrirBike={abrirBike} />
        )}
      </div>

      {/* ---------- dock: descanso + ação principal ---------- */}
      <div className="fixed bottom-0 left-0 right-0 z-30"
        style={{ paddingBottom: "max(12px, env(safe-area-inset-bottom))", background: `linear-gradient(to top, ${c.bg} 72%, ${c.bg}00)` }}>
        <div className="max-w-md mx-auto px-4 pt-6 space-y-2">
          {timer && <TimerGrande c={c} {...timer} proximo={proxNoTimer} />}
          {!timer && !completoEx && depoisTxt && (
            <div className="text-center text-xs font-semibold" style={{ color: vaiProPar ? c.biset : c.muted }}>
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
                className="flex-1 py-3.5 rounded-2xl font-bold text-lg flex items-center justify-center gap-2.5"
                style={{ background: c.accent, color: c.accentInk, boxShadow: `0 10px 24px -10px ${c.accent}` }}>
                <Check size={22} strokeWidth={3} />
                <span>Registrar série {feitasHoje.length + 1}{agoraExtra ? " · só esq." : ""}</span>
                <span className="text-base font-semibold opacity-70">· {ex.tempo ? `${reps || 0} s` : `${fmtKg(cargaNum)} × ${reps || 0}`}</span>
              </button>
            ) : proximo ? (
              <button type="button" onClick={avancar}
                className="flex-1 py-4 rounded-2xl font-bold text-lg flex items-center justify-center gap-2"
                style={{ background: c.accent, color: c.accentInk }}>
                Próximo: {nomeCurto(proximo.nome)} <ArrowRight size={20} />
              </button>
            ) : (
              <button type="button" onClick={encerrar}
                className="flex-1 py-4 rounded-2xl font-bold text-lg flex items-center justify-center gap-2"
                style={{ background: c.ok, color: "#fff" }}>
                <Flag size={19} /> Finalizar treino {treino.id}
              </button>
            )}
          </div>
        </div>
      </div>

    </div>
  );
}

/* como faz: 2 fotos alternando (começo e fim) e/ou vídeo que só carrega no
   play. Sem foto nem vídeo, fica a busca no YouTube como reserva. */
function PainelMidia({ c, nome, midia }) {
  const m = midia || MIDIA[nome] || {};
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

/* descanso em destaque, dentro da tela do treino */
function TimerGrande({ c, restante, total, pausado, acabou, alternar, mais, fechar, proximo }) {
  const size = 46, stroke = 4.5;
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const off = total ? circ * (1 - Math.min(1, restante / total)) : circ;
  const cor = acabou ? c.ok : c.accent;
  const btn = "h-11 rounded-xl text-sm font-bold flex items-center justify-center shrink-0";
  return (
    <div className="rounded-3xl pl-3 pr-2 py-2 flex items-center gap-2.5"
      style={{ background: c.surface, border: `1.5px solid ${acabou ? c.ok : c.line}`, boxShadow: "0 16px 40px -16px rgba(0,0,0,.5)" }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="shrink-0" aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={c.surface2} strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={cor} strokeWidth={stroke}
          strokeLinecap="round" strokeDasharray={circ} strokeDashoffset={acabou ? 0 : off}
          transform={`rotate(-90 ${size / 2} ${size / 2})`} style={{ transition: "stroke-dashoffset .5s linear" }} />
      </svg>
      <div className="flex-1 min-w-0">
        <div className="text-[30px] font-extrabold leading-none tracking-tight" style={{ color: acabou ? c.ok : c.ink }} aria-live="polite">
          {acabou ? "Bora!" : mmss(restante)}
        </div>
        <div className="text-[11px] font-semibold mt-0.5 truncate" style={{ color: c.muted }}>
          {acabou ? "descanso acabou" : pausado ? "pausado" : proximo ? `próxima: ${proximo}` : "descanso"}
        </div>
      </div>
      <button type="button" onClick={mais} className={`${btn} px-2.5`} style={{ background: c.surface2 }} aria-label="Mais 15 segundos">+15s</button>
      {!acabou && (
        <button type="button" onClick={alternar} className={`${btn} w-11`} style={{ background: c.surface2 }} aria-label={pausado ? "Seguir" : "Pausar"}>
          {pausado ? <Play size={17} fill="currentColor" /> : <Pause size={17} fill="currentColor" />}
        </button>
      )}
      <button type="button" onClick={fechar} className={`${btn} ${acabou ? "px-3" : "w-11"}`}
        style={{ background: acabou ? c.ok : c.surface2, color: acabou ? "#fff" : c.ink }} aria-label={acabou ? "Fechar" : "Pular descanso"}>
        {acabou ? "Fechar" : <SkipForward size={17} />}
      </button>
    </div>
  );
}

function EditRow({ c, s, salvar, remover, cancelar }) {
  const [r, setR] = useState(String(s.reps));
  const [k, setK] = useState(String(s.carga));
  const campo = { color: c.ink, background: c.surface };
  return (
    <div className="flex items-center gap-2 px-2 py-2 rounded-xl" style={{ background: c.surface2, boxShadow: `inset 0 0 0 1.5px ${c.accent}` }}>
      <span className="w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold shrink-0" style={{ background: c.accent, color: c.accentInk }}>{s.serie}</span>
      <input value={k} inputMode="decimal" onChange={(e) => setK(e.target.value.replace(",", "."))} onFocus={(e) => e.target.select()}
        className="w-16 text-center py-1.5 rounded-lg text-base font-bold outline-none" style={campo} aria-label="Carga" />
      <span className="text-sm" style={{ color: c.muted }}>×</span>
      <input value={r} inputMode="numeric" onChange={(e) => setR(e.target.value)} onFocus={(e) => e.target.select()}
        className="w-12 text-center py-1.5 rounded-lg text-base font-bold outline-none" style={campo} aria-label="Repetições" />
      <button type="button" onClick={remover} className="ml-auto w-8 h-8 rounded-lg flex items-center justify-center" style={{ color: c.pr }} aria-label="Apagar série">
        <Trash2 size={16} />
      </button>
      <button type="button" onClick={cancelar} className="w-8 h-8 rounded-lg flex items-center justify-center" style={{ color: c.muted }} aria-label="Cancelar">
        <X size={16} />
      </button>
      <button type="button" onClick={() => salvar({ reps: Number(r) || s.reps, carga: Number(k) || 0 })}
        className="px-3 h-8 rounded-lg text-sm font-bold" style={{ background: c.accent, color: c.accentInk }}>ok</button>
    </div>
  );
}

function ModalFinalizado({ c, info, fechar, cardio }) {
  const { treino, auto, parcial, volume, duracao, series: nSeries } = info || {};
  const rec = cardioDoDia();
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center px-6" style={{ background: "rgba(0,0,0,0.65)" }} onClick={fechar}>
      <div className="w-full max-w-sm rounded-3xl p-6 text-center" style={{ background: c.surface }} onClick={(e) => e.stopPropagation()}>
        <div className="text-4xl mb-2">🏁</div>
        <h2 className="text-2xl font-extrabold leading-tight tracking-tight">
          Treino {treino} {parcial ? "encerrado" : "finalizado"}!
        </h2>
        <p className="mt-1 font-semibold" style={{ color: parcial ? c.muted : c.ok }}>
          {parcial ? "contou como treino do dia" : "parabéns"}
        </p>

        {!auto && (
          <div className="grid grid-cols-3 gap-2 mt-4">
            {[["séries", nSeries || 0], ["volume", `${Math.round(volume || 0)} kg`], ["duração", fmtDur(duracao || 0)]].map(([k, v]) => (
              <div key={k} className="py-2.5 rounded-xl" style={{ background: c.surface2 }}>
                <div className="text-base font-bold" style={{ fontFamily: MONO }}>{v}</div>
                <div className="text-[11px] font-semibold" style={{ color: c.muted }}>{k}</div>
              </div>
            ))}
          </div>
        )}

        {auto && <p className="mt-2 text-sm" style={{ color: c.muted }}>Finalizado automaticamente — a sessão tinha ficado aberta de outro dia.</p>}

        {!auto && rec && (
          <button type="button" onClick={cardio} className="w-full mt-4 py-3 rounded-2xl font-semibold flex items-center justify-center gap-2"
            style={{ background: c.surface2, color: c.ink }}>
            <Bike size={18} /> Começar {(TIPO_CARDIO[rec.tipo] || rec.tipo).toLowerCase()}{rec.tiros ? " (tiros)" : ""} · {rec.min} min
          </button>
        )}
        {!auto && rec && <div className="mt-1 text-xs" style={{ color: c.muted }}>opcional — o treino já está salvo</div>}
        <button type="button" onClick={fechar} className="w-full mt-2 py-3 rounded-2xl font-semibold"
          style={{ background: c.accent, color: c.accentInk }}>Ver histórico</button>
      </div>
    </div>
  );
}

function Stepper({ c, rotulo, valor, setValor, passo, min, ajusta, dica, dicaCor }) {
  const muda = (d) => setValor((v) => String(Math.max(min, Number((ajusta
    ? ajusta(Number(v || 0), Math.sign(d))
    : Number(v || 0) + d).toFixed(2)))));
  const botao = { background: c.surface, color: c.ink, boxShadow: c.sombra === "none" ? "none" : "0 1px 2px rgba(0,0,0,.08)" };
  return (
    <div className="rounded-2xl px-2 pt-2 pb-2" style={{ background: c.surface2 }}>
      <div className="text-[11px] font-bold uppercase tracking-wide text-center" style={{ color: c.muted }}>{rotulo}</div>
      <div className="flex items-center justify-between gap-0.5 mt-0.5">
        <button type="button" onClick={() => muda(-passo)} className="w-9 h-10 rounded-xl flex items-center justify-center shrink-0"
          style={botao} aria-label={`Diminuir ${rotulo}`}><Minus size={18} strokeWidth={2.5} /></button>
        <input value={valor} inputMode="decimal" onFocus={(e) => e.target.select()}
          onChange={(e) => setValor(e.target.value.replace(",", "."))}
          className="w-full min-w-0 text-center font-extrabold bg-transparent outline-none tracking-tight"
          style={{ color: c.ink, fontSize: String(valor).length > 4 ? 17 : String(valor).length > 3 ? 21 : 30 }} aria-label={rotulo} />
        <button type="button" onClick={() => muda(passo)} className="w-9 h-10 rounded-xl flex items-center justify-center shrink-0"
          style={botao} aria-label={`Aumentar ${rotulo}`}><Plus size={18} strokeWidth={2.5} /></button>
      </div>
      <div className="text-[11px] font-medium text-center h-4" style={{ color: dicaCor || c.muted }}>{dica || ""}</div>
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
  [/salto/, ["quadriceps"], ["gluteos", "panturrilha"]],
  [/bulgaro|afundo/, ["quadriceps", "gluteos"], ["adutores"]],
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
function MapaMusculos({ c, valores }) {
  const cor = (k) => {
    const v = valores[k] || 0;
    return v <= 0 ? { fill: c.surface2 } : { fill: c.accent, fillOpacity: 0.3 + 0.7 * Math.min(1, v / META_SERIES) };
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
  const [vista, setVista] = useState("resumo");
  if (!series.length) return <Vazio c={c} texto="Seu histórico aparece aqui depois da primeira série registrada." />;
  return (
    <div className="px-4 space-y-4">
      <Segmentado c={c} valor={vista} setValor={setVista}
        opcoes={[["resumo", "Resumo"], ["treinos", "Treinos"], ["exercicios", "Exercícios"]]} />
      {vista === "resumo" && <HistResumo c={c} series={series} />}
      {vista === "treinos" && <HistTreinos c={c} series={series} />}
      {vista === "exercicios" && <HistExercicios c={c} series={series} treinos={treinos} />}
    </div>
  );
}

/* ---------- Resumo: números do mês, mapa de músculos, séries por semana */
function HistResumo({ c, series }) {
  const [infoMapa, setInfoMapa] = useState(false);
  const h = hoje();
  const d30 = addDias(h, -29), d60 = addDias(h, -59), d7 = addDias(h, -6);

  const dados = useMemo(() => {
    const comDia = series.map((s) => ({ ...s, dia: diaLocal(s.data) }));
    const janela = (de, ate) => comDia.filter((s) => s.dia >= de && s.dia <= ate);
    const stats = (l) => ({
      treinos: new Set(l.map((s) => s.dia)).size,
      series: l.length,
      volume: l.reduce((n, s) => n + (Number(s.carga) || 0) * (Number(s.reps) || 0), 0) / 1000,
    });
    const atual = stats(janela(d30, h));
    const antes = stats(janela(d60, addDias(d30, -1)));
    const musc = seriesPorMusculo(janela(d7, h));
    /* séries por semana, últimas 8 semanas (segunda a domingo) */
    const seg = segundaDe(h);
    const semanas = Array.from({ length: 8 }, (_, i) => {
      const ini = addDias(seg, -7 * (7 - i));
      const fim = addDias(ini, 6);
      return { ini, rotulo: dataBR(ini).slice(0, 5), series: janela(ini, fim).length, atual: i === 7 };
    });
    return { atual, antes, musc, semanas };
  }, [series, h]); // eslint-disable-line

  const { atual, antes, musc, semanas } = dados;
  const ordem = MUSCULOS.map(([k]) => k).sort((a, b) => musc[b] - musc[a]);
  const maxBarra = Math.max(20, ...Object.values(musc));

  const tiles = [
    ["Treinos", atual.treinos, atual.treinos - antes.treinos, ""],
    ["Séries", atual.series, atual.series - antes.series, ""],
    ["Volume", fmtNum(atual.volume), atual.volume - antes.volume, " t"],
  ];

  return (
    <>
      <div>
        <div className="flex items-baseline justify-between px-1 pb-2">
          <span className="text-sm font-bold">Últimos 30 dias</span>
          <span className="text-xs" style={{ color: c.muted }}>vs. 30 dias antes</span>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {tiles.map(([rot, v, delta, un]) => (
            <div key={rot} className="rounded-3xl px-3 py-3" style={{ background: c.surface, boxShadow: c.sombra }}>
              <div className="text-xs font-semibold" style={{ color: c.muted }}>{rot}</div>
              <div className="text-[26px] font-extrabold tracking-tight leading-tight">{v}<span className="text-sm font-bold" style={{ color: c.muted }}>{un}</span></div>
              <div className="text-xs font-bold" style={{ color: Math.round(delta * 10) === 0 ? c.muted : delta > 0 ? c.ok : c.pr }}>
                {Math.round(delta * 10) === 0 ? "=" : `${delta > 0 ? "+" : "−"}${fmtNum(Math.abs(delta))}`}
              </div>
            </div>
          ))}
        </div>
      </div>

      <section className="rounded-3xl p-4" style={{ background: c.surface, boxShadow: c.sombra }}>
        <div className="flex items-center justify-between">
          <div>
            <div className="font-bold">Músculos trabalhados</div>
            <div className="text-xs" style={{ color: c.muted }}>séries nos últimos 7 dias</div>
          </div>
          <BotaoIcone c={c} icone={Info} onClick={() => setInfoMapa((v) => !v)} ativo={infoMapa} rotulo="Como ler o mapa" size={16} />
        </div>
        {infoMapa && (
          <p className="text-sm mt-3 p-3 rounded-2xl leading-relaxed" style={{ background: c.surface2, color: c.muted }}>
            Cada série conta 1 para o músculo principal do exercício e ½ para o auxiliar (ex.: supino = peito 1, tríceps e ombro ½).
            Quanto mais forte a cor, mais séries. A marca em <b style={{ color: c.ink }}>{META_SERIES}</b> é o mínimo semanal ligado a mais
            hipertrofia (Schoenfeld, Ogborn & Krieger, 2017). Abaixo disso não é erro, mas mostra o que ficou para trás.
          </p>
        )}
        <div className="mt-3 px-2"><MapaMusculos c={c} valores={musc} /></div>
        <div className="flex items-center justify-center gap-2 mt-2 text-[11px] font-semibold" style={{ color: c.muted }}>
          <span>0</span>
          <span className="h-2 w-24 rounded-full" style={{ background: `linear-gradient(to right, ${c.surface2}, ${c.accent})` }} />
          <span>{META_SERIES}+ séries</span>
        </div>
        <div className="mt-4 space-y-2">
          {ordem.map((k) => {
            const v = musc[k];
            return (
              <div key={k} className="grid items-center gap-3" style={{ gridTemplateColumns: "84px 1fr 34px" }}>
                <span className="text-sm font-medium truncate">{NOME_MUSCULO[k]}</span>
                <div className="h-2.5 rounded-full relative" style={{ background: c.surface2 }}>
                  <div className="h-full rounded-full" style={{ width: `${Math.min(100, (v / maxBarra) * 100)}%`, background: v >= META_SERIES ? c.ok : c.accent, opacity: v ? 1 : 0 }} />
                  <span className="absolute top-[-3px] bottom-[-3px] w-[2px] rounded-full" style={{ left: `${(META_SERIES / maxBarra) * 100}%`, background: c.muted, opacity: 0.6 }} />
                </div>
                <span className="text-sm font-bold text-right" style={{ color: v ? c.ink : c.muted }}>{fmtNum(v)}</span>
              </div>
            );
          })}
        </div>
      </section>

      <section className="rounded-3xl p-4" style={{ background: c.surface, boxShadow: c.sombra }}>
        <div className="flex items-baseline justify-between mb-3">
          <span className="font-bold">Séries por semana</span>
          <span className="text-xs" style={{ color: c.muted }}>últimas 8 semanas</span>
        </div>
        <div style={{ height: 150 }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={semanas} margin={{ top: 16, right: 0, bottom: 0, left: 0 }}>
              <XAxis dataKey="rotulo" tick={{ fill: c.muted, fontSize: 10 }} tickLine={false} axisLine={false} interval={0} />
              <Bar dataKey="series" radius={[6, 6, 6, 6]} label={{ position: "top", fill: c.muted, fontSize: 11, fontWeight: 700 }}>
                {semanas.map((s) => <Cell key={s.ini} fill={c.accent} fillOpacity={s.atual ? 1 : 0.4} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>
    </>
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
      at.volume += (Number(s.carga) || 0) * (Number(s.reps) || 0);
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
                          {fmtKg(s.carga)} × {s.reps}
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
      const at = m.get(d) || { data: d, carga: 0, reps: 0, series: 0, volume: 0 };
      at.carga = Math.max(at.carga, s.carga);
      at.reps += s.reps;
      at.series += 1;
      at.volume += (Number(s.carga) || 0) * (Number(s.reps) || 0);
      m.set(d, at);
    });
    return [...m.values()].sort((a, b) => a.data.localeCompare(b.data));
  }, [series, sel]);

  const grafico = porDia.map((d) => ({ ...d, rotulo: dataBR(d.data).slice(0, 5) }));
  const ultimos5 = [...porDia].reverse().slice(0, 5);
  const val = (d) => (metrica === "carga" ? d.carga : Math.round(d.volume));
  const unidade = metrica === "carga" ? "kg" : "kg·rep";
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
          <div className="w-44"><Segmentado c={c} valor={metrica} setValor={setMetrica} opcoes={[["carga", "Carga"], ["volume", "Volume"]]} /></div>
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
                labelStyle={{ color: c.muted }} formatter={(v) => [`${v} ${unidade}`, metrica]} />
              <Line type="monotone" dataKey={metrica === "carga" ? "carga" : "volume"} stroke={c.accent} strokeWidth={2.5}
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
            <span className="text-right font-bold">{fmtKg(d.carga)}</span>
            <span className="text-right" style={{ color: c.muted }}>{d.series}</span>
            <span className="text-right" style={{ color: c.muted }}>{d.reps}</span>
            <span className="text-right" style={{ color: c.muted }}>{Math.round(d.volume)}</span>
          </div>
        ))}
      </section>
    </>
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
            const marco = marcos.find((m) => m.data === iso(dia));
            const cor = marco ? (TIPOS_MARCO.find((t) => t.id === marco.tipo) || TIPOS_MARCO[0]).cor : null;
            return (
              <button type="button" key={dia} onClick={() => setForm({ data: iso(dia), tipo: marco?.tipo || "pr", nota: marco?.nota || "" })}
                className="aspect-square rounded-lg flex flex-col items-center justify-center text-sm"
                style={{ background: marco ? c.surface2 : "transparent", fontFamily: MONO }}>
                <span style={{ color: marco ? c.ink : c.muted }}>{dia}</span>
                {cor && <span className="w-1.5 h-1.5 rounded-full mt-0.5" style={{ background: cor }} />}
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

function CardAquecimento({ c, aq, feitos, toggle }) {
  const [aberto, setAberto] = useState(false);
  const total = aq.itens.length;
  const ok = feitos.length >= total;
  return (
    <div className="rounded-3xl overflow-hidden" style={{ background: c.surface, boxShadow: c.sombra }}>
      <button type="button" onClick={() => setAberto((a) => !a)} className="w-full flex items-center gap-2.5 px-4 py-3 text-left">
        <Flame size={17} style={{ color: ok ? c.ok : c.warn, flexShrink: 0 }} />
        <span className="flex-1 text-sm font-semibold">
          Aquecimento <span style={{ color: c.muted, fontWeight: 500 }}>· {aq.duracao}</span>
        </span>
        <span className="text-xs font-bold" style={{ color: ok ? c.ok : c.muted }}>{ok ? "feito" : `${feitos.length}/${total}`}</span>
        <ChevronDown size={16} style={{ color: c.muted, transform: aberto ? "rotate(180deg)" : "none", transition: "transform .15s" }} />
      </button>
      {aberto && (
        <div className="px-4 pb-3.5" style={{ borderTop: `1px solid ${c.line}` }}>
          {aq.itens.map((it, i) => {
            const f = feitos.includes(i);
            return (
              <button type="button" key={i} onClick={() => toggle(i)} className="w-full flex items-start gap-3 pt-3 text-left">
                <span className="w-5 h-5 rounded-md flex items-center justify-center shrink-0 mt-0.5"
                  style={{ background: f ? c.ok : "transparent", border: `1.5px solid ${f ? c.ok : c.line}` }}>
                  {f && <Check size={13} strokeWidth={3} color="#fff" />}
                </span>
                <span className="text-sm leading-snug">
                  <b style={{ color: f ? c.muted : c.ink, textDecoration: f ? "line-through" : "none" }}>{it.nome}</b>
                  <span className="block" style={{ color: c.muted }}>{it.detalhe}</span>
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------- cardio */

function CardCardio({ c, cardios, registrar, remover, bike, abrirBike, embutido }) {
  const rec = cardioDoDia();
  const emAndamento = !!bike && !!bike.inicio && !bike.fim;
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!emAndamento) return;
    const iv = setInterval(() => setTick((n) => n + 1), 1000);
    return () => clearInterval(iv);
  }, [emAndamento]);
  if (!rec && !emAndamento) return null;

  const deHoje = cardios.filter((x) => x.data === hoje());
  const feito = deHoje.length > 0 && !emAndamento;
  const tipo = emAndamento ? bike.tipo : rec.tipo;
  const nome = TIPO_CARDIO[tipo] || tipo;
  const min = emAndamento ? Math.round(bike.etapas.reduce((n, e) => n + e.seg, 0) / 60) : rec.min;
  const est = emAndamento ? estadoBike(bike) : null;
  const ultimo = deHoje.at(-1);
  const minFeitos = deHoje.reduce((n, x) => n + (x.minutos || 0), 0);
  const sub = emAndamento
    ? bike.pausadoEm ? "pausado" : `${ETAPAS_BIKE[est.etapa.tipo].nome.toLowerCase()} · faltam ${mmss(Math.ceil((est.totalMs - est.decMs) / 1000))}`
    : feito ? `feito hoje · ${minFeitos} min${ultimo?.km ? ` · ${String(ultimo.km).replace(".", ",")} km` : ""}`
    : rec.opcional ? "opcional" : rec.nota || "zona 2 · depois da musculação";
  const corIcone = emAndamento ? c.accent : feito ? c.ok : c.ink;
  return (
    <div className={`flex items-center gap-3 ${embutido ? "px-5 py-3.5" : "p-4 rounded-3xl"}`}
      style={embutido ? { borderTop: `1px solid ${c.line}` } : { background: c.surface, boxShadow: c.sombra }}>
      <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0" style={{ background: emAndamento || feito ? `${corIcone}1F` : c.surface2 }}>
        <Bike size={20} style={{ color: corIcone }} />
      </div>
      <div className="flex-1 min-w-0">
        <div className="text-[15px] font-semibold">{nome} · {min} min</div>
        <div className="text-xs truncate" style={{ color: emAndamento ? c.accent : feito ? c.ok : c.muted }}>{sub}</div>
      </div>
      {emAndamento ? (
        <button type="button" onClick={abrirBike}
          className="px-4 py-2 rounded-xl text-sm font-bold shrink-0 flex items-center gap-1.5"
          style={{ background: c.accent, color: c.accentInk }} aria-label="Abrir o cronômetro da bike">
          Abrir <ArrowRight size={15} />
        </button>
      ) : feito ? (
        <button type="button" onClick={() => deHoje.forEach((x) => remover(x.id))}
          className="px-4 py-2 rounded-xl text-sm font-bold shrink-0 flex items-center gap-1.5"
          style={{ background: `${c.ok}1F`, color: c.ok }} aria-label="Desfazer cardio">
          <Check size={16} strokeWidth={3} /> Feito
        </button>
      ) : (
        <div className="flex items-center gap-1 shrink-0">
          <button type="button" onClick={() => registrar({ tipo: rec.tipo, minutos: rec.min })}
            className="px-2.5 py-2 rounded-xl text-sm font-semibold" style={{ color: c.muted }}
            aria-label="Marcar cardio como feito sem o cronômetro">Fiz</button>
          {abrirBike && (
            <button type="button" onClick={abrirBike}
              className="px-3.5 py-2 rounded-xl text-sm font-bold flex items-center gap-1.5"
              style={embutido ? { background: c.surface2, color: c.ink } : { background: c.accent, color: c.accentInk }}
              aria-label="Começar o cronômetro da bike">
              <Play size={14} fill="currentColor" /> Começar
            </button>
          )}
        </div>
      )}
    </div>
  );
}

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
          <section className="rounded-3xl p-6 text-center" style={{ background: c.surface, boxShadow: c.sombra }}>
            <div className="text-4xl mb-1">🏁</div>
            <div className="text-xl font-extrabold">{bike.parcial ? "Bike encerrada" : "Bike concluída!"}</div>
            <div className="text-5xl font-extrabold tabular-nums mt-2" style={{ color: c.ok }}>{minutosBike(est.realMs)} min</div>
            <div className="text-sm mt-1" style={{ color: c.muted }}>registrado no histórico</div>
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
  const cor = corEtapaBike(tipo, c);
  const pausado = !!bike.pausadoEm;
  const forte = !!et.forte;
  const restS = Math.ceil(est.restanteEtapaMs / 1000);
  const faltaS = Math.ceil((est.totalMs - est.decMs) / 1000);
  const prox = est.proxima ? ETAPAS_BIKE[est.proxima.tipo] : null;
  const btnLado = "h-14 w-16 rounded-2xl text-sm font-bold flex items-center justify-center shrink-0 disabled:opacity-30";
  return (
    <div>
      {topo(`${nome} · ${rotuloModo}`, `${mmss(Math.floor(est.realMs / 1000))} pedalando · faltam ${mmss(faltaS)}`, sair, "Voltar (a bike continua)")}
      <div className="px-4 pt-3 space-y-3">
        <section className="rounded-3xl px-5 py-7 text-center"
          style={{ background: forte ? cor : `${cor}1F`, color: forte ? "#fff" : c.ink, opacity: pausado ? 0.6 : 1 }}
          aria-live="polite">
          <div className="text-base font-extrabold uppercase tracking-[0.12em]" style={{ color: forte ? "#fff" : cor }}>
            {pausado ? "Pausado" : et.nome}{tipo === "tiro" && !pausado ? ` ${est.tiroN} de ${est.nTiros}` : ""}
          </div>
          <div className="font-extrabold tabular-nums leading-none my-3" style={{ fontSize: 96, letterSpacing: "-0.04em" }}>
            {mmss(restS)}
          </div>
          <div className="text-sm font-medium" style={{ color: forte ? "rgba(255,255,255,.85)" : c.muted }}>{et.dica}</div>
        </section>

        {/* barra do treino inteiro, uma fatia por etapa */}
        <div className="flex gap-[2px] h-2.5 rounded-full overflow-hidden" aria-hidden="true">
          {bike.etapas.map((e, i) => {
            const ce = corEtapaBike(e.tipo, c);
            const pct = i < est.idx ? 100 : i > est.idx ? 0 : (1 - est.restanteEtapaMs / (e.seg * 1000)) * 100;
            return (
              <div key={i} className="h-full relative" style={{ flexGrow: e.seg, flexBasis: 0, background: `${ce}33`, minWidth: 3 }}>
                <div className="absolute inset-y-0 left-0" style={{ width: `${pct}%`, background: ce }} />
              </div>
            );
          })}
        </div>

        <div className="flex items-center justify-between text-sm px-1">
          <span style={{ color: c.muted }}>Depois</span>
          <span className="font-semibold flex items-center gap-1.5">
            {prox ? (
              <>
                <span className="w-2 h-2 rounded-full" style={{ background: corEtapaBike(est.proxima.tipo, c) }} />
                {prox.nome} · {mmss(est.proxima.seg)}
              </>
            ) : "fim 🏁"}
          </span>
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
  const cor = corEtapaBike(est.etapa.tipo, c);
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

function TelaCorpo({ c, pesos, setPesos }) {
  const ordenados = useMemo(() => [...pesos].sort((a, b) => a.data.localeCompare(b.data)), [pesos]);
  const ultimo = ordenados.at(-1);
  const [kg, setKg] = useState(ultimo ? String(ultimo.kg) : "");
  const [cintura, setCintura] = useState("");
  const [data, setData] = useState(hoje());
  const [erro, setErro] = useState("");
  const [info, setInfo] = useState(false);

  /* média dos registros nos `dias` dias que terminam em `fim` */
  const media = useCallback((fim, dias = 7) => {
    const ini = addDias(fim, -(dias - 1));
    const xs = ordenados.filter((p) => p.data >= ini && p.data <= fim);
    return xs.length ? xs.reduce((n, p) => n + p.kg, 0) / xs.length : null;
  }, [ordenados]);

  const m7 = media(hoje());
  const m7ant = media(addDias(hoje(), -7));
  const delta = m7 != null && m7ant != null ? m7 - m7ant : null;
  const pctSemana = delta != null ? (delta / m7ant) * 100 : null;
  const grafico = ordenados.map((p) => ({
    rotulo: dataBR(p.data).slice(0, 5),
    kg: p.kg,
    media: Math.round(media(p.data) * 10) / 10,
  }));
  const cinturas = ordenados.filter((p) => p.cintura);
  const ultCintura = cinturas.at(-1);

  const salvar = () => {
    const k = Number(String(kg).replace(",", "."));
    if (!k || k < 30 || k > 250) return setErro("Confere o peso (em kg).");
    const ci = cintura ? Number(String(cintura).replace(",", ".")) : null;
    if (ci != null && (isNaN(ci) || ci < 40 || ci > 200)) return setErro("Confere a cintura (em cm).");
    setErro("");
    setPesos((ps) => {
      const antigo = ps.find((p) => p.data === data);
      const novo = { id: antigo?.id || uid(), data, kg: k };
      const ciFinal = ci ?? antigo?.cintura;
      if (ciFinal) novo.cintura = ciFinal;
      return [...ps.filter((p) => p.data !== data), novo];
    });
    setCintura("");
  };

  let leitura = null;
  if (pctSemana != null) {
    if (pctSemana < -0.7) leitura = { tom: "warn", txt: "Caindo rápido (mais de 0,7%/semana). Para ganhar massa, coma um pouco mais." };
    else if (pctSemana <= 0.25) leitura = { tom: "ok", txt: "No alvo: estável ou caindo devagar. Se as cargas sobem e a cintura não aumenta, está funcionando." };
    else leitura = { tom: "warn", txt: "Subindo. Tudo bem se a cintura ficar parada; se a cintura subir junto, ajuste a alimentação." };
  }

  return (
    <div className="px-4 space-y-4">
      <div className="grid grid-cols-3 gap-2">
        {[
          ["último", ultimo ? fmt1(ultimo.kg) : "—", ultimo ? dataBR(ultimo.data).slice(0, 5) : "sem registro"],
          ["média 7 dias", fmt1(m7), "kg"],
          ["vs semana ant.", delta != null ? `${delta > 0 ? "+" : ""}${fmt1(delta)}` : "—",
            pctSemana != null ? `${pctSemana > 0 ? "+" : ""}${pctSemana.toFixed(1).replace(".", ",")}%` : "precisa de 2 semanas"],
        ].map(([k, v, sub]) => (
          <div key={k} className="p-3 rounded-2xl" style={{ background: c.surface, boxShadow: c.sombra }}>
            <div className="text-[11px] font-semibold" style={{ color: c.muted }}>{k}</div>
            <div className="text-xl font-bold mt-1" style={{ fontFamily: MONO }}>{v}</div>
            <div className="text-[11px]" style={{ color: c.muted, fontFamily: MONO }}>{sub}</div>
          </div>
        ))}
      </div>

      {leitura && (
        <div className="px-3 py-2.5 rounded-xl text-sm" style={{ background: c.surface2, color: c[leitura.tom] }}>{leitura.txt}</div>
      )}

      <div className="p-4 rounded-3xl space-y-3" style={{ background: c.surface, boxShadow: c.sombra }}>
        <div className="flex items-center justify-between gap-2">
          <span className="font-bold flex items-center gap-2 flex-1"><Scale size={17} /> Registrar</span>
          <BotaoIcone c={c} icone={Info} onClick={() => setInfo((v) => !v)} ativo={info} rotulo="Como se pesar" size={16} />
          <input type="date" value={data} max={hoje()} onChange={(e) => setData(e.target.value || hoje())}
            className="px-2 py-1 rounded-lg text-sm outline-none"
            style={{ background: c.surface2, color: c.ink, border: `1px solid ${c.line}`, fontFamily: MONO, colorScheme: "inherit" }} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Stepper c={c} rotulo="Peso (kg)" valor={kg} setValor={setKg} passo={0.1} min={0} />
          <Stepper c={c} rotulo="Cintura (cm)" valor={cintura} setValor={setCintura} passo={0.5} min={0} dica="opcional" />
        </div>
        {erro && <div className="text-sm" style={{ color: c.pr }}>{erro}</div>}
        <button type="button" onClick={salvar} className="w-full py-3 rounded-xl font-semibold flex items-center justify-center gap-2"
          style={{ background: c.accent, color: c.accentInk }}>
          <Check size={18} /> Salvar {data === hoje() ? "hoje" : dataBR(data).slice(0, 5)}
        </button>
        {info && <p className="text-sm p-3 rounded-2xl leading-relaxed" style={{ background: c.surface2, color: c.muted }}>
          Pese-se sempre do mesmo jeito: em casa, de manhã, depois do banheiro e antes de comer ou beber. O peso de um dia varia 1–2 kg por água e comida, então o que vale é a média de 7 dias.
          A balança mudou em 07/12 (academia → casa): compare as médias só a partir de 14/12.
          Cintura: domingo de manhã, fita na altura do umbigo, barriga relaxada.
        </p>}
      </div>

      {grafico.length > 1 && (
        <div className="p-4 rounded-2xl" style={{ background: c.surface, boxShadow: c.sombra }}>
          <div className="flex items-center gap-4 text-xs mb-2" style={{ color: c.muted, fontFamily: MONO }}>
            <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full" style={{ background: c.muted }} />dia</span>
            <span className="flex items-center gap-1.5"><span className="w-3 h-0.5 rounded" style={{ background: c.accent }} />média 7 dias</span>
          </div>
          <div style={{ height: 190 }}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={grafico} margin={{ top: 4, right: 8, bottom: 0, left: -6 }}>
                <CartesianGrid stroke={c.grid} vertical={false} />
                <XAxis dataKey="rotulo" tick={{ fill: c.muted, fontSize: 11, fontFamily: MONO }} tickLine={false} axisLine={false} />
                <YAxis domain={["dataMin - 1", "dataMax + 1"]} tick={{ fill: c.muted, fontSize: 11, fontFamily: MONO }}
                  tickLine={false} axisLine={false} width={40} tickFormatter={(v) => Math.round(v)} />
                <Tooltip
                  contentStyle={{ background: c.surface2, border: `1px solid ${c.line}`, borderRadius: 12, color: c.ink, fontFamily: MONO, fontSize: 12 }}
                  labelStyle={{ color: c.muted }} formatter={(v, n) => [`${fmt1(v)} kg`, n === "kg" ? "dia" : "média 7d"]} />
                <Line type="monotone" dataKey="kg" stroke="transparent" dot={{ r: 3, fill: c.muted, strokeWidth: 0 }} activeDot={{ r: 5 }} isAnimationActive={false} />
                <Line type="monotone" dataKey="media" stroke={c.accent} strokeWidth={2.5} dot={false} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {ultCintura && (
        <div className="px-4 py-3 rounded-2xl flex items-center justify-between text-sm"
          style={{ background: c.surface, boxShadow: c.sombra }}>
          <span style={{ color: c.muted }}>cintura · {dataBR(ultCintura.data).slice(0, 5)}</span>
          <span className="font-semibold">
            {fmt1(ultCintura.cintura)} cm
            {cinturas.length > 1 && (() => {
              const d = ultCintura.cintura - cinturas[0].cintura;
              return <span className="ml-2" style={{ color: d <= 0 ? c.ok : c.warn }}>{d > 0 ? "+" : ""}{fmt1(d)} desde {dataBR(cinturas[0].data).slice(0, 5)}</span>;
            })()}
          </span>
        </div>
      )}

      {ordenados.length > 0 && (
        <div className="rounded-2xl overflow-hidden" style={{ background: c.surface, boxShadow: c.sombra }}>
          {[...ordenados].reverse().slice(0, 14).map((p, i) => (
            <div key={p.id || p.data} className="flex items-center gap-3 px-4 py-2.5 text-sm"
              style={{ fontFamily: MONO, borderTop: i ? `1px solid ${c.line}` : "none" }}>
              <span style={{ color: c.muted }}>{dataBR(p.data)}</span>
              <span className="ml-auto font-semibold">{fmt1(p.kg)} kg</span>
              <span className="w-16 text-right" style={{ color: c.muted }}>{p.cintura ? `${fmt1(p.cintura)} cm` : ""}</span>
              <button type="button" onClick={() => setPesos((ps) => ps.filter((x) => x.data !== p.data))} aria-label="Remover registro">
                <Trash2 size={14} style={{ color: c.muted }} />
              </button>
            </div>
          ))}
        </div>
      )}

      {!ordenados.length && <Vazio c={c} texto="Registre seu peso todo dia de manhã, em casa. Com uma semana de dados aparece a média e o gráfico." />}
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
          Sábado e domingo são opcionais: treine só se tiver vontade, descansar também conta. Toda manhã: rotina Acorda.
        </p>
      </Secao>

      <Secao c={c} titulo="como treinar">
        <Itens c={c} itens={[
          ["Quanto puxar", "termine as séries com 1–3 reps sobrando. Chegar perto da falha faz crescer; ir até a falha em toda série não traz ganho extra e cansa mais (Refalo et al., 2023)."],
          ["Quando subir a carga", "progressão dupla: fechou TODAS as séries no teto da faixa (ex.: 3×10 em 8–10)? Na próxima, suba o menor salto possível e volte ao começo da faixa. Polia/máquina: +1 placa. Halter: o próximo que existe (de 1 em 1 kg até 10, de 2 em 2 a partir de 12). Barra, Smith e leg press: +1 kg por lado. Se o salto passar de ~10% da carga, faça 2 reps acima do teto antes de subir."],
          ["Descanso", "2–3 min nos exercícios grandes (agachamento, leg press, supino, puxada, remadas); 60–90 s nos isolados. Descansos de 1 min deram menos ganho (Schoenfeld et al., 2016; Singer et al., 2024)."],
          ["Volume", "10–15 séries duras por músculo por semana, divididas em 2 dias. Acima disso o ganho extra é pequeno e o cansaço cobra (Schoenfeld et al., 2017; Pelland et al., 2024). A dorsal esquerda ganha 2 séries a mais por semana para alcançar a direita."],
          ["Bi-sets", "dois exercícios de grupos diferentes em sequência (ex.: supino + puxada): faz um, vai direto para o outro sem descanso, e só então descansa. Um descanso por rodada. Corta o tempo da sessão sem perder ganho (Iversen et al., 2021). Não use nos exercícios principais de perna. No app, o bi-set aparece em roxo."],
          ["Prevenção para a quadra", "saltos (potência), nórdico (posterior) e Copenhagen (virilha) entram porque ponta corre, salta e corta o tempo todo. O nórdico reduziu pela metade as lesões de posterior (van Dyk et al., 2019); o programa de adutor reduziu os problemas de virilha no futebol (Harøy et al., 2019)."],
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

function BarraTimer({ c, restante, total, pausado, acabou, alternar, mais, fechar, comPilula }) {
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
          <button type="button" onClick={mais} className="px-3 py-2 rounded-xl text-sm font-semibold"
            style={{ background: c.surface2, fontFamily: MONO }}>+15s</button>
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
    { id: "historico", icone: History, label: "Histórico" },
    { id: "corpo", icone: Scale, label: "Corpo" },
    { id: "mais", icone: MoreHorizontal, label: "Mais", tambem: ["marcos", "guia"] },
  ];
  return (
    <nav className="fixed bottom-0 left-0 right-0 z-30"
      style={{ background: `${c.surface}F2`, borderTop: `1px solid ${c.line}`, backdropFilter: "blur(16px)", WebkitBackdropFilter: "blur(16px)" }}>
      <div className="max-w-md mx-auto grid grid-cols-4" style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
        {itens.map((i) => {
          const Icone = i.icone;
          const ativo = aba === i.id || (i.id === "treinos" && aba === "sessao") || i.tambem?.includes(aba);
          return (
            <button type="button" key={i.id} onClick={() => setAba(i.id)}
              className="flex flex-col items-center gap-1 pt-2.5 pb-2" style={{ color: ativo ? c.accent : c.muted }}>
              <Icone size={22} strokeWidth={ativo ? 2.4 : 2} />
              <span className="text-[11px] font-semibold">{i.label}</span>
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
