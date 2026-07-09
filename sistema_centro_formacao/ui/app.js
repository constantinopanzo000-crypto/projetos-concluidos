/* =========================================================================
   app.js — Interface do Sistema de Gestão do Centro de Formação
   Toda a lógica de negócio vive no backend Python (bridge.py). Este ficheiro
   apenas trata de navegação, formulários e renderização dos dados recebidos.
   ========================================================================= */

let backend = null;
let currentUser = null;
let cursosCache = [];

/* ---------------------------------------------------------------------
   Ligação ao backend via QWebChannel
   --------------------------------------------------------------------- */
document.addEventListener("DOMContentLoaded", () => {
  if (typeof qt !== "undefined" && qt.webChannelTransport) {
    new QWebChannel(qt.webChannelTransport, function (channel) {
      backend = channel.objects.backend;
      boot();
    });
  } else {
    console.warn("Ambiente PySide6 não detetado. A executar em modo navegador (sem backend).");
    boot();
  }
});

function call(method, ...args) {
  return new Promise((resolve, reject) => {
    if (!backend) {
      console.error(`Backend indisponível. Tentativa de chamar a função Python: ${method}`);
      return resolve({ success: false, message: "Modo navegador de testes: Backend Python desligado." });
    }
    try {
      backend[method](...args, (result) => {
        try { resolve(JSON.parse(result)); }
        catch (e) { reject(e); }
      });
    } catch (e) { reject(e); }
  });
}

/* ---------------------------------------------------------------------
   Arranque
   --------------------------------------------------------------------- */
async function boot() {
  // 1. REGISTAR EVENTOS PRIMEIRO
  document.getElementById("modal-fechar").addEventListener("click", fecharModal);
  document.getElementById("modal-overlay").addEventListener("click", (e) => {
    if (e.target.id === "modal-overlay") fecharModal();
  });

  document.getElementById("login-form").addEventListener("submit", onLoginSubmit);
  document.getElementById("btn-logout").addEventListener("click", onLogout);
  document.getElementById("btn-toggle-sidebar").addEventListener("click", () => {
    document.getElementById("sidebar").classList.toggle("collapsed");
  });

  configurarBuscaGlobal();
  configurarSeccaoMatricula();
  configurarSeccaoPagamentos();
  configurarSeccaoProfessores();
  configurarSeccaoCursos();
  configurarSeccaoPresencas();
  configurarSeccaoRelatorios();
  configurarSeccaoUtilizadores();
  configurarSeccaoPersonalizacao();

  // 2. TENTAR COMUNICAR COM O BACKEND DEPOIS
  try {
    const cfg = await call("obter_config");
    aplicarConfig(cfg.data);
  } catch (erro) {
    console.error("Falha ao comunicar com o backend:", erro);
  }

  atualizarRelogio();
  setInterval(atualizarRelogio, 60000);
  document.getElementById("login-username").focus();
}

/* ---------------------------------------------------------------------
   Configuração / Personalização visual
   --------------------------------------------------------------------- */
function aplicarConfig(cfg) {
  if (!cfg) return;
  const root = document.documentElement;
  root.style.setProperty("--cor-primaria", cfg.cor_primaria);
  root.style.setProperty("--cor-acento", cfg.cor_acento);
  root.style.setProperty("--raio", (cfg.raio_borda || "10") + "px");
  root.style.setProperty("--fonte-titulo", `'${cfg.fonte || "Sora"}', sans-serif`);
  root.setAttribute("data-tema", cfg.tema || "claro");
  root.setAttribute("data-densidade", cfg.densidade || "confortavel");
  document.getElementById("login-nome-centro").textContent = cfg.nome_centro || "Centro de Formação";
  document.getElementById("sidebar-nome-centro").textContent = cfg.nome_centro || "Centro de Formação";
  document.title = `${cfg.nome_centro || "Centro de Formação"} — Sistema de Gestão`;
  window.__cfg = cfg;
}

/* ---------------------------------------------------------------------
   Autenticação
   --------------------------------------------------------------------- */
async function onLoginSubmit(e) {
  e.preventDefault();
  const username = document.getElementById("login-username").value.trim();
  const password = document.getElementById("login-password").value;
  const erroEl = document.getElementById("login-erro");
  erroEl.hidden = true;

  const res = await call("login", username, password);
  if (!res.success) {
    erroEl.textContent = res.message || "Não foi possível iniciar sessão.";
    erroEl.hidden = false;
    return;
  }
  currentUser = res.user;
  entrarNaApp();
}

async function onLogout() {
  await call("logout");
  currentUser = null;
  document.getElementById("app").hidden = true;
  document.getElementById("login-screen").hidden = false;
  document.getElementById("login-password").value = "";
  document.getElementById("login-form").reset();
}

function entrarNaApp() {
  document.getElementById("login-screen").hidden = true;
  document.getElementById("app").hidden = false;

  document.getElementById("avatar-inicial").textContent = currentUser.nome_completo.charAt(0).toUpperCase();
  document.getElementById("topbar-user-nome").textContent = currentUser.nome_completo;
  document.getElementById("topbar-user-role").textContent = traduzRole(currentUser.role);

  // Esconder secções sem permissão
  const permitido = new Set(currentUser.permissoes);
  document.querySelectorAll(".nav-item").forEach((btn) => {
    btn.hidden = !permitido.has(btn.dataset.section);
  });

  // ✅ CORREÇÃO: Registar evento de navegação nos botões da sidebar
  document.querySelectorAll(".nav-item").forEach((btn) => {
    btn.addEventListener("click", () => irParaSeccao(btn.dataset.section));
  });

  irParaSeccao("dashboard");
}

function traduzRole(role) {
  return { admin: "Administrador", secretaria: "Secretaria", professor: "Professor" }[role] || role;
}

/* ---------------------------------------------------------------------
   Navegação entre secções
   --------------------------------------------------------------------- */
