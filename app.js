// Tela do Diário de bolso. Os dados ficam só no armazenamento do aparelho.
const CHAVE = "diario";
const $ = (s) => document.querySelector(s);

let D = carregar();
const tela = { aba: "chamada", data: L.iso(new Date()), turma: L.turmaAgora(D.horarios, new Date()), aval: null };

function carregar() {
  const bruto = localStorage.getItem(CHAVE);
  if (!bruto) return L.vazio();
  try {
    return { ...L.vazio(), ...JSON.parse(bruto) };
  } catch {
    // nunca jogar fora o que não deu para ler
    localStorage.setItem(`${CHAVE}-ilegivel-${Date.now()}`, bruto);
    return L.vazio();
  }
}

function salvar() {
  try {
    localStorage.setItem(CHAVE, JSON.stringify(D));
  } catch {
    avisar("NÃO SALVOU: o armazenamento do celular está cheio.");
  }
}

// el("button", {class: "x", onclick}, "texto", filhos) — sempre texto, nunca HTML
function el(tag, props = {}, ...filhos) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith("on")) e[k] = v;
    else if (v !== false && v != null) e.setAttribute(k, v === true ? "" : v);
  }
  e.append(...filhos.flat().filter((f) => f != null && f !== false));
  return e;
}

const cartao = (...f) => el("section", { class: "cartao" }, ...f);
const lista = (...f) => el("section", { class: "cartao lista" }, ...f);
const ESTADOS = { C: "presente", F: "falta", J: "falta justificada" };
const botao = (texto, onclick, classe = "") => el("button", { type: "button", class: classe, onclick }, texto);
const br = (dia) => (dia ? dia.split("-").reverse().slice(0, 2).join("/") : "");
const dataAtual = () => new Date(`${tela.data}T12:00`);
const alunos = () => D.turmas[tela.turma]?.alunos || [];
const chave = () => `${tela.turma}|${tela.data}`;
const id = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

function lerAula() {
  return D.aulas[chave()] || { ha: L.haNoDia(D.horarios, tela.turma, dataAtual()) || 1, texto: "", faltas: {}, chamada: false };
}
function mudarAula(mudanca) {
  D.aulas[chave()] = { ...lerAula(), ...mudanca };
  salvar();
}

let relogioAviso;
function avisar(texto) {
  const a = $("#aviso");
  a.textContent = texto;
  a.hidden = false;
  clearTimeout(relogioAviso);
  relogioAviso = setTimeout(() => (a.hidden = true), 3500);
}

async function copiar(texto) {
  if (!texto) return avisar("Nada para copiar.");
  try {
    await navigator.clipboard.writeText(texto);
    avisar("Copiado.");
  } catch {
    avisar("O navegador não deixou copiar.");
  }
}

function seletorHa(aula) {
  return el("div", { class: "segmentos", role: "group", "aria-label": "Aulas neste dia" }, [1, 2, 3, 4].map((n) =>
    botao(`${n} aula${n > 1 ? "s" : ""}`, () => {
      // falta não pode passar do número de aulas do dia
      const faltas = Object.fromEntries(Object.entries(aula.faltas).map(([a, f]) => [a, Math.min(parseInt(f), n) + f.slice(-1)]));
      mudarAula({ ha: n, faltas });
      desenhar();
    }, n === aula.ha ? "ligada" : "")));
}

