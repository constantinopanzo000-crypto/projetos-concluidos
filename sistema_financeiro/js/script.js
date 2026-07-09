// ==============================
// PONTE QT GLOBAL
// ==============================
let pyBackend = null;

// ==============================
// CONEXÃO COM PYTHON (QT)
// ==============================
function conectarPonteQt() {
    try {
        if (window.qt && qt.webChannelTransport) {
            new QWebChannel(qt.webChannelTransport, function (channel) {
                pyBackend = channel.objects.backend;

                console.log("✔ Ponte SMART-CODE conectada");

                carregarDadosDoBanco();
            });
        } else {
            console.warn("Aguardando Qt WebChannel...");
            setTimeout(conectarPonteQt, 150);
        }
    } catch (e) {
        console.error("Erro na ponte:", e);
        setTimeout(conectarPonteQt, 300);
    }
}

// inicia com segurança
window.onload = function () {
    setTimeout(conectarPonteQt, 300);
};


// ==============================
// UI - SIDEBAR
// ==============================
function toggleSidebar() {
    const sidebar = document.getElementById("sidebar");
    const overlay = document.getElementById("sidebarOverlay");

    sidebar.classList.toggle("open");
    overlay.classList.toggle("show");
}

// ==============================
// TROCA DE TELAS
// ==============================
function mudarTela(idTela, el) {
    document.querySelectorAll(".tela")
        .forEach(t => t.classList.remove("active-tela"));

    document.getElementById("tela-" + idTela)
        .classList.add("active-tela");

    const titulos = {
        dashboard: "Painel Financeiro",
        configuracoes: "Configurações",
        sobre: "Sobre o App"
    };

    document.getElementById("tituloTela").innerText = titulos[idTela];

    // 🔥 LIMPA TODOS
    document.querySelectorAll(".menu-item")
        .forEach(item => item.classList.remove("active"));

    // 🔥 MARCA O CLICADO
    if (el) {
        el.classList.add("active");
    }
}

// ==============================
// TEMA
// ==============================
function aplicarTema(nomeTema) {
    document.body.className = "";
    document.body.classList.add("theme-" + nomeTema);
}


// ==============================
// MODAL
// ==============================
function exibirAviso(mensagem, titulo = "Aviso", icone = "⚠️") {
    const modal = document.getElementById("modalAviso");

    document.getElementById("modalTitulo").innerText = titulo;
    document.getElementById("modalMensagem").innerText = mensagem;
    document.getElementById("modalIcone").innerText = icone;

    modal.showModal();
}

function fecharModal() {
    document.getElementById("modalAviso").close();
}


// ==============================
// CARREGAR DADOS
// ==============================
function carregarDadosDoBanco() {
    if (!pyBackend) return;

    pyBackend.obter_transacoes(function (resposta) {
        const data = JSON.parse(resposta);

        if (data.sucesso) {
            renderizarPainel(data.transacoes, data.saldo);
        } else {
            console.error(data.erro);
        }
    });
}


// ==============================
// RENDERIZAÇÃO DA TABELA
// ==============================
function renderizarPainel(transacoes, saldo) {
    const corpo = document.getElementById("tabelaCorpo");
    const displaySaldo = document.getElementById("saldoAtual");

    corpo.innerHTML = "";

    transacoes.forEach(t => {
        const cor = t.tipo === "entrada" ? "txt-entrada" : "txt-saida";
        const sinal = t.tipo === "entrada" ? "+" : "-";

        corpo.innerHTML += `
            <tr>
                <td>${t.descricao}</td>
                <td class="${cor}">${sinal} ${t.valor.toFixed(2)} Kz</td>
                <td>${t.tipo === "entrada" ? "📈 Entrada" : "📉 Saída"}</td>
                <td>
                    <button onclick="removerTransacao(${t.id})">🗑️</button>
                </td>
            </tr>
        `;
    });

    displaySaldo.innerText = saldo.toFixed(2) + " Kz";
    displaySaldo.style.color = saldo >= 0 ? "var(--entrada)" : "var(--saida)";
}


// ==============================
// SALVAR TRANSAÇÃO
// ==============================
function salvarTransacao() {
    const desc = document.getElementById("descricao").value.trim();
    const val = document.getElementById("valor").value.trim();
    const tipo = document.getElementById("tipo").value;

    if (!desc || !val) {
        exibirAviso("Preencha todos os campos", "Campos vazios", "❌");
        return;
    }

    if (!pyBackend) {
        exibirAviso("Ponte ainda não conectada", "Erro de conexão", "⏳");
        return;
    }

    pyBackend.cadastrar_transacao(desc, val, tipo, function (res) {
        const data = JSON.parse(res);

        if (data.sucesso) {
            document.getElementById("descricao").value = "";
            document.getElementById("valor").value = "";

            carregarDadosDoBanco();
            exibirAviso("Transação salva com sucesso", "Sucesso", "✅");
        } else {
            exibirAviso(data.erro || "Erro ao salvar", "Erro", "❌");
        }
    });
}


// ==============================
// REMOVER TRANSAÇÃO
// ==============================
function removerTransacao(id) {
    if (!pyBackend) return;

    pyBackend.deletar_transacao(id, function (res) {
        const data = JSON.parse(res);

        if (data.sucesso) {
            carregarDadosDoBanco();
        } else {
            exibirAviso("Erro ao remover transação", "Erro", "❌");
        }
    });
}