async function irParaSeccao(nome) {
  document.querySelectorAll(".nav-item").forEach((b) => b.classList.toggle("active", b.dataset.section === nome));
  document.querySelectorAll(".page").forEach((p) => (p.hidden = p.id !== `page-${nome}`));

  if (nome === "dashboard")      carregarDashboard();
  if (nome === "matricula")      carregarAlunos();
  if (nome === "pagamentos")     carregarAlunosPagamentos();
  if (nome === "professores")    carregarProfessores();
  if (nome === "cursos")         carregarCursos();
  if (nome === "presencas")      carregarSelectCursosPresenca();
  if (nome === "utilizadores")   carregarUtilizadores();
  if (nome === "auditoria")      carregarAuditoria();
  if (nome === "personalizacao") carregarConfigForm(); // ✅ CORREÇÃO: linha que faltava
}

/* ---------------------------------------------------------------------
   Toasts
   --------------------------------------------------------------------- */
function toast(mensagem, tipo = "info") {
  const container = document.getElementById("toast-container");
  const el = document.createElement("div");
  el.className = `toast ${tipo}`;
  el.textContent = mensagem;
  container.appendChild(el);
  setTimeout(() => el.remove(), 3800);
}

/* ---------------------------------------------------------------------
   Modal genérico
   --------------------------------------------------------------------- */
function abrirModal(titulo, htmlBody, { largo = false } = {}) {
  document.getElementById("modal-titulo").textContent = titulo;
  document.getElementById("modal-body").innerHTML = htmlBody;
  document.getElementById("modal").classList.toggle("modal-lg", largo);
  document.getElementById("modal-overlay").hidden = false;
}
function fecharModal() {
  document.getElementById("modal-overlay").hidden = true;
  document.getElementById("modal-body").innerHTML = "";
}

function escapeHtml(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[c]));
}
function formatarMoeda(valor) {
  const moeda = (window.__cfg && window.__cfg.moeda) || "Kz";
  const n = Number(valor || 0);
  return `${n.toLocaleString("pt-PT", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${moeda}`;
}

/* =======================================================================
   BUSCA GLOBAL
   ======================================================================= */
function configurarBuscaGlobal() {
  const input = document.getElementById("busca-global");
  const resultados = document.getElementById("busca-global-resultados");
  let timeout = null;

  input.addEventListener("input", () => {
    clearTimeout(timeout);
    const termo = input.value.trim();
    if (!termo) { resultados.hidden = true; return; }
    timeout = setTimeout(async () => {
      const res = await call("busca_global", termo);
      renderBuscaGlobal(res.data);
    }, 250);
  });

  document.addEventListener("click", (e) => {
    if (!e.target.closest(".topbar-search")) resultados.hidden = true;
  });
}

function renderBuscaGlobal(data) {
  if (!data) return;
  const resultados = document.getElementById("busca-global-resultados");
  const total = data.alunos.length + data.professores.length + data.cursos.length;
  if (total === 0) {
    resultados.innerHTML = `<div class="vazio">Nenhum resultado encontrado.</div>`;
    resultados.hidden = false;
    return;
  }
  let html = "";
  if (data.alunos.length) {
    html += `<div class="grupo-titulo">Alunos</div>`;
    html += data.alunos.map(a => `<div class="item" data-tipo="aluno" data-id="${a.id}"><span>${escapeHtml(a.nome)}</span><span class="mono">${a.id}</span></div>`).join("");
  }
  if (data.professores.length) {
    html += `<div class="grupo-titulo">Professores</div>`;
    html += data.professores.map(p => `<div class="item" data-tipo="professor" data-id="${p.id}"><span>${escapeHtml(p.nome)}</span></div>`).join("");
  }
  if (data.cursos.length) {
    html += `<div class="grupo-titulo">Cursos</div>`;
    html += data.cursos.map(c => `<div class="item" data-tipo="curso" data-id="${c.id}"><span>${escapeHtml(c.nome)}</span></div>`).join("");
  }
  resultados.innerHTML = html;
  resultados.hidden = false;

  resultados.querySelectorAll(".item").forEach((item) => {
    item.addEventListener("click", async () => {
      resultados.hidden = true;
      document.getElementById("busca-global").value = "";
      const tipo = item.dataset.tipo;
      if (tipo === "aluno")     { irParaSeccao("matricula"); abrirModalEditarAluno(item.dataset.id); }
      if (tipo === "professor") { irParaSeccao("professores"); }
      if (tipo === "curso")     { irParaSeccao("cursos"); }
    });
  });
}

/* =======================================================================
   DASHBOARD
   ======================================================================= */
async function carregarDashboard() {
  const res = await call("obter_estatisticas");
  if (!res.success) return;
  const d = res.data;

  const cards = [
    { label: "Alunos ativos",       valor: d.total_alunos_ativos,         rodape: `${d.total_alunos} matriculados no total`, cls: "" },
    { label: "Receita do mês",      valor: formatarMoeda(d.receita_mes_atual), rodape: "Total de propinas recebidas",       cls: "accent" },
    { label: "Propinas em atraso",  valor: d.alunos_em_atraso,            rodape: "alunos com mensalidades pendentes",     cls: "danger" },
    { label: "Cursos / Professores",valor: `${d.total_cursos} / ${d.total_professores}`, rodape: "oferta formativa ativa", cls: "" },
  ];
  document.getElementById("stat-grid").innerHTML = cards.map(c => `
    <div class="stat-card ${c.cls}">
      <div class="label">${c.label}</div>
      <div class="valor">${c.valor}</div>
      <div class="rodape">${c.rodape}</div>
    </div>`).join("");

  const maxReceita = Math.max(1, ...d.receita_ultimos_6_meses.map(m => m.total));
  document.getElementById("chart-receita").innerHTML = d.receita_ultimos_6_meses.map(m => `
    <div class="bar-col">
      <div class="bar-valor">${m.total > 0 ? Math.round(m.total / 1000) + "k" : "0"}</div>
      <div class="bar" style="height:${Math.max(4, (m.total / maxReceita) * 130)}px"></div>
      <div class="bar-label">${m.mes.slice(5)}/${m.mes.slice(2, 4)}</div>
    </div>`).join("");

  const maxOcup = Math.max(1, ...d.ocupacao_por_curso.map(o => o.total));
  document.getElementById("chart-ocupacao").innerHTML = d.ocupacao_por_curso.length
    ? d.ocupacao_por_curso.map(o => `
      <div class="linha">
        <div class="nome" title="${escapeHtml(o.curso)}">${escapeHtml(o.curso)}</div>
        <div class="barra-fundo"><div class="barra" style="width:${(o.total / maxOcup) * 100}%"></div></div>
        <div class="qtd">${o.total}</div>
      </div>`).join("")
    : `<p style="color:var(--tinta-suave); font-size:13px;">Sem alunos matriculados ainda.</p>`;

  const atrasosRes = await call("listar_alunos_em_atraso");
  const atrasos = atrasosRes.data || [];
  document.getElementById("badge-atrasos").textContent = atrasos.length;
  const tbody = document.querySelector("#tabela-atrasos-dash tbody");
  tbody.innerHTML = atrasos.length
    ? atrasos.slice(0, 8).map(a => `
      <tr>
        <td>${escapeHtml(a.nome)}</td>
        <td>${escapeHtml(a.curso)}</td>
        <td>${a.meses_em_atraso.join(", ")}</td>
        <td><span class="badge badge-danger">${a.total_em_atraso}</span></td>
      </tr>`).join("")
    : `<tr class="vazio-linha"><td colspan="4">Nenhum aluno em atraso. 🎉</td></tr>`;
}