function telaChamada() {
  const aula = lerAula();
  if (!alunos().length) return cartao(el("p", {}, "Esta turma ainda não tem lista de alunos."),
    botao("Adicionar alunos", () => ir("mais"), "principal"));
  const nomes = alunos();
  const faltas = nomes.filter((n) => aula.faltas[n]);
  return [
    cartao(seletorHa(aula),
      botao("Todos presentes", () => {
        if (faltas.length && !confirm(`Apagar as ${faltas.length} faltas marcadas?`)) return;
        mudarAula({ faltas: {}, chamada: true });
        desenhar();
      }, "principal"),
      aula.chamada
        ? el("p", { class: "placar" }, el("b", {}, String(nomes.length - faltas.length)), `de ${nomes.length} presentes`)
        : el("p", { class: "leve" }, "Chamada ainda não feita. Toque num aluno: C presente, F falta, J justificada.")),
    lista(nomes.map((nome, i) => {
      const estado = aula.faltas[nome] || "C";
      return el("button", {
        type: "button", class: "linha", "aria-label": `${nome}: ${ESTADOS[estado.slice(-1)]} (${estado})`,
        onclick: () => {
          navigator.vibrate?.(8);
          const novo = L.ciclo(estado, aula.ha);
          const f = { ...aula.faltas, [nome]: novo };
          if (novo === "C") delete f[nome];
          mudarAula({ faltas: f, chamada: true });
          desenhar();
        },
      }, el("span", { class: "num" }, String(i + 1)), el("span", { class: "nome" }, nome),
        el("span", { class: `marca ${estado.slice(-1)}` }, estado));
    })),
    faltas.length ? botao("Copiar faltas", () => copiar(faltas.map((n) => `${n}: ${aula.faltas[n]}`).join("\n")), "solto") : null,
  ];
}

function telaAula() {
  const aula = lerAula();
  const antes = Object.entries(D.aulas)
    .map(([k, a]) => [...k.split("|"), a.texto])
    .filter(([t, dia, texto]) => t === tela.turma && dia < tela.data && texto)
    .sort((a, b) => b[1].localeCompare(a[1]))
    .slice(0, 5);
  const campo = el("textarea", { rows: 6, placeholder: "O que foi feito nesta aula", oninput: (e) => mudarAula({ texto: e.target.value }) });
  campo.value = aula.texto;
  const doCofre = D.ultimas[tela.turma];
  return [
    ...avisos(),
    cartao(el("h2", {}, "Descrição da aula"), seletorHa(aula), campo,
      botao("Copiar descrição", () => copiar(campo.value.trim()), "principal")),
    antes.length
      ? cartao(el("h2", {}, "Aulas anteriores"), antes.map(([, dia, texto]) => el("p", {}, el("b", {}, br(dia) + " "), texto)))
      : doCofre ? cartao(el("h2", {}, "Última registrada"), el("p", {}, el("b", {}, doCofre[0] + " "), doCofre[1])) : null,
  ];
}

function telaNotas() {
  const aval = D.avaliacoes.find((a) => a.id === tela.aval && a.turma === tela.turma);
  if (aval) return telaLancar(aval);
  const codigo = el("input", { placeholder: "Código (PR1, TR1…)", autocapitalize: "characters", maxlength: 8 });
  const assunto = el("input", { placeholder: "Assunto" });
  const minhas = D.avaliacoes.filter((a) => a.turma === tela.turma).sort((a, b) => b.data.localeCompare(a.data));
  return [
    cartao(el("h2", {}, "Nova avaliação"), codigo, assunto,
      botao(`Criar em ${br(tela.data)}`, () => {
        if (!codigo.value.trim()) return avisar("Falta o código da avaliação.");
        tela.aval = id();
        D.avaliacoes.push({ id: tela.aval, turma: tela.turma, codigo: codigo.value.trim().toUpperCase(), data: tela.data, assunto: assunto.value.trim(), notas: {} });
        salvar();
        desenhar();
      }, "principal")),
    minhas.length ? lista(minhas.map((a) => el("button", { type: "button", class: "linha", onclick: () => { tela.aval = a.id; desenhar(); } },
      el("span", { class: "quando" }, br(a.data)),
      el("span", { class: "nome" }, `${a.codigo}${a.assunto ? " · " + a.assunto : ""}`),
      el("span", { class: "leve" }, `${Object.keys(a.notas).length}/${alunos().length}`)))) : null,
  ];
}

