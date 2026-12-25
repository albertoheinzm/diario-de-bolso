// Regras do Diário de bolso, sem tela (testadas por teste.js).
(function (raiz) {
  const vazio = () => ({ v: 1, horarios: null, ultimas: {}, turmas: {}, aulas: {}, avaliacoes: [], ocorrencias: [], lembretes: [] });

  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

  // Mesmo giro da chamada do Professor Online: C → 1F → 2F → 1J → 2J → C
  function ciclo(estado, ha) {
    const passos = ["C"];
    for (const letra of ["F", "J"]) for (let n = 1; n <= ha; n++) passos.push(n + letra);
    return passos[(passos.indexOf(estado) + 1) % passos.length];
  }

  function lerNomes(texto) {
    const vistos = new Set();
    return texto.split("\n")
      .map((l) => l.replace(/^\s*\d+\s*[.)\-–:]?\s*/, "").replace(/\s+/g, " ").trim())
      .filter((n) => n && !vistos.has(n.toLowerCase()) && vistos.add(n.toLowerCase()));
  }

  // "" = sem nota; "NI" = não informado; undefined = inválida
  function lerNota(s) {
    const t = String(s).trim().toUpperCase().replace(",", ".");
    if (!t) return "";
    if (t === "NI") return "NI";
    const n = Number(t);
    if (!/^\d{1,2}(\.\d{1,2})?$/.test(t) || n > 10) return undefined;
    return String(n).replace(".", ",");
  }

  // Aulas do dia, pela grade: [{turma, ini, fim}] com aulas seguidas da mesma turma juntas
  function blocos(h, data) {
    if (!h) return [];
    const dia = iso(data);
    if (dia < h.inicio || dia > h.fim || (h.semAula || []).includes(dia)) return [];
    const saida = [];
    for (const e of h.escolas) {
      let anterior = null;
      (e.dias[String(data.getDay())] || []).forEach((num, i) => {
        if (!num) return;
        const turma = `${num} (${e.cidade})`;
        const [ini, fim] = e.sinais[i];
        if (anterior && anterior.turma === turma && anterior.i === i - 1) Object.assign(anterior, { fim, i });
        else saida.push((anterior = { turma, ini, fim, i }));
      });
    }
    return saida.sort((a, b) => a.ini.localeCompare(b.ini));
  }

  // Turma em aula agora, ou a próxima de hoje
  function turmaAgora(h, agora) {
    const hora = agora.toTimeString().slice(0, 5);
    const b = blocos(h, agora).find((x) => x.fim > hora);
    return b ? b.turma : null;
  }

  // Cartão do topo: quanto falta da aula em andamento, ou quando é a próxima
  const emMinutos = (hora) => +hora.slice(0, 2) * 60 + +hora.slice(3);
  function proximaAula(h, agora) {
    const hora = agora.toTimeString().slice(0, 5);
    for (let n = 0; n < 60; n++) {
      const dia = new Date(agora);
      dia.setDate(dia.getDate() + n);
      const b = blocos(h, dia).find((x) => n || x.fim > hora);
      if (!b) continue;
      if (!n && b.ini <= hora) {
        const falta = emMinutos(b.fim) - emMinutos(hora);
        return { ...b, dia: iso(dia), falta, fracao: 1 - falta / (emMinutos(b.fim) - emMinutos(b.ini)) };
      }
      return { ...b, dia: iso(dia), falta: null, fracao: 0 };
    }
    return null;
  }

  // Quantas aulas (h/a) a turma tem nessa data
  function haNoDia(h, turma, data) {
    if (!h) return 0;
    let n = 0;
    for (const e of h.escolas)
      for (const num of e.dias[String(data.getDay())] || []) if (num && `${num} (${e.cidade})` === turma) n++;
    return n;
  }

  function listaTurmas(d) {
    const nomes = new Set(Object.keys(d.turmas));
    for (const e of d.horarios?.escolas || [])
      for (const grade of Object.values(e.dias)) for (const num of grade) if (num) nomes.add(`${num} (${e.cidade})`);
    return [...nomes].sort();
  }

  const objeto = (x) => x !== null && typeof x === "object" && !Array.isArray(x);

  // Lê um arquivo importado. "carga" só traz horário; "copia" substitui tudo.
  function importar(d, arq) {
    if (objeto(arq) && arq.tipo === "carga" && objeto(arq.horarios) && Array.isArray(arq.horarios.escolas))
      return { ...d, horarios: arq.horarios, ultimas: objeto(arq.ultimas) ? arq.ultimas : {} };
    const c = objeto(arq) && arq.tipo === "copia" ? arq.dados : null;
    const molde = vazio();
    if (objeto(c) && ["turmas", "aulas", "ultimas"].every((k) => objeto(c[k])) &&
        ["avaliacoes", "ocorrencias", "lembretes"].every((k) => Array.isArray(c[k]))) return { ...molde, ...c };
    throw new Error("Este arquivo não é do Diário de bolso.");
  }

  const api = { vazio, iso, ciclo, lerNomes, lerNota, blocos, turmaAgora, proximaAula, haNoDia, listaTurmas, importar };
  if (typeof module !== "undefined") module.exports = api;
  else raiz.L = api;
})(this);