/* =======================================================================
   MATRÍCULA DE ALUNOS
   ======================================================================= */
function configurarSeccaoMatricula() {
  document.getElementById("btn-novo-aluno").addEventListener("click", () => abrirModalNovoAluno());
  document.getElementById("aluno-busca").addEventListener("input", debounce(carregarAlunos, 250));
  document.getElementById("filtro-status-aluno").addEventListener("change", carregarAlunos);
}

function debounce(fn, ms) {
  let t; return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
}

async function garantirCursosCache() {
  const res = await call("listar_cursos");
  cursosCache = res.data || [];
}

async function carregarAlunos() {
  await garantirCursosCache();
  const termo = document.getElementById("aluno-busca").value.trim();
  const status = document.getElementById("filtro-status-aluno").value;
  const res = termo ? await call("pesquisar_alunos", termo) : await call("listar_alunos", JSON.stringify({ status }));
  let alunos = res.data || [];
  if (termo && status) alunos = alunos.filter(a => a.status === status);

  const cursosById = Object.fromEntries(cursosCache.map(c => [c.id, c]));
  const tbody = document.querySelector("#tabela-alunos tbody");
  tbody.innerHTML = alunos.length ? alunos.map(a => `
    <tr class="clicavel" data-id="${a.id}">
      <td class="mono">${a.id}</td>
      <td>${escapeHtml(a.nome)}</td>
      <td>${escapeHtml(cursosById[a.curso_id]?.nome || "—")}</td>
      <td class="mono">${a.periodo_inicio} → ${a.periodo_fim}</td>
      <td>${escapeHtml(a.contactos?.telefone || "—")}</td>
      <td>${badgeStatus(a.status)}</td>
      <td><button class="btn btn-secondary btn-sm" data-editar="${a.id}">Editar</button></td>
    </tr>`).join("") : `<tr class="vazio-linha"><td colspan="7">Nenhum aluno encontrado.</td></tr>`;

  tbody.querySelectorAll("[data-editar]").forEach(btn => btn.addEventListener("click", (e) => {
    e.stopPropagation();
    abrirModalEditarAluno(btn.dataset.editar);
  }));
  tbody.querySelectorAll("tr.clicavel").forEach(tr => tr.addEventListener("click", () => abrirModalEditarAluno(tr.dataset.id)));
}

function badgeStatus(status) {
  const map = {
    ativo:     ["badge-sucesso", "Ativo"],
    inativo:   ["badge-neutro",  "Inativo"],
    concluido: ["badge-acento",  "Concluído"],
    trancado:  ["badge-danger",  "Trancado"],
  };
  const [cls, label] = map[status] || ["badge-neutro", status];
  return `<span class="badge ${cls}">${label}</span>`;
}

function opcoesCursos(selecionado) {
  return cursosCache.map(c => `<option value="${c.id}" ${c.id === selecionado ? "selected" : ""}>${escapeHtml(c.nome)}</option>`).join("");
}

function formularioAluno(aluno) {
  const a = aluno || { contactos: {}, dados_pessoais: {} };
  return `
  <form id="form-aluno" class="form-grid">
    <div class="form-erro" id="erro-aluno" hidden></div>

    <div class="form-secao-titulo">Dados académicos</div>
    <label class="full">Nome completo
      <input type="text" id="f-nome" value="${escapeHtml(a.nome || "")}" required>
    </label>
    <label>Curso
      <select id="f-curso">${opcoesCursos(a.curso_id)}</select>
    </label>
    <label>Data de nascimento
      <input type="date" id="f-nascimento" value="${a.data_nascimento || ""}" required>
    </label>
    <label>Início do período (AAAA-MM)
      <input type="month" id="f-periodo-inicio" value="${a.periodo_inicio || ""}" required>
    </label>
    <label>Fim do período (AAAA-MM)
      <input type="month" id="f-periodo-fim" value="${a.periodo_fim || ""}" required>
    </label>
    <label>Valor da mensalidade
      <input type="number" id="f-mensalidade" min="0" step="0.01" value="${a.mensalidade_valor ?? ""}">
    </label>

    <div class="form-secao-titulo">Contactos</div>
    <label>Telefone
      <input type="text" id="f-telefone" value="${escapeHtml(a.contactos?.telefone || "")}" required>
    </label>
    <label>Email
      <input type="email" id="f-email" value="${escapeHtml(a.contactos?.email || "")}">
    </label>
    <label class="full">Endereço
      <input type="text" id="f-endereco" value="${escapeHtml(a.contactos?.endereco || "")}">
    </label>

    <div class="form-secao-titulo">Dados pessoais</div>
    <label>Nº do Bilhete de Identidade
      <input type="text" id="f-bi" value="${escapeHtml(a.dados_pessoais?.bi_numero || "")}">
    </label>
    <label>Género
      <select id="f-genero">
        <option value="">—</option>
        <option value="feminino"  ${a.dados_pessoais?.genero === "feminino"  ? "selected" : ""}>Feminino</option>
        <option value="masculino" ${a.dados_pessoais?.genero === "masculino" ? "selected" : ""}>Masculino</option>
        <option value="outro"     ${a.dados_pessoais?.genero === "outro"     ? "selected" : ""}>Outro</option>
      </select>
    </label>
    <label>Encarregado de educação
      <input type="text" id="f-encarregado" value="${escapeHtml(a.dados_pessoais?.encarregado_nome || "")}">
    </label>
    <label>Contacto do encarregado
      <input type="text" id="f-encarregado-contacto" value="${escapeHtml(a.dados_pessoais?.encarregado_contacto || "")}">
    </label>
    <label class="full">Observações
      <textarea id="f-observacoes">${escapeHtml(a.dados_pessoais?.observacoes || "")}</textarea>
    </label>

    <div class="form-actions full">
      ${a.id ? `<button type="button" class="btn btn-danger" id="btn-inativar-aluno">Marcar como inativo</button>` : ""}
      <button type="button" class="btn btn-secondary" onclick="fecharModal()">Cancelar</button>
      <button type="submit" class="btn btn-primary">Guardar</button>
    </div>
  </form>`;
}