function telaLancar(aval) {
  return [
    cartao(el("h2", {}, `${aval.codigo} · ${br(aval.data)}`), el("p", { class: "leve" }, aval.assunto || "sem assunto"),
      botao("‹ Voltar", () => { tela.aval = null; desenhar(); }, "solto")),
    lista(alunos().map((nome) => {
      const campo = el("input", { class: "nota", inputmode: "decimal", value: aval.notas[nome] || "", "aria-label": `Nota de ${nome}`,
        onchange: (e) => {
          const v = L.lerNota(e.target.value);
          e.target.classList.toggle("errada", v === undefined);
          if (v === undefined) return avisar("Nota vai de 0 a 10. Não salvei essa.");
          if (v) aval.notas[nome] = v; else delete aval.notas[nome];
          e.target.value = v;
          salvar();
        } });
      return el("div", { class: "linha" }, el("span", { class: "nome" }, nome), campo,
        botao("NI", () => { aval.notas[nome] = "NI"; campo.value = "NI"; salvar(); }, "mini"));
    })),
    botao("Copiar notas", () => copiar(alunos().filter((n) => aval.notas[n]).map((n) => `${n}: ${aval.notas[n]}`).join("\n")), "solto"),
    botao("Excluir avaliação", () => {
      if (!confirm(`Excluir ${aval.codigo} e as notas dela deste celular?`)) return;
      D.avaliacoes = D.avaliacoes.filter((a) => a !== aval);
      tela.aval = null;
      salvar();
      desenhar();
    }, "solto perigo"),
  ];
}

function telaOcorrencias() {
  let tipo = "Bilhete";
  const fichas = el("div", { class: "fichas" });
  const pintar = () => fichas.replaceChildren(...["Bilhete", "Advertência", "Observação"].map((t) =>
    botao(t, () => { tipo = t; pintar(); }, t === tipo ? "ligada" : "")));
  pintar();
  const aluno = el("input", { list: "nomes", placeholder: "Aluno" });
  const texto = el("textarea", { rows: 3, placeholder: "O que aconteceu" });
  const devolver = el("input", { type: "date" });
  const lista = D.ocorrencias.filter((o) => o.turma === tela.turma).sort((a, b) => a.recebido - b.recebido || b.data.localeCompare(a.data));
  const hoje = L.iso(new Date());
  return [
    cartao(fichas, aluno, el("datalist", { id: "nomes" }, alunos().map((n) => el("option", { value: n }))), texto,
      el("label", {}, "Devolver assinado até", devolver),
      botao("Registrar", () => {
        if (!aluno.value.trim() || !texto.value.trim()) return avisar("Preencha o aluno e o que aconteceu.");
        D.ocorrencias.push({ id: id(), turma: tela.turma, data: tela.data, tipo, aluno: aluno.value.trim(), texto: texto.value.trim(), devolver: devolver.value, recebido: false });
        salvar();
        desenhar();
      }, "principal")),
    lista.length ? cartao(lista.map((o) => el("div", { class: "item" + (o.recebido ? " feito" : "") },
      el("b", {}, o.aluno), el("span", { class: "leve" }, ` ${o.tipo} · ${br(o.data)}`),
      el("p", {}, o.texto),
      o.devolver && !o.recebido ? el("p", { class: o.devolver < hoje ? "atraso" : "leve" }, `devolver até ${br(o.devolver)}${o.devolver < hoje ? " — atrasado" : ""}`) : null,
      el("div", { class: "fichas" },
        botao(o.recebido ? "Desfazer" : "Recebido ✓", () => { o.recebido = !o.recebido; salvar(); desenhar(); }),
        botao("Excluir", () => {
          if (!confirm("Excluir esta ocorrência?")) return;
          D.ocorrencias = D.ocorrencias.filter((x) => x !== o);
          salvar();
          desenhar();
        }, "perigo"))))) : null,
  ];
}

async function enviar() {
  const nome = `diario-${L.iso(new Date())}.json`;
  const arq = new File([JSON.stringify({ tipo: "copia", geradoEm: new Date().toISOString(), dados: D })], nome, { type: "application/json" });
  if (navigator.canShare?.({ files: [arq] })) {
    try {
      return await navigator.share({ files: [arq] });
    } catch (e) {
      if (e.name === "AbortError") return;
    }
  }
  el("a", { href: URL.createObjectURL(arq), download: nome }).click();
  avisar("Salvo em Downloads.");
}