function lerFormularioAluno(id) {
  return {
    id,
    nome:               document.getElementById("f-nome").value,
    curso_id:           document.getElementById("f-curso").value,
    data_nascimento:    document.getElementById("f-nascimento").value,
    periodo_inicio:     document.getElementById("f-periodo-inicio").value,
    periodo_fim:        document.getElementById("f-periodo-fim").value,
    mensalidade_valor:  parseFloat(document.getElementById("f-mensalidade").value) || 0,
    contactos: {
      telefone: document.getElementById("f-telefone").value,
      email:    document.getElementById("f-email").value,
      endereco: document.getElementById("f-endereco").value,
    },
    dados_pessoais: {
      bi_numero:             document.getElementById("f-bi").value,
      genero:                document.getElementById("f-genero").value,
      encarregado_nome:      document.getElementById("f-encarregado").value,
      encarregado_contacto:  document.getElementById("f-encarregado-contacto").value,
      observacoes:           document.getElementById("f-observacoes").value,
    },
  };
}

async function abrirModalNovoAluno() {
  await garantirCursosCache();
  if (!cursosCache.length) {
    toast("Crie primeiro um curso antes de matricular alunos.", "aviso");
    return;
  }
  abrirModal("Nova matrícula", formularioAluno(null), { largo: true });
  document.getElementById("form-aluno").addEventListener("submit", async (e) => {
    e.preventDefault();
    const dados = lerFormularioAluno(undefined);
    const res = await call("criar_aluno", JSON.stringify(dados));
    if (!res.success) return mostrarErroForm("erro-aluno", res.message);
    toast("Aluno matriculado com sucesso.", "sucesso");
    fecharModal();
    carregarAlunos();
  });
}

async function abrirModalEditarAluno(alunoId) {
  await garantirCursosCache();
  const res = await call("obter_aluno", alunoId);
  if (!res.success) return toast(res.message, "erro");
  abrirModal(`Editar matrícula — ${res.data.nome}`, formularioAluno(res.data), { largo: true });

  document.getElementById("form-aluno").addEventListener("submit", async (e) => {
    e.preventDefault();
    const dados = lerFormularioAluno(alunoId);
    const r = await call("atualizar_aluno", JSON.stringify(dados));
    if (!r.success) return mostrarErroForm("erro-aluno", r.message);
    toast("Dados atualizados com sucesso.", "sucesso");
    fecharModal();
    carregarAlunos();
  });

  const btnInativar = document.getElementById("btn-inativar-aluno");
  if (btnInativar) btnInativar.addEventListener("click", async () => {
    const novoStatus = res.data.status === "ativo" ? "inativo" : "ativo";
    await call("alterar_status_aluno", alunoId, novoStatus);
    toast(`Aluno marcado como ${novoStatus}.`, "sucesso");
    fecharModal();
    carregarAlunos();
  });
}

function mostrarErroForm(id, mensagem) {
  const el = document.getElementById(id);
  el.textContent = mensagem;
  el.hidden = false;
}

/* =======================================================================
   PAGAMENTOS / PROPINAS
   ======================================================================= */
function configurarSeccaoPagamentos() {
  document.getElementById("pagamento-busca").addEventListener("input", debounce(carregarAlunosPagamentos, 250));
}

async function carregarAlunosPagamentos() {
  await garantirCursosCache();
  const termo = document.getElementById("pagamento-busca").value.trim();
  const res = termo ? await call("pesquisar_alunos", termo) : await call("listar_alunos", JSON.stringify({ status: "ativo" }));
  const alunos = res.data || [];
  const cursosById = Object.fromEntries(cursosCache.map(c => [c.id, c]));
  const tbody = document.querySelector("#tabela-pagamento-alunos tbody");

  if (!alunos.length) {
    tbody.innerHTML = `<tr class="vazio-linha"><td colspan="5">Nenhum aluno encontrado.</td></tr>`;
    return;
  }

  tbody.innerHTML = alunos.map(a => `
    <tr class="clicavel" data-id="${a.id}">
      <td class="mono">${a.id}</td>
      <td>${escapeHtml(a.nome)}</td>
      <td>${escapeHtml(cursosById[a.curso_id]?.nome || "—")}</td>
      <td>${escapeHtml(a.contactos?.telefone || "—")}</td>
      <td><span class="badge badge-neutro" data-situacao="${a.id}">a verificar…</span></td>
    </tr>`).join("");

  tbody.querySelectorAll("tr.clicavel").forEach(tr => tr.addEventListener("click", () => abrirModalPagamentoAluno(tr.dataset.id)));

  alunos.forEach(async (a) => {
    const s = await call("situacao_pagamento_aluno", a.id);
    const el = tbody.querySelector(`[data-situacao="${a.id}"]`);
    if (!el || !s.success) return;
    if (s.data.situacao.em_dia) {
      el.className = "badge badge-sucesso"; el.textContent = "Em dia";
    } else {
      el.className = "badge badge-danger"; el.textContent = `${s.data.situacao.total_em_atraso} mês(es) em atraso`;
    }
  });
}

async function abrirModalPagamentoAluno(alunoId) {
  const res = await call("situacao_pagamento_aluno", alunoId);
  if (!res.success) return toast(res.message, "erro");
  const { aluno, situacao, historico } = res.data;
  const curso = cursosCache.find(c => c.id === aluno.curso_id);

  const html = `
    <div class="situacao-resumo">
      <div class="situacao-pill"><div class="n">${situacao.meses_pagos.length}</div><div class="l">Meses pagos</div></div>
      <div class="situacao-pill"><div class="n" style="color:${situacao.total_em_atraso ? 'var(--cor-perigo)' : 'var(--cor-sucesso)'}">${situacao.total_em_atraso}</div><div class="l">Em atraso</div></div>
      <div class="situacao-pill"><div class="n">${formatarMoeda(aluno.mensalidade_valor)}</div><div class="l">Mensalidade</div></div>
    </div>
    ${situacao.meses_em_atraso.length ? `
      <p style="font-size:12.5px;color:var(--tinta-suave);margin-bottom:6px;">Meses em atraso:</p>
      <div class="meses-atraso-lista">${situacao.meses_em_atraso.map(m => `<span class="mes-chip">${m}</span>`).join("")}</div>
    ` : `<p style="font-size:13px;color:var(--cor-sucesso);margin-bottom:16px;">✓ Este aluno está com as propinas em dia.</p>`}

    <form id="form-pagamento" class="form-grid">
      <div class="form-erro" id="erro-pagamento" hidden></div>
      <div class="form-secao-titulo">Registar novo pagamento</div>
      <label>Mês de referência
        <input type="month" id="p-mes" value="${situacao.meses_em_atraso[0] || ""}" required>
      </label>
      <label>Valor pago
        <input type="number" id="p-valor" min="0" step="0.01" value="${aluno.mensalidade_valor}" required>
      </label>
      <label>Data de pagamento
        <input type="date" id="p-data" value="${new Date().toISOString().slice(0, 10)}" required>
      </label>
      <label>Método
        <select id="p-metodo">
          <option value="transferencia">Transferência bancária</option>
          <option value="numerario">Numerário</option>
          <option value="multicaixa">Multicaixa / TPA</option>
          <option value="outro">Outro</option>
        </select>
      </label>
      <div class="form-actions full">
        <button type="button" class="btn btn-secondary" onclick="fecharModal()">Fechar</button>
        <button type="submit" class="btn btn-primary">Registar pagamento</button>
      </div>
    </form>

    <div class="form-secao-titulo" style="margin-top:20px;">Histórico de pagamentos</div>
    <div class="table-wrap" style="margin-top:10px;">
      <table><thead><tr><th>Mês</th><th>Valor</th><th>Data</th><th>Método</th><th></th></tr></thead>
      <tbody>
        ${historico.length ? historico.map(p => `
          <tr>
            <td class="mono">${p.mes_referencia}</td>
            <td>${formatarMoeda(p.valor)}</td>
            <td>${p.data_pagamento}</td>
            <td>${p.metodo}</td>
            <td>${p.recibo_path ? `<button class="btn btn-secondary btn-sm" data-recibo="${escapeHtml(p.recibo_path)}">Abrir recibo</button>` : "—"}</td>
          </tr>`).join("") : `<tr class="vazio-linha"><td colspan="5">Sem pagamentos registados.</td></tr>`}
      </tbody></table>
    </div>
  `;

  abrirModal(`Propinas — ${aluno.nome} · ${curso?.nome || ""}`, html, { largo: true });

  document.querySelectorAll("[data-recibo]").forEach(btn => btn.addEventListener("click", () => call("abrir_recibo", btn.dataset.recibo)));

  document.getElementById("form-pagamento").addEventListener("submit", async (e) => {
    e.preventDefault();
    const dados = {
      aluno_id:       aluno.id,
      mes_referencia: document.getElementById("p-mes").value,
      valor:          parseFloat(document.getElementById("p-valor").value),
      data_pagamento: document.getElementById("p-data").value,
      metodo:         document.getElementById("p-metodo").value,
    };
    const r = await call("registar_pagamento", JSON.stringify(dados));
    if (!r.success) return mostrarErroForm("erro-pagamento", r.message);
    toast(r.aviso || "Pagamento registado e recibo gerado.", r.aviso ? "aviso" : "sucesso");
    if (r.data && r.data.recibo_path) call("abrir_recibo", r.data.recibo_path);
    fecharModal();
    carregarAlunosPagamentos();
  });
}

/* =======================================================================
   PROFESSORES
   ======================================================================= */
function configurarSeccaoProfessores() {
  document.getElementById("btn-novo-professor").addEventListener("click", () => abrirModalProfessor(null));
}

async function carregarProfessores() {
  await garantirCursosCache();
  const res = await call("listar_professores");
  const professores = res.data || [];
  const cursosById = Object.fromEntries(cursosCache.map(c => [c.id, c]));
  const grid = document.getElementById("grid-professores");

  grid.innerHTML = professores.length ? professores.map(p => `
    <div class="entity-card">
      <div class="top">
        <div class="avatar">${p.nome.charAt(0).toUpperCase()}</div>
        <div>
          <h4>${escapeHtml(p.nome)}</h4>
          <div class="sub">${escapeHtml(p.especialidade || "Professor")}</div>
        </div>
      </div>
      <div class="sub">${escapeHtml(p.contacto || "")}${p.email ? " · " + escapeHtml(p.email) : ""}</div>
      <div class="tags">
        ${(p.disciplinas || []).length
          ? p.disciplinas.map(d => `<span class="tag">${escapeHtml(d.disciplina)} — ${escapeHtml(cursosById[d.curso_id]?.nome || "")}</span>`).join("")
          : `<span class="tag">Sem disciplinas atribuídas</span>`}
      </div>
      <div class="acoes">
        <button class="btn btn-secondary btn-sm" data-editar-prof="${p.id}">Editar</button>
        <button class="btn btn-danger btn-sm" data-eliminar-prof="${p.id}">Remover</button>
      </div>
    </div>`).join("") : `<p style="color:var(--tinta-suave);">Nenhum professor registado ainda.</p>`;

  grid.querySelectorAll("[data-editar-prof]").forEach(btn => btn.addEventListener("click", () => abrirModalProfessor(btn.dataset.editarProf)));
  grid.querySelectorAll("[data-eliminar-prof]").forEach(btn => btn.addEventListener("click", async () => {
    if (!confirm("Remover este professor?")) return;
    await call("eliminar_professor", btn.dataset.eliminarProf);
    toast("Professor removido.", "sucesso");
    carregarProfessores();
  }));
}