async function abrirArquivo(e) {
  const arq = e.target.files[0];
  if (!arq) return;
  try {
    const lido = JSON.parse(await arq.text());
    const novo = L.importar(D, lido);
    if (lido.tipo === "copia" && !confirm("Substituir TUDO que está neste celular pela cópia do arquivo?")) return;
    D = novo;
    salvar();
    tela.turma = L.turmaAgora(D.horarios, new Date()) || tela.turma;
    avisar("Arquivo carregado.");
    desenhar();
  } catch (erro) {
    avisar(erro instanceof SyntaxError ? "Arquivo corrompido ou não é JSON." : erro.message);
  } finally {
    e.target.value = "";
  }
}

function telaMais() {
  const nomes = el("textarea", { rows: 8, placeholder: "Cole a lista, um nome por linha" });
  nomes.value = alunos().join("\n");
  const turma = el("input", { placeholder: "Nova turma, ex.: 701 (Cidade)" });
  const lembrete = el("input", { placeholder: "Lembrete: prova, atividade…" });
  const quando = el("input", { type: "date" });
  const lembretes = [...D.lembretes].sort((a, b) => a.feito - b.feito || (a.data || "9").localeCompare(b.data || "9"));
  return [
    cartao(el("h2", {}, "Lembretes"), lembrete, quando,
      botao("Adicionar", () => {
        if (!lembrete.value.trim()) return avisar("Escreva o lembrete.");
        D.lembretes.push({ id: id(), turma: tela.turma, texto: lembrete.value.trim(), data: quando.value, feito: false });
        salvar();
        desenhar();
      }, "principal"),
      lembretes.map((l) => el("button", { type: "button", class: "linha" + (l.feito ? " feito" : ""), onclick: () => { l.feito = !l.feito; salvar(); desenhar(); } },
        el("span", { class: "quando" }, br(l.data) || "—"), el("span", { class: "nome" }, l.texto), el("span", { class: "leve" }, l.turma || ""))),
      lembretes.some((l) => l.feito) ? botao("Apagar os feitos", () => { D.lembretes = D.lembretes.filter((l) => !l.feito); salvar(); desenhar(); }, "solto perigo") : null),
    tela.turma ? cartao(el("h2", {}, `Alunos · ${tela.turma}`), nomes,
      botao("Salvar lista", () => {
        D.turmas[tela.turma] = { alunos: L.lerNomes(nomes.value) };
        salvar();
        avisar(`${D.turmas[tela.turma].alunos.length} alunos salvos.`);
        desenhar();
      }, "principal")) : null,
    cartao(el("h2", {}, "Turmas"), turma,
      botao("Adicionar turma", () => {
        const t = turma.value.trim();
        if (!t) return;
        D.turmas[t] ||= { alunos: [] };
        tela.turma = t;
        salvar();
        desenhar();
      })),
    cartao(el("h2", {}, "Notebook e cópia de segurança"),
      botao("Enviar ao notebook / salvar cópia", enviar, "principal"),
      el("label", {}, "Carregar arquivo (horário ou cópia)", el("input", { type: "file", accept: ".json,application/json", onchange: abrirArquivo })),
      el("p", { class: "leve" }, "Os dados ficam só neste celular. Se apagar os dados do navegador, eles somem: salve uma cópia de vez em quando.")),
  ];
}

const TELAS = { chamada: telaChamada, aula: telaAula, notas: telaNotas, ocorrencias: telaOcorrencias, mais: telaMais };

function ir(aba) {
  tela.aba = aba;
  tela.aval = null;
  desenhar();
  scrollTo(0, 0);
}