function linhaDisciplina(d) {
  d = d || { disciplina: "", curso_id: "" };
  return `
    <div class="disciplina-linha" style="display:flex; gap:8px; margin-bottom:8px;">
      <input type="text" class="disc-nome" placeholder="Disciplina" value="${escapeHtml(d.disciplina)}" style="flex:1; padding:9px 10px; border-radius:8px; border:1px solid var(--borda); background:var(--superficie-alt);">
      <select class="disc-curso" style="flex:1; padding:9px 10px; border-radius:8px; border:1px solid var(--borda); background:var(--superficie-alt);">${opcoesCursos(d.curso_id)}</select>
      <button type="button" class="icon-btn btn-remover-disc">×</button>
    </div>`;
}

async function abrirModalProfessor(professorId) {
  await garantirCursosCache();
  let prof = { nome: "", contacto: "", email: "", especialidade: "", disciplinas: [] };
  if (professorId) {
    const res = await call("obter_professor", professorId);
    if (!res.success) return toast(res.message, "erro");
    prof = res.data;
  }
  const html = `
    <form id="form-professor" class="form-grid">
      <div class="form-erro" id="erro-professor" hidden></div>
      <label class="full">Nome completo
        <input type="text" id="pf-nome" value="${escapeHtml(prof.nome)}" required>
      </label>
      <label>Contacto
        <input type="text" id="pf-contacto" value="${escapeHtml(prof.contacto)}" required>
      </label>
      <label>Email
        <input type="email" id="pf-email" value="${escapeHtml(prof.email || "")}">
      </label>
      <label class="full">Especialidade
        <input type="text" id="pf-especialidade" value="${escapeHtml(prof.especialidade || "")}">
      </label>
      <div class="form-secao-titulo">Disciplinas lecionadas</div>
      <div id="pf-disciplinas-container">
        ${prof.disciplinas.map(d => linhaDisciplina(d)).join("")}
      </div>
      <button type="button" class="btn btn-secondary btn-sm" id="btn-add-disc" style="margin-bottom:16px">+ Adicionar disciplina</button>
      <div class="form-actions full">
        <button type="button" class="btn btn-secondary" onclick="fecharModal()">Cancelar</button>
        <button type="submit" class="btn btn-primary">Guardar</button>
      </div>
    </form>`;

  abrirModal(professorId ? "Editar professor" : "Novo professor", html, { largo: true });

  document.getElementById("btn-add-disc").addEventListener("click", () => {
    document.getElementById("pf-disciplinas-container").insertAdjacentHTML("beforeend", linhaDisciplina(null));
  });
  document.getElementById("pf-disciplinas-container").addEventListener("click", (e) => {
    if (e.target.classList.contains("btn-remover-disc")) e.target.closest(".disciplina-linha").remove();
  });

  document.getElementById("form-professor").addEventListener("submit", async (e) => {
    e.preventDefault();
    const disciplinas = Array.from(document.querySelectorAll(".disciplina-linha")).map(linha => ({
      disciplina: linha.querySelector(".disc-nome").value.trim(),
      curso_id:   linha.querySelector(".disc-curso").value,
    })).filter(d => d.disciplina && d.curso_id);

    const dados = {
      id:           professorId,
      nome:         document.getElementById("pf-nome").value.trim(),
      contacto:     document.getElementById("pf-contacto").value.trim(),
      email:        document.getElementById("pf-email").value.trim(),
      especialidade:document.getElementById("pf-especialidade").value.trim(),
      disciplinas,
    };
    const metodo = professorId ? "atualizar_professor" : "criar_professor";
    const res = await call(metodo, JSON.stringify(dados));
    if (!res.success) return mostrarErroForm("erro-professor", res.message);
    toast("Professor guardado com sucesso.", "sucesso");
    fecharModal();
    carregarProfessores();
  });
}

/* =======================================================================
   CURSOS
   ======================================================================= */
function configurarSeccaoCursos() {
  document.getElementById("btn-novo-curso").addEventListener("click", () => abrirModalCurso(null));
}

async function carregarCursos() {
  const res = await call("listar_cursos");
  cursosCache = res.data || [];
  const grid = document.getElementById("grid-cursos");

  grid.innerHTML = cursosCache.length ? cursosCache.map(c => `
    <div class="entity-card">
      <div class="top">
        <div class="avatar" style="background:var(--cor-acento);color:#fff">${c.nome.charAt(0).toUpperCase()}</div>
        <div>
          <h4>${escapeHtml(c.nome)}</h4>
          <div class="sub">${c.duracao_meses} meses · ${formatarMoeda(c.mensalidade_padrao)}/mês</div>
        </div>
      </div>
      <div class="tags" style="margin-top:12px">
        ${(c.disciplinas || []).length
          ? c.disciplinas.map(d => `<span class="tag">${escapeHtml(d)}</span>`).join("")
          : `<span class="tag">Sem disciplinas</span>`}
      </div>
      <div class="acoes">
        <button class="btn btn-secondary btn-sm" data-editar-curso="${c.id}">Editar</button>
        <button class="btn btn-danger btn-sm" data-eliminar-curso="${c.id}">Remover</button>
      </div>
    </div>`).join("") : `<p style="color:var(--tinta-suave);">Nenhum curso registado ainda.</p>`;

  grid.querySelectorAll("[data-editar-curso]").forEach(btn => btn.addEventListener("click", () => abrirModalCurso(btn.dataset.editarCurso)));
  grid.querySelectorAll("[data-eliminar-curso]").forEach(btn => btn.addEventListener("click", async () => {
    if (!confirm("Remover este curso?")) return;
    const r = await call("eliminar_curso", btn.dataset.eliminarCurso);
    if (!r.success) return toast(r.message, "erro");
    toast("Curso removido.", "sucesso");
    carregarCursos();
  }));
}

async function abrirModalCurso(cursoId) {
  let c = { nome: "", duracao_meses: 6, mensalidade_padrao: 0, disciplinas: [], descricao: "" };
  if (cursoId) c = cursosCache.find(x => x.id === cursoId) || c;

  const html = `
    <form id="form-curso" class="form-grid">
      <div class="form-erro" id="erro-curso" hidden></div>
      <label class="full">Nome do curso
        <input type="text" id="c-nome" value="${escapeHtml(c.nome)}" required>
      </label>
      <label>Duração (meses)
        <input type="number" id="c-duracao" value="${c.duracao_meses}" min="1" required>
      </label>
      <label>Mensalidade padrão
        <input type="number" id="c-mensalidade" value="${c.mensalidade_padrao}" min="0" step="0.01" required>
      </label>
      <label class="full">Disciplinas (separadas por vírgula)
        <input type="text" id="c-disciplinas" value="${escapeHtml((c.disciplinas || []).join(", "))}">
      </label>
      <label class="full">Descrição
        <textarea id="c-descricao">${escapeHtml(c.descricao || "")}</textarea>
      </label>
      <div class="form-actions full">
        <button type="button" class="btn btn-secondary" onclick="fecharModal()">Cancelar</button>
        <button type="submit" class="btn btn-primary">Guardar</button>
      </div>
    </form>`;

  abrirModal(cursoId ? "Editar curso" : "Novo curso", html);

  document.getElementById("form-curso").addEventListener("submit", async (e) => {
    e.preventDefault();
    const disciplinas = document.getElementById("c-disciplinas").value.split(",").map(x => x.trim()).filter(x => x);
    const dados = {
      id:                cursoId,
      nome:              document.getElementById("c-nome").value.trim(),
      duracao_meses:     parseInt(document.getElementById("c-duracao").value),
      mensalidade_padrao:parseFloat(document.getElementById("c-mensalidade").value),
      disciplinas,
      descricao:         document.getElementById("c-descricao").value.trim(),
    };
    const metodo = cursoId ? "atualizar_curso" : "criar_curso";
    const res = await call(metodo, JSON.stringify(dados));
    if (!res.success) return mostrarErroForm("erro-curso", res.message);
    toast("Curso guardado com sucesso.", "sucesso");
    fecharModal();
    carregarCursos();
  });
}

/* =======================================================================
   PRESENÇAS
   ======================================================================= */
function configurarSeccaoPresencas() {
  document.getElementById("presenca-data").value = new Date().toISOString().slice(0, 10);
  document.getElementById("btn-carregar-presencas").addEventListener("click", carregarTurmaPresencas);
  document.getElementById("btn-guardar-presencas").addEventListener("click", guardarPresencas);
}

async function carregarSelectCursosPresenca() {
  await garantirCursosCache();
  document.getElementById("presenca-curso").innerHTML = cursosCache.map(c => `<option value="${c.id}">${escapeHtml(c.nome)}</option>`).join("");
  document.querySelector("#tabela-presencas tbody").innerHTML = `<tr><td colspan="3" style="text-align:center;color:var(--tinta-suave)">Selecione o curso e clique em Carregar turma.</td></tr>`;
}

async function carregarTurmaPresencas() {
  const cursoId = document.getElementById("presenca-curso").value;
  const data    = document.getElementById("presenca-data").value;
  if (!cursoId || !data) return toast("Selecione o curso e a data.", "aviso");

  const resAlunos   = await call("listar_alunos", JSON.stringify({ status: "ativo", curso_id: cursoId }));
  const resPresencas= await call("obter_presencas", cursoId, data);
  const alunos      = resAlunos.data || [];
  const presencas   = resPresencas.data || [];
  const presMap     = Object.fromEntries(presencas.map(p => [p.aluno_id, p.presente]));
  const tbody       = document.querySelector("#tabela-presencas tbody");

  tbody.innerHTML = alunos.length ? alunos.map(a => `
    <tr>
      <td class="mono">${a.id}</td>
      <td>${escapeHtml(a.nome)}</td>
      <td><input type="checkbox" class="chk-presenca" data-aluno="${a.id}" ${presMap[a.id] ? "checked" : ""}></td>
    </tr>`).join("") : `<tr><td colspan="3" style="text-align:center;">Nenhum aluno ativo neste curso.</td></tr>`;
}

async function guardarPresencas() {
  const cursoId = document.getElementById("presenca-curso").value;
  const data    = document.getElementById("presenca-data").value;
  const registos = Array.from(document.querySelectorAll(".chk-presenca")).map(chk => ({
    aluno_id: chk.dataset.aluno,
    presente: chk.checked,
  }));
  if (!registos.length) return toast("Nenhum aluno para registar.", "aviso");
  const res = await call("registar_presencas", JSON.stringify({ curso_id: cursoId, data, registos }));
  if (res.success) toast("Presenças guardadas com sucesso.", "sucesso");
  else toast(res.message, "erro");
}

/* =======================================================================
   RELATÓRIOS
   ======================================================================= */
function configurarSeccaoRelatorios() {
  document.getElementById("btn-export-alunos").addEventListener("click",     () => baixarRelatorio("exportar_relatorio_alunos"));
  document.getElementById("btn-export-pagamentos").addEventListener("click", () => baixarRelatorio("exportar_relatorio_pagamentos"));
  document.getElementById("btn-export-atrasos").addEventListener("click",    () => baixarRelatorio("exportar_relatorio_atrasos"));
  document.getElementById("btn-backup").addEventListener("click",            () => baixarRelatorio("criar_backup_manual"));
}

async function baixarRelatorio(metodo) {
  const res = await call(metodo);
  if (!res.success) return toast(res.message, "erro");
  toast("Ficheiro gerado com sucesso.", "sucesso");
  call("abrir_pasta", res.data.path);
}

/* =======================================================================
   UTILIZADORES E AUDITORIA
   ======================================================================= */
function configurarSeccaoUtilizadores() {
  document.getElementById("btn-novo-utilizador").addEventListener("click", () => abrirModalUtilizador(null));
}

async function carregarUtilizadores() {
  const res = await call("listar_utilizadores");
  const users = res.data || [];
  document.querySelector("#tabela-utilizadores tbody").innerHTML = users.map(u => `
    <tr>
      <td>${escapeHtml(u.username)}</td>
      <td>${escapeHtml(u.nome_completo)}</td>
      <td>${traduzRole(u.role)}</td>
      <td>${u.ativo ? '<span class="badge badge-sucesso">Ativo</span>' : '<span class="badge badge-danger">Desativado</span>'}</td>
      <td>
        <button class="btn btn-secondary btn-sm" onclick="abrirModalUtilizador('${u.id}')">Editar</button>
        <button class="btn btn-danger btn-sm"    onclick="eliminarUtilizador('${u.id}')">Remover</button>
      </td>
    </tr>`).join("");
}