function pintarTempo() {
  const agora = new Date();
  const b = L.proximaAula(D.horarios, agora);
  const turma = b?.turma.split(" ")[0];
  const emAula = b && b.falta !== null;
  const quando = !b ? "sem aulas no calendário"
    : emAula ? `para acabar · ${turma}`
    : `${b.dia === L.iso(agora) ? "começa hoje" : `em ${br(b.dia)}`} · ${turma}`;
  const barra = el("i", {});
  barra.style.width = `${(b?.fracao || 0) * 100}%`;
  $("#tempo").replaceChildren(el("b", {}, emAula ? `${b.falta} min` : b?.ini || "—"), el("span", {}, quando), el("div", {}, barra));
}

// Na aba Aula: bilhetes a receber desta turma e os dois próximos lembretes
function avisos() {
  const hoje = L.iso(new Date());
  const abertas = D.ocorrencias.filter((o) => o.turma === tela.turma && !o.recebido && o.devolver);
  const atrasadas = abertas.filter((o) => o.devolver < hoje).length;
  const proximos = D.lembretes.filter((l) => !l.feito && (!l.turma || l.turma === tela.turma))
    .sort((a, b) => (a.data || "9").localeCompare(b.data || "9")).slice(0, 2);
  return [
    abertas.length ? botao(`${abertas.length} a receber assinado${atrasadas ? ` · ${atrasadas} em atraso` : ""}`,
      () => ir("ocorrencias"), `aviso ${atrasadas ? "atrasado" : "pendente"}`) : null,
    ...proximos.map((l) => botao(`${l.texto}${l.data ? " · " + br(l.data) : ""}`, () => ir("mais"), "aviso")),
  ];
}

function cabecalho() {
  const cidade = tela.turma?.match(/\((.*)\)/)?.[1];
  const escola = (D.horarios?.escolas || []).find((e) => e.cidade === cidade);
  $("#sub").textContent = escola?.nome || "";
  pintarTempo();
  const hora = new Date().toTimeString().slice(0, 5);
  const hoje = tela.data === L.iso(new Date());
  const blocos = L.blocos(D.horarios, dataAtual());
  $("#aulas").replaceChildren(...blocos.map((b) => {
    const a = D.aulas[`${b.turma}|${tela.data}`];
    const situacao = a?.chamada && a.texto ? "pronta ✓" : hoje && b.ini <= hora && hora < b.fim ? "agora" : b.ini;
    return el("button", { type: "button", class: b.turma === tela.turma ? "ligada" : "", "aria-label": `${b.turma}, ${b.ini}, ${situacao}`,
      onclick: () => { tela.turma = b.turma; tela.aval = null; desenhar(); } },
      b.turma.split(" ")[0], el("span", {}, situacao));
  }));
}

function mudarDia(passo) {
  const d = dataAtual();
  d.setDate(d.getDate() + passo);
  tela.data = L.iso(d);
  desenhar();
}

function desenhar() {
  const turmas = L.listaTurmas(D);
  if (!turmas.includes(tela.turma)) tela.turma = turmas[0] || null;
  $("#turma").replaceChildren(...turmas.map((t) => el("option", { value: t, selected: t === tela.turma }, t)));
  $("#turma").hidden = !turmas.length;
  $("#data").value = tela.data;
  cabecalho();
  const semTurma = !tela.turma && tela.aba !== "mais";
  const corpo = semTurma
    ? cartao(el("h2", {}, "Para começar"), el("p", {}, "Carregue o arquivo de horário ou crie uma turma."), botao("Abrir Mais", () => ir("mais"), "principal"))
    : TELAS[tela.aba]();
  $("main").replaceChildren(...[corpo].flat().filter(Boolean));
  for (const b of document.querySelectorAll("nav button")) b.classList.toggle("ligada", b.dataset.aba === tela.aba);
}

$("#turma").onchange = (e) => { tela.turma = e.target.value; tela.aval = null; desenhar(); };
$("#antes").onclick = () => mudarDia(-1);
$("#depois").onclick = () => mudarDia(1);
$("#data").onchange = (e) => { if (e.target.value) tela.data = e.target.value; desenhar(); };
for (const b of document.querySelectorAll("nav button")) b.onclick = () => ir(b.dataset.aba);
navigator.storage?.persist?.();
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js");
desenhar();
setInterval(pintarTempo, 30000);