async function eliminarUtilizador(id) {
  if (!confirm("Tem a certeza?")) return;
  const r = await call("eliminar_utilizador", id);
  if (r.success) { toast("Utilizador removido.", "sucesso"); carregarUtilizadores(); }
  else toast(r.message, "erro");
}

async function abrirModalUtilizador(id) {
  let u = { username: "", nome_completo: "", role: "secretaria", ativo: true };
  if (id) {
    const res = await call("listar_utilizadores");
    u = res.data.find(x => x.id === id) || u;
  }
  const html = `
  <form id="form-user" class="form-grid">
    <div class="form-erro" id="erro-user" hidden></div>
    <label>Nome de acesso (username)
      <input type="text" id="u-username" value="${escapeHtml(u.username)}" ${id ? "readonly" : "required"}>
    </label>
    <label>Nome completo
      <input type="text" id="u-nome" value="${escapeHtml(u.nome_completo)}" required>
    </label>
    <label>Palavra-passe ${id ? "(deixe em branco para não alterar)" : ""}
      <input type="password" id="u-pwd" ${id ? "" : "required"}>
    </label>
    <label>Perfil
      <select id="u-role">
        <option value="admin"      ${u.role === "admin"      ? "selected" : ""}>Administrador</option>
        <option value="secretaria" ${u.role === "secretaria" ? "selected" : ""}>Secretaria</option>
        <option value="professor"  ${u.role === "professor"  ? "selected" : ""}>Professor</option>
      </select>
    </label>
    ${id ? `
    <label class="full" style="flex-direction:row;align-items:center;gap:10px;margin-top:10px;">
      <input type="checkbox" id="u-ativo" ${u.ativo ? "checked" : ""}>
      <span>Conta ativa</span>
    </label>` : ""}
    <div class="form-actions full">
      <button type="button" class="btn btn-secondary" onclick="fecharModal()">Cancelar</button>
      <button type="submit" class="btn btn-primary">Guardar</button>
    </div>
  </form>`;

  abrirModal(id ? "Editar utilizador" : "Novo utilizador", html);

  document.getElementById("form-user").addEventListener("submit", async (e) => {
    e.preventDefault();
    const dados = {
      id,
      username:     document.getElementById("u-username").value.trim(),
      nome_completo:document.getElementById("u-nome").value.trim(),
      password:     document.getElementById("u-pwd").value,
      role:         document.getElementById("u-role").value,
      ativo:        id ? document.getElementById("u-ativo").checked : true,
    };
    const metodo = id ? "atualizar_utilizador" : "criar_utilizador";
    const res = await call(metodo, JSON.stringify(dados));
    if (!res.success) return mostrarErroForm("erro-user", res.message);
    toast("Utilizador guardado.", "sucesso");
    fecharModal();
    carregarUtilizadores();
  });
}

async function carregarAuditoria() {
  const res = await call("listar_auditoria");
  const logs = res.data || [];
  document.querySelector("#tabela-auditoria tbody").innerHTML = logs.map(l => `
    <tr>
      <td class="mono" style="font-size:12px">${l.timestamp.replace("T", " ")}</td>
      <td>${escapeHtml(l.utilizador)}</td>
      <td><span class="tag">${escapeHtml(l.acao)}</span></td>
      <td style="font-size:12px;color:var(--tinta-suave)">${escapeHtml(l.detalhes)}</td>
    </tr>`).join("");
}

/* =======================================================================
   PERSONALIZAÇÃO E UTILITÁRIOS
   ======================================================================= */
function configurarSeccaoPersonalizacao() {
  document.getElementById("btn-guardar-config").addEventListener("click", async () => {
    const dados = {
      nome_centro:  document.getElementById("cfg-nome-centro").value.trim(),
      moeda:        document.getElementById("cfg-moeda").value.trim(),
      tema:         document.getElementById("cfg-tema").value,
      fonte:        document.getElementById("cfg-fonte").value,
      cor_primaria: document.getElementById("cfg-cor-primaria").value,
      cor_acento:   document.getElementById("cfg-cor-acento").value,
      raio_borda:   document.getElementById("cfg-raio").value,
      densidade:    document.getElementById("cfg-densidade").value,
    };
    const r = await call("atualizar_config", JSON.stringify(dados));
    if (r.success) { aplicarConfig(r.data); toast("Configurações guardadas.", "sucesso"); }
    else toast(r.message, "erro");
  });

  document.getElementById("btn-repor-config").addEventListener("click", async () => {
    if (!confirm("Repor predefinições?")) return;
    const r = await call("repor_config_padrao");
    if (r.success) { aplicarConfig(r.data); carregarConfigForm(); toast("Configurações repostas.", "sucesso"); }
  });
}

function carregarConfigForm() {
  const c = window.__cfg || {};
  document.getElementById("cfg-nome-centro").value = c.nome_centro || "";
  document.getElementById("cfg-moeda").value       = c.moeda       || "";
  document.getElementById("cfg-tema").value        = c.tema        || "claro";
  document.getElementById("cfg-fonte").value       = c.fonte       || "Sora";
  document.getElementById("cfg-cor-primaria").value= c.cor_primaria|| "#1E3A5F";
  document.getElementById("cfg-cor-acento").value  = c.cor_acento  || "#C9A227";
  document.getElementById("cfg-raio").value        = c.raio_borda  || "10";
  document.getElementById("cfg-densidade").value   = c.densidade   || "confortavel";
}

function atualizarRelogio() {
  const agora = new Date();
  const pt   = agora.toLocaleDateString("pt-PT", { weekday: "long", year: "numeric", month: "long", day: "numeric" });
  const hora = agora.toLocaleTimeString("pt-PT", { hour: "2-digit", minute: "2-digit" });
  const el   = document.getElementById("topbar-data");
  if (el) el.textContent = `${pt.charAt(0).toUpperCase() + pt.slice(1)} · ${hora}`;
}